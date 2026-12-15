use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde_json::{Value, json};

use crate::http::middleware::has_permission;
use crate::models::{Auditoria, CategoriaInventario, DetalleCompra, DetalleVenta, Producto, Usuario};

#[laravel::query]
pub struct ProductoFilters {
    pub id_categoria: Option<i64>,
    pub buscar: Option<String>,
    pub activo: Option<bool>,
    pub stock_bajo: Option<bool>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreProductoInput {
    #[validate(min_value(1))]
    pub id_categoria: i64,
    #[serde(alias = "nombre")]
    #[validate(required, max_length(150))]
    pub nombre_p: String,
    #[serde(alias = "codigo_barras")]
    #[validate(max_length(50))]
    pub codigo_barra: Option<String>,
    #[validate(max_length(255))]
    pub foto: Option<String>,
    #[validate(max_length(60))]
    pub unidad_medida: Option<String>,
    pub precio_compra: Option<Decimal>,
    pub precio_venta_base: Decimal,
    #[serde(default)]
    #[validate(min_value(0))]
    pub stock_actual: i32,
    #[serde(default = "default_stock_minimo")]
    #[validate(min_value(0))]
    pub stock_minimo: i32,
}

fn default_stock_minimo() -> i32 {
    2
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateProductoInput {
    pub id_categoria: Option<i64>,
    #[serde(alias = "nombre")]
    #[validate(max_length(150))]
    pub nombre_p: Option<String>,
    #[serde(alias = "codigo_barras")]
    #[validate(max_length(50))]
    pub codigo_barra: Option<String>,
    #[validate(max_length(255))]
    pub foto: Option<String>,
    #[validate(max_length(60))]
    pub unidad_medida: Option<String>,
    pub precio_compra: Option<Decimal>,
    pub precio_venta_base: Option<Decimal>,
    #[validate(min_value(0))]
    pub stock_actual: Option<i32>,
    #[validate(min_value(0))]
    pub stock_minimo: Option<i32>,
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

async fn can_view_costos(id_usuario: i64) -> laravel::Result<bool> {
    if has_permission(id_usuario, "Inventario", "puede_editar").await? {
        return Ok(true);
    }
    if has_permission(id_usuario, "Inventario", "puede_crear").await? {
        return Ok(true);
    }
    has_permission(id_usuario, "Finanzas", "puede_ver").await
}

async fn producto_resource(prod: &Producto, puede_ver_costos: bool) -> laravel::Result<Value> {
    let cat = CategoriaInventario::find(prod.id_categoria).await?;
    let stock_bajo = prod.stock_actual <= prod.stock_minimo;

    let mut obj = json!({
        "id": prod.id_producto,
        "id_producto": prod.id_producto,
        "nombre": prod.nombre_p,
        "nombre_p": prod.nombre_p,
        "codigo_barra": prod.codigo_barra,
        "codigo_barras": prod.codigo_barra,
        "foto": prod.foto,
        "unidad_medida": prod.unidad_medida,
        "precio_venta_base": prod.precio_venta_base,
        "stock_actual": prod.stock_actual,
        "stock_total": prod.stock_actual,
        "stock_minimo": prod.stock_minimo,
        "stock_bajo": stock_bajo,
        "id_categoria": prod.id_categoria,
        "activo": prod.activo,
        "creado_en": prod.creado_en.to_string(),
        "actualizado_en": prod.actualizado_en.to_string(),
        "categoria": cat.map(|c| json!({
            "id": c.id_categoria,
            "id_categoria": c.id_categoria,
            "id_inventario": c.id_inventario,
            "nombre": c.nombre,
        })),
    });

    if puede_ver_costos && let Some(map) = obj.as_object_mut() {
        map.insert("precio_compra".to_string(), json!(prod.precio_compra));
    }

    Ok(obj)
}

pub async fn index(
    Authenticated(actor): Authenticated<Usuario>,
    Query(filters): Query<ProductoFilters>,
) -> laravel::Result<Json<Value>> {
    let mut query = Producto::query().order_by(Producto::id_producto.desc());

    if let Some(id_cat) = filters.id_categoria {
        query = query.filter(Producto::id_categoria.eq(id_cat));
    }
    if let Some(activo) = filters.activo {
        query = query.filter(Producto::activo.eq(activo));
    }

    let items = query.get().await?;
    let search_lower = filters
        .buscar
        .as_deref()
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty());

    let ver_costos = can_view_costos(actor.id_usuario).await?;
    let mut data = Vec::new();
    for p in items {
        if filters.stock_bajo == Some(true) && p.stock_actual > p.stock_minimo {
            continue;
        }
        if let Some(ref q) = search_lower {
            let matches = p.nombre_p.to_lowercase().contains(q)
                || p.codigo_barra.as_deref().is_some_and(|c| c.to_lowercase().contains(q));
            if !matches {
                continue;
            }
        }
        data.push(producto_resource(&p, ver_costos).await?);
    }

    Ok(Json(json!({ "data": data })))
}

pub async fn show(Authenticated(actor): Authenticated<Usuario>, Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(producto) = Producto::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Producto no encontrado."));
    };
    let ver_costos = can_view_costos(actor.id_usuario).await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "data": producto_resource(&producto, ver_costos).await?,
    }))))
}

pub async fn buscar_por_codigo(
    Authenticated(actor): Authenticated<Usuario>,
    Params(codigo): Params<String>,
) -> laravel::Result<Response> {
    let trimmed = codigo.trim();
    let Some(producto) = Producto::first_where(Producto::codigo_barra.eq(trimmed)).await? else {
        return Ok(json_error(
            StatusCode::NOT_FOUND,
            "No se encontró un producto con ese código de barras.",
        ));
    };
    let ver_costos = can_view_costos(actor.id_usuario).await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "data": producto_resource(&producto, ver_costos).await?,
    }))))
}

pub async fn store(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<StoreProductoInput>,
) -> laravel::Result<Response> {
    if form.precio_venta_base <= Decimal::from(0) {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El precio de venta base debe ser mayor a cero.",
        ));
    }
    if let Some(ref pc) = form.precio_compra
        && *pc <= Decimal::from(0)
    {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El precio de compra debe ser mayor a cero.",
        ));
    }
    if CategoriaInventario::find(form.id_categoria).await?.is_none() {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "La categoría de inventario especificada no existe.",
        ));
    }

    let codigo = form
        .codigo_barra
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    if let Some(ref c) = codigo
        && Producto::first_where(Producto::codigo_barra.eq(c)).await?.is_some()
    {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Ya existe un producto con ese código de barras.",
        ));
    }

    let unidad_medida = form
        .unidad_medida
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("unidad");

    let producto = create!(Producto {
        id_categoria: form.id_categoria,
        nombre_p: form.nombre_p.trim(),
        codigo_barra: codigo,
        foto: form.foto.as_deref().map(str::trim).map(str::to_string),
        unidad_medida: unidad_medida,
        precio_compra: form.precio_compra,
        precio_venta_base: form.precio_venta_base,
        stock_actual: form.stock_actual,
        stock_minimo: form.stock_minimo,
        activo: true,
        creado_por: Some(actor.id_usuario),
        actualizado_por: Some(actor.id_usuario),
    })
    .await?;

    let ver_costos = can_view_costos(actor.id_usuario).await?;

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Producto creado con éxito.",
            "data": producto_resource(&producto, ver_costos).await?,
        })),
    )))
}

pub async fn update_producto(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
    Valid(form): Valid<UpdateProductoInput>,
) -> laravel::Result<Response> {
    let Some(mut producto) = Producto::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Producto no encontrado."));
    };

    let target_cat = form.id_categoria.unwrap_or(producto.id_categoria);
    if CategoriaInventario::find(target_cat).await?.is_none() {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "La categoría de inventario especificada no existe.",
        ));
    }

    let precio_venta = form
        .precio_venta_base
        .unwrap_or_else(|| producto.precio_venta_base.clone());
    if precio_venta <= Decimal::from(0) {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El precio de venta base debe ser mayor a cero.",
        ));
    }
    if let Some(ref pc) = form.precio_compra
        && *pc <= Decimal::from(0)
    {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El precio de compra debe ser mayor a cero.",
        ));
    }

    let codigo_barra = match form.codigo_barra {
        Some(ref c) => {
            let trimmed = c.trim();
            if trimmed.is_empty() {
                None
            } else {
                let dup = Producto::query()
                    .filter(Producto::codigo_barra.eq(trimmed) & Producto::id_producto.ne(id))
                    .first()
                    .await?
                    .is_some();
                if dup {
                    return Ok(json_error(
                        StatusCode::UNPROCESSABLE_ENTITY,
                        "Ya existe otro producto con ese código de barras.",
                    ));
                }
                Some(trimmed.to_string())
            }
        }
        None => producto.codigo_barra.clone(),
    };

    let nombre_p = form.nombre_p.unwrap_or_else(|| producto.nombre_p.clone());
    let foto = form.foto.or_else(|| producto.foto.clone());
    let unidad_medida = form.unidad_medida.unwrap_or_else(|| producto.unidad_medida.clone());
    let precio_compra = form.precio_compra.or_else(|| producto.precio_compra.clone());
    let stock_anterior = producto.stock_actual;
    let stock_actual = form.stock_actual.unwrap_or(producto.stock_actual);
    let stock_minimo = form.stock_minimo.unwrap_or(producto.stock_minimo);
    let activo = form.activo.unwrap_or(producto.activo);
    let now: Timestamp = laravel::now().into();

    update!(producto {
        id_categoria: target_cat,
        nombre_p: nombre_p.trim(),
        codigo_barra: codigo_barra,
        foto: foto,
        unidad_medida: unidad_medida.trim(),
        precio_compra: precio_compra,
        precio_venta_base: precio_venta,
        stock_actual: stock_actual,
        stock_minimo: stock_minimo,
        activo: activo,
        actualizado_por: Some(actor.id_usuario),
        actualizado_en: now,
    })
    .await?;

    if stock_actual != stock_anterior {
        let _ = create!(Auditoria {
            id_usuario: Some(actor.id_usuario),
            tabla_afectada: "productos",
            id_registro: producto.id_producto,
            accion: "PRODUCTO_STOCK_AJUSTADO",
            datos_antes: Some(json!({ "stock_actual": stock_anterior })),
            datos_despues: Some(json!({ "stock_actual": stock_actual })),
        })
        .await;
    }

    let ver_costos = can_view_costos(actor.id_usuario).await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Producto actualizado con éxito.",
        "data": producto_resource(&producto, ver_costos).await?,
    }))))
}

pub async fn activar(
    Authenticated(actor): Authenticated<Usuario>,
    Params(id): Params<i64>,
) -> laravel::Result<Response> {
    let Some(mut producto) = Producto::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Producto no encontrado."));
    };

    let nuevo_estado = !producto.activo;
    let now: Timestamp = laravel::now().into();
    update!(producto {
        activo: nuevo_estado,
        actualizado_por: Some(actor.id_usuario),
        actualizado_en: now,
    })
    .await?;

    let ver_costos = can_view_costos(actor.id_usuario).await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": if nuevo_estado { "Producto activado." } else { "Producto desactivado." },
        "data": producto_resource(&producto, ver_costos).await?,
    }))))
}

pub async fn destroy(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(producto) = Producto::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Producto no encontrado."));
    };

    let has_compras = DetalleCompra::query()
        .filter(DetalleCompra::id_producto.eq(id))
        .first()
        .await?
        .is_some();
    if has_compras {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "No se puede eliminar un producto con compras registradas. Desactívalo en su lugar.",
        ));
    }

    let has_ventas = DetalleVenta::query()
        .filter(DetalleVenta::id_producto.eq(id))
        .first()
        .await?
        .is_some();
    if has_ventas {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "No se puede eliminar un producto con ventas registradas. Desactívalo en su lugar.",
        ));
    }

    producto.delete().await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Producto eliminado con éxito.",
    }))))
}
