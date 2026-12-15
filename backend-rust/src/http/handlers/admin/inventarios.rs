use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::models::{CategoriaInventario, Inventario};

#[laravel::query]
pub struct InventarioFilters {
    pub buscar: Option<String>,
    pub activo: Option<bool>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreInventarioInput {
    #[validate(required, max_length(100), unique(Inventario::nombre))]
    pub nombre: String,
    #[validate(max_length(500))]
    pub descripcion: Option<String>,
    #[validate(max_length(255))]
    pub foto: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateInventarioInput {
    #[validate(max_length(100))]
    pub nombre: Option<String>,
    #[validate(max_length(500))]
    pub descripcion: Option<String>,
    #[validate(max_length(255))]
    pub foto: Option<String>,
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

async fn inventario_resource(inv: &Inventario, include_categorias: bool) -> laravel::Result<Value> {
    let mut obj = json!({
        "id": inv.id_inventario,
        "id_inventario": inv.id_inventario,
        "nombre": inv.nombre,
        "descripcion": inv.descripcion,
        "foto": inv.foto,
        "activo": inv.activo,
        "creado_en": inv.creado_en.to_string(),
    });

    if include_categorias {
        let categorias = CategoriaInventario::query()
            .filter(CategoriaInventario::id_inventario.eq(inv.id_inventario))
            .order_by(CategoriaInventario::id_categoria.asc())
            .get()
            .await?;

        let cats_json: Vec<Value> = categorias
            .into_iter()
            .map(|c| {
                json!({
                    "id": c.id_categoria,
                    "id_categoria": c.id_categoria,
                    "nombre": c.nombre,
                    "descripcion": c.descripcion,
                    "activo": c.activo,
                })
            })
            .collect();

        if let Some(map) = obj.as_object_mut() {
            map.insert("categorias".to_string(), Value::Array(cats_json));
        }
    }

    Ok(obj)
}

pub async fn index(Query(filters): Query<InventarioFilters>) -> laravel::Result<Json<Value>> {
    let mut query = Inventario::query().order_by(Inventario::id_inventario.desc());

    if let Some(activo) = filters.activo {
        query = query.filter(Inventario::activo.eq(activo));
    }

    let items = query.get().await?;
    let search_lower = filters
        .buscar
        .as_deref()
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty());

    let mut data = Vec::new();
    for inv in items {
        if let Some(ref q) = search_lower {
            let matches = inv.nombre.to_lowercase().contains(q)
                || inv.descripcion.as_deref().is_some_and(|d| d.to_lowercase().contains(q));
            if !matches {
                continue;
            }
        }
        data.push(inventario_resource(&inv, false).await?);
    }

    Ok(Json(json!({ "data": data })))
}

pub async fn show(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(inventario) = Inventario::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Inventario no encontrado."));
    };

    Ok(Response::new(Json(json!({
        "success": true,
        "data": inventario_resource(&inventario, true).await?,
    }))))
}

pub async fn store(Valid(form): Valid<StoreInventarioInput>) -> laravel::Result<Response> {
    let inventario = create!(Inventario {
        nombre: form.nombre.trim(),
        descripcion: form.descripcion.as_deref().map(str::trim).map(str::to_string),
        foto: form.foto.as_deref().map(str::trim).map(str::to_string),
        activo: true,
    })
    .await?;

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Inventario creado con éxito.",
            "data": inventario_resource(&inventario, false).await?,
        })),
    )))
}

pub async fn update_inventario(
    Params(id): Params<i64>,
    Valid(form): Valid<UpdateInventarioInput>,
) -> laravel::Result<Response> {
    let Some(mut inventario) = Inventario::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Inventario no encontrado."));
    };

    if let Some(ref nuevo_nombre) = form.nombre {
        let trimmed = nuevo_nombre.trim();
        let conflict = Inventario::query()
            .filter(Inventario::nombre.eq(trimmed) & Inventario::id_inventario.ne(id))
            .first()
            .await?
            .is_some();
        if conflict {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Ya existe otro inventario con ese nombre.",
            ));
        }
    }

    let nombre = form.nombre.unwrap_or_else(|| inventario.nombre.clone());
    let descripcion = form.descripcion.or_else(|| inventario.descripcion.clone());
    let foto = form.foto.or_else(|| inventario.foto.clone());
    let activo = form.activo.unwrap_or(inventario.activo);

    update!(inventario {
        nombre: nombre.trim(),
        descripcion: descripcion,
        foto: foto,
        activo: activo,
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Inventario actualizado con éxito.",
        "data": inventario_resource(&inventario, false).await?,
    }))))
}

pub async fn activar(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(mut inventario) = Inventario::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Inventario no encontrado."));
    };

    let nuevo_estado = !inventario.activo;
    update!(inventario { activo: nuevo_estado }).await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": if nuevo_estado { "Inventario activado." } else { "Inventario desactivado." },
        "data": inventario_resource(&inventario, false).await?,
    }))))
}

pub async fn destroy(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(inventario) = Inventario::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Inventario no encontrado."));
    };

    let has_categories = CategoriaInventario::query()
        .filter(CategoriaInventario::id_inventario.eq(id))
        .first()
        .await?
        .is_some();

    if has_categories {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "No se puede eliminar un inventario con categorías asociadas.",
        ));
    }

    inventario.delete().await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Inventario eliminado con éxito.",
    }))))
}
