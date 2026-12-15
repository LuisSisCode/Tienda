use laravel::auth::{Auth, RequestGuard};
use laravel::container::singleton;
use laravel::http::{Next, StatusCode, middleware};
use laravel::prelude::*;

use crate::models::{Configuracion, Modulo, PermisoRolModulo, Rol, Usuario, UsuarioRol};
use crate::services::pqc_auth;

#[singleton]
pub struct PqcTokens;

impl RequestGuard for PqcTokens {
    type User = Usuario;

    async fn user(&self, request: &Request) -> laravel::Result<Option<Usuario>> {
        let token = request
            .bearer_token()
            .map(str::to_string)
            .or_else(|| request.cookie("pqc_session_token"))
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
        .or_else(|| request.cookie("pqc_session_token"))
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

pub async fn is_administrador(id_usuario: i64) -> laravel::Result<bool> {
    let Some(admin_rol) = Rol::first_where(Rol::nombre.eq("Administrador")).await? else {
        return Ok(false);
    };

    Ok(UsuarioRol::query()
        .filter(UsuarioRol::id_usuario.eq(id_usuario) & UsuarioRol::id_rol.eq(admin_rol.id_rol))
        .first()
        .await?
        .is_some())
}

#[middleware]
pub async fn ensure_password_changed(auth: Auth<Usuario>, request: Request, next: Next) -> laravel::Result<Response> {
    let Some(usuario) = auth.user().await? else {
        laravel::abort!(401);
    };

    if !usuario.password_changed {
        return Ok(Response::new((
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "success": false,
                "error": "PASSWORD_CHANGE_REQUIRED",
                "message": "Debes cambiar tu contraseña temporal antes de continuar.",
            })),
        )));
    }

    Ok(next.run(request).await)
}

fn parse_hhmm_minutes(val: &str) -> Option<i64> {
    let mut parts = val.trim().split(':');
    let h: i64 = parts.next()?.parse().ok()?;
    let m: i64 = parts.next().unwrap_or("0").parse().ok()?;
    if (0..24).contains(&h) && (0..60).contains(&m) {
        Some(h * 60 + m)
    } else {
        None
    }
}

#[middleware]
pub async fn ensure_store_schedule(auth: Auth<Usuario>, request: Request, next: Next) -> laravel::Result<Response> {
    let Some(usuario) = auth.user().await? else {
        laravel::abort!(401);
    };

    if is_administrador(usuario.id_usuario).await? {
        return Ok(next.run(request).await);
    }

    let apertura_cfg = Configuracion::first_where(Configuracion::clave.eq("horario_apertura")).await?;
    let cierre_cfg = Configuracion::first_where(Configuracion::clave.eq("horario_cierre")).await?;
    let dias_cfg = Configuracion::first_where(Configuracion::clave.eq("dias_atencion")).await?;

    // Si no hay horario configurado en la BD, permitir operación normal.
    if apertura_cfg.is_none() && cierre_cfg.is_none() && dias_cfg.is_none() {
        return Ok(next.run(request).await);
    }

    let now_ts: laravel::time::Timestamp = laravel::now().into();
    let local_secs = now_ts.as_second() - 4 * 3600; // America/La_Paz (UTC-4)
    let days = local_secs.div_euclid(86_400);
    let mins_today = local_secs.rem_euclid(86_400) / 60;
    let dow = (days + 4).rem_euclid(7); // 0=domingo .. 6=sabado
    let dia_nombre = match dow {
        0 => "domingo",
        1 => "lunes",
        2 => "martes",
        3 => "miercoles",
        4 => "jueves",
        5 => "viernes",
        _ => "sabado",
    };

    if let Some(ref d) = dias_cfg {
        let dias_lower = d.valor.to_lowercase();
        if !dias_lower.contains(dia_nombre) {
            return Ok(Response::new((
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "success": false,
                    "error": "OUTSIDE_STORE_HOURS",
                    "message": format!("Hoy ({dia_nombre}) la tienda no atiende al público."),
                })),
            )));
        }
    }

    if let (Some(ap), Some(ci)) = (apertura_cfg, cierre_cfg)
        && let (Some(ap_m), Some(ci_m)) = (parse_hhmm_minutes(&ap.valor), parse_hhmm_minutes(&ci.valor))
    {
        const BUFFER_MINUTOS: i64 = 45;
        let min_ok = (ap_m - BUFFER_MINUTOS).max(0);
        let max_ok = (ci_m + BUFFER_MINUTOS).min(1439);
        if mins_today < min_ok || mins_today > max_ok {
            return Ok(Response::new((
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "success": false,
                    "error": "OUTSIDE_STORE_HOURS",
                    "message": format!("Acceso no permitido fuera del horario laboral ({} a {}).", ap.valor, ci.valor),
                    "horario_permitido": format!("{} a {}", ap.valor, ci.valor),
                })),
            )));
        }
    }

    Ok(next.run(request).await)
}
