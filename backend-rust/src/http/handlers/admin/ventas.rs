use std::collections::HashSet;

use laravel::auth::Authenticated;
use laravel::db;
use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde_json::{Value, json};

use crate::models::{
    Auditoria, Caja, CategoriaFinanciero, DetalleDevolucion, DetalleVenta, MetodoPago, MovimientoFinanciero, Producto,
    Rol, Usuario, UsuarioRol, Venta, VentaPago,
};

#[laravel::query]
pub struct VentaFilters {
    pub estado: Option<String>,
    pub id_caja: Option<i64>,
    pub buscar: Option<String>,
}

#[laravel::input]
pub struct DetalleVentaItemInput {
    #[validate(min_value(1))]
    pub id_producto: i64,
    #[validate(min_value(1))]
    pub cantidad: i32,
}

#[laravel::input]
pub struct PagoVentaInput {
    #[validate(min_value(1))]
    pub id_metodo_pago: i64,
    pub monto: Decimal,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreVentaInput {
    pub id_metodo_pago: Option<i64>,
    pub pagos: Option<Vec<PagoVentaInput>>,
    #[serde(alias = "razon_social")]
    #[validate(max_length(255))]
    pub cliente_nombre: Option<String>,
    pub tipo_venta: Option<String>,
    pub descuento: Option<Decimal>,
    pub monto_recibido: Option<Decimal>,
    pub cambio: Option<Decimal>,
    #[serde(alias = "items")]
    pub detalles: Vec<DetalleVentaItemInput>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct RevertVentaInput {
    #[serde(alias = "motivo_anulacion")]
    #[validate(max_length(255))]
    pub motivo: Option<String>,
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

async fn is_administrador(id_usuario: i64) -> laravel::Result<bool> {
    let Some(admin_rol) = Rol::first_where(Rol::nombre.eq("Administrador")).await? else {
        return Ok(false);
    };

    Ok(UsuarioRol::query()
        .filter(UsuarioRol::id_usuario.eq(id_usuario) & UsuarioRol::id_rol.eq(admin_rol.id_rol))
        .first()
        .await?
        .is_some())
}

async fn ensure_can_view_venta(actor_id: i64, venta: &Venta) -> laravel::Result<bool> {
    if venta.id_usuario == actor_id {
        return Ok(true);
    }
    is_administrador(actor_id).await
}

async fn venta_resource(venta: &Venta) -> laravel::Result<Value> {
    let usuario = Usuario::find(venta.id_usuario).await?;
    let metodo = MetodoPago::find(venta.id_metodo_pago).await?;
    let caja = Caja::find(venta.id_caja).await?;
    let detalles = DetalleVenta::query()
        .filter(DetalleVenta::id_venta.eq(venta.id_venta))
        .order_by(DetalleVenta::id_detalle_v.asc())
        .get()
        .await?;

    let venta_pagos = VentaPago::query()
        .filter(VentaPago::id_venta.eq(venta.id_venta))
        .order_by(VentaPago::id_pago.asc())
        .get()
        .await?;
    let mut pagos_json = Vec::with_capacity(venta_pagos.len());
    let mut metodo_nombres = Vec::with_capacity(venta_pagos.len());
    for vp in &venta_pagos {
        let mp = MetodoPago::find(vp.id_metodo_pago).await?;
        let nombre = mp.map(|m| m.nombre).unwrap_or_else(|| "Método".to_string());
        metodo_nombres.push(nombre.clone());
        pagos_json.push(json!({
            "id_metodo_pago": vp.id_metodo_pago,
            "metodo": nombre,
            "monto": vp.monto,
        }));
    }

    let mut total_devuelto = Decimal::from(0);
    let mut detalles_json = Vec::with_capacity(detalles.len());
    for det in detalles {
        let prod = Producto::find(det.id_producto).await?;
        let devs = DetalleDevolucion::query()
            .filter(DetalleDevolucion::id_detalle_v.eq(det.id_detalle_v))
            .get()
            .await?;
        let cant_devuelta: i32 = devs.iter().map(|d| d.cantidad).sum();
        let mut monto_dev = Decimal::from(0);
        for d in devs {
            monto_dev += d.monto_devuelto;
        }
        total_devuelto += monto_dev.clone();

        detalles_json.push(json!({
            "id": det.id_detalle_v,
            "id_producto": det.id_producto,
            "cantidad": det.cantidad,
            "cantidad_devuelta": cant_devuelta,
            "monto_devuelto": monto_dev,
            "precio_unitario": det.precio_unitario,
            "subtotal": det.subtotal,
            "anulado": det.anulado,
            "fecha_anulacion": det.fecha_anulacion.map(|t| t.to_string()),
            "motivo_anulacion": det.motivo_anulacion,
            "producto": prod.map(|p| json!({
                "id": p.id_producto,
                "nombre": p.nombre_p,
                "codigo_barra": p.codigo_barra,
                "unidad_medida": p.unidad_medida,
            })),
        }));
    }

    let mut total_neto = venta.total.clone() - total_devuelto.clone();
    if total_neto < Decimal::from(0) {
        total_neto = Decimal::from(0);
    }

    let metodo_pago_json = metodo.map(|m| {
        let nombre = if metodo_nombres.len() > 1 {
            format!("Mixto ({})", metodo_nombres.join(" + "))
        } else {
            m.nombre
        };
        json!({
            "id": m.id_metodo_p,
            "nombre": nombre,
        })
    });

    Ok(json!({
        "id": venta.id_venta,
        "id_venta": venta.id_venta,
        "numero_boleta": venta.numero_boleta,
        "cliente_nombre": venta.razon_social,
        "cliente": venta.razon_social,
        "razon_social": venta.razon_social,
        "tipo_venta": venta.tipo_venta,
        "fecha_hora": venta.fecha_hora.to_string(),
        "subtotal": venta.subtotal,
        "descuento": venta.descuento,
        "total": venta.total,
        "total_devuelto": total_devuelto,
        "total_neto": total_neto,
        "monto_recibido": venta.monto_recibido,
        "cambio": venta.cambio,
        "estado": venta.estado,
        "creado_en": venta.creado_en.to_string(),
        "usuario": usuario.map(|u| json!({
            "id": u.id_usuario,
            "nombre": format!("{} {}", u.nombre, u.apellidos),
        })),
        "metodo_pago": metodo_pago_json,
        "pagos": pagos_json,
        "caja": caja.map(|c| json!({
            "id": c.id_caja,
            "estado": c.estado,
        })),
        "detalles": detalles_json,
    }))
}

pub async fn index(
    Authenticated(actor): Authenticated<Usuario>,
    Query(filters): Query<VentaFilters>,
) -> laravel::Result<Json<Value>> {
    let mut query = Venta::query().order_by(Venta::id_venta.desc());

    if let Some(ref estado) = filters.estado
        && !estado.trim().is_empty()
    {
        query = query.filter(Venta::estado.eq(estado.trim()));
    }

    let mut filter_today_only = false;
    if !is_administrador(actor.id_usuario).await? {
        query = query.filter(Venta::id_usuario.eq(actor.id_usuario));
        if filters.buscar.as_deref().is_none_or(|b| b.trim().is_empty()) {
            if let Some(caja_abierta) = Caja::first_where(Caja::estado.eq("abierta")).await? {
                query = query.filter(Venta::id_caja.eq(caja_abierta.id_caja));
            } else {
                filter_today_only = true;
            }
        }
    } else if let Some(id_caja) = filters.id_caja {
        query = query.filter(Venta::id_caja.eq(id_caja));
    }

    let ventas = query.get().await?;
    let search_lower = filters
        .buscar
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_lowercase);
    let today_start_sec = {
        let now: Timestamp = laravel::now().into();
        let secs = now.as_second();
        secs - (secs.rem_euclid(86_400))
    };

    let mut data = Vec::new();
    for v in ventas {
        if filter_today_only && v.fecha_hora.as_second() < today_start_sec {
            continue;
        }
        if let Some(ref q) = search_lower {
            let matches_boleta = v.numero_boleta.to_string().contains(q);
            let matches_cliente = v.razon_social.as_deref().is_some_and(|r| r.to_lowercase().contains(q));
            if !matches_boleta && !matches_cliente {
                continue;
            }
        }
        data.push(venta_resource(&v).await?);
    }

    Ok(Json(json!({ "data": data })))
}

pub async fn show(Authenticated(actor): Authenticated<Usuario>, Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(venta) = Venta::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Venta no encontrada."));
    };
    if !ensure_can_view_venta(actor.id_usuario, &venta).await? {
        return Ok(json_error(
            StatusCode::FORBIDDEN,
            "No tienes permiso para ver esta venta.",
        ));
    }

    Ok(Response::new(Json(json!({
        "success": true,
        "data": venta_resource(&venta).await?,
    }))))
}

pub async fn store(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<StoreVentaInput>,
) -> laravel::Result<Response> {
    if form.detalles.is_empty() {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "La venta debe incluir al menos un producto.",
        ));
    }

    let mut seen_products = HashSet::with_capacity(form.detalles.len());
    for item in &form.detalles {
        if !seen_products.insert(item.id_producto) {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "No repitas el mismo producto en los detalles; ajusta la cantidad en una sola línea.",
            ));
        }
    }

    let Some(caja) = Caja::first_where(Caja::estado.eq("abierta")).await? else {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Debe abrir una caja antes de registrar ventas.",
        ));
    };

    let primary_metodo_id = if let Some(id) = form.id_metodo_pago {
        id
    } else if let Some(ref pagos) = form.pagos
        && let Some(first) = pagos.first()
    {
        first.id_metodo_pago
    } else {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Debe especificar un método de pago.",
        ));
    };

    let Some(metodo) = MetodoPago::find(primary_metodo_id).await? else {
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

    let descuento = form.descuento.clone().unwrap_or_else(|| Decimal::from(0));
    if descuento < Decimal::from(0) {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El descuento no puede ser negativo.",
        ));
    }

    let mut subtotal_total = Decimal::from(0);
    let mut prepared = Vec::with_capacity(form.detalles.len());
    for item in &form.detalles {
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

        let precio_unit = producto.precio_venta_base.clone();
        if precio_unit <= Decimal::from(0) {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "El precio unitario debe ser mayor a cero.",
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

    if descuento > subtotal_total {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El descuento no puede superar el subtotal.",
        ));
    }

    let total = subtotal_total.clone() - descuento.clone();
    if let Some(ref pagos) = form.pagos {
        let mut suma_pagos = Decimal::from(0);
        for p in pagos {
            if p.monto <= Decimal::from(0) {
                return Ok(json_error(
                    StatusCode::UNPROCESSABLE_ENTITY,
                    "Cada pago debe tener un monto mayor a cero.",
                ));
            }
            let Some(m) = MetodoPago::find(p.id_metodo_pago).await? else {
                return Ok(json_error(
                    StatusCode::UNPROCESSABLE_ENTITY,
                    "Uno de los métodos de pago no existe.",
                ));
            };
            if !m.activo {
                return Ok(json_error(
                    StatusCode::UNPROCESSABLE_ENTITY,
                    &format!("El método de pago '{}' está inactivo.", m.nombre),
                ));
            }
            suma_pagos += p.monto.clone();
        }
        if suma_pagos < total {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "La suma de los pagos es menor al total de la venta.",
            ));
        }
    }

    let cambio = match (&form.monto_recibido, &form.cambio) {
        (Some(_), Some(c)) => Some(c.clone()),
        (Some(rec), None) => {
            if *rec < total {
                return Ok(json_error(
                    StatusCode::UNPROCESSABLE_ENTITY,
                    "El monto recibido no puede ser menor al total.",
                ));
            }
            Some(rec.clone() - total.clone())
        }
        (None, c) => c.clone(),
    };

    let tipo_venta = form
        .tipo_venta
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("contado")
        .to_string();

    let cliente_nombre = form.cliente_nombre.as_deref().map(str::trim).map(str::to_string);
    let monto_recibido = form.monto_recibido.clone();
    let pagos_input = form.pagos;
    let actor_id = actor.id_usuario;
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
            razon_social: cliente_nombre.clone(),
            id_metodo_pago: metodo_id,
            tipo_venta: tipo_venta.as_str(),
            subtotal: subtotal_total.clone(),
            descuento: descuento.clone(),
            total: total.clone(),
            monto_recibido: monto_recibido.clone(),
            cambio: cambio.clone(),
            estado: "completada",
        })
        .await?;

        if let Some(ref pagos) = pagos_input {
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
        Err(msg) => return Ok(json_error(StatusCode::UNPROCESSABLE_ENTITY, &msg)),
    };

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Venta registrada con éxito.",
            "data": venta_resource(&venta).await?,
        })),
    )))
}

pub async fn revert(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
    Valid(form): Valid<RevertVentaInput>,
) -> laravel::Result<Response> {
    let Some(venta) = Venta::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Venta no encontrada."));
    };

    if venta.estado == "anulada" {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "La venta ya se encuentra anulada.",
        ));
    }

    let actor_id = actor.id_usuario;
    let motivo = form
        .motivo
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    let updated_venta = db::transaction(async |tx| {
        let detalles = DetalleVenta::query()
            .filter(DetalleVenta::id_venta.eq(id) & DetalleVenta::anulado.eq(false))
            .get()
            .await?;

        let now: Timestamp = laravel::now().into();
        for mut det in detalles {
            let qty = det.cantidad;
            let pid = det.id_producto;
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

        Ok(v)
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Venta revertida/anulada con éxito.",
        "data": venta_resource(&updated_venta).await?,
    }))))
}

pub async fn destroy(
    actor: Authenticated<Usuario>,
    id: Params<i64>,
    form: Valid<RevertVentaInput>,
) -> laravel::Result<Response> {
    revert(actor, id, form).await
}

pub async fn imprimir_boleta(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
) -> laravel::Result<Response> {
    let Some(venta) = Venta::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Venta no encontrada."));
    };
    if !ensure_can_view_venta(actor.id_usuario, &venta).await? {
        return Ok(json_error(
            StatusCode::FORBIDDEN,
            "No tienes permiso para ver esta boleta.",
        ));
    }

    let codigo_boleta = format!("V-{:06}", venta.numero_boleta);
    let transaccion = venta_resource(&venta).await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "tipo": "venta",
        "codigo_boleta": codigo_boleta,
        "transaccion": transaccion,
        "pago": venta.monto_recibido,
        "cambio": venta.cambio,
    }))))
}
