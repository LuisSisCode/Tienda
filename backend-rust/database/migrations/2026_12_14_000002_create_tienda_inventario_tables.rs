use laravel::db::Transaction;
use laravel::db::schema::ReferentialAction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("inventarios", |table| {
            table.big_increments("id_inventario");
            table.string("nombre").length(100).unique();
            table.string("foto").length(255).nullable();
            table.string("descripcion").length(500).nullable();
            table.boolean("activo").default(true);
            table.timestamp("creado_en").use_current();
        })
        .await?;

    tx.schema()
        .create("categoria_inventarios", |table| {
            table.big_increments("id_categoria");
            table.big_integer("id_inventario");
            table.string("nombre").length(100);
            table.string("descripcion").length(500).nullable();
            table.boolean("activo").default(true);
            table.big_integer("creado_por").nullable();
            table.big_integer("actualizado_por").nullable();
            table.timestamp("creado_en").use_current();
            table.timestamp("actualizado_en").use_current();

            table.unique(["id_inventario", "nombre"]);
            table
                .foreign("id_inventario")
                .references("inventarios", "id_inventario")
                .on_delete(ReferentialAction::Restrict);
            table
                .foreign("creado_por")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::SetNull);
            table
                .foreign("actualizado_por")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::SetNull);
        })
        .await?;

    tx.schema()
        .create("productos", |table| {
            table.big_increments("id_producto");
            table.big_integer("id_categoria");
            table.string("nombre_p").length(150);
            table.string("codigo_barra").length(50).nullable().unique();
            table.string("foto").length(255).nullable();
            table.string("unidad_medida").length(60).default("unidad");
            table.decimal("precio_compra", 10, 2).nullable();
            table.decimal("precio_venta_base", 10, 2);
            table.integer("stock_actual").default(0);
            table.integer("stock_minimo").default(2);
            table.boolean("activo").default(true);
            table.timestamp("creado_en").use_current();
            table.timestamp("actualizado_en").use_current();
            table.big_integer("creado_por").nullable();
            table.big_integer("actualizado_por").nullable();

            table
                .foreign("id_categoria")
                .references("categoria_inventarios", "id_categoria")
                .on_delete(ReferentialAction::Restrict);
            table
                .foreign("creado_por")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::SetNull);
            table
                .foreign("actualizado_por")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::SetNull);

            table.index(["id_categoria", "activo"]);
        })
        .await?;

    tx.schema()
        .create("compras", |table| {
            table.big_increments("id_compra");
            table.big_integer("id_usuario");
            table.timestamp("fecha_compra").use_current();
            table.decimal("total", 12, 2);
            table.string("fuente_fondos").length(40).default("externo");
            table.string("estado").length(20).default("registrada");
            table.big_integer("anulada_por").nullable();
            table.timestamp("anulada_en").nullable();
            table.string("motivo_anulacion").length(300).nullable();
            table.timestamp("creado_en").use_current();
            table.timestamp("actualizado_en").use_current();

            table
                .foreign("id_usuario")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::Restrict);
            table
                .foreign("anulada_por")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::SetNull);

            table.index(["estado", "fecha_compra"]);
        })
        .await?;

    tx.schema()
        .create("detalle_compras", |table| {
            table.big_increments("id_detalle");
            table.big_integer("id_compra");
            table.big_integer("id_producto");
            table.integer("cantidad");
            table.decimal("precio_unitario", 10, 2);
            table.decimal("subtotal", 12, 2);

            table
                .foreign("id_compra")
                .references("compras", "id_compra")
                .on_delete(ReferentialAction::Cascade);
            table
                .foreign("id_producto")
                .references("productos", "id_producto")
                .on_delete(ReferentialAction::Restrict);
        })
        .await?;

    Ok(())
}
