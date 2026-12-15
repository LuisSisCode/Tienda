use laravel::auth::Authenticatable;
use laravel::hash::PasswordHash;
use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "usuarios")]
pub struct Usuario {
    #[key]
    pub id_usuario: i64,
    pub nombre: String,
    pub apellidos: String,
    pub correo: String,
    #[default]
    pub estado: String,
    pub ultimo_acceso: Option<Timestamp>,
    #[default]
    pub creado_en: Timestamp,
    #[default]
    pub actualizado_en: Timestamp,
    #[serde(skip)]
    pub contrasena: PasswordHash,
    #[default]
    pub password_changed: bool,
    #[default]
    pub mfa_enabled: bool,
    #[serde(skip)]
    pub google2fa_secret: Option<String>,
    #[default]
    pub intentos_fallidos: i16,
    pub bloqueado_hasta: Option<Timestamp>,
    pub cargo: Option<String>,
    #[serde(skip)]
    pub codigo_verificacion: Option<String>,
    pub correo_verificado_en: Option<Timestamp>,
}

impl Authenticatable for Usuario {
    type Id = i64;
    const LOGIN_FIELD: &'static str = "correo";

    fn auth_id(&self) -> Self::Id {
        self.id_usuario
    }

    fn auth_password(&self) -> Option<&PasswordHash> {
        Some(&self.contrasena)
    }

    fn remember_token(&self) -> Option<&str> {
        None
    }
}

#[model(table = "usuario_rol")]
pub struct UsuarioRol {
    #[key]
    pub id_usuario: i64,
    pub id_rol: i64,
}

#[model(table = "personal_access_tokens")]
pub struct PersonalAccessToken {
    pub id: i64,
    pub id_usuario: i64,
    pub name: String,
    #[serde(skip)]
    pub token_hash: String,
    pub abilities: Option<String>,
    pub key_id: Option<String>,
    pub pqc_signature: Option<String>,
    pub last_used_at: Option<Timestamp>,
    pub expires_at: Option<Timestamp>,
    #[default]
    pub created_at: Timestamp,
    #[default]
    pub updated_at: Timestamp,
}

#[model(table = "pqc_signing_keys")]
pub struct PqcSigningKey {
    pub id: i64,
    pub key_id: String,
    #[default]
    pub algorithm: String,
    pub verifying_key_b64: String,
    #[serde(skip)]
    pub signing_key_enc: String,
    #[default]
    pub active: bool,
    #[default]
    pub created_at: Timestamp,
}

#[model(table = "dispositivos_confiables")]
pub struct DispositivoConfiable {
    #[key]
    pub id_dispositivo: i64,
    pub id_usuario: i64,
    #[serde(skip)]
    pub device_token_hash: String,
    pub user_agent: Option<String>,
    pub ip_registro: Option<String>,
    pub pqc_signature: Option<String>,
    #[default]
    pub last_used_at: Timestamp,
    pub revoked_at: Option<Timestamp>,
    #[default]
    pub creado_en: Timestamp,
    #[default]
    pub actualizado_en: Timestamp,
}

#[model(table = "historial_passwords")]
pub struct HistorialPassword {
    #[key]
    pub id_historial: i64,
    pub id_usuario: i64,
    #[serde(skip)]
    pub password_hash: String,
    #[default]
    pub creado_en: Timestamp,
}

#[model(table = "auditoria_seguridad")]
pub struct AuditoriaSeguridad {
    #[key]
    pub id_auditoria: i64,
    #[default]
    pub fecha_hora: Timestamp,
    pub evento: String,
    pub direccion_ip: String,
    pub user_agent: String,
    pub id_usuario_actor: Option<i64>,
    pub id_usuario_afectado: Option<i64>,
    pub metadatos_adicionales: Option<serde_json::Value>,
}
