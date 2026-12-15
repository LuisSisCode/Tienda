use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde_json::{Value, json};

use crate::actions::ventas::{RegistrarVentaCommand, VentaItem, VentaPagoItem, registrar_venta, revertir_venta};
use crate::http::handlers::admin::resources::{venta_resource, ventas_resource_batch};
use crate::http::handlers::admin::responses::{json_created, json_error, json_ok_data, paginate_vec};
use crate::http::middleware::is_administrador;
use crate::models::{Caja, Usuario, Venta};

#[laravel::query]
pub struct VentaFilters {
    pub estado: Option<String>,
    pub id_caja: Option<i64>,
    pub buscar: Option<String>,
    pub page: Option<usize>,
    pub per_page: Option<usize>,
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

async fn ensure_can_view_venta(actor_id: i64, venta: &Venta) -> laravel::Result<bool> {
    if venta.id_usuario == actor_id {
        return Ok(true);
    }
    is_administrador(actor_id).await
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

    let filtered: Vec<Venta> = ventas
        .into_iter()
        .filter(|v| {
            if filter_today_only && v.fecha_hora.as_second() < today_start_sec {
                return false;
            }
            if let Some(ref q) = search_lower {
                let matches_boleta = v.numero_boleta.to_string().contains(q);
                let matches_cliente = v.razon_social.as_deref().is_some_and(|r| r.to_lowercase().contains(q));
                matches_boleta || matches_cliente
            } else {
                true
            }
        })
        .collect();

    let (page_items, meta) = paginate_vec(filtered, filters.page, filters.per_page);
    let data = ventas_resource_batch(&page_items).await?;

    Ok(Json(json!({
        "data": data,
        "meta": meta,
    })))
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

    Ok(json_ok_data(venta_resource(&venta).await?))
}

pub async fn store(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<StoreVentaInput>,
) -> laravel::Result<Response> {
    let cmd = RegistrarVentaCommand {
        actor_id: actor.id_usuario,
        id_metodo_pago: form.id_metodo_pago,
        pagos: form.pagos.map(|pagos| {
            pagos
                .into_iter()
                .map(|p| VentaPagoItem {
                    id_metodo_pago: p.id_metodo_pago,
                    monto: p.monto,
                })
                .collect()
        }),
        cliente_nombre: form.cliente_nombre.as_deref().map(str::trim).map(str::to_string),
        tipo_venta: form
            .tipo_venta
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("contado")
            .to_string(),
        descuento: form.descuento.unwrap_or_else(|| Decimal::from(0)),
        monto_recibido: form.monto_recibido,
        cambio: form.cambio,
        detalles: form
            .detalles
            .into_iter()
            .map(|d| VentaItem {
                id_producto: d.id_producto,
                cantidad: d.cantidad,
            })
            .collect(),
    };

    match registrar_venta(cmd).await {
        Ok(venta) => Ok(json_created(
            "Venta registrada con éxito.",
            venta_resource(&venta).await?,
        )),
        Err(err) => err.into_response(),
    }
}

pub async fn revert(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
    Valid(form): Valid<RevertVentaInput>,
) -> laravel::Result<Response> {
    let motivo = form
        .motivo
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    match revertir_venta(id, actor.id_usuario, motivo).await {
        Ok(venta) => Ok(Response::new(Json(json!({
            "success": true,
            "message": "Venta revertida/anulada con éxito.",
            "data": venta_resource(&venta).await?,
        })))),
        Err(err) => err.into_response(),
    }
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
