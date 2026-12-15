use laravel::db::Transaction;
use laravel::db::schema::ReferentialAction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("clientes", |table| {
            table.big_increments("id_cliente");
            table.string("nombre").length(150);
            table.string("telefono").length(30).nullable();
            table.string("cedula_i").length(30).nullable().unique();
            table.string("direccion").length(255).nullable();
            table.boolean("activo").default(true);
            table.timestamp("creado_en").use_current();
        })
        .await?;

    tx.schema()
        .create("venta_pagos", |table| {
            table.big_increments("id_pago");
            table.big_integer("id_venta");
            table.big_integer("id_metodo_pago");
            table.decimal("monto", 12, 2);

            table
                .foreign("id_venta")
                .references("ventas", "id_venta")
                .on_delete(ReferentialAction::Cascade);
            table
                .foreign("id_metodo_pago")
                .references("metodo_pago", "id_metodo_p")
                .on_delete(ReferentialAction::Restrict);
        })
        .await?;

    tx.schema()
        .create("movimientos_caja", |table| {
            table.big_increments("id_movimiento_caja");
            table.big_integer("id_caja");
            table.big_integer("id_usuario");
            table.string("tipo").length(20);
            table.decimal("monto", 12, 2);
            table.string("descripcion").length(200);
            table.timestamp("fecha").use_current();

            table
                .foreign("id_caja")
                .references("cajas", "id_caja")
                .on_delete(ReferentialAction::Cascade);
            table
                .foreign("id_usuario")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::Restrict);

            table.index(["id_caja", "fecha"]);
        })
        .await?;

    tx.schema()
        .create("devoluciones", |table| {
            table.big_increments("id_devolucion");
            table.big_integer("id_venta");
            table.big_integer("id_usuario");
            table.big_integer("id_caja").nullable();
            table.decimal("monto_reembolso", 12, 2);
            table.string("motivo").length(255);
            table.timestamp("fecha_devolucion").use_current();
            table.timestamp("creado_en").use_current();

            table
                .foreign("id_venta")
                .references("ventas", "id_venta")
                .on_delete(ReferentialAction::Restrict);
            table
                .foreign("id_usuario")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::Restrict);
            table
                .foreign("id_caja")
                .references("cajas", "id_caja")
                .on_delete(ReferentialAction::SetNull);

            table.index(["id_venta", "fecha_devolucion"]);
        })
        .await?;

    tx.schema()
        .create("detalle_devoluciones", |table| {
            table.big_increments("id_detalle_d");
            table.big_integer("id_devolucion");
            table.big_integer("id_detalle_v");
            table.big_integer("id_producto");
            table.integer("cantidad");
            table.decimal("monto_devuelto", 12, 2);

            table
                .foreign("id_devolucion")
                .references("devoluciones", "id_devolucion")
                .on_delete(ReferentialAction::Cascade);
            table
                .foreign("id_detalle_v")
                .references("detalle_venta", "id_detalle_v")
                .on_delete(ReferentialAction::Restrict);
            table
                .foreign("id_producto")
                .references("productos", "id_producto")
                .on_delete(ReferentialAction::Restrict);
        })
        .await?;

    Ok(())
}
