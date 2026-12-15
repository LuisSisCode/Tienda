use laravel::db::seeder;
use laravel::model::create;

use crate::models::{CategoriaFinanciero, MetodoPago, Modulo, PermisoRolModulo, Rol, User, Usuario, UsuarioRol};

pub const DEFAULT_MODULOS: &[&str] = &[
    "Inventario",
    "Ventas",
    "Finanzas",
    "Usuarios",
    "RolesPermisos",
    "Configuracion",
];

pub async fn seed_rbac_defaults() -> laravel::Result<Rol> {
    let mut modulo_ids = Vec::new();
    for nombre in DEFAULT_MODULOS {
        let modulo = if let Some(m) = Modulo::first_where(Modulo::nombre.eq(*nombre)).await? {
            m
        } else {
            create!(Modulo { nombre: *nombre }).await?
        };
        modulo_ids.push(modulo.id_modulo);
    }

    let admin_rol = if let Some(r) = Rol::first_where(Rol::nombre.eq("Administrador")).await? {
        r
    } else {
        create!(Rol {
            nombre: "Administrador",
            descripcion: Some("Acceso total al sistema".to_string()),
        })
        .await?
    };

    for id_modulo in modulo_ids {
        let exists = PermisoRolModulo::query()
            .filter(PermisoRolModulo::id_rol.eq(admin_rol.id_rol) & PermisoRolModulo::id_modulo.eq(id_modulo))
            .first()
            .await?
            .is_some();

        if !exists {
            create!(PermisoRolModulo {
                id_rol: admin_rol.id_rol,
                id_modulo: id_modulo,
                puede_ver: true,
                puede_crear: true,
                puede_editar: true,
                puede_eliminar: true,
                puede_revertir: true,
            })
            .await?;
        }
    }

    for nombre in ["Efectivo", "QR", "Tarjeta"] {
        if MetodoPago::first_where(MetodoPago::nombre.eq(nombre)).await?.is_none() {
            create!(MetodoPago {
                nombre: nombre,
                activo: true,
            })
            .await?;
        }
    }

    for (nombre, tipo, clasificacion) in [
        ("Venta de productos", "ingreso", "operativo"),
        ("Compra de mercadería", "egreso", "operativo"),
        ("Gasto operativo", "egreso", "administrativo"),
    ] {
        if CategoriaFinanciero::first_where(CategoriaFinanciero::nombre.eq(nombre))
            .await?
            .is_none()
        {
            create!(CategoriaFinanciero {
                nombre: nombre,
                tipo: tipo,
                clasificacion: Some(clasificacion.to_string()),
            })
            .await?;
        }
    }

    Ok(admin_rol)
}

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    if User::first_where(User::email.eq("test@example.com")).await?.is_none() {
        create!(User::factory() {
            name: "Test User",
            email: "test@example.com",
        })
        .await?;
    }

    let admin_rol = seed_rbac_defaults().await?;

    if Usuario::first_where(Usuario::correo.eq("admin@tienda.local"))
        .await?
        .is_none()
    {
        let admin = create!(Usuario {
            nombre: "Admin",
            apellidos: "Principal",
            correo: "admin@tienda.local",
            contrasena: "AdminPqc2026!",
            estado: "activo",
            password_changed: true,
            cargo: Some("Administrador".to_string()),
        })
        .await?;

        create!(UsuarioRol {
            id_usuario: admin.id_usuario,
            id_rol: admin_rol.id_rol,
        })
        .await?;
    }

    Ok(())
}
