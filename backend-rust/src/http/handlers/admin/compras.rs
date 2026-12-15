use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde_json::json;

use crate::models::{Compra, DetalleCompra, Producto, Usuario};

#[laravel::query]
pub struct CompraFilters {
    pub estado: Option<String>,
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

fn json_error(status: StatusCode, message: &str) -> Response {
    Response::new((
        status,
        Json(json!({
            "success": false,
            "message": message,
        })),
    ))
}

pub async fn saldo_cajas_cerradas() -> Json<serde_json::Value> {
    Json(json!({
        "success": true,
        "data": {
            "saldo_disponible": "0.00",
        },
    }))
}

pub async fn index(Query(filters): Query<CompraFilters>) -> laravel::Result<Json<serde_json::Value>> {
    let mut query = Compra::query().order_by(Compra::id_compra.desc());
    if let Some(ref estado) = filters.estado
        && !estado.trim().is_empty()
    {
        query = query.filter(Compra::estado.eq(estado.trim()));
    }

    let compras = query.get().await?;
    Ok(Json(json!({ "data": compras })))
}

pub async fn show(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(compra) = Compra::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Compra no encontrada."));
    };

    let detalles = DetalleCompra::query()
        .filter(DetalleCompra::id_compra.eq(id))
        .get()
        .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "data": {
            "compra": compra,
            "detalles": detalles,
        },
    }))))
}

pub async fn store(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<StoreCompraInput>,
) -> laravel::Result<Response> {
    if form.items.is_empty() {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "La compra debe incluir al menos un producto.",
        ));
    }

    let fuente = form
        .fuente_fondos
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("externo");

    if !matches!(fuente, "externo" | "caja") {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "La fuente de fondos debe ser 'externo' o 'caja'.",
        ));
    }

    let mut total = Decimal::from(0);
    let mut productos_cache = Vec::with_capacity(form.items.len());
    for item in &form.items {
        if item.precio_unitario <= Decimal::from(0) {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "El precio unitario debe ser mayor a cero.",
            ));
        }
        let Some(producto) = Producto::find(item.id_producto).await? else {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                &format!("El producto #{} no existe.", item.id_producto),
            ));
        };
        let qty = Decimal::from(item.cantidad);
        let subtotal = item.precio_unitario.clone() * qty;
        total += subtotal.clone();
        productos_cache.push((producto, item.cantidad, item.precio_unitario.clone(), subtotal));
    }

    let compra = create!(Compra {
        id_usuario: actor.id_usuario,
        total: total,
        fuente_fondos: fuente,
        estado: "registrada",
    })
    .await?;

    let now: Timestamp = laravel::now().into();
    let mut detalles = Vec::with_capacity(productos_cache.len());
    for (mut producto, cantidad, precio_unitario, subtotal) in productos_cache {
        let detalle = create!(DetalleCompra {
            id_compra: compra.id_compra,
            id_producto: producto.id_producto,
            cantidad: cantidad,
            precio_unitario: precio_unitario.clone(),
            subtotal: subtotal,
        })
        .await?;
        detalles.push(detalle);

        let nuevo_stock = producto.stock_actual.saturating_add(cantidad);
        update!(producto {
            stock_actual: nuevo_stock,
            precio_compra: Some(precio_unitario),
            actualizado_por: Some(actor.id_usuario),
            actualizado_en: now,
        })
        .await?;
    }

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Compra registrada con éxito.",
            "data": {
                "compra": compra,
                "detalles": detalles,
            },
        })),
    )))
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
    let Some(mut compra) = Compra::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Compra no encontrada."));
    };

    if compra.estado == "anulada" {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "La compra ya se encuentra anulada.",
        ));
    }

    let detalles = DetalleCompra::query()
        .filter(DetalleCompra::id_compra.eq(id))
        .get()
        .await?;

    let mut productos_a_revertir = Vec::with_capacity(detalles.len());
    for det in &detalles {
        let Some(producto) = Producto::find(det.id_producto).await? else {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Producto asociado no encontrado.",
            ));
        };
        if producto.stock_actual < det.cantidad {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                &format!("Stock insuficiente en '{}' para revertir la compra.", producto.nombre_p),
            ));
        }
        productos_a_revertir.push((producto, det.cantidad));
    }

    let now: Timestamp = laravel::now().into();
    for (mut producto, cantidad) in productos_a_revertir {
        let nuevo_stock = producto.stock_actual - cantidad;
        update!(producto {
            stock_actual: nuevo_stock,
            actualizado_por: Some(actor.id_usuario),
            actualizado_en: now,
        })
        .await?;
    }

    update!(compra {
        estado: "anulada",
        anulada_por: Some(actor.id_usuario),
        anulada_en: Some(now),
        motivo_anulacion: form.motivo_anulacion.as_deref().map(str::trim).map(str::to_string),
        actualizado_en: now,
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Compra anulada y stock revertido con éxito.",
        "data": compra,
    }))))
}
