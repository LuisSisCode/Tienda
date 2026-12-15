use laravel::http::{Next, StatusCode, middleware};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::http::handlers::admin::reportes;

#[middleware]
pub async fn verify_internal_service_key(request: Request, next: Next) -> Response {
    let expected = std::env::var("INTERNAL_SERVICE_KEY")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let Some(expected_key) = expected else {
        return Response::new((
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({
                "success": false,
                "message": "INTERNAL_SERVICE_KEY no configurada.",
            })),
        ));
    };

    let provided = request
        .header("x-internal-api-key")
        .map(str::to_string)
        .or_else(|| request.bearer_token().map(str::to_string));

    if provided.as_deref() != Some(expected_key.as_str()) {
        return Response::new((
            StatusCode::UNAUTHORIZED,
            Json(json!({
                "success": false,
                "message": "Clave de servicio interno inválida.",
            })),
        ));
    }

    next.run(request).await
}

pub async fn ventas() -> laravel::Result<Json<Value>> {
    Ok(Json(
        reportes::compute_reporte_ventas_json(&reportes::ReporteFilters::default()).await?,
    ))
}

pub async fn alquileres() -> Json<Value> {
    Json(json!({
        "success": true,
        "data": [],
        "message": "Módulo de alquileres deshabilitado.",
    }))
}

pub async fn productos() -> laravel::Result<Json<Value>> {
    reportes::reporte_productos().await
}

pub async fn financiero() -> laravel::Result<Json<Value>> {
    Ok(Json(
        reportes::compute_reporte_financiero_json(&reportes::ReporteFilters::default()).await?,
    ))
}

pub async fn general() -> laravel::Result<Json<Value>> {
    reportes::resumen_general().await
}
