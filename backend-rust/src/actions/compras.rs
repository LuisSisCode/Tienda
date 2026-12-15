use std::collections::HashSet;

use laravel::db;
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::time::Timestamp;
use serde::Serialize;
use serde_json::json;

use crate::actions::ActionError;
use crate::models::{Auditoria, Caja, CategoriaFinanciero, Compra, DetalleCompra, MovimientoFinanciero, Producto};
use crate::services::notificaciones_stock::evaluar_stock_productos;

#[derive(Debug, Clone, Serialize)]
pub struct SaldoCajasCerradas {
    pub total_cajas_cerradas: Decimal,
    pub total_gastado_compras: Decimal,
    pub saldo_disponible: Decimal,
    pub saldo_disponible_cents: i64,
}

fn decimal_to_cents(val: &Decimal) -> i64 {
    let scaled = val.clone() * Decimal::from(100);
    scaled
        .to_string()
        .split('.')
        .next()
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(0)
}

pub async fn obtener_saldo_cajas_cerradas(excluir_compra_id: Option<i64>) -> laravel::Result<SaldoCajasCerradas> {
    let cajas = Caja::query()
        .filter(Caja::estado.eq("cerrada") & Caja::es_prueba.eq(false))
        .get()
        .await?;

    let mut total_cajas = Decimal::from(0);
    for c in cajas {
        if let Some(cierre) = c.monto_cierre {
            total_cajas += cierre - c.monto_apertura;
        }
    }

    let movs = MovimientoFinanciero::query()
        .filter(MovimientoFinanciero::anulado.eq(false) & MovimientoFinanciero::subtipo.eq("compra_inventario"))
        .get()
        .await?;

    let mut total_gastado = Decimal::from(0);
    for m in movs {
        let Some(cid) = m.id_compra else { continue };
        if m.id_caja.is_some() || excluir_compra_id == Some(cid) {
            continue;
        }
        total_gastado += m.monto;
    }

    let diff = total_cajas.clone() - total_gastado.clone();
    let saldo_cents = decimal_to_cents(&diff);
    let saldo_disponible = if diff > Decimal::from(0) {
        diff
    } else {
        Decimal::from(0)
    };

    Ok(SaldoCajasCerradas {
        total_cajas_cerradas: total_cajas,
        total_gastado_compras: total_gastado,
        saldo_disponible,
        saldo_disponible_cents: saldo_cents,
    })
}

pub struct CompraItem {
    pub id_producto: i64,
    pub cantidad: i32,
    pub precio_unitario: Decimal,
}

pub struct RegistrarCompraCommand {
    pub actor_id: i64,
    pub fuente_fondos: String,
    pub items: Vec<CompraItem>,
}

pub async fn registrar_compra(cmd: RegistrarCompraCommand) -> Result<(Compra, Vec<DetalleCompra>), ActionError> {
    if cmd.items.is_empty() {
        return Err(ActionError::Business(
            "La compra debe incluir al menos un producto.".into(),
        ));
    }

    let mut seen_products = HashSet::with_capacity(cmd.items.len());
    for item in &cmd.items {
        if !seen_products.insert(item.id_producto) {
            return Err(ActionError::Business(
                "No repitas el mismo producto en los ítems de compra.".into(),
            ));
        }
    }

    if !matches!(
        cmd.fuente_fondos.as_str(),
        "externo" | "caja" | "capital_propio" | "credito_proveedor"
    ) {
        return Err(ActionError::Business(
            "La fuente de fondos debe ser 'caja', 'capital_propio', 'credito_proveedor' o 'externo'.".into(),
        ));
    }

    let mut total = Decimal::from(0);
    let mut prepared = Vec::with_capacity(cmd.items.len());
    for item in &cmd.items {
        if item.precio_unitario <= Decimal::from(0) {
            return Err(ActionError::Business(
                "El precio unitario debe ser mayor a cero.".into(),
            ));
        }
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
        let subtotal = item.precio_unitario.clone() * Decimal::from(item.cantidad);
        total += subtotal.clone();
        prepared.push((
            producto.id_producto,
            item.cantidad,
            item.precio_unitario.clone(),
            subtotal,
        ));
    }

    let actor_id = cmd.actor_id;
    let fuente = cmd.fuente_fondos;

    let result: laravel::Result<Result<(Compra, Vec<DetalleCompra>), String>> = db::transaction(async |tx| {
        if fuente == "caja" {
            let saldo = obtener_saldo_cajas_cerradas(None).await?;
            if total > saldo.saldo_disponible {
                return Ok(Err(format!(
                    "Fondos insuficientes en cajas cerradas. Disponible: Bs {}, monto de la compra: Bs {}.",
                    saldo.saldo_disponible, total
                )));
            }
        }

        let compra = create!(Compra {
            id_usuario: actor_id,
            total: total.clone(),
            fuente_fondos: fuente.as_str(),
            estado: "registrada",
        })
        .await?;

        let mut detalles = Vec::with_capacity(prepared.len());
        for (pid, qty, pu, subtotal) in &prepared {
            let pid = *pid;
            let qty = *qty;
            let pu = pu.clone();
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

        let cat_compra = match CategoriaFinanciero::first_where(CategoriaFinanciero::nombre.eq("Compra de Inventario"))
            .await?
        {
            Some(c) => Some(c),
            None => CategoriaFinanciero::first_where(CategoriaFinanciero::nombre.eq("Compra de mercadería")).await?,
        };

        if let Some(cat) = cat_compra {
            let subtipo = match fuente.as_str() {
                "capital_propio" => "compra_capital_propio",
                "credito_proveedor" => "compra_credito_proveedor",
                "externo" => "compra_externo",
                _ => "compra_inventario",
            };
            create!(MovimientoFinanciero {
                id_movimiento: cat.id_movimiento,
                id_usuario: actor_id,
                id_venta: None,
                id_compra: Some(compra.id_compra),
                id_caja: None,
                monto: total.clone(),
                descripcion: Some(format!("Compra #{} ({fuente})", compra.id_compra)),
                subtipo: Some(subtipo.to_string()),
                numero_comprobante: None,
                anulado: false,
            })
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

        Ok(Ok((compra, detalles)))
    })
    .await;

    let (compra, detalles) = match result? {
        Ok(res) => res,
        Err(msg) => return Err(ActionError::Business(msg)),
    };

    let product_ids: Vec<i64> = detalles.iter().map(|d| d.id_producto).collect();
    let _ = evaluar_stock_productos(&product_ids).await;

    Ok((compra, detalles))
}

pub async fn anular_compra(
    id_compra: i64,
    actor_id: i64,
    motivo_anulacion: Option<String>,
) -> Result<Compra, ActionError> {
    let Some(compra) = Compra::find(id_compra).await? else {
        return Err(ActionError::NotFound("Compra no encontrada.".into()));
    };

    if compra.estado == "anulada" {
        return Err(ActionError::Business("La compra ya se encuentra anulada.".into()));
    }

    let annul_result: laravel::Result<Result<Compra, String>> = db::transaction(async |tx| {
        let detalles = DetalleCompra::query()
            .filter(DetalleCompra::id_compra.eq(id_compra))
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
            motivo_anulacion: motivo_anulacion.clone(),
            actualizado_en: now,
        })
        .await?;

        let cid = c.id_compra;
        db::query!(
            tx,
            "UPDATE movimiento_financiero SET anulado = true WHERE id_compra = {cid}"
        )
        .update()
        .await?;

        create!(Auditoria {
            id_usuario: Some(actor_id),
            tabla_afectada: "compras",
            id_registro: c.id_compra,
            accion: "COMPRA_ANULADA",
            datos_antes: Some(json!({ "estado": "registrada" })),
            datos_despues: Some(json!({ "estado": "anulada", "motivo": motivo_anulacion.clone() })),
        })
        .await?;

        Ok(Ok(c))
    })
    .await;

    let updated = match annul_result? {
        Ok(c) => c,
        Err(msg) => return Err(ActionError::Business(msg)),
    };

    let dets = DetalleCompra::query()
        .filter(DetalleCompra::id_compra.eq(updated.id_compra))
        .get()
        .await?;
    let product_ids: Vec<i64> = dets.into_iter().map(|d| d.id_producto).collect();
    let _ = evaluar_stock_productos(&product_ids).await;

    Ok(updated)
}
