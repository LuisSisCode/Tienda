use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde_json::json;

use crate::models::{
    Auditoria, Caja, CategoriaFinanciero, DetalleVenta, MetodoPago, MovimientoFinanciero, Producto, Usuario, Venta,
};

#[laravel::query]
pub struct VentaFilters {
    pub estado: Option<String>,
    pub id_caja: Option<i64>,
}

#[laravel::input]
pub struct DetalleVentaItemInput {
    #[validate(min_value(1))]
    pub id_producto: i64,
    #[validate(min_value(1))]
    pub cantidad: i32,
    pub precio_unitario: Option<Decimal>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreVentaInput {
    #[validate(min_value(1))]
    pub id_metodo_pago: i64,
    #[validate(max_length(255))]
    pub razon_social: Option<String>,
    pub tipo_venta: Option<String>,
    pub descuento: Option<Decimal>,
    pub items: Vec<DetalleVentaItemInput>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct RevertVentaInput {
    #[validate(max_length(255))]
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

pub async fn index(Query(filters): Query<VentaFilters>) -> laravel::Result<Json<serde_json::Value>> {
    let mut query = Venta::query().order_by(Venta::id_venta.desc());
    if let Some(ref estado) = filters.estado
        && !estado.trim().is_empty()
    {
        query = query.filter(Venta::estado.eq(estado.trim()));
    }
    if let Some(id_caja) = filters.id_caja {
        query = query.filter(Venta::id_caja.eq(id_caja));
    }

    let ventas = query.get().await?;
    Ok(Json(json!({ "data": ventas })))
}

pub async fn show(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(venta) = Venta::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Venta no encontrada."));
    };

    let detalles = DetalleVenta::query()
        .filter(DetalleVenta::id_venta.eq(id))
        .get()
        .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "data": {
            "venta": venta,
            "detalles": detalles,
        },
    }))))
}

pub async fn store(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<StoreVentaInput>,
) -> laravel::Result<Response> {
    if form.items.is_empty() {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "La venta debe incluir al menos un producto.",
        ));
    }

    let Some(caja) = Caja::first_where(Caja::estado.eq("abierta")).await? else {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Debe abrir una caja antes de registrar ventas.",
        ));
    };

    let Some(metodo) = MetodoPago::find(form.id_metodo_pago).await? else {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Método de pago no encontrado.",
        ));
    };
    if !metodo.activo {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El método de pago seleccionado está inactivo.",
        ));
    }

    let descuento = form.descuento.unwrap_or_else(|| Decimal::from(0));
    if descuento < Decimal::from(0) {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El descuento no puede ser negativo.",
        ));
    }

    let mut subtotal_total = Decimal::from(0);
    let mut prepared = Vec::with_capacity(form.items.len());
    for item in &form.items {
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
        if producto.stock_actual < item.cantidad {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                &format!("Stock insuficiente para '{}'.", producto.nombre_p),
            ));
        }

        let precio_unit = item
            .precio_unitario
            .clone()
            .unwrap_or_else(|| producto.precio_venta_base.clone());
        if precio_unit <= Decimal::from(0) {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "El precio unitario debe ser mayor a cero.",
            ));
        }

        let line_sub = precio_unit.clone() * Decimal::from(item.cantidad);
        subtotal_total += line_sub.clone();
        prepared.push((producto, item.cantidad, precio_unit, line_sub));
    }

    if descuento > subtotal_total {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El descuento no puede superar el subtotal.",
        ));
    }

    let total = subtotal_total.clone() - descuento.clone();
    let last_boleta = Venta::query()
        .order_by(Venta::numero_boleta.desc())
        .first()
        .await?
        .map(|v| v.numero_boleta)
        .unwrap_or(0);
    let numero_boleta = last_boleta + 1;

    let tipo_venta = form
        .tipo_venta
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("contado");

    let venta = create!(Venta {
        numero_boleta: numero_boleta,
        id_usuario: actor.id_usuario,
        id_caja: caja.id_caja,
        razon_social: form.razon_social.as_deref().map(str::trim).map(str::to_string),
        id_metodo_pago: metodo.id_metodo_p,
        tipo_venta: tipo_venta,
        subtotal: subtotal_total,
        descuento: descuento,
        total: total.clone(),
        estado: "completada",
    })
    .await?;

    let now: Timestamp = laravel::now().into();
    let mut detalles = Vec::with_capacity(prepared.len());
    for (mut producto, cantidad, precio_unit, line_sub) in prepared {
        let det = create!(DetalleVenta {
            id_venta: venta.id_venta,
            id_producto: producto.id_producto,
            cantidad: cantidad,
            precio_unitario: precio_unit,
            subtotal: line_sub,
            anulado: false,
        })
        .await?;
        detalles.push(det);

        let nuevo_stock = producto.stock_actual - cantidad;
        update!(producto {
            stock_actual: nuevo_stock,
            actualizado_por: Some(actor.id_usuario),
            actualizado_en: now,
        })
        .await?;
    }

    if let Some(cat_venta) =
        CategoriaFinanciero::first_where(CategoriaFinanciero::nombre.eq("Venta de productos")).await?
    {
        let _ = create!(MovimientoFinanciero {
            id_movimiento: cat_venta.id_movimiento,
            id_usuario: actor.id_usuario,
            id_venta: Some(venta.id_venta),
            monto: total,
            descripcion: Some(format!("Venta boleta #{}", venta.numero_boleta)),
            numero_comprobante: Some(venta.numero_boleta.to_string()),
        })
        .await;
    }

    let _ = create!(Auditoria {
        id_usuario: Some(actor.id_usuario),
        tabla_afectada: "ventas",
        id_registro: venta.id_venta,
        accion: "VENTA_CREADA",
        datos_antes: None,
        datos_despues: Some(json!({ "numero_boleta": venta.numero_boleta, "total": venta.total })),
    })
    .await;

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Venta registrada con éxito.",
            "data": {
                "venta": venta,
                "detalles": detalles,
            },
        })),
    )))
}

pub async fn revert(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
    Valid(form): Valid<RevertVentaInput>,
) -> laravel::Result<Response> {
    let Some(mut venta) = Venta::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Venta no encontrada."));
    };

    if venta.estado == "anulada" {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "La venta ya se encuentra anulada.",
        ));
    }

    let detalles = DetalleVenta::query()
        .filter(DetalleVenta::id_venta.eq(id) & DetalleVenta::anulado.eq(false))
        .get()
        .await?;

    let now: Timestamp = laravel::now().into();
    let motivo = form
        .motivo_anulacion
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    for mut det in detalles {
        if let Some(mut producto) = Producto::find(det.id_producto).await? {
            let nuevo_stock = producto.stock_actual.saturating_add(det.cantidad);
            update!(producto {
                stock_actual: nuevo_stock,
                actualizado_por: Some(actor.id_usuario),
                actualizado_en: now,
            })
            .await?;
        }
        update!(det {
            anulado: true,
            fecha_anulacion: Some(now),
            motivo_anulacion: motivo.clone(),
        })
        .await?;
    }

    update!(venta { estado: "anulada" }).await?;

    let movs = MovimientoFinanciero::query()
        .filter(MovimientoFinanciero::id_venta.eq(venta.id_venta))
        .get()
        .await?;
    for m in movs {
        m.delete().await?;
    }

    let _ = create!(Auditoria {
        id_usuario: Some(actor.id_usuario),
        tabla_afectada: "ventas",
        id_registro: venta.id_venta,
        accion: "VENTA_ANULADA",
        datos_antes: Some(json!({ "estado": "completada" })),
        datos_despues: Some(json!({ "estado": "anulada", "motivo": motivo })),
    })
    .await;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Venta anulada y stock restaurado con éxito.",
        "data": venta,
    }))))
}
