use std::path::PathBuf;

use laravel::db;
use laravel::model::{create, update};
use laravel::time::Timestamp;
use rand::RngExt;
use serde_json::{Value, json};

use crate::http::handlers::admin::reportes::{
    ReporteFilters, compute_reporte_financiero_json, compute_reporte_ventas_json,
};
use crate::models::{
    AsyncTask, Caja, CategoriaFinanciero, CategoriaInventario, Cliente, Configuracion, DetalleVenta, Inventario,
    MetodoPago, Modulo, MovimientoFinanciero, Producto, Rol, Venta,
};
use crate::services::pdf::render_lines_pdf;

pub const SUPPORTED_TASK_TYPES: &[&str] = &[
    "reporte_ventas_pdf",
    "reporte_ventas_csv",
    "reporte_financiero_pdf",
    "backup_database",
];

pub fn tasks_dir() -> PathBuf {
    PathBuf::from("storage/app/tasks")
}

fn generate_task_id() -> String {
    let mut bytes = [0u8; 16];
    rand::rng().fill(&mut bytes);
    format!("tsk_{}", hex::encode(bytes))
}

pub async fn enqueue_task(
    id_usuario: i64,
    tipo: &str,
    version: i32,
    payload: Value,
    idempotency_key: Option<String>,
) -> laravel::Result<(AsyncTask, bool)> {
    if let Some(ref key) = idempotency_key
        && let Some(existing) = AsyncTask::first_where(AsyncTask::idempotency_key.eq(key.as_str())).await?
    {
        return Ok((existing, false));
    }

    let task_id = generate_task_id();
    let task = create!(AsyncTask {
        task_id: task_id.as_str(),
        idempotency_key: idempotency_key,
        tipo: tipo,
        version: version,
        estado: "pendiente",
        payload: payload,
        resultado: None,
        archivo_path: None,
        error: None,
        intentos: 0,
        max_intentos: 3,
        id_usuario: id_usuario,
    })
    .await?;

    let tid = task.task_id.clone();
    tokio::spawn(async move {
        if let Err(err) = process_task_by_id(&tid).await {
            tracing::error!(task_id = %tid, error = %err, "Error ejecutando tarea asíncrona");
        }
    });

    Ok((task, true))
}

pub async fn process_task_by_id(task_id: &str) -> laravel::Result<Option<AsyncTask>> {
    let claimed = db::query!(
        "UPDATE async_tasks
         SET estado = 'procesando',
             intentos = intentos + 1,
             actualizado_en = NOW()
         WHERE task_id = {task_id}
           AND estado IN ('pendiente', 'procesando')
           AND intentos < max_intentos"
    )
    .update()
    .await?;

    if claimed == 0 {
        return AsyncTask::find(task_id.to_string()).await;
    }

    let Some(mut task) = AsyncTask::find(task_id.to_string()).await? else {
        return Ok(None);
    };

    let exec_result = execute_task_payload(&task).await;
    let now: Timestamp = laravel::now().into();

    match exec_result {
        Ok((archivo_path, resultado)) => {
            update!(task {
                estado: "completado",
                archivo_path: Some(archivo_path),
                resultado: Some(resultado),
                error: None::<String>,
                actualizado_en: now,
            })
            .await?;
        }
        Err(err_msg) => {
            let next_state = if task.intentos >= task.max_intentos {
                "fallido"
            } else {
                "pendiente"
            };
            update!(task {
                estado: next_state,
                error: Some(err_msg),
                actualizado_en: now,
            })
            .await?;
        }
    }

    Ok(Some(task))
}

pub async fn recover_pending_tasks() -> laravel::Result<usize> {
    let pendientes = AsyncTask::query()
        .filter(AsyncTask::estado.eq("pendiente") | AsyncTask::estado.eq("procesando"))
        .get()
        .await?;

    let mut count = 0usize;
    for t in pendientes {
        if t.intentos < t.max_intentos && process_task_by_id(&t.task_id).await.is_ok() {
            count += 1;
        }
    }
    Ok(count)
}

async fn execute_task_payload(task: &AsyncTask) -> Result<(String, Value), String> {
    let dir = tasks_dir();
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| format!("Error creando directorio de tareas: {e}"))?;

    let filters = ReporteFilters {
        fecha_inicio: task
            .payload
            .get("fecha_inicio")
            .and_then(Value::as_str)
            .map(str::to_string),
        fecha_fin: task
            .payload
            .get("fecha_fin")
            .and_then(Value::as_str)
            .map(str::to_string),
        periodo: task.payload.get("periodo").and_then(Value::as_str).map(str::to_string),
        formato: None,
    };

    match task.tipo.as_str() {
        "reporte_ventas_pdf" => {
            let body = compute_reporte_ventas_json(&filters)
                .await
                .map_err(|e| format!("Error consultando ventas: {e}"))?;
            let data = &body["data"];
            let mut lines = vec![
                format!("Total ventas: Bs {}", data["total_ventas"]),
                format!("Completadas: {}", data["cantidad_completadas"]),
                format!("Anuladas: {}", data["cantidad_anuladas"]),
                String::new(),
            ];
            if let Some(arr) = data["ventas"].as_array() {
                for v in arr.iter().take(40) {
                    lines.push(format!(
                        "#{} | {} | Bs {} | {}",
                        v["numero_boleta"], v["estado"], v["total"], v["fecha_hora"]
                    ));
                }
            }
            let bytes = render_lines_pdf("Reporte de Ventas (Async)", &lines);
            let filename = format!("{}.pdf", task.task_id);
            let path = dir.join(&filename);
            tokio::fs::write(&path, bytes)
                .await
                .map_err(|e| format!("Error guardando PDF: {e}"))?;
            Ok((
                path.to_string_lossy().into_owned(),
                json!({ "filename": filename, "content_type": "application/pdf" }),
            ))
        }
        "reporte_ventas_csv" => {
            let body = compute_reporte_ventas_json(&filters)
                .await
                .map_err(|e| format!("Error consultando ventas: {e}"))?;
            let mut csv = String::from("\u{FEFF}Boleta,Cliente,Total,Estado,Fecha\n");
            if let Some(arr) = body["data"]["ventas"].as_array() {
                for v in arr {
                    let boleta = v["numero_boleta"].to_string();
                    let cliente = v["razon_social"].as_str().unwrap_or("").replace('"', "\"\"");
                    let total = v["total"].to_string();
                    let estado = v["estado"].as_str().unwrap_or("");
                    let fecha = v["fecha_hora"].as_str().unwrap_or("");
                    csv.push_str(&format!("{boleta},\"{cliente}\",{total},{estado},{fecha}\n"));
                }
            }
            let filename = format!("{}.csv", task.task_id);
            let path = dir.join(&filename);
            tokio::fs::write(&path, csv.into_bytes())
                .await
                .map_err(|e| format!("Error guardando CSV: {e}"))?;
            Ok((
                path.to_string_lossy().into_owned(),
                json!({ "filename": filename, "content_type": "text/csv; charset=utf-8" }),
            ))
        }
        "reporte_financiero_pdf" => {
            let body = compute_reporte_financiero_json(&filters)
                .await
                .map_err(|e| format!("Error consultando finanzas: {e}"))?;
            let data = &body["data"];
            let lines = vec![
                format!("Ingresos totales: Bs {}", data["ingresos"]),
                format!("Egresos totales: Bs {}", data["egresos"]),
                format!("Utilidad neta: Bs {}", data["utilidad_neta"]),
                format!("Movimientos: {}", data["cantidad_movimientos"]),
            ];
            let bytes = render_lines_pdf("Reporte Financiero (Async)", &lines);
            let filename = format!("{}.pdf", task.task_id);
            let path = dir.join(&filename);
            tokio::fs::write(&path, bytes)
                .await
                .map_err(|e| format!("Error guardando PDF: {e}"))?;
            Ok((
                path.to_string_lossy().into_owned(),
                json!({ "filename": filename, "content_type": "application/pdf" }),
            ))
        }
        "backup_database" => {
            let payload = json!({
                "version": "1.0-rust",
                "exported_at": laravel::now().to_string(),
                "roles": Rol::all().await.map_err(|e| e.to_string())?,
                "modulos": Modulo::all().await.map_err(|e| e.to_string())?,
                "inventarios": Inventario::all().await.map_err(|e| e.to_string())?,
                "categoria_inventarios": CategoriaInventario::all().await.map_err(|e| e.to_string())?,
                "productos": Producto::all().await.map_err(|e| e.to_string())?,
                "clientes": Cliente::all().await.map_err(|e| e.to_string())?,
                "metodo_pago": MetodoPago::all().await.map_err(|e| e.to_string())?,
                "cajas": Caja::all().await.map_err(|e| e.to_string())?,
                "ventas": Venta::all().await.map_err(|e| e.to_string())?,
                "detalle_venta": DetalleVenta::all().await.map_err(|e| e.to_string())?,
                "categoria_financiero": CategoriaFinanciero::all().await.map_err(|e| e.to_string())?,
                "movimiento_financiero": MovimientoFinanciero::all().await.map_err(|e| e.to_string())?,
                "configuracion": Configuracion::all().await.map_err(|e| e.to_string())?,
            });
            let bytes = serde_json::to_vec_pretty(&payload).map_err(|e| e.to_string())?;
            let filename = format!("{}.json", task.task_id);
            let path = dir.join(&filename);
            tokio::fs::write(&path, bytes)
                .await
                .map_err(|e| format!("Error guardando respaldo: {e}"))?;
            Ok((
                path.to_string_lossy().into_owned(),
                json!({ "filename": filename, "content_type": "application/json" }),
            ))
        }
        other => Err(format!("Tipo de tarea no soportado: {other}")),
    }
}
