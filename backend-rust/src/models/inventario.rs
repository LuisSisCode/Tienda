use laravel::model::model;
use laravel::numeric::Decimal;
use laravel::time::Timestamp;

#[model(table = "inventarios")]
pub struct Inventario {
    #[key]
    pub id_inventario: i64,
    pub nombre: String,
    pub foto: Option<String>,
    pub descripcion: Option<String>,
    #[default]
    pub activo: bool,
    #[default]
    pub creado_en: Timestamp,
}

#[model(table = "categoria_inventarios")]
pub struct CategoriaInventario {
    #[key]
    pub id_categoria: i64,
    pub id_inventario: i64,
    pub nombre: String,
    pub descripcion: Option<String>,
    #[default]
    pub activo: bool,
    pub creado_por: Option<i64>,
    pub actualizado_por: Option<i64>,
    #[default]
    pub creado_en: Timestamp,
    #[default]
    pub actualizado_en: Timestamp,
}

#[model(table = "productos")]
pub struct Producto {
    #[key]
    pub id_producto: i64,
    pub id_categoria: i64,
    pub nombre_p: String,
    pub codigo_barra: Option<String>,
    pub foto: Option<String>,
    #[default]
    pub unidad_medida: String,
    pub precio_compra: Option<Decimal>,
    pub precio_venta_base: Decimal,
    #[default]
    pub stock_actual: i32,
    #[default]
    pub stock_minimo: i32,
    #[default]
    pub activo: bool,
    #[default]
    pub creado_en: Timestamp,
    #[default]
    pub actualizado_en: Timestamp,
    pub creado_por: Option<i64>,
    pub actualizado_por: Option<i64>,
}

#[model(table = "compras")]
pub struct Compra {
    #[key]
    pub id_compra: i64,
    pub id_usuario: i64,
    #[default]
    pub fecha_compra: Timestamp,
    pub total: Decimal,
    #[default]
    pub fuente_fondos: String,
    #[default]
    pub estado: String,
    pub anulada_por: Option<i64>,
    pub anulada_en: Option<Timestamp>,
    pub motivo_anulacion: Option<String>,
    #[default]
    pub creado_en: Timestamp,
    #[default]
    pub actualizado_en: Timestamp,
}

#[model(table = "detalle_compras")]
pub struct DetalleCompra {
    #[key]
    pub id_detalle: i64,
    pub id_compra: i64,
    pub id_producto: i64,
    pub cantidad: i32,
    pub precio_unitario: Decimal,
    pub subtotal: Decimal,
}
