use laravel::model::model;
use laravel::numeric::Decimal;
use laravel::time::Timestamp;

#[model(table = "categoria_financiero")]
pub struct CategoriaFinanciero {
    #[key]
    pub id_movimiento: i64,
    pub nombre: String,
    pub tipo: String,
    pub clasificacion: Option<String>,
}

#[model(table = "movimiento_financiero")]
pub struct MovimientoFinanciero {
    #[key]
    pub id_financiero: i64,
    pub id_movimiento: i64,
    pub id_usuario: i64,
    pub id_venta: Option<i64>,
    pub id_compra: Option<i64>,
    pub id_caja: Option<i64>,
    pub monto: Decimal,
    pub descripcion: Option<String>,
    pub subtipo: Option<String>,
    pub numero_comprobante: Option<String>,
    #[default]
    pub anulado: bool,
    #[default]
    pub fecha: Timestamp,
    #[default]
    pub creado_en: Timestamp,
}

#[model(table = "configuracion")]
pub struct Configuracion {
    #[key]
    pub id_configuracion: i64,
    pub id_usuario: Option<i64>,
    pub clave: String,
    pub valor: String,
    pub descripcion: Option<String>,
}

#[model(table = "auditoria")]
pub struct Auditoria {
    #[key]
    pub id_auditoria: i64,
    pub id_usuario: Option<i64>,
    pub tabla_afectada: String,
    pub id_registro: i64,
    pub accion: String,
    pub datos_antes: Option<serde_json::Value>,
    pub datos_despues: Option<serde_json::Value>,
    #[default]
    pub fecha: Timestamp,
}

#[model(table = "notificaciones")]
pub struct Notificacion {
    #[key]
    pub id_notificacion: i64,
    pub id_usuario: Option<i64>,
    #[default]
    pub tipo: String,
    pub titulo: String,
    pub mensaje: String,
    #[default]
    pub leida: bool,
    #[default]
    pub creado_en: Timestamp,
}

#[model(table = "async_tasks")]
pub struct AsyncTask {
    #[key]
    pub task_id: String,
    pub idempotency_key: Option<String>,
    pub tipo: String,
    #[default]
    pub version: i32,
    #[default]
    pub estado: String,
    pub payload: serde_json::Value,
    pub resultado: Option<serde_json::Value>,
    pub archivo_path: Option<String>,
    pub error: Option<String>,
    #[default]
    pub intentos: i32,
    #[default]
    pub max_intentos: i32,
    pub id_usuario: i64,
    #[default]
    pub creado_en: Timestamp,
    #[default]
    pub actualizado_en: Timestamp,
}
