use serde_json::{Value, json};

use crate::models::{Modulo, PermisoRolModulo, Rol, Usuario, UsuarioRol};

pub async fn usuario_resource(usuario: &Usuario) -> laravel::Result<Value> {
    let user_roles = UsuarioRol::query()
        .filter(UsuarioRol::id_usuario.eq(usuario.id_usuario))
        .get()
        .await?;

    let role_ids: Vec<i64> = user_roles.iter().map(|ur| ur.id_rol).collect();

    let (role_names, permisos_json) = if role_ids.is_empty() {
        (Vec::<String>::new(), Vec::<Value>::new())
    } else {
        let roles = Rol::query().filter(Rol::id_rol.is_in(role_ids.clone())).get().await?;
        let role_names: Vec<String> = roles.into_iter().map(|r| r.nombre).collect();

        let permisos = PermisoRolModulo::query()
            .filter(PermisoRolModulo::id_rol.is_in(role_ids))
            .get()
            .await?;
        let modulos = Modulo::all().await?;

        let permisos_json: Vec<Value> = permisos
            .into_iter()
            .map(|p| {
                let modulo_nombre = modulos
                    .iter()
                    .find(|m| m.id_modulo == p.id_modulo)
                    .map(|m| m.nombre.as_str());
                json!({
                    "modulo": modulo_nombre,
                    "puede_ver": p.puede_ver,
                    "puede_crear": p.puede_crear,
                    "puede_editar": p.puede_editar,
                    "puede_eliminar": p.puede_eliminar,
                    "puede_revertir": p.puede_revertir,
                })
            })
            .collect();

        (role_names, permisos_json)
    };

    Ok(json!({
        "id_usuario": usuario.id_usuario,
        "nombre": usuario.nombre,
        "apellidos": usuario.apellidos,
        "correo": usuario.correo,
        "cargo": usuario.cargo,
        "estado": usuario.estado,
        "password_changed": usuario.password_changed,
        "correo_verificado_en": usuario.correo_verificado_en.map(|t| t.to_string()),
        "mfa_enabled": usuario.mfa_enabled,
        "bloqueado_hasta": usuario.bloqueado_hasta.map(|t| t.to_string()),
        "ultimo_acceso": usuario.ultimo_acceso.map(|t| t.to_string()),
        "creado_en": usuario.creado_en.to_string(),
        "actualizado_en": usuario.actualizado_en.to_string(),
        "roles": role_names,
        "permisos": permisos_json,
    }))
}

pub async fn rol_resource(rol: &Rol) -> laravel::Result<Value> {
    let permisos = PermisoRolModulo::query()
        .filter(PermisoRolModulo::id_rol.eq(rol.id_rol))
        .get()
        .await?;
    let modulos = Modulo::all().await?;

    let permisos_json: Vec<Value> = permisos
        .into_iter()
        .map(|p| {
            let modulo = modulos.iter().find(|m| m.id_modulo == p.id_modulo).map(|m| {
                json!({
                    "id": m.id_modulo,
                    "nombre": m.nombre,
                })
            });
            json!({
                "id": p.id_permiso,
                "modulo": modulo,
                "puede_ver": p.puede_ver,
                "puede_crear": p.puede_crear,
                "puede_editar": p.puede_editar,
                "puede_eliminar": p.puede_eliminar,
                "puede_revertir": p.puede_revertir,
            })
        })
        .collect();

    Ok(json!({
        "id": rol.id_rol,
        "nombre": rol.nombre,
        "descripcion": rol.descripcion,
        "permisos": permisos_json,
    }))
}
