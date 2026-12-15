use lettre::message::header::ContentType;
use lettre::transport::smtp::authentication::Credentials;
use lettre::{AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor};

/// Envía un correo electrónico vía SMTP si `MAIL_HOST` está configurado (y `MAIL_MAILER != "log"`).
/// En entornos locales o de prueba sin SMTP configurado, registra el envío de forma segura sin fallar.
pub async fn send_text_email(to_email: &str, subject: &str, body: &str) -> Result<bool, String> {
    let mailer_mode = std::env::var("MAIL_MAILER").unwrap_or_else(|_| "log".to_string());
    let host = std::env::var("MAIL_HOST").unwrap_or_default();

    if mailer_mode.eq_ignore_ascii_case("log") || host.trim().is_empty() {
        tracing::info!(to = %to_email, subject = %subject, "MAIL_MAILER=log (envío SMTP omitido en entorno local)");
        return Ok(false);
    }

    let from_addr = std::env::var("MAIL_FROM_ADDRESS").unwrap_or_else(|_| "no-reply@tienda.local".to_string());
    let from_name = std::env::var("MAIL_FROM_NAME").unwrap_or_else(|_| "Tienda Admin".to_string());

    let from_mailbox = format!("{from_name} <{from_addr}>")
        .parse()
        .map_err(|e| format!("Remitente inválido: {e}"))?;
    let to_mailbox = to_email.parse().map_err(|e| format!("Destinatario inválido: {e}"))?;

    let email = Message::builder()
        .from(from_mailbox)
        .to(to_mailbox)
        .subject(subject)
        .header(ContentType::TEXT_PLAIN)
        .body(body.to_string())
        .map_err(|e| format!("Error construyendo correo: {e}"))?;

    let port: u16 = std::env::var("MAIL_PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(587);

    let mut builder = AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(host.trim())
        .map_err(|e| format!("Error configurando relay SMTP: {e}"))?
        .port(port);

    if let (Ok(user), Ok(pass)) = (std::env::var("MAIL_USERNAME"), std::env::var("MAIL_PASSWORD"))
        && !user.trim().is_empty()
    {
        builder = builder.credentials(Credentials::new(user, pass));
    }

    let transport = builder.build();
    transport
        .send(email)
        .await
        .map_err(|e| format!("Error enviando correo SMTP: {e}"))?;

    Ok(true)
}
