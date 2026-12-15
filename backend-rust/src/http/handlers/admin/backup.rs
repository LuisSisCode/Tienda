use std::path::PathBuf;

use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::model::create;
use laravel::prelude::*;
use serde_json::{Value, json};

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

fn json_error(status: StatusCode, message: &str) -> Response {
    Response::new((
        status,
        Json(json!({
            "success": false,
            "message": message,
        })),
    ))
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
    if !form.backup.is_object() {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "El respaldo debe ser un objeto JSON válido.",
        ));
    }

    let _ = create!(Auditoria {
        id_usuario: Some(actor.id_usuario),
        tabla_afectada: "respaldo",
        id_registro: 0,
        accion: "RESPALDO_IMPORTADO",
        datos_antes: None,
        datos_despues: Some(json!({ "keys": form.backup.as_object().map(|m| m.keys().cloned().collect::<Vec<_>>()) })),
    })
    .await;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Respaldo validado y registrado en auditoría.",
    }))))
}
