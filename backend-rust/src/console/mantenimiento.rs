use std::path::PathBuf;

use laravel::console::{Console, command};
use laravel::db;
use serde_json::json;

use crate::models::{
    Caja, CategoriaFinanciero, CategoriaInventario, Cliente, Configuracion, DetalleVenta, Inventario, MetodoPago,
    Modulo, MovimientoFinanciero, Producto, Rol, Venta,
};

#[command("app:limpiar-dispositivos")]
async fn limpiar_dispositivos(console: &mut Console) {
    let del_tokens =
        db::query!("DELETE FROM personal_access_tokens WHERE expires_at IS NOT NULL AND expires_at < NOW()")
            .delete()
            .await
            .unwrap_or(0);

    let del_devices = db::query!("DELETE FROM dispositivos_confiables WHERE creado_en < NOW() - INTERVAL '180 days'")
        .delete()
        .await
        .unwrap_or(0);

    console.info(format!(
        "Limpieza completada: {del_tokens} tokens expirados y {del_devices} dispositivos antiguos eliminados."
    ));
}

#[command("app:desactivar-productos-agotados")]
async fn desactivar_productos_agotados(console: &mut Console) {
    let updated = db::query!(
        "UPDATE productos
         SET activo = false, actualizado_en = NOW()
         WHERE activo = true AND stock_actual <= 0 AND actualizado_en < NOW() - INTERVAL '90 days'"
    )
    .update()
    .await
    .unwrap_or(0);

    console.info(format!(
        "Productos agotados desactivados (>90 días sin reposición): {updated}."
    ));
}

#[command("app:backup-database")]
async fn backup_database(console: &mut Console) {
    let dir = PathBuf::from("storage/app/backups");
    if let Err(e) = tokio::fs::create_dir_all(&dir).await {
        console.error(format!("No se pudo crear directorio de respaldos: {e}"));
        return;
    }

    let now_ts: laravel::time::Timestamp = laravel::now().into();
    let filename = format!("backup_auto_{}.json", now_ts.as_second());
    let full_path = dir.join(&filename);

    let payload = json!({
        "version": "1.0-rust",
        "exported_at": laravel::now().to_string(),
        "roles": Rol::all().await.unwrap_or_default(),
        "modulos": Modulo::all().await.unwrap_or_default(),
        "inventarios": Inventario::all().await.unwrap_or_default(),
        "categoria_inventarios": CategoriaInventario::all().await.unwrap_or_default(),
        "productos": Producto::all().await.unwrap_or_default(),
        "clientes": Cliente::all().await.unwrap_or_default(),
        "metodo_pago": MetodoPago::all().await.unwrap_or_default(),
        "cajas": Caja::all().await.unwrap_or_default(),
        "ventas": Venta::all().await.unwrap_or_default(),
        "detalle_venta": DetalleVenta::all().await.unwrap_or_default(),
        "categoria_financiero": CategoriaFinanciero::all().await.unwrap_or_default(),
        "movimiento_financiero": MovimientoFinanciero::all().await.unwrap_or_default(),
        "configuracion": Configuracion::all().await.unwrap_or_default(),
    });

    match serde_json::to_vec_pretty(&payload) {
        Ok(bytes) => {
            if let Err(e) = tokio::fs::write(&full_path, bytes).await {
                console.error(format!("Error al escribir respaldo: {e}"));
                return;
            }
            console.info(format!("Respaldo automático generado: {filename}"));
        }
        Err(e) => console.error(format!("Error serializando respaldo: {e}")),
    }
}

#[command("app:recover-tasks")]
async fn recover_tasks(console: &mut Console) {
    match crate::services::task_queue::recover_pending_tasks().await {
        Ok(n) => console.info(format!("Tareas pendientes recuperadas y procesadas: {n}.")),
        Err(e) => console.error(format!("Error recuperando tareas pendientes: {e}")),
    }
}
