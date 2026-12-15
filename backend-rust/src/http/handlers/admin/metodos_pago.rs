use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::json;

use crate::models::{MetodoPago, Venta};

#[laravel::input]
#[validate(authenticated)]
pub struct StoreMetodoPagoInput {
    #[validate(required, max_length(40), unique(MetodoPago::nombre))]
    pub nombre: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateMetodoPagoInput {
    #[validate(max_length(40))]
    pub nombre: Option<String>,
    pub activo: Option<bool>,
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
    let items = MetodoPago::query()
        .order_by(MetodoPago::id_metodo_p.asc())
        .get()
        .await?;
    Ok(Json(json!({ "data": items })))
}

pub async fn show(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(metodo) = MetodoPago::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Método de pago no encontrado."));
    };
    Ok(Response::new(Json(json!({ "success": true, "data": metodo }))))
}

pub async fn store(Valid(form): Valid<StoreMetodoPagoInput>) -> laravel::Result<Response> {
    let metodo = create!(MetodoPago {
        nombre: form.nombre.trim(),
        activo: true,
    })
    .await?;

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Método de pago creado con éxito.",
            "data": metodo,
        })),
    )))
}

pub async fn update_metodo(
    Params(id): Params<i64>,
    Valid(form): Valid<UpdateMetodoPagoInput>,
) -> laravel::Result<Response> {
    let Some(mut metodo) = MetodoPago::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Método de pago no encontrado."));
    };

    if let Some(ref nombre) = form.nombre {
        let trimmed = nombre.trim();
        let dup = MetodoPago::query()
            .filter(MetodoPago::nombre.eq(trimmed) & MetodoPago::id_metodo_p.ne(id))
            .first()
            .await?
            .is_some();
        if dup {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Ya existe otro método de pago con ese nombre.",
            ));
        }
    }

    let nombre = form.nombre.unwrap_or_else(|| metodo.nombre.clone());
    let activo = form.activo.unwrap_or(metodo.activo);

    update!(metodo {
        nombre: nombre.trim(),
        activo: activo,
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Método de pago actualizado con éxito.",
        "data": metodo,
    }))))
}

pub async fn activar(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(mut metodo) = MetodoPago::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Método de pago no encontrado."));
    };
    let nuevo = !metodo.activo;
    update!(metodo { activo: nuevo }).await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": if nuevo { "Método de pago activado." } else { "Método de pago desactivado." },
        "data": metodo,
    }))))
}

pub async fn destroy(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(metodo) = MetodoPago::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Método de pago no encontrado."));
    };

    if Venta::query()
        .filter(Venta::id_metodo_pago.eq(id))
        .first()
        .await?
        .is_some()
    {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "No se puede eliminar un método de pago con ventas asociadas.",
        ));
    }

    metodo.delete().await?;
    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Método de pago eliminado con éxito.",
    }))))
}
