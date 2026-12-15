use laravel::db::Transaction;
use laravel::db::schema::ReferentialAction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("async_tasks", |table| {
            table.string("task_id").length(64).primary();
            table.string("idempotency_key").length(120).nullable().unique();
            table.string("tipo").length(80);
            table.integer("version").default(1);
            table.string("estado").length(20).default("pendiente");
            table.json("payload");
            table.json("resultado").nullable();
            table.string("archivo_path").length(255).nullable();
            table.text("error").nullable();
            table.integer("intentos").default(0);
            table.integer("max_intentos").default(3);
            table.big_integer("id_usuario");
            table.timestamp("creado_en").use_current();
            table.timestamp("actualizado_en").use_current();

            table
                .foreign("id_usuario")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::Cascade);

            table.index(["estado", "creado_en"]);
        })
        .await
}
