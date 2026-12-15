use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::http::handlers::admin::responses::{json_error, json_ok_data};
use crate::models::{AsyncTask, Usuario};
use crate::services::task_queue::{SUPPORTED_TASK_TYPES, enqueue_task, process_task_by_id};

#[laravel::input]
#[validate(authenticated)]
pub struct EnqueueTaskInput {
    #[validate(required, max_length(80))]
    pub tipo: String,
    pub version: Option<i32>,
    pub idempotency_key: Option<String>,
    pub payload: Option<Value>,
}

pub async fn store(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<EnqueueTaskInput>,
) -> laravel::Result<Response> {
    let tipo = form.tipo.trim();
    if !SUPPORTED_TASK_TYPES.contains(&tipo) {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Tipo de tarea inválido. Tipos válidos: reporte_ventas_pdf, reporte_ventas_csv, reporte_financiero_pdf, backup_database.",
        ));
    }

    let idemp = form
        .idempotency_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    let (task, created) = enqueue_task(
        actor.id_usuario,
        tipo,
        form.version.unwrap_or(1),
        form.payload.unwrap_or_else(|| json!({})),
        idemp,
    )
    .await?;

    Ok(Response::new((
        StatusCode::ACCEPTED,
        Json(json!({
            "success": true,
            "idempotent_replay": !created,
            "task_id": task.task_id,
            "tipo": task.tipo,
            "version": task.version,
            "estado": task.estado,
            "status_url": format!("/api/admin/tareas/{}", task.task_id),
        })),
    )))
}

pub async fn show(Params(task_id): Params<String>) -> laravel::Result<Response> {
    let Some(task) = AsyncTask::find(task_id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Tarea no encontrada."));
    };

    Ok(json_ok_data(task))
}

pub async fn procesar(Params(task_id): Params<String>) -> laravel::Result<Response> {
    let Some(task) = process_task_by_id(&task_id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Tarea no encontrada."));
    };

    Ok(json_ok_data(task))
}

pub async fn descargar(Params(task_id): Params<String>) -> laravel::Result<Response> {
    let Some(task) = AsyncTask::find(task_id).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Tarea no encontrada."));
    };

    if task.estado != "completado" {
        return Ok(json_error(
            StatusCode::CONFLICT,
            "La tarea aún no ha finalizado o falló.",
        ));
    }

    let Some(ref path) = task.archivo_path else {
        return Ok(json_error(StatusCode::NOT_FOUND, "La tarea no generó archivo."));
    };

    let Ok(bytes) = tokio::fs::read(path).await else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Archivo generado no disponible."));
    };

    let filename = task
        .resultado
        .as_ref()
        .and_then(|r| r.get("filename"))
        .and_then(Value::as_str)
        .unwrap_or("resultado.bin");
    let content_type = task
        .resultado
        .as_ref()
        .and_then(|r| r.get("content_type"))
        .and_then(Value::as_str)
        .unwrap_or("application/octet-stream");

    let disposition = format!("attachment; filename=\"{filename}\"");
    Ok(Response::new((
        StatusCode::OK,
        [
            ("content-type", content_type),
            ("content-disposition", disposition.as_str()),
        ],
        bytes,
    )))
}
