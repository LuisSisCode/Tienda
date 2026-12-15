use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::model::update;
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde_json::json;

use crate::actions::compras::{
    CompraItem, RegistrarCompraCommand, anular_compra, obtener_saldo_cajas_cerradas, registrar_compra,
};
use crate::http::handlers::admin::responses::{json_created, json_error, json_ok_data, paginate_vec};
use crate::models::{Compra, DetalleCompra, Usuario};

#[laravel::query]
pub struct CompraFilters {
    pub estado: Option<String>,
    pub page: Option<usize>,
    pub per_page: Option<usize>,
}

#[laravel::input]
pub struct DetalleCompraItemInput {
    #[validate(min_value(1))]
    pub id_producto: i64,
    #[validate(min_value(1))]
    pub cantidad: i32,
    pub precio_unitario: Decimal,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreCompraInput {
    pub fuente_fondos: Option<String>,
    pub items: Vec<DetalleCompraItemInput>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateCompraInput {
    pub fuente_fondos: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct AnularCompraInput {
    #[validate(max_length(300))]
    pub motivo_anulacion: Option<String>,
}

pub async fn saldo_cajas_cerradas() -> laravel::Result<Json<serde_json::Value>> {
    let saldo = obtener_saldo_cajas_cerradas(None).await?;
    Ok(Json(json!({
        "success": true,
        "data": saldo,
    })))
}

pub async fn index(Query(filters): Query<CompraFilters>) -> laravel::Result<Json<serde_json::Value>> {
    let mut query = Compra::query().order_by(Compra::id_compra.desc());
    if let Some(ref estado) = filters.estado
        && !estado.trim().is_empty()
    {
        query = query.filter(Compra::estado.eq(estado.trim()));
    }

    let compras = query.get().await?;
    let (data, meta) = paginate_vec(compras, filters.page, filters.per_page);
    Ok(Json(json!({
        "data": data,
        "meta": meta,
    })))
}

pub async fn show(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(compra) = Compra::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Compra no encontrada."));
    };

    let detalles = DetalleCompra::query()
        .filter(DetalleCompra::id_compra.eq(id))
        .get()
        .await?;

    Ok(json_ok_data(json!({
        "compra": compra,
        "detalles": detalles,
    })))
}

pub async fn store(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<StoreCompraInput>,
) -> laravel::Result<Response> {
    let cmd = RegistrarCompraCommand {
        actor_id: actor.id_usuario,
        fuente_fondos: form
            .fuente_fondos
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("externo")
            .to_string(),
        items: form
            .items
            .into_iter()
            .map(|i| CompraItem {
                id_producto: i.id_producto,
                cantidad: i.cantidad,
                precio_unitario: i.precio_unitario,
            })
            .collect(),
    };

    match registrar_compra(cmd).await {
        Ok((compra, detalles)) => Ok(json_created(
            "Compra registrada con éxito.",
            json!({
                "compra": compra,
                "detalles": detalles,
            }),
        )),
        Err(err) => err.into_response(),
    }
}

pub async fn update_compra(
    Params(id): Params<i64>,
    Valid(form): Valid<UpdateCompraInput>,
) -> laravel::Result<Response> {
    let Some(mut compra) = Compra::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Compra no encontrada."));
    };

    if compra.estado == "anulada" {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "No se puede editar una compra anulada.",
        ));
    }

    let fuente = form
        .fuente_fondos
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&compra.fuente_fondos)
        .to_string();

    if !matches!(fuente.as_str(), "externo" | "caja") {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "La fuente de fondos debe ser 'externo' o 'caja'.",
        ));
    }

    let now: Timestamp = laravel::now().into();
    update!(compra {
        fuente_fondos: fuente,
        actualizado_en: now,
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Compra actualizada con éxito.",
        "data": compra,
    }))))
}

pub async fn destroy(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
    Valid(form): Valid<AnularCompraInput>,
) -> laravel::Result<Response> {
    match anular_compra(id, actor.id_usuario, form.motivo_anulacion).await {
        Ok(updated_compra) => Ok(Response::new(Json(json!({
            "success": true,
            "message": "Compra anulada y stock revertido con éxito.",
            "data": updated_compra,
        })))),
        Err(err) => err.into_response(),
    }
}
