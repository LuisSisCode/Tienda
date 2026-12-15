use std::collections::HashSet;

use laravel::auth::Authenticated;
use laravel::db;
use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde_json::json;

use crate::models::{Auditoria, Compra, DetalleCompra, Producto, Usuario};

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

    let mut seen_products = HashSet::with_capacity(form.items.len());
    for item in &form.items {
        if !seen_products.insert(item.id_producto) {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "No repitas el mismo producto en los ítems de compra.",
            ));
        }
    }

    let fuente = form
        .fuente_fondos
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("externo")
        .to_string();

    if !matches!(fuente.as_str(), "externo" | "caja") {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "La fuente de fondos debe ser 'externo' o 'caja'.",
        ));
    }

    let mut total = Decimal::from(0);
    let mut prepared = Vec::with_capacity(form.items.len());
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
        if !producto.activo {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                &format!("El producto '{}' está inactivo.", producto.nombre_p),
            ));
        }
        let qty = Decimal::from(item.cantidad);
        let subtotal = item.precio_unitario.clone() * qty;
        total += subtotal.clone();
        prepared.push((
            producto.id_producto,
            item.cantidad,
            item.precio_unitario.clone(),
            subtotal,
        ));
    }

    let actor_id = actor.id_usuario;
    let (compra, detalles) = db::transaction(async |tx| {
        let compra = create!(Compra {
            id_usuario: actor_id,
            total: total.clone(),
            fuente_fondos: fuente.as_str(),
            estado: "registrada",
        })
        .await?;

        let mut detalles = Vec::with_capacity(prepared.len());
        for (id_producto, cantidad, precio_unitario, subtotal) in &prepared {
            let pid = *id_producto;
            let qty = *cantidad;
            let pu = precio_unitario.clone();
            let detalle = create!(DetalleCompra {
                id_compra: compra.id_compra,
                id_producto: pid,
                cantidad: qty,
                precio_unitario: pu.clone(),
                subtotal: subtotal.clone(),
            })
            .await?;
            detalles.push(detalle);

            db::query!(
                tx,
                "UPDATE productos
                 SET stock_actual = stock_actual + {qty},
                     precio_compra = {pu},
                     actualizado_por = {actor_id},
                     actualizado_en = NOW()
                 WHERE id_producto = {pid}"
            )
            .update()
            .await?;
        }

        create!(Auditoria {
            id_usuario: Some(actor_id),
            tabla_afectada: "compras",
            id_registro: compra.id_compra,
            accion: "COMPRA_CREADA",
            datos_antes: None,
            datos_despues: Some(json!({ "total": compra.total, "fuente_fondos": compra.fuente_fondos })),
        })
        .await?;

        Ok((compra, detalles))
    })
    .await?;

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
    let Some(compra) = Compra::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Compra no encontrada."));
    };

    if compra.estado == "anulada" {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "La compra ya se encuentra anulada.",
        ));
    }

    let actor_id = actor.id_usuario;
    let motivo = form.motivo_anulacion.as_deref().map(str::trim).map(str::to_string);

    let annul_result: laravel::Result<Result<Compra, String>> = db::transaction(async |tx| {
        let detalles = DetalleCompra::query()
            .filter(DetalleCompra::id_compra.eq(id))
            .get()
            .await?;

        for det in &detalles {
            let pid = det.id_producto;
            let qty = det.cantidad;
            let updated = db::query!(
                tx,
                "UPDATE productos
                 SET stock_actual = stock_actual - {qty},
                     actualizado_por = {actor_id},
                     actualizado_en = NOW()
                 WHERE id_producto = {pid} AND stock_actual >= {qty}"
            )
            .update()
            .await?;

            if updated == 0 {
                return Ok(Err(
                    "Stock insuficiente en un producto para revertir la compra.".to_string()
                ));
            }
        }

        let now: Timestamp = laravel::now().into();
        let mut c = compra.clone();
        update!(c {
            estado: "anulada",
            anulada_por: Some(actor_id),
            anulada_en: Some(now),
            motivo_anulacion: motivo.clone(),
            actualizado_en: now,
        })
        .await?;

        create!(Auditoria {
            id_usuario: Some(actor_id),
            tabla_afectada: "compras",
            id_registro: c.id_compra,
            accion: "COMPRA_ANULADA",
            datos_antes: Some(json!({ "estado": "registrada" })),
            datos_despues: Some(json!({ "estado": "anulada", "motivo": motivo.clone() })),
        })
        .await?;

        Ok(Ok(c))
    })
    .await;

    let updated_compra = match annul_result? {
        Ok(c) => c,
        Err(msg) => return Ok(json_error(StatusCode::UNPROCESSABLE_ENTITY, &msg)),
    };

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Compra anulada y stock revertido con éxito.",
        "data": updated_compra,
    }))))
}
