use laravel::model::model;

#[model(table = "roles")]
pub struct Rol {
    #[key]
    pub id_rol: i64,
    pub nombre: String,
    pub descripcion: Option<String>,
}

#[model(table = "modulos")]
pub struct Modulo {
    #[key]
    pub id_modulo: i64,
    pub nombre: String,
}

#[model(table = "permisos_rol_modulo")]
pub struct PermisoRolModulo {
    #[key]
    pub id_permiso: i64,
    pub id_rol: i64,
    pub id_modulo: i64,
    #[default]
    pub puede_ver: bool,
    #[default]
    pub puede_crear: bool,
    #[default]
    pub puede_editar: bool,
    #[default]
    pub puede_eliminar: bool,
    #[default]
    pub puede_revertir: bool,
}
