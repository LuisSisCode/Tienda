use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::actions::ventas::{DevolucionItem, registrar_devolucion};
use crate::http::handlers::admin::resources::devolucion_resource;
use crate::http::handlers::admin::responses::{json_created, json_error, json_ok_data};
use crate::models::{Devolucion, Usuario};

#[laravel::input]
pub struct DevolucionItemInput {
    #[validate(min_value(1))]
    pub id_detalle_v: i64,
    #[validate(min_value(1))]
    pub cantidad: i32,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreDevolucionInput {
    #[validate(required, max_length(255))]
    pub motivo: String,
    pub detalles: Vec<DevolucionItemInput>,
}

pub async fn index() -> laravel::Result<Json<Value>> {
    let items = Devolucion::query()
        .order_by(Devolucion::id_devolucion.desc())
        .get()
        .await?;

    let mut data = Vec::with_capacity(items.len());
    for dev in items {
        data.push(devolucion_resource(&dev).await?);
    }

    Ok(Json(json!({ "data": data })))
}

pub async fn show(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(dev) = Devolucion::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Devolución no encontrada."));
    };

    Ok(json_ok_data(devolucion_resource(&dev).await?))
}

pub async fn store(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id_venta): Params<i64>,
    Valid(form): Valid<StoreDevolucionInput>,
) -> laravel::Result<Response> {
    let items = form
        .detalles
        .into_iter()
        .map(|d| DevolucionItem {
            id_detalle_v: d.id_detalle_v,
            cantidad: d.cantidad,
        })
        .collect();

    match registrar_devolucion(id_venta, actor.id_usuario, form.motivo.trim().to_string(), items).await {
        Ok(devolucion) => Ok(json_created(
            "Devolución/Reembolso registrado con éxito.",
            devolucion_resource(&devolucion).await?,
        )),
        Err(err) => err.into_response(),
    }
}
