use laravel::model::model;
use laravel::numeric::Decimal;
use laravel::time::Timestamp;

#[model(table = "metodo_pago")]
pub struct MetodoPago {
    #[key]
    pub id_metodo_p: i64,
    pub nombre: String,
    #[default]
    pub activo: bool,
}

#[model(table = "cajas")]
pub struct Caja {
    #[key]
    pub id_caja: i64,
    pub id_usuario_apertura: i64,
    pub id_usuario_cierre: Option<i64>,
    pub monto_apertura: Decimal,
    pub monto_cierre: Option<Decimal>,
    #[default]
    pub fecha_apertura: Timestamp,
    pub fecha_cierre: Option<Timestamp>,
    #[default]
    pub estado: String,
    pub observaciones: Option<String>,
    #[default]
    pub es_prueba: bool,
}

#[model(table = "ventas")]
pub struct Venta {
    #[key]
    pub id_venta: i64,
    pub numero_boleta: i64,
    pub id_usuario: i64,
    pub id_caja: i64,
    pub razon_social: Option<String>,
    pub id_metodo_pago: i64,
    #[default]
    pub tipo_venta: String,
    #[default]
    pub fecha_hora: Timestamp,
    pub subtotal: Decimal,
    #[default]
    pub descuento: Decimal,
    pub total: Decimal,
    pub monto_recibido: Option<Decimal>,
    pub cambio: Option<Decimal>,
    #[default]
    pub estado: String,
    #[default]
    pub creado_en: Timestamp,
}

#[model(table = "detalle_venta")]
pub struct DetalleVenta {
    #[key]
    pub id_detalle_v: i64,
    pub id_venta: i64,
    pub id_producto: i64,
    pub cantidad: i32,
    pub precio_unitario: Decimal,
    pub subtotal: Decimal,
    #[default]
    pub anulado: bool,
    pub fecha_anulacion: Option<Timestamp>,
    pub motivo_anulacion: Option<String>,
}

#[model(table = "clientes")]
pub struct Cliente {
    #[key]
    pub id_cliente: i64,
    pub nombre: String,
    pub telefono: Option<String>,
    pub cedula_i: Option<String>,
    pub direccion: Option<String>,
    #[default]
    pub activo: bool,
    #[default]
    pub creado_en: Timestamp,
}

#[model(table = "venta_pagos")]
pub struct VentaPago {
    #[key]
    pub id_pago: i64,
    pub id_venta: i64,
    pub id_metodo_pago: i64,
    pub monto: Decimal,
}

#[model(table = "movimientos_caja")]
pub struct MovimientoCaja {
    #[key]
    pub id_movimiento_caja: i64,
    pub id_caja: i64,
    pub id_usuario: i64,
    pub tipo: String,
    pub monto: Decimal,
    pub descripcion: String,
    #[default]
    pub fecha: Timestamp,
}

#[model(table = "devoluciones")]
pub struct Devolucion {
    #[key]
    pub id_devolucion: i64,
    pub id_venta: i64,
    pub id_usuario: i64,
    pub id_caja: Option<i64>,
    pub monto_reembolso: Decimal,
    pub motivo: String,
    #[default]
    pub fecha_devolucion: Timestamp,
    #[default]
    pub creado_en: Timestamp,
}

#[model(table = "detalle_devoluciones")]
pub struct DetalleDevolucion {
    #[key]
    pub id_detalle_d: i64,
    pub id_devolucion: i64,
    pub id_detalle_v: i64,
    pub id_producto: i64,
    pub cantidad: i32,
    pub monto_devuelto: Decimal,
}
