use base64::Engine as _;
use base64::engine::general_purpose::STANDARD as BASE64;
use laravel::auth::Authenticated;
use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::prelude::*;
use ml_dsa::{Keypair, MlDsa65, Signature, Signer};
use serde_json::{Value, json};

use crate::models::{Configuracion, Usuario};
use crate::services::pqc_auth;

const HARDWARE_CONFIG_KEY: &str = "hardware_printer_config";

#[laravel::input]
#[validate(authenticated)]
pub struct HardwareConfigInput {
    pub printer_name: Option<String>,
    pub paper_width_mm: Option<i32>,
    pub auto_print: Option<bool>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct DefaultPrinterInput {
    #[validate(required, max_length(150))]
    pub printer_name: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct PreparePrintInput {
    #[validate(required)]
    pub contenido: String,
    pub printer_name: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct QzSignInput {
    #[validate(required)]
    pub to_sign: String,
}

pub async fn get_printers() -> Json<Value> {
    let mut printers: Vec<String> = Vec::new();
    #[cfg(target_os = "windows")]
    {
        if let Ok(out) = tokio::process::Command::new("powershell")
            .args([
                "-NoProfile",
                "-Command",
                "Get-Printer | Select-Object -ExpandProperty Name",
            ])
            .output()
            .await
            && out.status.success()
        {
            let text = String::from_utf8_lossy(&out.stdout);
            printers = text
                .lines()
                .map(str::trim)
                .filter(|l| !l.is_empty())
                .map(str::to_string)
                .collect();
        }
    }

    Json(json!({
        "success": true,
        "data": printers,
    }))
}

pub async fn get_config() -> laravel::Result<Json<Value>> {
    let row = Configuracion::first_where(Configuracion::clave.eq(HARDWARE_CONFIG_KEY)).await?;
    let parsed: Value = row
        .and_then(|c| serde_json::from_str(&c.valor).ok())
        .unwrap_or_else(|| {
            json!({
                "printer_name": null,
                "paper_width_mm": 80,
                "auto_print": false,
            })
        });

    Ok(Json(json!({
        "success": true,
        "data": parsed,
    })))
}

pub async fn save_config(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<HardwareConfigInput>,
) -> laravel::Result<Json<Value>> {
    let payload = json!({
        "printer_name": form.printer_name,
        "paper_width_mm": form.paper_width_mm.unwrap_or(80),
        "auto_print": form.auto_print.unwrap_or(false),
    });
    let val_str = serde_json::to_string(&payload).unwrap_or_else(|_| "{}".to_string());

    if let Some(mut existing) = Configuracion::first_where(Configuracion::clave.eq(HARDWARE_CONFIG_KEY)).await? {
        update!(existing {
            id_usuario: Some(actor.id_usuario),
            valor: val_str,
        })
        .await?;
    } else {
        create!(Configuracion {
            id_usuario: Some(actor.id_usuario),
            clave: HARDWARE_CONFIG_KEY,
            valor: val_str,
            descripcion: Some("Configuración de impresora térmica".to_string()),
        })
        .await?;
    }

    Ok(Json(json!({
        "success": true,
        "message": "Configuración de hardware guardada.",
        "data": payload,
    })))
}

pub async fn set_default_printer(
    Authenticated(actor): Authenticated<Usuario>,
    Valid(form): Valid<DefaultPrinterInput>,
) -> laravel::Result<Json<Value>> {
    let payload = json!({
        "printer_name": form.printer_name.trim(),
        "paper_width_mm": 80,
        "auto_print": true,
    });
    let val_str = serde_json::to_string(&payload).unwrap_or_else(|_| "{}".to_string());

    if let Some(mut existing) = Configuracion::first_where(Configuracion::clave.eq(HARDWARE_CONFIG_KEY)).await? {
        update!(existing {
            id_usuario: Some(actor.id_usuario),
            valor: val_str,
        })
        .await?;
    } else {
        create!(Configuracion {
            id_usuario: Some(actor.id_usuario),
            clave: HARDWARE_CONFIG_KEY,
            valor: val_str,
            descripcion: Some("Configuración de impresora térmica".to_string()),
        })
        .await?;
    }

    Ok(Json(json!({
        "success": true,
        "message": "Impresora predeterminada actualizada.",
        "data": payload,
    })))
}

pub async fn prepare_print(Valid(form): Valid<PreparePrintInput>) -> Json<Value> {
    Json(json!({
        "success": true,
        "data": {
            "printer_name": form.printer_name,
            "bytes_len": form.contenido.len(),
            "ready": true,
        },
    }))
}

pub async fn clear_print_queue() -> Json<Value> {
    Json(json!({
        "success": true,
        "message": "Cola de impresión limpia.",
    }))
}

pub async fn sign_qz(Valid(form): Valid<QzSignInput>) -> laravel::Result<Response> {
    let (key_id, sk) = pqc_auth::ensure_active_pqc_key().await?;
    let sig: Signature<MlDsa65> = sk.sign(form.to_sign.as_bytes());
    let signature_b64 = BASE64.encode(sig.encode().as_slice());

    Ok(Response::new(Json(json!({
        "success": true,
        "algorithm": "ML-DSA-65",
        "key_id": key_id,
        "signature": signature_b64,
    }))))
}

pub async fn get_qz_cert() -> laravel::Result<Response> {
    let (_, sk) = pqc_auth::ensure_active_pqc_key().await?;
    let vk_b64 = BASE64.encode(sk.verifying_key().encode().as_slice());

    Ok(Response::new((
        StatusCode::OK,
        Json(json!({
            "success": true,
            "algorithm": "ML-DSA-65",
            "verifying_key_b64": vk_b64,
        })),
    )))
}
