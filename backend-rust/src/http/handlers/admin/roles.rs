use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::admin::resources::rol_resource;
use crate::models::{Modulo, PermisoRolModulo, Rol, Usuario, UsuarioRol};

#[laravel::input]
#[validate(authenticated)]
pub struct StoreRolInput {
    #[validate(required, max_length(50), unique(Rol::nombre))]
    pub nombre: String,
    #[validate(max_length(200))]
    pub descripcion: Option<String>,
}

#[laravel::input]
pub struct PermisoItemInput {
    pub id_modulo: i64,
    #[serde(default)]
    pub puede_ver: bool,
    #[serde(default)]
    pub puede_crear: bool,
    #[serde(default)]
    pub puede_editar: bool,
    #[serde(default)]
    pub puede_eliminar: bool,
    #[serde(default)]
    pub puede_revertir: bool,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdatePermisosInput {
    pub permisos: Vec<PermisoItemInput>,
}

fn json_error(status: StatusCode, message: &str) -> Response {
    Response::new((
        status,
        Json(json!({
            "success": false,
            "message": message,
        })),
    ))
}

pub async fn index() -> laravel::Result<Json<serde_json::Value>> {
    let roles = Rol::query().order_by(Rol::id_rol.asc()).get().await?;
    let mut data = Vec::with_capacity(roles.len());
    for rol in roles {
        data.push(rol_resource(&rol).await?);
    }

    Ok(Json(json!({
        "data": data,
    })))
}

pub async fn show(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(rol) = Rol::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Rol no encontrado."));
    };

    Ok(Response::new(Json(json!({
        "success": true,
        "data": rol_resource(&rol).await?,
    }))))
}

pub async fn store(Valid(form): Valid<StoreRolInput>) -> laravel::Result<Response> {
    let rol = create!(Rol {
        nombre: form.nombre.trim(),
        descripcion: form.descripcion.as_deref().map(str::trim).map(str::to_string),
    })
    .await?;

    let modulos = Modulo::all().await?;
    for modulo in modulos {
        create!(PermisoRolModulo {
            id_rol: rol.id_rol,
            id_modulo: modulo.id_modulo,
            puede_ver: false,
            puede_crear: false,
            puede_editar: false,
            puede_eliminar: false,
            puede_revertir: false,
        })
        .await?;
    }

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Rol creado con éxito.",
            "data": rol_resource(&rol).await?,
        })),
    )))
}

pub async fn update_permisos(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
    Valid(form): Valid<UpdatePermisosInput>,
) -> laravel::Result<Response> {
    let Some(rol) = Rol::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Rol no encontrado."));
    };

    let actor_has_rol = UsuarioRol::query()
        .filter(UsuarioRol::id_usuario.eq(actor.id_usuario) & UsuarioRol::id_rol.eq(rol.id_rol))
        .first()
        .await?
        .is_some();

    if actor_has_rol && let Some(roles_mod) = Modulo::first_where(Modulo::nombre.eq("RolesPermisos")).await? {
        let revoking_self = form
            .permisos
            .iter()
            .find(|p| p.id_modulo == roles_mod.id_modulo)
            .is_some_and(|p| !p.puede_editar || !p.puede_ver);

        if revoking_self {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "No puedes revocar tus propios permisos de RolesPermisos.",
            ));
        }
    }

    let valid_modulo_ids: Vec<i64> = Modulo::all().await?.into_iter().map(|m| m.id_modulo).collect();
    if form.permisos.iter().any(|p| !valid_modulo_ids.contains(&p.id_modulo)) {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Uno o más módulos especificados no existen.",
        ));
    }

    for item in form.permisos {
        if let Some(mut existing) = PermisoRolModulo::query()
            .filter(PermisoRolModulo::id_rol.eq(rol.id_rol) & PermisoRolModulo::id_modulo.eq(item.id_modulo))
            .first()
            .await?
        {
            update!(existing {
                puede_ver: item.puede_ver,
                puede_crear: item.puede_crear,
                puede_editar: item.puede_editar,
                puede_eliminar: item.puede_eliminar,
                puede_revertir: item.puede_revertir,
            })
            .await?;
        } else {
            create!(PermisoRolModulo {
                id_rol: rol.id_rol,
                id_modulo: item.id_modulo,
                puede_ver: item.puede_ver,
                puede_crear: item.puede_crear,
                puede_editar: item.puede_editar,
                puede_eliminar: item.puede_eliminar,
                puede_revertir: item.puede_revertir,
            })
            .await?;
        }
    }

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Permisos actualizados con éxito.",
        "data": rol_resource(&rol).await?,
    }))))
}

pub async fn destroy(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(rol) = Rol::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Rol no encontrado."));
    };

    if rol.nombre.eq_ignore_ascii_case("Administrador") {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "No se puede eliminar el rol Administrador.",
        ));
    }

    let assigned = UsuarioRol::query()
        .filter(UsuarioRol::id_rol.eq(rol.id_rol))
        .first()
        .await?
        .is_some();

    if assigned {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "No se puede eliminar un rol que tiene usuarios asignados.",
        ));
    }

    rol.delete().await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Rol eliminado con éxito."
    }))))
}
