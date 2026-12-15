use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::models::Cliente;

#[laravel::query]
pub struct ClienteFilters {
    pub buscar: Option<String>,
    pub activo: Option<bool>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreClienteInput {
    #[validate(required, max_length(150))]
    pub nombre: String,
    #[validate(max_length(30))]
    pub telefono: Option<String>,
    #[validate(max_length(30))]
    pub cedula_i: Option<String>,
    #[validate(max_length(255))]
    pub direccion: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateClienteInput {
    #[validate(max_length(150))]
    pub nombre: Option<String>,
    #[validate(max_length(30))]
    pub telefono: Option<String>,
    #[validate(max_length(30))]
    pub cedula_i: Option<String>,
    #[validate(max_length(255))]
    pub direccion: Option<String>,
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

fn cliente_resource(c: &Cliente) -> Value {
    json!({
        "id": c.id_cliente,
        "id_cliente": c.id_cliente,
        "nombre": c.nombre,
        "telefono": c.telefono,
        "cedula_i": c.cedula_i,
        "direccion": c.direccion,
        "activo": c.activo,
        "creado_en": c.creado_en.to_string(),
    })
}

pub async fn index(Query(filters): Query<ClienteFilters>) -> laravel::Result<Json<Value>> {
    let mut query = Cliente::query().order_by(Cliente::id_cliente.desc());
    if let Some(activo) = filters.activo {
        query = query.filter(Cliente::activo.eq(activo));
    }

    let items = query.get().await?;
    let search_lower = filters
        .buscar
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_lowercase);

    let data: Vec<Value> = items
        .into_iter()
        .filter(|c| match &search_lower {
            Some(q) => {
                c.nombre.to_lowercase().contains(q)
                    || c.cedula_i.as_deref().is_some_and(|ci| ci.to_lowercase().contains(q))
                    || c.telefono.as_deref().is_some_and(|t| t.to_lowercase().contains(q))
            }
            None => true,
        })
        .map(|c| cliente_resource(&c))
        .collect();

    Ok(Json(json!({ "data": data })))
}

pub async fn show(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(cliente) = Cliente::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Cliente no encontrado."));
    };

    Ok(Response::new(Json(json!({
        "success": true,
        "data": cliente_resource(&cliente),
    }))))
}

pub async fn store(Valid(form): Valid<StoreClienteInput>) -> laravel::Result<Response> {
    let cedula = form
        .cedula_i
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    if let Some(ref ci) = cedula
        && Cliente::first_where(Cliente::cedula_i.eq(ci)).await?.is_some()
    {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Ya existe un cliente registrado con esa cédula/NIT.",
        ));
    }

    let cliente = create!(Cliente {
        nombre: form.nombre.trim(),
        telefono: form.telefono.as_deref().map(str::trim).map(str::to_string),
        cedula_i: cedula,
        direccion: form.direccion.as_deref().map(str::trim).map(str::to_string),
        activo: true,
    })
    .await?;

    Ok(Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Cliente registrado con éxito.",
            "data": cliente_resource(&cliente),
        })),
    )))
}

pub async fn update_cliente(
    Params(id): Params<i64>,
    Valid(form): Valid<UpdateClienteInput>,
) -> laravel::Result<Response> {
    let Some(mut cliente) = Cliente::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Cliente no encontrado."));
    };

    let cedula_i = match form.cedula_i {
        Some(ref ci) => {
            let trimmed = ci.trim();
            if trimmed.is_empty() {
                None
            } else {
                let dup = Cliente::query()
                    .filter(Cliente::cedula_i.eq(trimmed) & Cliente::id_cliente.ne(id))
                    .first()
                    .await?
                    .is_some();
                if dup {
                    return Ok(json_error(
                        StatusCode::UNPROCESSABLE_ENTITY,
                        "Ya existe otro cliente con esa cédula/NIT.",
                    ));
                }
                Some(trimmed.to_string())
            }
        }
        None => cliente.cedula_i.clone(),
    };

    let nombre = form.nombre.unwrap_or_else(|| cliente.nombre.clone());
    let telefono = form.telefono.or_else(|| cliente.telefono.clone());
    let direccion = form.direccion.or_else(|| cliente.direccion.clone());
    let activo = form.activo.unwrap_or(cliente.activo);

    update!(cliente {
        nombre: nombre.trim(),
        telefono: telefono,
        cedula_i: cedula_i,
        direccion: direccion,
        activo: activo,
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Cliente actualizado con éxito.",
        "data": cliente_resource(&cliente),
    }))))
}

pub async fn activar(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(mut cliente) = Cliente::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Cliente no encontrado."));
    };

    let nuevo = !cliente.activo;
    update!(cliente { activo: nuevo }).await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": if nuevo { "Cliente activado." } else { "Cliente desactivado." },
        "data": cliente_resource(&cliente),
    }))))
}

pub async fn destroy(Params(id): Params<i64>) -> laravel::Result<Response> {
    let Some(cliente) = Cliente::find(id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Cliente no encontrado."));
    };

    cliente.delete().await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Cliente eliminado con éxito.",
    }))))
}
