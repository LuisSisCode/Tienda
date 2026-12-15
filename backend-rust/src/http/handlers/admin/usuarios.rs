use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD as BASE64_URL;
use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::time::Timestamp;
use rand::RngExt;
use serde_json::json;

use crate::http::handlers::admin::resources::{usuario_resource, usuarios_resource_batch};
use crate::http::handlers::admin::responses::{json_error, paginate_vec};
use crate::http::middleware::has_permission;
use crate::http::middleware::is_administrador;
use crate::models::{HistorialPassword, Rol, Usuario, UsuarioRol};

#[laravel::query]
pub struct UsuarioFilters {
    pub search: Option<String>,
    pub estado: Option<String>,
    pub page: Option<usize>,
    pub per_page: Option<usize>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreUsuarioInput {
    #[validate(required, max_length(100))]
    pub nombre: String,
    #[validate(required, max_length(100))]
    pub apellidos: String,
    #[validate(required, email, max_length(150), unique(Usuario::correo))]
    pub correo: String,
    #[validate(max_length(80))]
    pub cargo: Option<String>,
    pub roles: Option<Vec<String>>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateUsuarioInput {
    #[validate(max_length(100))]
    pub nombre: Option<String>,
    #[validate(max_length(100))]
    pub apellidos: Option<String>,
    #[validate(max_length(80))]
    pub cargo: Option<String>,
    pub estado: Option<String>,
    pub roles: Option<Vec<String>>,
}

fn generate_temp_password() -> String {
    let mut bytes = [0u8; 12];
    rand::rng().fill(&mut bytes);
    format!("Tmp!{}9a", BASE64_URL.encode(bytes))
}

async fn guard_admin_target(actor_id: i64, target_id: i64) -> laravel::Result<Option<Response>> {
    if is_administrador(target_id).await? && !is_administrador(actor_id).await? {
        return Ok(Some(json_error(
            StatusCode::FORBIDDEN,
            "Solo un Administrador puede modificar o eliminar cuentas de Administrador.",
        )));
    }
    Ok(None)
}

pub async fn index(Query(filters): Query<UsuarioFilters>) -> laravel::Result<Json<serde_json::Value>> {
    let mut query = Usuario::query().order_by(Usuario::id_usuario.desc());

    if let Some(ref estado) = filters.estado
        && !estado.trim().is_empty()
    {
        query = query.filter(Usuario::estado.eq(estado.trim()));
    }

    let usuarios = query.get().await?;
    let search_lower = filters
        .search
        .as_deref()
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty());

    let filtered: Vec<Usuario> = usuarios
        .into_iter()
        .filter(|u| {
            if let Some(ref q) = search_lower {
                u.nombre.to_lowercase().contains(q)
                    || u.apellidos.to_lowercase().contains(q)
                    || u.correo.to_lowercase().contains(q)
            } else {
                true
            }
        })
        .collect();

    let (page_items, meta) = paginate_vec(filtered, filters.page, filters.per_page);
    let data = usuarios_resource_batch(&page_items).await?;

    Ok(Json(json!({
        "data": data,
        "meta": meta,
    })))
}

pub async fn show(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(usuario) = Usuario::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Usuario no encontrado."));
    };

    Ok(Response::new(Json(json!({
        "success": true,
        "data": usuario_resource(&usuario).await?,
    }))))
}

pub async fn store(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<StoreUsuarioInput>,
) -> laravel::Result<Response> {
    if form.roles.as_ref().is_some_and(|r| !r.is_empty())
        && !has_permission(actor.id_usuario, "RolesPermisos", "puede_editar").await?
    {
        return Ok(json_error(
            StatusCode::FORBIDDEN,
            "No tienes permiso para asignar roles.",
        ));
    }

    let correo = form.correo.trim().to_lowercase();
    let temp_password = generate_temp_password();

    let usuario = create!(Usuario {
        nombre: form.nombre.trim(),
        apellidos: form.apellidos.trim(),
        correo: correo.clone(),
        cargo: form.cargo.as_deref().map(str::trim).map(str::to_string),
        contrasena: temp_password.as_str(),
        estado: "activo",
        password_changed: false,
    })
    .await?;

    create!(HistorialPassword {
        id_usuario: usuario.id_usuario,
        password_hash: usuario.contrasena.as_str(),
    })
    .await?;

    if let Some(ref role_names) = form.roles {
        for role_name in role_names {
            if let Some(rol) = Rol::first_where(Rol::nombre.eq(role_name.trim())).await? {
                let _ = create!(UsuarioRol {
                    id_usuario: usuario.id_usuario,
                    id_rol: rol.id_rol,
                })
                .await;
            }
        }
    }

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Usuario registrado con éxito. Copie la contraseña temporal, solo se mostrará esta vez.",
            "data": {
                "id_usuario": usuario.id_usuario,
                "correo": usuario.correo,
                "contrasena_temporal": temp_password,
            }
        })),
    )))
}

pub async fn update_usuario(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
    Valid(form): Valid<UpdateUsuarioInput>,
) -> laravel::Result<Response> {
    if form.roles.is_some() && !has_permission(actor.id_usuario, "RolesPermisos", "puede_editar").await? {
        return Ok(json_error(
            StatusCode::FORBIDDEN,
            "No tienes permiso para modificar roles.",
        ));
    }

    if let Some(ref est) = form.estado
        && !matches!(est.trim(), "activo" | "inactivo")
    {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El estado debe ser 'activo' o 'inactivo'.",
        ));
    }

    let Some(mut usuario) = Usuario::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Usuario no encontrado."));
    };
    if let Some(resp) = guard_admin_target(actor.id_usuario, usuario.id_usuario).await? {
        return Ok(resp);
    }

    let now: Timestamp = laravel::now().into();
    let nombre = form.nombre.unwrap_or_else(|| usuario.nombre.clone());
    let apellidos = form.apellidos.unwrap_or_else(|| usuario.apellidos.clone());
    let cargo = form.cargo.or_else(|| usuario.cargo.clone());
    let estado = form
        .estado
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| usuario.estado.clone());

    update!(usuario {
        nombre: nombre.trim(),
        apellidos: apellidos.trim(),
        cargo: cargo,
        estado: estado,
        actualizado_en: now,
    })
    .await?;

    if let Some(ref role_names) = form.roles {
        let existing_roles = UsuarioRol::query()
            .filter(UsuarioRol::id_usuario.eq(usuario.id_usuario))
            .get()
            .await?;
        for ur in existing_roles {
            ur.delete().await?;
        }

        for role_name in role_names {
            if let Some(rol) = Rol::first_where(Rol::nombre.eq(role_name.trim())).await? {
                let _ = create!(UsuarioRol {
                    id_usuario: usuario.id_usuario,
                    id_rol: rol.id_rol,
                })
                .await;
            }
        }
    }

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Usuario actualizado con éxito.",
        "data": usuario_resource(&usuario).await?,
    }))))
}

pub async fn activar(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
) -> laravel::Result<Response> {
    if actor.id_usuario == id {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "No puedes cambiar el estado de tu propia cuenta.",
        ));
    }

    let Some(mut usuario) = Usuario::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Usuario no encontrado."));
    };
    if let Some(resp) = guard_admin_target(actor.id_usuario, usuario.id_usuario).await? {
        return Ok(resp);
    }

    let nuevo_estado = if usuario.estado == "activo" {
        "inactivo"
    } else {
        "activo"
    };
    let now: Timestamp = laravel::now().into();
    update!(usuario {
        estado: nuevo_estado,
        actualizado_en: now,
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": format!("Estado actualizado a {nuevo_estado}."),
        "data": usuario_resource(&usuario).await?,
    }))))
}

pub async fn unlock(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
) -> laravel::Result<Response> {
    let Some(mut usuario) = Usuario::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Usuario no encontrado."));
    };
    if let Some(resp) = guard_admin_target(actor.id_usuario, usuario.id_usuario).await? {
        return Ok(resp);
    }

    let now: Timestamp = laravel::now().into();
    update!(usuario {
        intentos_fallidos: 0,
        bloqueado_hasta: None::<Timestamp>,
        actualizado_en: now,
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Usuario desbloqueado con éxito.",
        "data": usuario_resource(&usuario).await?,
    }))))
}

pub async fn activar_manualmente(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
) -> laravel::Result<Response> {
    let Some(mut usuario) = Usuario::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Usuario no encontrado."));
    };
    if let Some(resp) = guard_admin_target(actor.id_usuario, usuario.id_usuario).await? {
        return Ok(resp);
    }

    let now: Timestamp = laravel::now().into();
    let verificado = usuario.correo_verificado_en.unwrap_or(now);
    update!(usuario {
        estado: "activo",
        correo_verificado_en: Some(verificado),
        intentos_fallidos: 0,
        bloqueado_hasta: None::<Timestamp>,
        actualizado_en: now,
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Usuario y correo activados exitosamente.",
        "data": usuario_resource(&usuario).await?,
    }))))
}

pub async fn reset_password(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
) -> laravel::Result<Response> {
    let Some(mut usuario) = Usuario::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Usuario no encontrado."));
    };
    if let Some(resp) = guard_admin_target(actor.id_usuario, usuario.id_usuario).await? {
        return Ok(resp);
    }

    let previous_hash = usuario.contrasena.as_str().to_string();
    let temp_password = generate_temp_password();
    let now: Timestamp = laravel::now().into();
    update!(usuario {
        contrasena: temp_password.as_str(),
        password_changed: false,
        intentos_fallidos: 0,
        bloqueado_hasta: None::<Timestamp>,
        actualizado_en: now,
    })
    .await?;

    create!(HistorialPassword {
        id_usuario: usuario.id_usuario,
        password_hash: previous_hash,
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Contraseña restablecida con éxito.",
        "data": {
            "contrasena_temporal": temp_password,
        }
    }))))
}

pub async fn destroy(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
) -> laravel::Result<Response> {
    if actor.id_usuario == id {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "No puedes eliminar tu propia cuenta.",
        ));
    }

    let Some(usuario) = Usuario::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Usuario no encontrado."));
    };
    if let Some(resp) = guard_admin_target(actor.id_usuario, usuario.id_usuario).await? {
        return Ok(resp);
    }

    usuario.delete().await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Usuario eliminado con éxito."
    }))))
}
