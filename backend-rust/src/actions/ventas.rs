use std::collections::HashSet;

use laravel::db;
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::time::Timestamp;
use serde_json::json;

use crate::actions::ActionError;
use crate::models::{
    Auditoria, Caja, CategoriaFinanciero, DetalleDevolucion, DetalleVenta, Devolucion, MetodoPago, MovimientoCaja,
    MovimientoFinanciero, Producto, Venta, VentaPago,
};
use crate::services::notificaciones_stock::evaluar_stock_productos;

pub struct VentaItem {
    pub id_producto: i64,
    pub cantidad: i32,
}

#[derive(Clone)]
pub struct VentaPagoItem {
    pub id_metodo_pago: i64,
    pub monto: Decimal,
}

pub struct RegistrarVentaCommand {
    pub actor_id: i64,
    pub id_metodo_pago: Option<i64>,
    pub pagos: Option<Vec<VentaPagoItem>>,
    pub cliente_nombre: Option<String>,
    pub tipo_venta: String,
    pub descuento: Decimal,
    pub monto_recibido: Option<Decimal>,
    pub cambio: Option<Decimal>,
    pub detalles: Vec<VentaItem>,
}

pub struct DevolucionItem {
    pub id_detalle_v: i64,
    pub cantidad: i32,
}

pub async fn registrar_venta(cmd: RegistrarVentaCommand) -> Result<Venta, ActionError> {
    if cmd.detalles.is_empty() {
        return Err(ActionError::Business(
            "La venta debe incluir al menos un producto.".into(),
        ));
    }

    let mut seen_products = HashSet::with_capacity(cmd.detalles.len());
    for item in &cmd.detalles {
        if !seen_products.insert(item.id_producto) {
            return Err(ActionError::Business(
                "No repitas el mismo producto en los detalles; ajusta la cantidad en una sola línea.".into(),
            ));
        }
    }

    let Some(caja) = Caja::first_where(Caja::estado.eq("abierta")).await? else {
        return Err(ActionError::Business(
            "Debe abrir una caja antes de registrar ventas.".into(),
        ));
    };

    let primary_metodo_id = if let Some(id) = cmd.id_metodo_pago {
        id
    } else if let Some(ref pagos) = cmd.pagos
        && let Some(first) = pagos.first()
    {
        first.id_metodo_pago
    } else {
        return Err(ActionError::Business("Debe especificar un método de pago.".into()));
    };

    let Some(metodo) = MetodoPago::find(primary_metodo_id).await? else {
        return Err(ActionError::Business("Método de pago no encontrado.".into()));
    };
    if !metodo.activo {
        return Err(ActionError::Business(
            "El método de pago seleccionado está inactivo.".into(),
        ));
    }

    if cmd.descuento < Decimal::from(0) {
        return Err(ActionError::Business("El descuento no puede ser negativo.".into()));
    }

    let mut subtotal_total = Decimal::from(0);
    let mut prepared = Vec::with_capacity(cmd.detalles.len());
    for item in &cmd.detalles {
        let Some(producto) = Producto::find(item.id_producto).await? else {
            return Err(ActionError::Business(format!(
                "El producto #{} no existe.",
                item.id_producto
            )));
        };
        if !producto.activo {
            return Err(ActionError::Business(format!(
                "El producto '{}' está inactivo.",
                producto.nombre_p
            )));
        }
        if producto.stock_actual < item.cantidad {
            return Err(ActionError::Business(format!(
                "Stock insuficiente para '{}'.",
                producto.nombre_p
            )));
        }

        let precio_unit = producto.precio_venta_base.clone();
        if precio_unit <= Decimal::from(0) {
            return Err(ActionError::Business(
                "El precio unitario debe ser mayor a cero.".into(),
            ));
        }

        let line_sub = precio_unit.clone() * Decimal::from(item.cantidad);
        subtotal_total += line_sub.clone();
        prepared.push((
            producto.id_producto,
            producto.nombre_p,
            item.cantidad,
            precio_unit,
            line_sub,
        ));
    }

    if cmd.descuento > subtotal_total {
        return Err(ActionError::Business(
            "El descuento no puede superar el subtotal.".into(),
        ));
    }

    let total = subtotal_total.clone() - cmd.descuento.clone();
    if let Some(ref pagos) = cmd.pagos {
        let mut suma_pagos = Decimal::from(0);
        for p in pagos {
            if p.monto <= Decimal::from(0) {
                return Err(ActionError::Business(
                    "Cada pago debe tener un monto mayor a cero.".into(),
                ));
            }
            let Some(m) = MetodoPago::find(p.id_metodo_pago).await? else {
                return Err(ActionError::Business("Uno de los métodos de pago no existe.".into()));
            };
            if !m.activo {
                return Err(ActionError::Business(format!(
                    "El método de pago '{}' está inactivo.",
                    m.nombre
                )));
            }
            suma_pagos += p.monto.clone();
        }
        if suma_pagos < total {
            return Err(ActionError::Business(
                "La suma de los pagos es menor al total de la venta.".into(),
            ));
        }
    }

    let cambio = match (&cmd.monto_recibido, &cmd.cambio) {
        (Some(_), Some(c)) => Some(c.clone()),
        (Some(rec), None) => {
            if *rec < total {
                return Err(ActionError::Business(
                    "El monto recibido no puede ser menor al total.".into(),
                ));
            }
            Some(rec.clone() - total.clone())
        }
        (None, c) => c.clone(),
    };

    let actor_id = cmd.actor_id;
    let caja_id = caja.id_caja;
    let metodo_id = metodo.id_metodo_p;

    let venta_result: laravel::Result<Result<Venta, String>> = db::transaction(async |tx| {
        let last_boleta = Venta::query()
            .order_by(Venta::numero_boleta.desc())
            .first()
            .await?
            .map(|v| v.numero_boleta)
            .unwrap_or(0);
        let numero_boleta = last_boleta + 1;

        let venta = create!(Venta {
            numero_boleta: numero_boleta,
            id_usuario: actor_id,
            id_caja: caja_id,
            razon_social: cmd.cliente_nombre.clone(),
            id_metodo_pago: metodo_id,
            tipo_venta: cmd.tipo_venta.as_str(),
            subtotal: subtotal_total.clone(),
            descuento: cmd.descuento.clone(),
            total: total.clone(),
            monto_recibido: cmd.monto_recibido.clone(),
            cambio: cambio.clone(),
            estado: "completada",
        })
        .await?;

        if let Some(ref pagos) = cmd.pagos {
            for p in pagos {
                create!(VentaPago {
                    id_venta: venta.id_venta,
                    id_metodo_pago: p.id_metodo_pago,
                    monto: p.monto.clone(),
                })
                .await?;
            }
        } else {
            create!(VentaPago {
                id_venta: venta.id_venta,
                id_metodo_pago: metodo_id,
                monto: total.clone(),
            })
            .await?;
        }

        for (id_producto, nombre_p, cantidad, precio_unit, line_sub) in &prepared {
            let qty = *cantidad;
            let pid = *id_producto;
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
                return Ok(Err(format!("Stock insuficiente para '{nombre_p}'.")));
            }

            create!(DetalleVenta {
                id_venta: venta.id_venta,
                id_producto: pid,
                cantidad: qty,
                precio_unitario: precio_unit.clone(),
                subtotal: line_sub.clone(),
                anulado: false,
            })
            .await?;
        }

        if let Some(cat_venta) =
            CategoriaFinanciero::first_where(CategoriaFinanciero::nombre.eq("Venta de productos")).await?
        {
            create!(MovimientoFinanciero {
                id_movimiento: cat_venta.id_movimiento,
                id_usuario: actor_id,
                id_venta: Some(venta.id_venta),
                monto: total.clone(),
                descripcion: Some(format!("Venta boleta #{}", venta.numero_boleta)),
                numero_comprobante: Some(venta.numero_boleta.to_string()),
            })
            .await?;
        }

        create!(Auditoria {
            id_usuario: Some(actor_id),
            tabla_afectada: "ventas",
            id_registro: venta.id_venta,
            accion: "VENTA_CREADA",
            datos_antes: None,
            datos_despues: Some(json!({ "numero_boleta": venta.numero_boleta, "total": venta.total })),
        })
        .await?;

        Ok(Ok(venta))
    })
    .await;

    let venta = match venta_result? {
        Ok(v) => v,
        Err(msg) => return Err(ActionError::Business(msg)),
    };

    let product_ids: Vec<i64> = prepared.iter().map(|(pid, ..)| *pid).collect();
    let _ = evaluar_stock_productos(&product_ids).await;

    Ok(venta)
}

pub async fn revertir_venta(id_venta: i64, actor_id: i64, motivo: Option<String>) -> Result<Venta, ActionError> {
    let Some(venta) = Venta::find(id_venta).await? else {
        return Err(ActionError::NotFound("Venta no encontrada.".into()));
    };

    if venta.estado == "anulada" {
        return Err(ActionError::Business("La venta ya se encuentra anulada.".into()));
    }

    let updated_venta = db::transaction(async |tx| {
        let detalles = DetalleVenta::query()
            .filter(DetalleVenta::id_venta.eq(id_venta) & DetalleVenta::anulado.eq(false))
            .get()
            .await?;

        let now: Timestamp = laravel::now().into();
        let mut affected_products = Vec::with_capacity(detalles.len());
        for mut det in detalles {
            let qty = det.cantidad;
            let pid = det.id_producto;
            affected_products.push(pid);
            db::query!(
                tx,
                "UPDATE productos
                 SET stock_actual = stock_actual + {qty},
                     actualizado_por = {actor_id},
                     actualizado_en = NOW()
                 WHERE id_producto = {pid}"
            )
            .update()
            .await?;

            update!(det {
                anulado: true,
                fecha_anulacion: Some(now),
                motivo_anulacion: motivo.clone(),
            })
            .await?;
        }

        let mut v = venta.clone();
        update!(v { estado: "anulada" }).await?;

        let movs = MovimientoFinanciero::query()
            .filter(MovimientoFinanciero::id_venta.eq(v.id_venta))
            .get()
            .await?;
        for m in movs {
            m.delete().await?;
        }

        create!(Auditoria {
            id_usuario: Some(actor_id),
            tabla_afectada: "ventas",
            id_registro: v.id_venta,
            accion: "VENTA_ANULADA",
            datos_antes: Some(json!({ "estado": "completada" })),
            datos_despues: Some(json!({ "estado": "anulada", "motivo": motivo.clone() })),
        })
        .await?;

        Ok((v, affected_products))
    })
    .await?;

    let _ = evaluar_stock_productos(&updated_venta.1).await;

    Ok(updated_venta.0)
}

pub async fn registrar_devolucion(
    id_venta: i64,
    actor_id: i64,
    motivo: String,
    detalles_input: Vec<DevolucionItem>,
) -> Result<Devolucion, ActionError> {
    if detalles_input.is_empty() {
        return Err(ActionError::Business(
            "Debe especificar al menos un producto a devolver.".into(),
        ));
    }

    let mut seen_detalles = HashSet::with_capacity(detalles_input.len());
    for item in &detalles_input {
        if !seen_detalles.insert(item.id_detalle_v) {
            return Err(ActionError::Business(
                "No repitas el mismo detalle de venta en la devolución.".into(),
            ));
        }
    }

    let Some(venta) = Venta::find(id_venta).await? else {
        return Err(ActionError::NotFound("Venta no encontrada.".into()));
    };
    if venta.estado == "anulada" {
        return Err(ActionError::Business(
            "No se pueden registrar devoluciones sobre una venta anulada.".into(),
        ));
    }

    let caja_abierta = Caja::first_where(Caja::estado.eq("abierta")).await?;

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
        Err(msg) => return Err(ActionError::Business(msg)),
    };

    let dets = DetalleDevolucion::query()
        .filter(DetalleDevolucion::id_devolucion.eq(devolucion.id_devolucion))
        .get()
        .await?;
    let product_ids: Vec<i64> = dets.into_iter().map(|d| d.id_producto).collect();
    let _ = evaluar_stock_productos(&product_ids).await;

    Ok(devolucion)
}
