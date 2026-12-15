use std::collections::HashSet;

use laravel::auth::Authenticated;
use laravel::db;
use laravel::http::StatusCode;
use laravel::model::create;
use laravel::numeric::Decimal;
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::models::{
    Auditoria, Caja, DetalleDevolucion, DetalleVenta, Devolucion, MovimientoCaja, Producto, Usuario, Venta,
};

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

fn json_error(status: StatusCode, message: &str) -> Response {
    Response::new((
        status,
        Json(json!({
            "success": false,
            "message": message,
        })),
    ))
}

async fn devolucion_resource(dev: &Devolucion) -> laravel::Result<Value> {
    let usuario = Usuario::find(dev.id_usuario).await?;
    let caja = match dev.id_caja {
        Some(id_c) => Caja::find(id_c).await?,
        None => None,
    };
    let detalles = DetalleDevolucion::query()
        .filter(DetalleDevolucion::id_devolucion.eq(dev.id_devolucion))
        .order_by(DetalleDevolucion::id_detalle_d.asc())
        .get()
        .await?;

    let mut det_json = Vec::with_capacity(detalles.len());
    for d in detalles {
        let prod = Producto::find(d.id_producto).await?;
        det_json.push(json!({
            "id": d.id_detalle_d,
            "id_detalle_v": d.id_detalle_v,
            "id_producto": d.id_producto,
            "cantidad": d.cantidad,
            "monto_devuelto": d.monto_devuelto,
            "producto": prod.map(|p| json!({
                "id": p.id_producto,
                "nombre": p.nombre_p,
                "codigo_barra": p.codigo_barra,
            })),
        }));
    }

    Ok(json!({
        "id": dev.id_devolucion,
        "id_devolucion": dev.id_devolucion,
        "id_venta": dev.id_venta,
        "id_usuario": dev.id_usuario,
        "id_caja": dev.id_caja,
        "monto_reembolso": dev.monto_reembolso,
        "motivo": dev.motivo,
        "fecha_devolucion": dev.fecha_devolucion.to_string(),
        "creado_en": dev.creado_en.to_string(),
        "usuario": usuario.map(|u| json!({
            "id": u.id_usuario,
            "nombre": format!("{} {}", u.nombre, u.apellidos),
        })),
        "caja": caja.map(|c| json!({
            "id": c.id_caja,
            "estado": c.estado,
        })),
        "detalles": det_json,
    }))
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

    Ok(Response::new(Json(json!({
        "success": true,
        "data": devolucion_resource(&dev).await?,
    }))))
}

pub async fn store(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id_venta): Params<i64>,
    Valid(form): Valid<StoreDevolucionInput>,
) -> laravel::Result<Response> {
    if form.detalles.is_empty() {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Debe especificar al menos un producto a devolver.",
        ));
    }

    let mut seen_detalles = HashSet::with_capacity(form.detalles.len());
    for item in &form.detalles {
        if !seen_detalles.insert(item.id_detalle_v) {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "No repitas el mismo detalle de venta en la devolución.",
            ));
        }
    }

    let Some(venta) = Venta::find(id_venta).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Venta no encontrada."));
    };
    if venta.estado == "anulada" {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "No se pueden registrar devoluciones sobre una venta anulada.",
        ));
    }

    let caja_abierta = Caja::first_where(Caja::estado.eq("abierta")).await?;
    let actor_id = actor.id_usuario;
    let motivo = form.motivo.trim().to_string();
    let detalles_input = form.detalles;

    let dev_result: laravel::Result<Result<Devolucion, String>> = db::transaction(async |tx| {
        let prev_devs = Devolucion::query()
            .filter(Devolucion::id_venta.eq(id_venta))
            .get()
            .await?;

        let mut ya_reembolsado = Decimal::from(0);
        for d in &prev_devs {
            ya_reembolsado += d.monto_reembolso.clone();
        }

        let mut monto_reembolso = Decimal::from(0);
        let mut prepared = Vec::with_capacity(detalles_input.len());

        for item in &detalles_input {
            let Some(det_venta) = DetalleVenta::find(item.id_detalle_v).await? else {
                return Ok(Err(format!("El detalle de venta #{} no existe.", item.id_detalle_v)));
            };
            if det_venta.id_venta != id_venta {
                return Ok(Err("El detalle no pertenece a la venta indicada.".to_string()));
            }
            if det_venta.anulado {
                return Ok(Err("El detalle ya fue anulado.".to_string()));
            }

            let prev_det_devs = DetalleDevolucion::query()
                .filter(DetalleDevolucion::id_detalle_v.eq(det_venta.id_detalle_v))
                .get()
                .await?;
            let cant_ya_devuelta: i32 = prev_det_devs.iter().map(|d| d.cantidad).sum();
            let disponible = det_venta.cantidad - cant_ya_devuelta;

            if item.cantidad > disponible {
                return Ok(Err(format!(
                    "Cantidad a devolver ({}) supera lo disponible ({disponible}).",
                    item.cantidad
                )));
            }

            let monto_item = det_venta.precio_unitario.clone() * Decimal::from(item.cantidad);
            monto_reembolso += monto_item.clone();
            prepared.push((det_venta.id_detalle_v, det_venta.id_producto, item.cantidad, monto_item));
        }

        let max_reembolsable = venta.total.clone() - ya_reembolsado;
        if monto_reembolso > max_reembolsable {
            monto_reembolso = max_reembolsable;
        }
        if monto_reembolso < Decimal::from(0) {
            monto_reembolso = Decimal::from(0);
        }

        let id_caja = caja_abierta.as_ref().map(|c| c.id_caja);
        let devolucion = create!(Devolucion {
            id_venta: id_venta,
            id_usuario: actor_id,
            id_caja: id_caja,
            monto_reembolso: monto_reembolso.clone(),
            motivo: motivo.as_str(),
        })
        .await?;

        for (id_detalle_v, id_producto, cantidad, monto_devuelto) in prepared {
            create!(DetalleDevolucion {
                id_devolucion: devolucion.id_devolucion,
                id_detalle_v: id_detalle_v,
                id_producto: id_producto,
                cantidad: cantidad,
                monto_devuelto: monto_devuelto,
            })
            .await?;

            db::query!(
                tx,
                "UPDATE productos
                 SET stock_actual = stock_actual + {cantidad},
                     actualizado_por = {actor_id},
                     actualizado_en = NOW()
                 WHERE id_producto = {id_producto}"
            )
            .update()
            .await?;
        }

        if let Some(cid) = id_caja
            && monto_reembolso > Decimal::from(0)
        {
            create!(MovimientoCaja {
                id_caja: cid,
                id_usuario: actor_id,
                tipo: "egreso",
                monto: monto_reembolso.clone(),
                descripcion: format!("Reembolso devolución venta #{}", venta.numero_boleta),
            })
            .await?;
        }

        create!(Auditoria {
            id_usuario: Some(actor_id),
            tabla_afectada: "devoluciones",
            id_registro: devolucion.id_devolucion,
            accion: "DEVOLUCION_CREADA",
            datos_antes: None,
            datos_despues: Some(json!({
                "id_venta": id_venta,
                "monto_reembolso": devolucion.monto_reembolso,
                "motivo": motivo.clone(),
            })),
        })
        .await?;

        Ok(Ok(devolucion))
    })
    .await;

    let devolucion = match dev_result? {
        Ok(d) => d,
        Err(msg) => return Ok(json_error(StatusCode::UNPROCESSABLE_ENTITY, &msg)),
    };

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Devolución/Reembolso registrado con éxito.",
            "data": devolucion_resource(&devolucion).await?,
        })),
    )))
}
