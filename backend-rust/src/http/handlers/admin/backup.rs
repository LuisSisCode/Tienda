use std::path::PathBuf;

use laravel::auth::Authenticated;
use laravel::db;
use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::http::handlers::admin::responses::json_error;
use crate::models::{
    Auditoria, Caja, CategoriaFinanciero, CategoriaInventario, Cliente, Configuracion, DetalleVenta, Inventario,
    MetodoPago, Modulo, MovimientoFinanciero, Producto, Rol, Usuario, Venta,
};

fn backups_dir() -> PathBuf {
    laravel::config().app.base_path.join("storage/app/backups")
}

fn is_safe_filename(name: &str) -> bool {
    !name.is_empty()
        && name.ends_with(".json")
        && !name.contains("..")
        && !name.contains('/')
        && !name.contains('\\')
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-' | b'.'))
}

#[laravel::input]
#[validate(authenticated)]
pub struct ImportBackupInput {
    pub backup: Value,
}

pub async fn exportar(Authenticated(actor): Authenticated<Usuario>) -> laravel::Result<Response> {
    let dir = backups_dir();
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| laravel::Error::msg(format!("No se pudo crear directorio de respaldos: {e}")))?;

    let now_ts: laravel::time::Timestamp = laravel::now().into();
    let ts = now_ts.as_second();
    let filename = format!("backup_{ts}.json");
    let full_path = dir.join(&filename);

    let payload = json!({
        "version": "1.0-rust",
        "exported_at": laravel::now().to_string(),
        "roles": Rol::all().await?,
        "modulos": Modulo::all().await?,
        "inventarios": Inventario::all().await?,
        "categoria_inventarios": CategoriaInventario::all().await?,
        "productos": Producto::all().await?,
        "clientes": Cliente::all().await?,
        "metodo_pago": MetodoPago::all().await?,
        "cajas": Caja::all().await?,
        "ventas": Venta::all().await?,
        "detalle_venta": DetalleVenta::all().await?,
        "categoria_financiero": CategoriaFinanciero::all().await?,
        "movimiento_financiero": MovimientoFinanciero::all().await?,
        "configuracion": Configuracion::all().await?,
    });

    let serialized = serde_json::to_vec_pretty(&payload)
        .map_err(|e| laravel::Error::msg(format!("Error al serializar respaldo: {e}")))?;

    tokio::fs::write(&full_path, serialized)
        .await
        .map_err(|e| laravel::Error::msg(format!("Error al guardar respaldo: {e}")))?;

    let _ = create!(Auditoria {
        id_usuario: Some(actor.id_usuario),
        tabla_afectada: "respaldo",
        id_registro: 0,
        accion: "RESPALDO_EXPORTADO",
        datos_antes: None,
        datos_despues: Some(json!({ "filename": filename })),
    })
    .await;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Respaldo exportado con éxito.",
        "filename": filename,
        "download_url": format!("/api/admin/respaldo/descargar/{filename}"),
    }))))
}

pub async fn descargar(Params(filename): Params<String>) -> laravel::Result<Response> {
    if !is_safe_filename(&filename) {
        return Ok(json_error(StatusCode::BAD_REQUEST, "Nombre de archivo inválido."));
    }

    let full_path = backups_dir().join(&filename);
    let Ok(bytes) = tokio::fs::read(&full_path).await else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Archivo de respaldo no encontrado."));
    };

    let body: Value =
        serde_json::from_slice(&bytes).map_err(|_| laravel::Error::msg("Archivo de respaldo corrupto"))?;

    Ok(Response::new(Json(body)))
}

pub async fn importar(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<ImportBackupInput>,
) -> laravel::Result<Response> {
    let Some(obj) = form.backup.as_object() else {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El respaldo debe ser un objeto JSON válido.",
        ));
    };

    let actor_id = actor.id_usuario;
    let backup_obj = obj.clone();

    let counts = db::transaction(async |_tx| {
        let mut restored_configs: usize = 0;
        let mut restored_clientes: usize = 0;
        let mut restored_metodos: usize = 0;
        let mut restored_categorias_fin: usize = 0;

        if let Some(arr) = backup_obj.get("configuracion").and_then(Value::as_array) {
            for item in arr {
                let Some(clave) = item.get("clave").and_then(Value::as_str) else {
                    continue;
                };
                let Some(valor) = item.get("valor").and_then(Value::as_str) else {
                    continue;
                };
                let desc = item.get("descripcion").and_then(Value::as_str).map(str::to_string);

                if let Some(mut existing) = Configuracion::first_where(Configuracion::clave.eq(clave)).await? {
                    update!(existing {
                        id_usuario: Some(actor_id),
                        valor: valor,
                        descripcion: desc,
                    })
                    .await?;
                } else {
                    create!(Configuracion {
                        id_usuario: Some(actor_id),
                        clave: clave,
                        valor: valor,
                        descripcion: desc,
                    })
                    .await?;
                }
                restored_configs += 1;
            }
        }

        if let Some(arr) = backup_obj.get("metodo_pago").and_then(Value::as_array) {
            for item in arr {
                let Some(nombre) = item.get("nombre").and_then(Value::as_str) else {
                    continue;
                };
                let activo = item.get("activo").and_then(Value::as_bool).unwrap_or(true);
                if MetodoPago::first_where(MetodoPago::nombre.eq(nombre)).await?.is_none() {
                    create!(MetodoPago {
                        nombre: nombre,
                        activo: activo,
                    })
                    .await?;
                    restored_metodos += 1;
                }
            }
        }

        if let Some(arr) = backup_obj.get("categoria_financiero").and_then(Value::as_array) {
            for item in arr {
                let Some(nombre) = item.get("nombre").and_then(Value::as_str) else {
                    continue;
                };
                let Some(tipo) = item.get("tipo").and_then(Value::as_str) else {
                    continue;
                };
                let clasificacion = item.get("clasificacion").and_then(Value::as_str).map(str::to_string);
                if CategoriaFinanciero::first_where(CategoriaFinanciero::nombre.eq(nombre))
                    .await?
                    .is_none()
                {
                    create!(CategoriaFinanciero {
                        nombre: nombre,
                        tipo: tipo,
                        clasificacion: clasificacion,
                    })
                    .await?;
                    restored_categorias_fin += 1;
                }
            }
        }

        if let Some(arr) = backup_obj.get("clientes").and_then(Value::as_array) {
            for item in arr {
                let Some(nombre) = item.get("nombre").and_then(Value::as_str) else {
                    continue;
                };
                let cedula_i = item.get("cedula_i").and_then(Value::as_str).map(str::to_string);
                let telefono = item.get("telefono").and_then(Value::as_str).map(str::to_string);
                let direccion = item.get("direccion").and_then(Value::as_str).map(str::to_string);
                let activo = item.get("activo").and_then(Value::as_bool).unwrap_or(true);

                let exists = if let Some(ref ci) = cedula_i {
                    Cliente::first_where(Cliente::cedula_i.eq(ci.as_str())).await?.is_some()
                } else {
                    Cliente::first_where(Cliente::nombre.eq(nombre)).await?.is_some()
                };

                if !exists {
                    create!(Cliente {
                        nombre: nombre,
                        telefono: telefono,
                        cedula_i: cedula_i,
                        direccion: direccion,
                        activo: activo,
                    })
                    .await?;
                    restored_clientes += 1;
                }
            }
        }

        let summary = json!({
            "configuracion": restored_configs,
            "metodo_pago": restored_metodos,
            "categoria_financiero": restored_categorias_fin,
            "clientes": restored_clientes,
        });

        let _ = create!(Auditoria {
            id_usuario: Some(actor_id),
            tabla_afectada: "respaldo",
            id_registro: 0,
            accion: "RESPALDO_IMPORTADO",
            datos_antes: None,
            datos_despues: Some(summary.clone()),
        })
        .await;

        Ok(summary)
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Respaldo restaurado y registrado en auditoría.",
        "data": counts,
    }))))
}
