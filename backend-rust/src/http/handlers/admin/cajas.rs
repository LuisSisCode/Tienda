use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde_json::json;

use crate::http::handlers::admin::responses::json_error;
use crate::models::{Auditoria, Caja, MetodoPago, MovimientoCaja, Usuario, Venta, VentaPago};
use crate::services::pdf::render_lines_pdf;

#[laravel::input]
#[validate(authenticated)]
pub struct AbrirCajaInput {
    pub monto_apertura: Decimal,
    #[validate(max_length(200))]
    pub observaciones: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct CerrarCajaInput {
    pub monto_cierre: Option<Decimal>,
    #[validate(max_length(200))]
    pub observaciones: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct MovimientoCajaInput {
    #[validate(required)]
    pub tipo: String,
    pub monto: Decimal,
    #[validate(required, max_length(200))]
    pub descripcion: String,
}

async fn calc_movimientos_caja(id_caja: i64) -> laravel::Result<(Vec<MovimientoCaja>, Decimal, Decimal)> {
    let movs = MovimientoCaja::query()
        .filter(MovimientoCaja::id_caja.eq(id_caja))
        .order_by(MovimientoCaja::id_movimiento_caja.desc())
        .get()
        .await?;

    let mut ingresos = Decimal::from(0);
    let mut egresos = Decimal::from(0);
    for m in &movs {
        if m.tipo == "ingreso" {
            ingresos += m.monto.clone();
        } else {
            egresos += m.monto.clone();
        }
    }

    Ok((movs, ingresos, egresos))
}

pub async fn index() -> laravel::Result<Json<serde_json::Value>> {
    let cajas = Caja::query().order_by(Caja::id_caja.desc()).get().await?;
    Ok(Json(json!({ "data": cajas })))
}

async fn build_caja_activa_payload(caja: &Caja) -> laravel::Result<serde_json::Value> {
    let ventas = Venta::query()
        .filter(Venta::id_caja.eq(caja.id_caja) & Venta::estado.eq("completada"))
        .get()
        .await?;
    let metodos = MetodoPago::all().await?;

    let mut total_ventas = Decimal::from(0);
    let mut ventas_efectivo = Decimal::from(0);
    let mut ventas_transferencia = Decimal::from(0);
    let mut ventas_tarjeta = Decimal::from(0);
    let mut ventas_otros = Decimal::from(0);
    let mut cant_efectivo = 0usize;
    let mut cant_digital = 0usize;

    let venta_ids: Vec<i64> = ventas.iter().map(|v| v.id_venta).collect();
    let pagos = if venta_ids.is_empty() {
        Vec::new()
    } else {
        VentaPago::query()
            .filter(VentaPago::id_venta.is_in(venta_ids))
            .get()
            .await?
    };

    for v in &ventas {
        total_ventas += v.total.clone();
        let vp_list: Vec<&VentaPago> = pagos.iter().filter(|p| p.id_venta == v.id_venta).collect();
        if vp_list.is_empty() {
            let m_name = metodos
                .iter()
                .find(|m| m.id_metodo_p == v.id_metodo_pago)
                .map(|m| m.nombre.to_lowercase())
                .unwrap_or_default();
            if m_name.contains("efectivo") {
                ventas_efectivo += v.total.clone();
                cant_efectivo += 1;
            } else {
                cant_digital += 1;
                if m_name.contains("tarjeta") {
                    ventas_tarjeta += v.total.clone();
                } else if m_name.contains("qr") || m_name.contains("transfer") {
                    ventas_transferencia += v.total.clone();
                } else {
                    ventas_otros += v.total.clone();
                }
            }
        } else {
            let mut has_cash = false;
            let mut has_dig = false;
            for vp in vp_list {
                let m_name = metodos
                    .iter()
                    .find(|m| m.id_metodo_p == vp.id_metodo_pago)
                    .map(|m| m.nombre.to_lowercase())
                    .unwrap_or_default();
                if m_name.contains("efectivo") {
                    ventas_efectivo += vp.monto.clone();
                    has_cash = true;
                } else {
                    has_dig = true;
                    if m_name.contains("tarjeta") {
                        ventas_tarjeta += vp.monto.clone();
                    } else if m_name.contains("qr") || m_name.contains("transfer") {
                        ventas_transferencia += vp.monto.clone();
                    } else {
                        ventas_otros += vp.monto.clone();
                    }
                }
            }
            if has_cash {
                cant_efectivo += 1;
            }
            if has_dig {
                cant_digital += 1;
            }
        }
    }

    let (movimientos, ingresos_caja, egresos_caja) = calc_movimientos_caja(caja.id_caja).await?;
    let entradas_list: Vec<serde_json::Value> = movimientos
        .iter()
        .filter(|m| m.tipo == "ingreso")
        .map(|m| {
            json!({
                "id": m.id_movimiento_caja,
                "monto": m.monto,
                "descripcion": m.descripcion,
                "fecha": m.fecha.to_string(),
            })
        })
        .collect();
    let salidas_list: Vec<serde_json::Value> = movimientos
        .iter()
        .filter(|m| m.tipo == "egreso")
        .map(|m| {
            json!({
                "id": m.id_movimiento_caja,
                "monto": m.monto,
                "descripcion": m.descripcion,
                "fecha": m.fecha.to_string(),
            })
        })
        .collect();

    let monto_esperado_efectivo =
        caja.monto_apertura.clone() + ventas_efectivo.clone() + ingresos_caja.clone() - egresos_caja.clone();
    let total_general_turno =
        caja.monto_apertura.clone() + total_ventas.clone() + ingresos_caja.clone() - egresos_caja.clone();

    let usuario_ap = Usuario::find(caja.id_usuario_apertura).await?;
    let usuario_ci = match caja.id_usuario_cierre {
        Some(id) => Usuario::find(id).await?,
        None => None,
    };

    Ok(json!({
        "activa": caja.estado == "abierta",
        "caja": {
            "id_caja": caja.id_caja,
            "monto_apertura": caja.monto_apertura,
            "monto_cierre": caja.monto_cierre,
            "fecha_apertura": caja.fecha_apertura.to_string(),
            "fecha_cierre": caja.fecha_cierre.map(|t| t.to_string()),
            "estado": caja.estado,
            "observaciones": caja.observaciones,
            "usuario_apertura": usuario_ap.map(|u| json!({
                "id": u.id_usuario,
                "nombre": format!("{} {}", u.nombre, u.apellidos),
            })),
            "usuario_cierre": usuario_ci.map(|u| json!({
                "id": u.id_usuario,
                "nombre": format!("{} {}", u.nombre, u.apellidos),
            })),
        },
        "resumen": {
            "monto_apertura": caja.monto_apertura,
            "ventas_total": total_ventas,
            "ventas_efectivo": ventas_efectivo,
            "ventas_transferencia": ventas_transferencia,
            "ventas_tarjeta": ventas_tarjeta,
            "ventas_otros": ventas_otros,
            "cantidad_ventas": ventas.len(),
            "cantidad_ventas_efectivo": cant_efectivo,
            "cantidad_ventas_digital": cant_digital,
            "entradas_manuales": ingresos_caja,
            "salidas_manuales": egresos_caja,
            "entradas_efectivo": ingresos_caja,
            "salidas_efectivo": egresos_caja,
            "monto_esperado_efectivo": monto_esperado_efectivo,
            "total_general_turno": total_general_turno,
        },
        "movimientos": {
            "entradas": entradas_list,
            "salidas": salidas_list,
        },
    }))
}

pub async fn activa() -> laravel::Result<Json<serde_json::Value>> {
    let Some(caja) = Caja::first_where(Caja::estado.eq("abierta")).await? else {
        return Ok(Json(json!({
            "success": true,
            "data": {
                "activa": false,
                "caja": null,
            },
            "message": "No hay ninguna caja abierta en este momento.",
        })));
    };

    Ok(Json(json!({
        "success": true,
        "data": build_caja_activa_payload(&caja).await?,
    })))
}

pub async fn resumen(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(caja) = Caja::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Caja no encontrada."));
    };

    let ventas = Venta::query()
        .filter(Venta::id_caja.eq(id) & Venta::estado.eq("completada"))
        .get()
        .await?;

    let mut total_ventas = Decimal::from(0);
    for v in &ventas {
        total_ventas += v.total.clone();
    }

    let (movimientos, ingresos_caja, egresos_caja) = calc_movimientos_caja(id).await?;
    let monto_esperado =
        caja.monto_apertura.clone() + total_ventas.clone() + ingresos_caja.clone() - egresos_caja.clone();

    Ok(Response::new(Json(json!({
        "success": true,
        "data": {
            "caja": caja,
            "cantidad_ventas": ventas.len(),
            "total_ventas": total_ventas,
            "ingresos_caja": ingresos_caja,
            "egresos_caja": egresos_caja,
            "monto_esperado": monto_esperado,
            "movimientos": movimientos,
        },
    }))))
}

pub async fn descargar_pdf(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(caja) = Caja::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Caja no encontrada."));
    };

    let ventas = Venta::query()
        .filter(Venta::id_caja.eq(id) & Venta::estado.eq("completada"))
        .get()
        .await?;
    let mut total_ventas = Decimal::from(0);
    for v in &ventas {
        total_ventas += v.total.clone();
    }
    let (movimientos, ingresos_caja, egresos_caja) = calc_movimientos_caja(id).await?;
    let monto_esperado =
        caja.monto_apertura.clone() + total_ventas.clone() + ingresos_caja.clone() - egresos_caja.clone();

    let mut lines = vec![
        format!("Caja #{id} - Estado: {}", caja.estado),
        format!("Fecha apertura: {}", caja.fecha_apertura),
        format!(
            "Fecha cierre: {}",
            caja.fecha_cierre
                .map(|t| t.to_string())
                .unwrap_or_else(|| "Abierta".to_string())
        ),
        format!("Monto apertura: Bs {}", caja.monto_apertura),
        format!(
            "Monto cierre: Bs {}",
            caja.monto_cierre
                .as_ref()
                .map(ToString::to_string)
                .unwrap_or_else(|| "-".to_string())
        ),
        format!("Cantidad de ventas: {}", ventas.len()),
        format!("Total ventas: Bs {total_ventas}"),
        format!("Ingresos adicionales: Bs {ingresos_caja}"),
        format!("Egresos de caja: Bs {egresos_caja}"),
        format!("Monto esperado en caja: Bs {monto_esperado}"),
        String::new(),
        "Movimientos de caja:".to_string(),
    ];
    for m in &movimientos {
        lines.push(format!("  [{}] Bs {} - {}", m.tipo, m.monto, m.descripcion));
    }

    let pdf_bytes = render_lines_pdf(&format!("Resumen de Cierre de Caja #{id}"), &lines);
    let disposition = format!("attachment; filename=\"cierre-caja-{id}.pdf\"");

    Ok(Response::new((
        StatusCode::OK,
        [
            ("content-type", "application/pdf"),
            ("content-disposition", disposition.as_str()),
        ],
        pdf_bytes,
    )))
}

pub async fn registrar_movimiento(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<MovimientoCajaInput>,
) -> laravel::Result<Response> {
    let tipo = form.tipo.trim().to_lowercase();
    if !matches!(tipo.as_str(), "ingreso" | "egreso") {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El tipo de movimiento debe ser 'ingreso' o 'egreso'.",
        ));
    }
    if form.monto <= Decimal::from(0) {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El monto debe ser mayor a cero.",
        ));
    }

    let Some(caja) = Caja::first_where(Caja::estado.eq("abierta")).await? else {
        return Ok(json_error(
            StatusCode::CONFLICT,
            "No hay ninguna caja abierta en este momento.",
        ));
    };

    let mov = create!(MovimientoCaja {
        id_caja: caja.id_caja,
        id_usuario: actor.id_usuario,
        tipo: tipo.as_str(),
        monto: form.monto,
        descripcion: form.descripcion.trim(),
    })
    .await?;

    let _ = create!(Auditoria {
        id_usuario: Some(actor.id_usuario),
        tabla_afectada: "movimientos_caja",
        id_registro: mov.id_movimiento_caja,
        accion: "MOVIMIENTO_CAJA_REGISTRADO",
        datos_antes: None,
        datos_despues: Some(json!({ "id_caja": mov.id_caja, "tipo": mov.tipo, "monto": mov.monto })),
    })
    .await;

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Movimiento de caja registrado correctamente.",
            "data": mov,
        })),
    )))
}

pub async fn abrir(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<AbrirCajaInput>,
) -> laravel::Result<Response> {
    if form.monto_apertura < Decimal::from(0) {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El monto de apertura no puede ser negativo.",
        ));
    }

    if Caja::first_where(Caja::estado.eq("abierta")).await?.is_some() {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Ya existe una caja abierta. Ciérrala antes de abrir otra.",
        ));
    }

    let caja = match create!(Caja {
        id_usuario_apertura: actor.id_usuario,
        monto_apertura: form.monto_apertura,
        estado: "abierta",
        observaciones: form.observaciones.as_deref().map(str::trim).map(str::to_string),
    })
    .await
    {
        Ok(c) => c,
        Err(_) => {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Ya existe una caja abierta. Ciérrala antes de abrir otra.",
            ));
        }
    };

    let _ = create!(Auditoria {
        id_usuario: Some(actor.id_usuario),
        tabla_afectada: "cajas",
        id_registro: caja.id_caja,
        accion: "CAJA_ABIERTA",
        datos_antes: None,
        datos_despues: Some(json!({ "monto_apertura": caja.monto_apertura })),
    })
    .await;

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Caja abierta con éxito.",
            "data": caja,
        })),
    )))
}

pub async fn cerrar(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<CerrarCajaInput>,
) -> laravel::Result<Response> {
    let Some(mut caja) = Caja::first_where(Caja::estado.eq("abierta")).await? else {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "No hay ninguna caja abierta para cerrar.",
        ));
    };

    let ventas = Venta::query()
        .filter(Venta::id_caja.eq(caja.id_caja) & Venta::estado.eq("completada"))
        .get()
        .await?;

    let mut total_ventas = Decimal::from(0);
    for v in &ventas {
        total_ventas += v.total.clone();
    }
    let (_, ingresos_caja, egresos_caja) = calc_movimientos_caja(caja.id_caja).await?;
    let esperado = caja.monto_apertura.clone() + total_ventas + ingresos_caja - egresos_caja;
    let monto_cierre = form.monto_cierre.unwrap_or(esperado);
    if monto_cierre < Decimal::from(0) {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El monto de cierre no puede ser negativo.",
        ));
    }

    let now: Timestamp = laravel::now().into();
    let observaciones = form.observaciones.or_else(|| caja.observaciones.clone());
    update!(caja {
        id_usuario_cierre: Some(actor.id_usuario),
        monto_cierre: Some(monto_cierre),
        fecha_cierre: Some(now),
        estado: "cerrada",
        observaciones: observaciones,
    })
    .await?;

    let _ = create!(Auditoria {
        id_usuario: Some(actor.id_usuario),
        tabla_afectada: "cajas",
        id_registro: caja.id_caja,
        accion: "CAJA_CERRADA",
        datos_antes: Some(json!({ "estado": "abierta" })),
        datos_despues: Some(json!({ "estado": "cerrada", "monto_cierre": caja.monto_cierre })),
    })
    .await;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Caja cerrada con éxito.",
        "data": caja,
    }))))
}
