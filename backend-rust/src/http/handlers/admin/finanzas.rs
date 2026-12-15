use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use serde_json::json;

use crate::models::{Auditoria, CategoriaFinanciero, MovimientoFinanciero, Usuario};

#[laravel::query]
pub struct MovimientoFilters {
    pub id_movimiento: Option<i64>,
    pub tipo: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreCategoriaFinInput {
    #[validate(required, max_length(120), unique(CategoriaFinanciero::nombre))]
    pub nombre: String,
    #[validate(required)]
    pub tipo: String,
    #[validate(max_length(60))]
    pub clasificacion: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateCategoriaFinInput {
    #[validate(max_length(120))]
    pub nombre: Option<String>,
    pub tipo: Option<String>,
    #[validate(max_length(60))]
    pub clasificacion: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreMovimientoInput {
    #[validate(min_value(1))]
    pub id_movimiento: i64,
    pub monto: Decimal,
    #[validate(max_length(200))]
    pub descripcion: Option<String>,
    #[validate(max_length(50))]
    pub numero_comprobante: Option<String>,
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

pub async fn categorias_index() -> laravel::Result<Json<serde_json::Value>> {
    let items = CategoriaFinanciero::query()
        .order_by(CategoriaFinanciero::id_movimiento.asc())
        .get()
        .await?;
    Ok(Json(json!({ "data": items })))
}

pub async fn categorias_show(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(cat) = CategoriaFinanciero::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Categoría financiera no encontrada."));
    };
    Ok(Response::new(Json(json!({ "success": true, "data": cat }))))
}

pub async fn categorias_store(Valid(form): Valid<StoreCategoriaFinInput>) -> laravel::Result<Response> {
    let tipo = form.tipo.trim().to_lowercase();
    if !matches!(tipo.as_str(), "ingreso" | "egreso") {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El tipo debe ser 'ingreso' o 'egreso'.",
        ));
    }

    let cat = create!(CategoriaFinanciero {
        nombre: form.nombre.trim(),
        tipo: tipo,
        clasificacion: form.clasificacion.as_deref().map(str::trim).map(str::to_string),
    })
    .await?;

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Categoría financiera creada con éxito.",
            "data": cat,
        })),
    )))
}

pub async fn categorias_update(
    Params(id): Params<i64>,
    Valid(form): Valid<UpdateCategoriaFinInput>,
) -> laravel::Result<Response> {
    let Some(mut cat) = CategoriaFinanciero::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Categoría financiera no encontrada."));
    };

    let tipo = form
        .tipo
        .as_deref()
        .map(str::trim)
        .map(str::to_lowercase)
        .unwrap_or_else(|| cat.tipo.clone());

    if !matches!(tipo.as_str(), "ingreso" | "egreso") {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El tipo debe ser 'ingreso' o 'egreso'.",
        ));
    }

    let nombre = form.nombre.unwrap_or_else(|| cat.nombre.clone());
    let nombre_trimmed = nombre.trim().to_string();
    let dup = CategoriaFinanciero::query()
        .filter(CategoriaFinanciero::nombre.eq(&nombre_trimmed) & CategoriaFinanciero::id_movimiento.ne(id))
        .first()
        .await?
        .is_some();
    if dup {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Ya existe otra categoría financiera con ese nombre.",
        ));
    }

    let clasificacion = form.clasificacion.or_else(|| cat.clasificacion.clone());

    update!(cat {
        nombre: nombre_trimmed,
        tipo: tipo,
        clasificacion: clasificacion,
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Categoría financiera actualizada con éxito.",
        "data": cat,
    }))))
}

pub async fn categorias_destroy(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(cat) = CategoriaFinanciero::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Categoría financiera no encontrada."));
    };

    if MovimientoFinanciero::query()
        .filter(MovimientoFinanciero::id_movimiento.eq(id))
        .first()
        .await?
        .is_some()
    {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "No se puede eliminar una categoría con movimientos asociados.",
        ));
    }

    cat.delete().await?;
    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Categoría financiera eliminada con éxito.",
    }))))
}

pub async fn movimientos_index(Query(filters): Query<MovimientoFilters>) -> laravel::Result<Json<serde_json::Value>> {
    let mut query = MovimientoFinanciero::query().order_by(MovimientoFinanciero::id_financiero.desc());
    if let Some(id_mov) = filters.id_movimiento {
        query = query.filter(MovimientoFinanciero::id_movimiento.eq(id_mov));
    }

    let movimientos = query.get().await?;
    let categorias = CategoriaFinanciero::all().await?;

    let tipo_filter = filters
        .tipo
        .as_deref()
        .map(str::trim)
        .map(str::to_lowercase)
        .filter(|s| !s.is_empty());

    let data: Vec<serde_json::Value> = movimientos
        .into_iter()
        .filter_map(|m| {
            let cat = categorias.iter().find(|c| c.id_movimiento == m.id_movimiento);
            if let Some(ref tf) = tipo_filter
                && cat.is_none_or(|c| c.tipo != *tf)
            {
                return None;
            }
            Some(json!({
                "id_financiero": m.id_financiero,
                "id_movimiento": m.id_movimiento,
                "categoria": cat.map(|c| json!({ "nombre": c.nombre, "tipo": c.tipo, "clasificacion": c.clasificacion })),
                "id_usuario": m.id_usuario,
                "id_venta": m.id_venta,
                "monto": m.monto,
                "descripcion": m.descripcion,
                "numero_comprobante": m.numero_comprobante,
                "fecha": m.fecha.to_string(),
            }))
        })
        .collect();

    Ok(Json(json!({ "data": data })))
}

pub async fn movimientos_store(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<StoreMovimientoInput>,
) -> laravel::Result<Response> {
    if form.monto <= Decimal::from(0) {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El monto debe ser mayor a cero.",
        ));
    }

    if CategoriaFinanciero::find(form.id_movimiento).await?.is_none() {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "La categoría financiera especificada no existe.",
        ));
    }

    let mov = create!(MovimientoFinanciero {
        id_movimiento: form.id_movimiento,
        id_usuario: actor.id_usuario,
        monto: form.monto,
        descripcion: form.descripcion.as_deref().map(str::trim).map(str::to_string),
        numero_comprobante: form.numero_comprobante.as_deref().map(str::trim).map(str::to_string),
    })
    .await?;

    let _ = create!(Auditoria {
        id_usuario: Some(actor.id_usuario),
        tabla_afectada: "movimiento_financiero",
        id_registro: mov.id_financiero,
        accion: "MOVIMIENTO_FINANCIERO_CREADO",
        datos_antes: None,
        datos_despues: Some(json!({ "id_movimiento": mov.id_movimiento, "monto": mov.monto })),
    })
    .await;

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Movimiento financiero registrado con éxito.",
            "data": mov,
        })),
    )))
}

pub async fn balance() -> laravel::Result<Json<serde_json::Value>> {
    let movimientos = MovimientoFinanciero::all().await?;
    let categorias = CategoriaFinanciero::all().await?;

    let mut ingresos = Decimal::from(0);
    let mut egresos = Decimal::from(0);

    for m in movimientos {
        if let Some(cat) = categorias.iter().find(|c| c.id_movimiento == m.id_movimiento) {
            if cat.tipo == "ingreso" {
                ingresos += m.monto;
            } else {
                egresos += m.monto;
            }
        }
    }

    let neto = ingresos.clone() - egresos.clone();

    Ok(Json(json!({
        "success": true,
        "data": {
            "ingresos": ingresos,
            "egresos": egresos,
            "balance": neto,
        },
    })))
}
