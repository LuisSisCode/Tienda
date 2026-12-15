use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::json;

use crate::models::{Notificacion, Usuario};

#[laravel::input]
#[validate(authenticated)]
pub struct StoreNotificacionInput {
    pub id_usuario: Option<i64>,
    #[validate(max_length(40))]
    pub tipo: Option<String>,
    #[validate(required, max_length(150))]
    pub titulo: String,
    #[validate(required, max_length(500))]
    pub mensaje: String,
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

pub async fn index(Authenticated(actor): Authenticated<Usuario>) -> laravel::Result<Json<serde_json::Value>> {
    let items = Notificacion::query()
        .filter(Notificacion::id_usuario.eq(actor.id_usuario) | Notificacion::id_usuario.is_null())
        .order_by(Notificacion::id_notificacion.desc())
        .limit(50)
        .get()
        .await?;

    let no_leidas = items.iter().filter(|n| !n.leida).count();

    Ok(Json(json!({
        "success": true,
        "no_leidas": no_leidas,
        "data": items,
    })))
}

pub async fn store(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<StoreNotificacionInput>,
) -> laravel::Result<Response> {
    let target_user = form.id_usuario.unwrap_or(actor.id_usuario);
    let tipo = form
        .tipo
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("info");

    let notif = create!(Notificacion {
        id_usuario: Some(target_user),
        tipo: tipo,
        titulo: form.titulo.trim(),
        mensaje: form.mensaje.trim(),
        leida: false,
    })
    .await?;

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Notificación creada con éxito.",
            "data": notif,
        })),
    )))
}

pub async fn marcar_todas_leidas(
    Authenticated(actor): Authenticated<Usuario>,
) -> laravel::Result<Json<serde_json::Value>> {
    let items = Notificacion::query()
        .filter(
            (Notificacion::id_usuario.eq(actor.id_usuario) | Notificacion::id_usuario.is_null())
                & Notificacion::leida.eq(false),
        )
        .get()
        .await?;

    for mut n in items {
        update!(n { leida: true }).await?;
    }

    Ok(Json(json!({
        "success": true,
        "message": "Todas las notificaciones fueron marcadas como leídas.",
    })))
}

pub async fn marcar_leida(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
) -> laravel::Result<Response> {
    let Some(mut notif) = Notificacion::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Notificación no encontrada."));
    };

    if notif.id_usuario.is_some_and(|uid| uid != actor.id_usuario) {
        return Ok(json_error(
            StatusCode::FORBIDDEN,
            "No tienes permiso para modificar esta notificación.",
        ));
    }

    update!(notif { leida: true }).await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "data": notif,
    }))))
}

pub async fn destroy(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
) -> laravel::Result<Response> {
    let Some(notif) = Notificacion::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Notificación no encontrada."));
    };

    if notif.id_usuario.is_some_and(|uid| uid != actor.id_usuario) {
        return Ok(json_error(
            StatusCode::FORBIDDEN,
            "No tienes permiso para eliminar esta notificación.",
        ));
    }

    notif.delete().await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Notificación eliminada con éxito.",
    }))))
}
