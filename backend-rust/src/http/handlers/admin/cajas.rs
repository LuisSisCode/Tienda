use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde_json::json;

use crate::models::{Auditoria, Caja, Usuario, Venta};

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

fn json_error(status: StatusCode, message: &str) -> Response {
    Response::new((
        status,
        Json(json!({
            "success": false,
            "message": message,
        })),
    ))
}

pub async fn index() -> laravel::Result<Json<serde_json::Value>> {
    let cajas = Caja::query().order_by(Caja::id_caja.desc()).get().await?;
    Ok(Json(json!({ "data": cajas })))
}

pub async fn activa() -> laravel::Result<Json<serde_json::Value>> {
    let caja = Caja::first_where(Caja::estado.eq("abierta")).await?;
    Ok(Json(json!({
        "success": true,
        "data": caja,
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

    let monto_esperado = caja.monto_apertura.clone() + total_ventas.clone();

    Ok(Response::new(Json(json!({
        "success": true,
        "data": {
            "caja": caja,
            "cantidad_ventas": ventas.len(),
            "total_ventas": total_ventas,
            "monto_esperado": monto_esperado,
        },
    }))))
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
    let esperado = caja.monto_apertura.clone() + total_ventas;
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
