use laravel::auth::{Auth, RequestGuard};
use laravel::container::singleton;
use laravel::http::{Next, StatusCode, middleware};
use laravel::prelude::*;

use crate::models::{Modulo, PermisoRolModulo, Usuario, UsuarioRol};
use crate::services::pqc_auth;

#[singleton]
pub struct PqcTokens;

impl RequestGuard for PqcTokens {
    type User = Usuario;

    async fn user(&self, request: &Request) -> laravel::Result<Option<Usuario>> {
        let token = request
            .bearer_token()
            .map(str::to_string)
            .or_else(|| request.cookie("mfa_challenge_token"));

        let Some(plain_token) = token else {
            return Ok(None);
        };

        let Some(verified) = pqc_auth::verify_pqc_token(&plain_token).await? else {
            return Ok(None);
        };

        Ok(Some(verified.usuario))
    }
}

#[middleware]
pub async fn ensure_active_account(auth: Auth<Usuario>, request: Request, next: Next) -> laravel::Result<Response> {
    let Some(usuario) = auth.user().await? else {
        laravel::abort!(401);
    };

    if usuario.estado != "activo" {
        return Ok(Response::new((
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "success": false,
                "message": "Tu cuenta está inactiva o pendiente de activación."
            })),
        )));
    }

    Ok(next.run(request).await)
}

#[middleware]
pub async fn require_token_ability(
    request: Request,
    next: Next,
    allowed_abilities: Vec<&'static str>,
) -> laravel::Result<Response> {
    let token = request
        .bearer_token()
        .map(str::to_string)
        .or_else(|| request.cookie("mfa_challenge_token"));

    if let Some(plain_token) = token {
        let Some(verified) = pqc_auth::verify_pqc_token(&plain_token).await? else {
            laravel::abort!(401);
        };

        let permitted = allowed_abilities
            .iter()
            .any(|ab| pqc_auth::token_has_ability(&verified.token, ab));

        if !permitted {
            return Ok(Response::new((
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "success": false,
                    "message": "El token actual no tiene permisos para esta operación."
                })),
            )));
        }
    }

    Ok(next.run(request).await)
}

#[middleware]
pub async fn check_permission(
    auth: Auth<Usuario>,
    request: Request,
    next: Next,
    modulo: String,
    accion: String,
) -> laravel::Result<Response> {
    let Some(usuario) = auth.user().await? else {
        laravel::abort!(401);
    };

    let allowed = has_permission(usuario.id_usuario, &modulo, &accion).await?;
    if !allowed {
        return Ok(Response::new((
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "success": false,
                "message": format!("No tienes permiso ({accion}) en el módulo {modulo}.")
            })),
        )));
    }

    Ok(next.run(request).await)
}

pub async fn has_permission(id_usuario: i64, modulo: &str, accion: &str) -> laravel::Result<bool> {
    let Some(modulo_row) = Modulo::first_where(Modulo::nombre.eq(modulo)).await? else {
        return Ok(false);
    };

    let user_roles = UsuarioRol::query()
        .filter(UsuarioRol::id_usuario.eq(id_usuario))
        .get()
        .await?;

    if user_roles.is_empty() {
        return Ok(false);
    }

    let role_ids: Vec<i64> = user_roles.into_iter().map(|r| r.id_rol).collect();
    let permisos = PermisoRolModulo::query()
        .filter(PermisoRolModulo::id_modulo.eq(modulo_row.id_modulo) & PermisoRolModulo::id_rol.is_in(role_ids))
        .get()
        .await?;

    let allowed = permisos.into_iter().any(|p| match accion {
        "puede_ver" => p.puede_ver,
        "puede_crear" => p.puede_crear,
        "puede_editar" => p.puede_editar,
        "puede_eliminar" => p.puede_eliminar,
        "puede_revertir" => p.puede_revertir,
        _ => false,
    });

    Ok(allowed)
}
