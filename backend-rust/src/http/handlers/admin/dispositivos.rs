use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::model::update;
use laravel::prelude::*;
use serde_json::json;

use crate::models::{DispositivoConfiable, Usuario};
use crate::services::pqc_auth;

pub async fn index(
    Authenticated(usuario): Authenticated<Usuario>,
    request: Request,
) -> laravel::Result<Json<serde_json::Value>> {
    let current_hash = request.cookie("trusted_device_token").map(|t| pqc_auth::sha256_hex(&t));

    let dispositivos = DispositivoConfiable::query()
        .filter(DispositivoConfiable::id_usuario.eq(usuario.id_usuario) & DispositivoConfiable::revoked_at.is_null())
        .order_by(DispositivoConfiable::last_used_at.desc())
        .get()
        .await?;

    let data: Vec<serde_json::Value> = dispositivos
        .into_iter()
        .map(|d| {
            let es_actual = current_hash.as_deref().is_some_and(|h| h == d.device_token_hash);
            json!({
                "id_dispositivo": d.id_dispositivo,
                "user_agent": d.user_agent,
                "ip_registro": d.ip_registro,
                "pqc_signed": d.pqc_signature.is_some(),
                "last_used_at": d.last_used_at.to_string(),
                "creado_en": d.creado_en.to_string(),
                "es_actual": es_actual,
            })
        })
        .collect();

    Ok(Json(json!({
        "success": true,
        "data": data,
    })))
}

pub async fn destroy(
    Authenticated(usuario): Authenticated<Usuario>,
    Params(id): Params<i64>,
) -> laravel::Result<Response> {
    let Some(mut dispositivo) = DispositivoConfiable::query()
        .filter(
            DispositivoConfiable::id_usuario.eq(usuario.id_usuario)
                & DispositivoConfiable::id_dispositivo.eq(id)
                & DispositivoConfiable::revoked_at.is_null(),
        )
        .first()
        .await?
    else {
        return Ok(Response::new((
            StatusCode::NOT_FOUND,
            Json(json!({
                "success": false,
                "message": "Dispositivo no encontrado o no pertenece a tu cuenta."
            })),
        )));
    };

    let now: laravel::time::Timestamp = laravel::now().into();
    update!(dispositivo {
        revoked_at: Some(now),
        actualizado_en: now,
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Dispositivo revocado exitosamente."
    }))))
}
