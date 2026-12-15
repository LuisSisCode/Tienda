use laravel::db::{self, Transaction};

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::query!(
        tx,
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_cajas_unica_abierta ON cajas (estado) WHERE estado = 'abierta'"
    )
    .statement()
    .await?;

    Ok(())
}
