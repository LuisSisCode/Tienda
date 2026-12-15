use laravel::db::Transaction;
use laravel::db::schema::ReferentialAction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("cajas", |table| {
            table.boolean("es_prueba").default(false);
        })
        .await?;

    tx.schema()
        .alter("movimiento_financiero", |table| {
            table.big_integer("id_compra").nullable();
            table.big_integer("id_caja").nullable();
            table.string("subtipo").length(60).nullable();
            table.boolean("anulado").default(false);

            table
                .foreign("id_compra")
                .references("compras", "id_compra")
                .on_delete(ReferentialAction::SetNull);
            table
                .foreign("id_caja")
                .references("cajas", "id_caja")
                .on_delete(ReferentialAction::SetNull);
        })
        .await?;

    Ok(())
}
