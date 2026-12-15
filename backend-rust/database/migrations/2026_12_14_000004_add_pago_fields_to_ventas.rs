use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("ventas", |table| {
            table.decimal("monto_recibido", 12, 2).nullable();
            table.decimal("cambio", 12, 2).nullable();
        })
        .await
}
