use laravel::db::Transaction;
use laravel::db::schema::ReferentialAction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("roles", |table| {
            table.big_increments("id_rol");
            table.string("nombre").length(50).unique();
            table.string("descripcion").length(200).nullable();
        })
        .await?;

    tx.schema()
        .create("modulos", |table| {
            table.big_increments("id_modulo");
            table.string("nombre").length(60).unique();
        })
        .await?;

    tx.schema()
        .create("usuarios", |table| {
            table.big_increments("id_usuario");
            table.string("nombre").length(100);
            table.string("apellidos").length(100);
            table.string("correo").length(150).unique();
            table.string("estado").length(20).default("activo");
            table.timestamp("ultimo_acceso").nullable();
            table.timestamp("creado_en").use_current();
            table.timestamp("actualizado_en").use_current();
            table.string("contrasena").length(255);
            table.boolean("password_changed").default(false);
            table.boolean("mfa_enabled").default(false);
            table.text("google2fa_secret").nullable();
            table.small_integer("intentos_fallidos").default(0);
            table.timestamp("bloqueado_hasta").nullable();
            table.string("cargo").length(80).nullable();
            table.string("codigo_verificacion").length(6).nullable();
            table.timestamp("correo_verificado_en").nullable();
        })
        .await?;

    tx.schema()
        .create("usuario_rol", |table| {
            table.big_integer("id_usuario");
            table.big_integer("id_rol");
            table.primary(["id_usuario", "id_rol"]);
            table
                .foreign("id_usuario")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::Cascade);
            table
                .foreign("id_rol")
                .references("roles", "id_rol")
                .on_delete(ReferentialAction::Restrict);
        })
        .await?;

    tx.schema()
        .create("permisos_rol_modulo", |table| {
            table.big_increments("id_permiso");
            table.big_integer("id_rol");
            table.big_integer("id_modulo");
            table.boolean("puede_ver").default(false);
            table.boolean("puede_crear").default(false);
            table.boolean("puede_editar").default(false);
            table.boolean("puede_eliminar").default(false);
            table.boolean("puede_revertir").default(false);

            table.unique(["id_rol", "id_modulo"]);
            table
                .foreign("id_rol")
                .references("roles", "id_rol")
                .on_delete(ReferentialAction::Cascade);
            table
                .foreign("id_modulo")
                .references("modulos", "id_modulo")
                .on_delete(ReferentialAction::Restrict);
        })
        .await?;

    tx.schema()
        .create("personal_access_tokens", |table| {
            table.id();
            table.big_integer("id_usuario").index();
            table.string("name").length(120);
            table.string("token_hash").length(64).unique();
            table.text("abilities").nullable();
            table.string("key_id").length(64).nullable();
            table.text("pqc_signature").nullable();
            table.timestamp("last_used_at").nullable();
            table.timestamp("expires_at").nullable().index();
            table.timestamp("created_at").use_current();
            table.timestamp("updated_at").use_current();

            table
                .foreign("id_usuario")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::Cascade);
        })
        .await?;

    tx.schema()
        .create("pqc_signing_keys", |table| {
            table.id();
            table.string("key_id").length(64).unique();
            table.string("algorithm").length(32).default("ML-DSA-65");
            table.text("verifying_key_b64");
            table.text("signing_key_enc");
            table.boolean("active").default(true);
            table.timestamp("created_at").use_current();
        })
        .await?;

    tx.schema()
        .create("dispositivos_confiables", |table| {
            table.big_increments("id_dispositivo");
            table.big_integer("id_usuario");
            table.string("device_token_hash").length(64).unique();
            table.string("user_agent").length(500).nullable();
            table.string("ip_registro").length(45).nullable();
            table.text("pqc_signature").nullable();
            table.timestamp("last_used_at").use_current();
            table.timestamp("revoked_at").nullable();
            table.timestamp("creado_en").use_current();
            table.timestamp("actualizado_en").use_current();

            table
                .foreign("id_usuario")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::Cascade);
            table.index(["id_usuario", "revoked_at", "last_used_at"]);
        })
        .await?;

    tx.schema()
        .create("historial_passwords", |table| {
            table.big_increments("id_historial");
            table.big_integer("id_usuario");
            table.string("password_hash").length(255);
            table.timestamp("creado_en").use_current();

            table
                .foreign("id_usuario")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::Cascade);
        })
        .await?;

    tx.schema()
        .create("auditoria_seguridad", |table| {
            table.big_increments("id_auditoria");
            table.timestamp("fecha_hora").use_current();
            table.string("evento").length(50);
            table.string("direccion_ip").length(45);
            table.string("user_agent").length(300);
            table.big_integer("id_usuario_actor").nullable();
            table.big_integer("id_usuario_afectado").nullable();
            table.json("metadatos_adicionales").nullable();

            table
                .foreign("id_usuario_actor")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::SetNull);
            table
                .foreign("id_usuario_afectado")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::SetNull);
        })
        .await?;

    Ok(())
}
