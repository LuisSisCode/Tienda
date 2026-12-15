use laravel::auth::Authenticated;
use laravel::hash::{self, PasswordHash};
use laravel::http::StatusCode;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::validation::ValidRequest;
use rand::RngExt;
use serde_json::json;

use crate::http::handlers::admin::resources::usuario_resource;
use crate::http::handlers::admin::responses::json_error;
use crate::models::{AuditoriaSeguridad, DispositivoConfiable, HistorialPassword, PersonalAccessToken, Usuario};
use crate::services::{mailer, pqc_auth};

#[laravel::input]
#[validate(anyone)]
pub struct LoginInput {
    #[validate(required, email)]
    pub correo: String,
    #[validate(required)]
    pub contrasena: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct ChangePasswordInput {
    #[validate(required)]
    pub contrasena_actual: String,
    #[validate(required, min_length(12), max_length(128))]
    pub nueva_contrasena: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct VerifyMfaInput {
    #[validate(required, min_length(6), max_length(8))]
    pub otp_code: String,
    pub remember_device: Option<bool>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct DisableMfaInput {
    #[validate(required, min_length(6), max_length(8))]
    pub otp_code: String,
    #[validate(required)]
    pub contrasena: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct EmailOnlyInput {
    #[validate(required, email)]
    pub correo: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct VerifyEmailInput {
    #[validate(required, email)]
    pub correo: String,
    #[validate(required, min_length(6), max_length(6))]
    pub codigo: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct ResetPasswordOtpInput {
    #[validate(required, email)]
    pub correo: String,
    #[validate(required, min_length(6), max_length(6))]
    pub codigo: String,
    #[validate(required, min_length(12), max_length(128))]
    pub nueva_contrasena: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct RecoverMasterKeyInput {
    #[validate(required, email)]
    pub correo: String,
    #[validate(required)]
    pub clave_maestra: String,
    #[validate(required, min_length(12), max_length(128))]
    pub nueva_contrasena: String,
}

async fn log_security_event(
    evento: &str,
    request: &Request,
    actor_id: Option<i64>,
    afectado_id: Option<i64>,
    meta: Option<serde_json::Value>,
) {
    let ip = request.ip().to_string();
    let ua = request
        .header("user-agent")
        .unwrap_or("unknown")
        .chars()
        .take(300)
        .collect::<String>();

    let _ = create!(AuditoriaSeguridad {
        evento: evento,
        direccion_ip: ip,
        user_agent: ua,
        id_usuario_actor: actor_id,
        id_usuario_afectado: afectado_id,
        metadatos_adicionales: meta,
    })
    .await;
}

pub async fn login(input: ValidRequest<LoginInput>) -> laravel::Result<Response> {
    let (form, request) = input.into_parts();
    let correo = form.correo.trim().to_lowercase();
    let now: Timestamp = laravel::now().into();

    let Some(mut usuario) = Usuario::first_where(Usuario::correo.eq(&correo)).await? else {
        log_security_event("LOGIN_FAILED", &request, None, None, Some(json!({ "correo": correo }))).await;
        return Ok(json_error(StatusCode::UNAUTHORIZED, "Credenciales inválidas."));
    };

    if let Some(bloqueado) = usuario.bloqueado_hasta
        && bloqueado > now
    {
        return Ok(json_error(
            StatusCode::TOO_MANY_REQUESTS,
            "Cuenta bloqueada temporalmente por múltiples intentos fallidos.",
        ));
    }

    if !hash::check(&form.contrasena, &usuario.contrasena).await {
        let intentos = usuario.intentos_fallidos.saturating_add(1);
        let bloqueado_hasta = if intentos >= 5 {
            Timestamp::from_second(now.as_second() + 15 * 60).ok()
        } else {
            None
        };

        let uid = usuario.id_usuario;
        update!(usuario {
            intentos_fallidos: intentos,
            bloqueado_hasta: bloqueado_hasta,
            actualizado_en: now,
        })
        .await?;

        log_security_event("LOGIN_FAILED", &request, Some(uid), Some(uid), None).await;

        return Ok(json_error(StatusCode::UNAUTHORIZED, "Credenciales inválidas."));
    }

    if usuario.estado != "activo" {
        return Ok(json_error(
            StatusCode::FORBIDDEN,
            "Tu cuenta está inactiva o pendiente de activación.",
        ));
    }

    update!(usuario {
        intentos_fallidos: 0,
        bloqueado_hasta: None::<Timestamp>,
        ultimo_acceso: Some(now),
        actualizado_en: now,
    })
    .await?;

    let trusted_cookie = request.cookie("trusted_device_token");
    let is_trusted_device = if let Some(ref raw_dev) = trusted_cookie {
        let dev_hash = pqc_auth::sha256_hex(raw_dev);
        DispositivoConfiable::query()
            .filter(
                DispositivoConfiable::id_usuario.eq(usuario.id_usuario)
                    & DispositivoConfiable::device_token_hash.eq(dev_hash)
                    & DispositivoConfiable::revoked_at.is_null(),
            )
            .first()
            .await?
            .is_some()
    } else {
        false
    };

    if usuario.mfa_enabled && !is_trusted_device {
        let exp = Timestamp::from_second(now.as_second() + 10 * 60).ok();
        let issued = pqc_auth::issue_pqc_token(usuario.id_usuario, "mfa-challenge", vec!["mfa-verify"], exp).await?;

        return Ok(Response::new(Json(json!({
            "success": true,
            "requires_mfa": true,
            "mfa_token": issued.plain_token,
            "pqc_algorithm": "ML-DSA-65",
            "key_id": issued.record.key_id,
        }))));
    }

    let (abilities, requires_password_change) = if !usuario.password_changed {
        (vec!["password-change"], true)
    } else {
        (vec!["*"], false)
    };

    let exp = Timestamp::from_second(now.as_second() + 7 * 24 * 3600).ok();
    let issued = pqc_auth::issue_pqc_token(usuario.id_usuario, "admin-pqc", abilities, exp).await?;

    log_security_event(
        "LOGIN_SUCCESS",
        &request,
        Some(usuario.id_usuario),
        Some(usuario.id_usuario),
        Some(json!({ "pqc_algorithm": "ML-DSA-65", "key_id": issued.record.key_id })),
    )
    .await;

    let user_json = usuario_resource(&usuario).await?;

    let payload = json!({
        "success": true,
        "requires_password_change": requires_password_change,
        "token": issued.plain_token,
        "token_type": "Bearer",
        "pqc_algorithm": "ML-DSA-65",
        "key_id": issued.record.key_id,
        "usuario": user_json,
    });
    if !requires_password_change {
        let cookie = format!(
            "pqc_session_token={}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800",
            issued.plain_token
        );
        return Ok(Response::new((
            StatusCode::OK,
            [("set-cookie", cookie.as_str())],
            Json(payload),
        )));
    }
    Ok(Response::new(Json(payload)))
}

pub async fn logout(Authenticated(usuario): Authenticated<Usuario>, request: Request) -> laravel::Result<Response> {
    let token = request
        .bearer_token()
        .map(str::to_string)
        .or_else(|| request.cookie("pqc_session_token"));

    if let Some(plain) = token {
        let token_hash = pqc_auth::sha256_hex(&plain);
        if let Some(token_row) =
            PersonalAccessToken::first_where(PersonalAccessToken::token_hash.eq(token_hash)).await?
        {
            token_row.delete().await?;
        }
    }

    log_security_event("LOGOUT", &request, Some(usuario.id_usuario), None, None).await;

    Ok(Response::new((
        StatusCode::OK,
        [(
            "set-cookie",
            "pqc_session_token=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0",
        )],
        Json(json!({
            "success": true,
            "message": "Sesión cerrada con éxito."
        })),
    )))
}

pub async fn me(Authenticated(usuario): Authenticated<Usuario>) -> laravel::Result<Json<serde_json::Value>> {
    let user_json = usuario_resource(&usuario).await?;
    Ok(Json(json!({
        "success": true,
        "usuario": user_json,
    })))
}

pub async fn change_password(
    Authenticated(mut usuario): Authenticated<Usuario>,
    input: ValidRequest<ChangePasswordInput>,
) -> laravel::Result<Response> {
    let (form, request) = input.into_parts();

    if !hash::check(&form.contrasena_actual, &usuario.contrasena).await {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "La contraseña actual es incorrecta.",
        ));
    }

    if hash::check(&form.nueva_contrasena, &usuario.contrasena).await {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "La nueva contraseña no puede ser igual a la contraseña actual.",
        ));
    }

    let historial = HistorialPassword::query()
        .filter(HistorialPassword::id_usuario.eq(usuario.id_usuario))
        .order_by(HistorialPassword::id_historial.desc())
        .limit(5)
        .get()
        .await?;
    for prev in historial {
        let prev_hash = PasswordHash(prev.password_hash);
        if hash::check(&form.nueva_contrasena, &prev_hash).await {
            return Ok(json_error(
                StatusCode::UNPROCESSABLE_ENTITY,
                "No puedes reutilizar una contraseña anterior.",
            ));
        }
    }

    let previous_hash = usuario.contrasena.as_str().to_string();
    let now: Timestamp = laravel::now().into();
    update!(usuario {
        contrasena: form.nueva_contrasena.as_str(),
        password_changed: true,
        actualizado_en: now,
    })
    .await?;

    create!(HistorialPassword {
        id_usuario: usuario.id_usuario,
        password_hash: previous_hash,
    })
    .await?;

    let old_tokens = PersonalAccessToken::query()
        .filter(PersonalAccessToken::id_usuario.eq(usuario.id_usuario))
        .get()
        .await?;
    for tok in old_tokens {
        tok.delete().await?;
    }

    let exp = Timestamp::from_second(now.as_second() + 7 * 24 * 3600).ok();
    let issued = pqc_auth::issue_pqc_token(usuario.id_usuario, "admin-pqc", vec!["*"], exp).await?;

    log_security_event(
        "PASSWORD_CHANGED",
        &request,
        Some(usuario.id_usuario),
        Some(usuario.id_usuario),
        None,
    )
    .await;

    let user_json = usuario_resource(&usuario).await?;

    let cookie = format!(
        "pqc_session_token={}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800",
        issued.plain_token
    );
    Ok(Response::new((
        StatusCode::OK,
        [("set-cookie", cookie.as_str())],
        Json(json!({
            "success": true,
            "message": "Contraseña actualizada con éxito.",
            "token": issued.plain_token,
            "token_type": "Bearer",
            "pqc_algorithm": "ML-DSA-65",
            "usuario": user_json,
        })),
    )))
}

pub async fn register_mfa(Authenticated(mut usuario): Authenticated<Usuario>) -> laravel::Result<Response> {
    if usuario.mfa_enabled {
        return Ok(json_error(
            StatusCode::BAD_REQUEST,
            "El MFA ya está activado. Desactívalo primero.",
        ));
    }

    let secret = pqc_auth::generate_totp_secret_b32();
    let encrypted = pqc_auth::encrypt_secret(secret.as_bytes())?;
    let now: Timestamp = laravel::now().into();
    let correo = usuario.correo.clone();

    update!(usuario {
        google2fa_secret: Some(encrypted),
        actualizado_en: now,
    })
    .await?;

    let otpauth_url = format!("otpauth://totp/Tienda:{correo}?secret={secret}&issuer=Tienda");

    Ok(Response::new(Json(json!({
        "success": true,
        "secret": secret,
        "otpauth_url": otpauth_url,
    }))))
}

pub async fn confirm_mfa_registration(
    Authenticated(mut usuario): Authenticated<Usuario>,
    Valid(form): Valid<VerifyMfaInput>,
) -> laravel::Result<Response> {
    let Some(ref enc_secret) = usuario.google2fa_secret else {
        return Ok(json_error(
            StatusCode::BAD_REQUEST,
            "Primero debes iniciar el registro de MFA.",
        ));
    };

    let secret_bytes = pqc_auth::decrypt_secret(enc_secret)?;
    let secret = String::from_utf8(secret_bytes).map_err(|_| laravel::Error::msg("Invalid TOTP secret encoding"))?;

    if !pqc_auth::verify_totp_code(&secret, form.otp_code.trim()) {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Código OTP inválido o expirado.",
        ));
    }

    let now: Timestamp = laravel::now().into();
    update!(usuario {
        mfa_enabled: true,
        actualizado_en: now,
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Autenticación de dos factores activada con éxito.",
    }))))
}

pub async fn verify_mfa(
    Authenticated(usuario): Authenticated<Usuario>,
    input: ValidRequest<VerifyMfaInput>,
) -> laravel::Result<Response> {
    let (form, request) = input.into_parts();

    let Some(ref enc_secret) = usuario.google2fa_secret else {
        return Ok(json_error(StatusCode::BAD_REQUEST, "MFA no configurado."));
    };

    let secret_bytes = pqc_auth::decrypt_secret(enc_secret)?;
    let secret = String::from_utf8(secret_bytes).map_err(|_| laravel::Error::msg("Invalid TOTP secret encoding"))?;

    if !pqc_auth::verify_totp_code(&secret, form.otp_code.trim()) {
        return Ok(json_error(StatusCode::UNPROCESSABLE_ENTITY, "Código OTP inválido."));
    }

    // Consume single-use MFA challenge token so it cannot be replayed
    if let Some(mfa_plain) = request
        .bearer_token()
        .map(str::to_string)
        .or_else(|| request.cookie("mfa_challenge_token"))
    {
        let mfa_hash = pqc_auth::sha256_hex(&mfa_plain);
        if let Some(mfa_tok) = PersonalAccessToken::first_where(PersonalAccessToken::token_hash.eq(mfa_hash)).await? {
            mfa_tok.delete().await?;
        }
    }

    let (abilities, requires_password_change) = if !usuario.password_changed {
        (vec!["password-change"], true)
    } else {
        (vec!["*"], false)
    };

    let now: Timestamp = laravel::now().into();
    let exp = Timestamp::from_second(now.as_second() + 7 * 24 * 3600).ok();
    let issued = pqc_auth::issue_pqc_token(usuario.id_usuario, "admin-pqc", abilities, exp).await?;

    let mut device_token_out: Option<String> = None;
    if form.remember_device.unwrap_or(false) {
        let mut raw = [0u8; 32];
        rand::rng().fill(&mut raw);
        let plain_dev = hex::encode(raw);
        let dev_hash = pqc_auth::sha256_hex(&plain_dev);
        let (_, sk) = pqc_auth::ensure_active_pqc_key().await?;
        let sig = pqc_auth::sign_device_binding(usuario.id_usuario, &dev_hash, &sk);

        create!(DispositivoConfiable {
            id_usuario: usuario.id_usuario,
            device_token_hash: dev_hash,
            user_agent: request
                .header("user-agent")
                .map(|s| s.chars().take(500).collect::<String>()),
            ip_registro: Some(request.ip().to_string()),
            pqc_signature: Some(sig),
        })
        .await?;

        device_token_out = Some(plain_dev);
    }

    log_security_event(
        "MFA_VERIFIED",
        &request,
        Some(usuario.id_usuario),
        Some(usuario.id_usuario),
        None,
    )
    .await;

    let user_json = usuario_resource(&usuario).await?;

    let payload = json!({
        "success": true,
        "requires_password_change": requires_password_change,
        "token": issued.plain_token,
        "token_type": "Bearer",
        "pqc_algorithm": "ML-DSA-65",
        "trusted_device_token": device_token_out,
        "usuario": user_json,
    });
    if !requires_password_change {
        let cookie = format!(
            "pqc_session_token={}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800",
            issued.plain_token
        );
        return Ok(Response::new((
            StatusCode::OK,
            [("set-cookie", cookie.as_str())],
            Json(payload),
        )));
    }
    Ok(Response::new(Json(payload)))
}

pub async fn disable_mfa(
    Authenticated(mut usuario): Authenticated<Usuario>,
    Valid(form): Valid<DisableMfaInput>,
) -> laravel::Result<Response> {
    if !hash::check(&form.contrasena, &usuario.contrasena).await {
        return Ok(json_error(StatusCode::UNPROCESSABLE_ENTITY, "Contraseña incorrecta."));
    }

    let Some(ref enc_secret) = usuario.google2fa_secret else {
        return Ok(json_error(StatusCode::BAD_REQUEST, "MFA no está activado."));
    };

    let secret_bytes = pqc_auth::decrypt_secret(enc_secret)?;
    let secret = String::from_utf8(secret_bytes).map_err(|_| laravel::Error::msg("Invalid TOTP secret encoding"))?;

    if !pqc_auth::verify_totp_code(&secret, form.otp_code.trim()) {
        return Ok(json_error(StatusCode::UNPROCESSABLE_ENTITY, "Código OTP inválido."));
    }

    let now: Timestamp = laravel::now().into();
    update!(usuario {
        mfa_enabled: false,
        google2fa_secret: None::<String>,
        actualizado_en: now,
    })
    .await?;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "MFA desactivado correctamente.",
    }))))
}

fn generate_otp_6() -> String {
    let n: u32 = rand::rng().random_range(100_000..=999_999);
    n.to_string()
}

pub async fn forgot_password(input: ValidRequest<EmailOnlyInput>) -> laravel::Result<Response> {
    let (form, request) = input.into_parts();
    let correo = form.correo.trim().to_lowercase();

    if let Some(mut usuario) = Usuario::first_where(Usuario::correo.eq(&correo)).await? {
        let otp = generate_otp_6();
        let now: Timestamp = laravel::now().into();
        update!(usuario {
            codigo_verificacion: Some(otp.clone()),
            actualizado_en: now,
        })
        .await?;

        if let Err(err) = mailer::send_text_email(
            &correo,
            "Código de recuperación de contraseña",
            &format!("Tu código OTP de recuperación es: {otp}\n\nSi no solicitaste este código, ignora este mensaje."),
        )
        .await
        {
            tracing::warn!(error = %err, "No se pudo enviar correo de recuperación");
        }

        log_security_event(
            "PASSWORD_RESET_OTP",
            &request,
            Some(usuario.id_usuario),
            Some(usuario.id_usuario),
            None,
        )
        .await;
    }

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Si el correo existe, se generó un código de recuperación.",
    }))))
}

pub async fn reset_password_with_otp(input: ValidRequest<ResetPasswordOtpInput>) -> laravel::Result<Response> {
    let (form, request) = input.into_parts();
    let correo = form.correo.trim().to_lowercase();

    let Some(mut usuario) = Usuario::first_where(Usuario::correo.eq(&correo)).await? else {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Código inválido o expirado.",
        ));
    };

    if usuario.codigo_verificacion.as_deref() != Some(form.codigo.trim()) {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Código inválido o expirado.",
        ));
    }

    if hash::check(&form.nueva_contrasena, &usuario.contrasena).await {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "La nueva contraseña no puede ser igual a la actual.",
        ));
    }

    let prev_hash = usuario.contrasena.as_str().to_string();
    let now: Timestamp = laravel::now().into();
    update!(usuario {
        contrasena: form.nueva_contrasena.as_str(),
        password_changed: true,
        codigo_verificacion: None::<String>,
        intentos_fallidos: 0,
        bloqueado_hasta: None::<Timestamp>,
        actualizado_en: now,
    })
    .await?;

    create!(HistorialPassword {
        id_usuario: usuario.id_usuario,
        password_hash: prev_hash,
    })
    .await?;

    let old_tokens = PersonalAccessToken::query()
        .filter(PersonalAccessToken::id_usuario.eq(usuario.id_usuario))
        .get()
        .await?;
    for tok in old_tokens {
        tok.delete().await?;
    }

    log_security_event(
        "PASSWORD_RESET_SUCCESS",
        &request,
        Some(usuario.id_usuario),
        Some(usuario.id_usuario),
        None,
    )
    .await;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Contraseña restablecida con éxito.",
    }))))
}

pub async fn verify_email(input: ValidRequest<VerifyEmailInput>) -> laravel::Result<Response> {
    let (form, request) = input.into_parts();
    let correo = form.correo.trim().to_lowercase();

    let Some(mut usuario) = Usuario::first_where(Usuario::correo.eq(&correo)).await? else {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Código de verificación inválido.",
        ));
    };

    if usuario.codigo_verificacion.as_deref() != Some(form.codigo.trim()) {
        return Ok(json_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Código de verificación inválido.",
        ));
    }

    let now: Timestamp = laravel::now().into();
    update!(usuario {
        codigo_verificacion: None::<String>,
        correo_verificado_en: Some(now),
        actualizado_en: now,
    })
    .await?;

    log_security_event(
        "EMAIL_VERIFIED",
        &request,
        Some(usuario.id_usuario),
        Some(usuario.id_usuario),
        None,
    )
    .await;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Correo verificado correctamente.",
    }))))
}

pub async fn resend_verification_email(input: ValidRequest<EmailOnlyInput>) -> laravel::Result<Response> {
    let (form, _request) = input.into_parts();
    let correo = form.correo.trim().to_lowercase();

    if let Some(mut usuario) = Usuario::first_where(Usuario::correo.eq(&correo)).await? {
        let otp = generate_otp_6();
        let now: Timestamp = laravel::now().into();
        update!(usuario {
            codigo_verificacion: Some(otp.clone()),
            actualizado_en: now,
        })
        .await?;

        if let Err(err) = mailer::send_text_email(
            &correo,
            "Código de verificación de correo",
            &format!("Tu código de verificación es: {otp}"),
        )
        .await
        {
            tracing::warn!(error = %err, "No se pudo reenviar correo de verificación");
        }
    }

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Si la cuenta existe, se reenvió el código de verificación.",
    }))))
}

pub async fn recover_with_master_key(input: ValidRequest<RecoverMasterKeyInput>) -> laravel::Result<Response> {
    let (form, request) = input.into_parts();
    let expected = std::env::var("ADMIN_MASTER_KEY")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let Some(master_key) = expected else {
        return Ok(json_error(
            StatusCode::SERVICE_UNAVAILABLE,
            "Recuperación con clave maestra no habilitada.",
        ));
    };

    if form.clave_maestra.trim() != master_key {
        log_security_event("MASTER_KEY_RECOVERY_FAILED", &request, None, None, None).await;
        return Ok(json_error(StatusCode::UNAUTHORIZED, "Clave maestra inválida."));
    }

    let correo = form.correo.trim().to_lowercase();
    let Some(mut usuario) = Usuario::first_where(Usuario::correo.eq(&correo)).await? else {
        return Ok(json_error(StatusCode::NOT_FOUND, "Usuario no encontrado."));
    };

    let prev_hash = usuario.contrasena.as_str().to_string();
    let now: Timestamp = laravel::now().into();
    update!(usuario {
        contrasena: form.nueva_contrasena.as_str(),
        password_changed: true,
        intentos_fallidos: 0,
        bloqueado_hasta: None::<Timestamp>,
        actualizado_en: now,
    })
    .await?;

    create!(HistorialPassword {
        id_usuario: usuario.id_usuario,
        password_hash: prev_hash,
    })
    .await?;

    log_security_event(
        "MASTER_KEY_RECOVERY_SUCCESS",
        &request,
        Some(usuario.id_usuario),
        Some(usuario.id_usuario),
        None,
    )
    .await;

    Ok(Response::new(Json(json!({
        "success": true,
        "message": "Cuenta recuperada con éxito.",
    }))))
}

pub async fn resend_login_otp(
    Authenticated(usuario): Authenticated<Usuario>,
) -> laravel::Result<Json<serde_json::Value>> {
    Ok(Json(json!({
        "success": true,
        "message": "Usa el código actual de tu aplicación autenticadora.",
        "correo": usuario.correo,
    })))
}
