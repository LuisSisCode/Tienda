use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::json;

use crate::models::{Auditoria, AuditoriaSeguridad, Configuracion, Modulo, Usuario};

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateConfigInput {
    #[validate(required, max_length(255))]
    pub valor: String,
    #[validate(max_length(255))]
    pub descripcion: Option<String>,
}

#[laravel::query]
pub struct AuditoriaFilters {
    pub tabla_afectada: Option<String>,
    pub accion: Option<String>,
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

pub async fn modulos_index() -> laravel::Result<Json<serde_json::Value>> {
    let modulos = Modulo::query().order_by(Modulo::id_modulo.asc()).get().await?;
    Ok(Json(json!({ "data": modulos })))
}

pub async fn config_index() -> laravel::Result<Json<serde_json::Value>> {
    let items = Configuracion::query()
        .order_by(Configuracion::clave.asc())
        .get()
        .await?;
    Ok(Json(json!({ "data": items })))
}

pub async fn config_update(
    Authenticated(actor): Authenticated<Usuario>,
    Params(clave): Params<String>,
    Valid(form): Valid<UpdateConfigInput>,
) -> laravel::Result<Response> {
    let key = clave.trim();
    if let Some(mut existing) = Configuracion::first_where(Configuracion::clave.eq(key)).await? {
        let antes = json!({ "valor": existing.valor, "descripcion": existing.descripcion });
        let desc = form.descripcion.or_else(|| existing.descripcion.clone());

        update!(existing {
            id_usuario: Some(actor.id_usuario),
            valor: form.valor.trim(),
            descripcion: desc,
        })
        .await?;

        let _ = create!(Auditoria {
            id_usuario: Some(actor.id_usuario),
            tabla_afectada: "configuracion",
            id_registro: existing.id_configuracion,
            accion: "CONFIG_ACTUALIZADA",
            datos_antes: Some(antes),
            datos_despues: Some(json!({ "valor": existing.valor, "descripcion": existing.descripcion })),
        })
        .await;

        return Ok(Response::new(Json(json!({
            "success": true,
            "message": "Configuración actualizada.",
            "data": existing,
        }))));
    }

    let created = create!(Configuracion {
        id_usuario: Some(actor.id_usuario),
        clave: key,
        valor: form.valor.trim(),
        descripcion: form.descripcion.as_deref().map(str::trim).map(str::to_string),
    })
    .await?;

    let _ = create!(Auditoria {
        id_usuario: Some(actor.id_usuario),
        tabla_afectada: "configuracion",
        id_registro: created.id_configuracion,
        accion: "CONFIG_CREADA",
        datos_antes: None,
        datos_despues: Some(json!({ "clave": created.clave, "valor": created.valor })),
    })
    .await;

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Configuración creada.",
            "data": created,
        })),
    )))
}

pub async fn auditoria_index(Query(filters): Query<AuditoriaFilters>) -> laravel::Result<Json<serde_json::Value>> {
    let mut query = Auditoria::query().order_by(Auditoria::id_auditoria.desc());

    if let Some(ref tabla) = filters.tabla_afectada
        && !tabla.trim().is_empty()
    {
        query = query.filter(Auditoria::tabla_afectada.eq(tabla.trim()));
    }
    if let Some(ref accion) = filters.accion
        && !accion.trim().is_empty()
    {
        query = query.filter(Auditoria::accion.eq(accion.trim()));
    }

    let items = query.limit(100).get().await?;
    Ok(Json(json!({ "data": items })))
}

pub async fn auditoria_seguridad_index() -> laravel::Result<Json<serde_json::Value>> {
    let items = AuditoriaSeguridad::query()
        .order_by(AuditoriaSeguridad::id_auditoria.desc())
        .limit(100)
        .get()
        .await?;
    Ok(Json(json!({ "data": items })))
}

pub async fn auditoria_show(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(item) = Auditoria::find(id).await? else {
        return Ok(json_error(
            StatusCode::NOT_FOUND,
            "Registro de auditoría no encontrado.",
        ));
    };
    Ok(Response::new(Json(json!({ "success": true, "data": item }))))
}
