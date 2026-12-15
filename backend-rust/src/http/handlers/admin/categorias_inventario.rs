use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde_json::{Value, json};

use crate::models::{CategoriaInventario, Inventario, Producto, Usuario};

#[laravel::query]
pub struct CategoriaFilters {
    pub id_inventario: Option<i64>,
    pub buscar: Option<String>,
    pub activo: Option<bool>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreCategoriaInput {
    #[validate(min_value(1))]
    pub id_inventario: i64,
    #[validate(required, max_length(100))]
    pub nombre: String,
    #[validate(max_length(500))]
    pub descripcion: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateCategoriaInput {
    pub id_inventario: Option<i64>,
    #[validate(max_length(100))]
    pub nombre: Option<String>,
    #[validate(max_length(500))]
    pub descripcion: Option<String>,
    pub activo: Option<bool>,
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

async fn categoria_resource(cat: &CategoriaInventario) -> laravel::Result<Value> {
    let inv = Inventario::find(cat.id_inventario).await?;

    Ok(json!({
        "id": cat.id_categoria,
        "id_categoria": cat.id_categoria,
        "id_inventario": cat.id_inventario,
        "nombre": cat.nombre,
        "descripcion": cat.descripcion,
        "activo": cat.activo,
        "inventario": inv.map(|i| json!({
            "id": i.id_inventario,
            "id_inventario": i.id_inventario,
            "nombre": i.nombre,
        })),
        "creado_en": cat.creado_en.to_string(),
        "actualizado_en": cat.actualizado_en.to_string(),
    }))
}

pub async fn index(Query(filters): Query<CategoriaFilters>) -> laravel::Result<Json<Value>> {
    let mut query = CategoriaInventario::query().order_by(CategoriaInventario::id_categoria.desc());

    if let Some(id_inv) = filters.id_inventario {
        query = query.filter(CategoriaInventario::id_inventario.eq(id_inv));
    }
    if let Some(activo) = filters.activo {
        query = query.filter(CategoriaInventario::activo.eq(activo));
    }

    let items = query.get().await?;
    let search_lower = filters
        .buscar
        .as_deref()
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty());

    let mut data = Vec::new();
    for cat in items {
        if let Some(ref q) = search_lower {
            let matches = cat.nombre.to_lowercase().contains(q)
                || cat.descripcion.as_deref().is_some_and(|d| d.to_lowercase().contains(q));
            if !matches {
                continue;
            }
        }
        data.push(categoria_resource(&cat).await?);
    }

    Ok(Json(json!({ "data": data })))
}

pub async fn show(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(categoria) = CategoriaInventario::find(id).await? else {
        return Ok(json_error(
            StatusCode::NOT_FOUND,
            "Categoría de inventario no encontrada.",
        ));
    };

    Ok(Response::new(Json(json!({
        "success": true,
        "data": categoria_resource(&categoria).await?,
    }))))
}

pub async fn store(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<StoreCategoriaInput>,
) -> laravel::Result<Response> {
    if Inventario::find(form.id_inventario).await?.is_none() {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El inventario especificado no existe.",
        ));
    }

    let nombre = form.nombre.trim();
    let dup = CategoriaInventario::query()
        .filter(CategoriaInventario::id_inventario.eq(form.id_inventario) & CategoriaInventario::nombre.eq(nombre))
        .first()
        .await?
        .is_some();
    if dup {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Ya existe una categoría con ese nombre en este inventario.",
        ));
    }

    let categoria = create!(CategoriaInventario {
        id_inventario: form.id_inventario,
        nombre: nombre,
        descripcion: form.descripcion.as_deref().map(str::trim).map(str::to_string),
        activo: true,
        creado_por: Some(actor.id_usuario),
        actualizado_por: Some(actor.id_usuario),
    })
    .await?;

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Categoría de inventario creada con éxito.",
            "data": categoria_resource(&categoria).await?,
        })),
    )))
}

pub async fn update_categoria(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
    Valid(form): Valid<UpdateCategoriaInput>,
) -> laravel::Result<Response> {
    let Some(mut categoria) = CategoriaInventario::find(id).await? else {
        return Ok(json_error(
            StatusCode::NOT_FOUND,
            "Categoría de inventario no encontrada.",
        ));
    };

    let target_inv = form.id_inventario.unwrap_or(categoria.id_inventario);
    if Inventario::find(target_inv).await?.is_none() {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El inventario especificado no existe.",
        ));
    }

    let nombre = form.nombre.unwrap_or_else(|| categoria.nombre.clone());
    let nombre_trimmed = nombre.trim().to_string();

    let dup = CategoriaInventario::query()
        .filter(
            CategoriaInventario::id_inventario.eq(target_inv)
                & CategoriaInventario::nombre.eq(&nombre_trimmed)
                & CategoriaInventario::id_categoria.ne(id),
        )
        .first()
        .await?
        .is_some();
    if dup {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Ya existe una categoría con ese nombre en este inventario.",
        ));
    }

    let descripcion = form.descripcion.or_else(|| categoria.descripcion.clone());
    let activo = form.activo.unwrap_or(categoria.activo);
    let now: Timestamp = laravel::now().into();

    update!(categoria {
        id_inventario: target_inv,
        nombre: nombre_trimmed,
        descripcion: descripcion,
        activo: activo,
        actualizado_por: Some(actor.id_usuario),
        actualizado_en: now,
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Categoría de inventario actualizada con éxito.",
        "data": categoria_resource(&categoria).await?,
    }))))
}

pub async fn activar(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
) -> laravel::Result<Response> {
    let Some(mut categoria) = CategoriaInventario::find(id).await? else {
        return Ok(json_error(
            StatusCode::NOT_FOUND,
            "Categoría de inventario no encontrada.",
        ));
    };

    let nuevo_estado = !categoria.activo;
    let now: Timestamp = laravel::now().into();
    update!(categoria {
        activo: nuevo_estado,
        actualizado_por: Some(actor.id_usuario),
        actualizado_en: now,
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": if nuevo_estado { "Categoría activada." } else { "Categoría desactivada." },
        "data": categoria_resource(&categoria).await?,
    }))))
}

pub async fn destroy(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(categoria) = CategoriaInventario::find(id).await? else {
        return Ok(json_error(
            StatusCode::NOT_FOUND,
            "Categoría de inventario no encontrada.",
        ));
    };

    let has_products = Producto::query()
        .filter(Producto::id_categoria.eq(id))
        .first()
        .await?
        .is_some();
    if has_products {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "No se puede eliminar una categoría que tiene productos asociados.",
        ));
    }

    categoria.delete().await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Categoría de inventario eliminada con éxito.",
    }))))
}
