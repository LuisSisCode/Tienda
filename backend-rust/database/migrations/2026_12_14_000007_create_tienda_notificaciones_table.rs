use laravel::db::Transaction;
use laravel::db::schema::ReferentialAction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("notificaciones", |table| {
            table.big_increments("id_notificacion");
            table.big_integer("id_usuario").nullable();
            table.string("tipo").length(40).default("info");
            table.string("titulo").length(150);
            table.string("mensaje").length(500);
            table.boolean("leida").default(false);
            table.timestamp("creado_en").use_current();

            table
                .foreign("id_usuario")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::Cascade);

            table.index(["id_usuario", "leida", "creado_en"]);
        })
        .await
}
