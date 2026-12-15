use laravel::db::Transaction;
use laravel::db::schema::ReferentialAction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("metodo_pago", |table| {
            table.big_increments("id_metodo_p");
            table.string("nombre").length(40).unique();
            table.boolean("activo").default(true);
        })
        .await?;

    tx.schema()
        .create("cajas", |table| {
            table.big_increments("id_caja");
            table.big_integer("id_usuario_apertura");
            table.big_integer("id_usuario_cierre").nullable();
            table.decimal("monto_apertura", 12, 2);
            table.decimal("monto_cierre", 12, 2).nullable();
            table.timestamp("fecha_apertura").use_current();
            table.timestamp("fecha_cierre").nullable();
            table.string("estado").length(30).default("abierta");
            table.string("observaciones").length(200).nullable();

            table
                .foreign("id_usuario_apertura")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::Restrict);
            table
                .foreign("id_usuario_cierre")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::SetNull);

            table.index(["estado", "fecha_apertura"]);
        })
        .await?;

    tx.schema()
        .create("ventas", |table| {
            table.big_increments("id_venta");
            table.big_integer("numero_boleta").unique();
            table.big_integer("id_usuario");
            table.big_integer("id_caja");
            table.string("razon_social").length(255).nullable();
            table.big_integer("id_metodo_pago");
            table.string("tipo_venta").length(40).default("contado");
            table.timestamp("fecha_hora").use_current();
            table.decimal("subtotal", 12, 2);
            table.decimal("descuento", 12, 2).default(0);
            table.decimal("total", 12, 2);
            table.string("estado").length(30).default("completada");
            table.timestamp("creado_en").use_current();

            table
                .foreign("id_usuario")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::Restrict);
            table
                .foreign("id_caja")
                .references("cajas", "id_caja")
                .on_delete(ReferentialAction::Restrict);
            table
                .foreign("id_metodo_pago")
                .references("metodo_pago", "id_metodo_p")
                .on_delete(ReferentialAction::Restrict);

            table.index(["estado", "fecha_hora"]);
        })
        .await?;

    tx.schema()
        .create("detalle_venta", |table| {
            table.big_increments("id_detalle_v");
            table.big_integer("id_venta");
            table.big_integer("id_producto");
            table.integer("cantidad");
            table.decimal("precio_unitario", 10, 2);
            table.decimal("subtotal", 12, 2);
            table.boolean("anulado").default(false);
            table.timestamp("fecha_anulacion").nullable();
            table.string("motivo_anulacion").length(255).nullable();

            table
                .foreign("id_venta")
                .references("ventas", "id_venta")
                .on_delete(ReferentialAction::Cascade);
            table
                .foreign("id_producto")
                .references("productos", "id_producto")
                .on_delete(ReferentialAction::Restrict);
        })
        .await?;

    tx.schema()
        .create("categoria_financiero", |table| {
            table.big_increments("id_movimiento");
            table.string("nombre").length(120).unique();
            table.string("tipo").length(30);
            table.string("clasificacion").length(60).nullable();
        })
        .await?;

    tx.schema()
        .create("movimiento_financiero", |table| {
            table.big_increments("id_financiero");
            table.big_integer("id_movimiento");
            table.big_integer("id_usuario");
            table.big_integer("id_venta").nullable();
            table.decimal("monto", 12, 2);
            table.string("descripcion").length(200).nullable();
            table.string("numero_comprobante").length(50).nullable();
            table.timestamp("fecha").use_current();
            table.timestamp("creado_en").use_current();

            table
                .foreign("id_movimiento")
                .references("categoria_financiero", "id_movimiento")
                .on_delete(ReferentialAction::Restrict);
            table
                .foreign("id_usuario")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::Restrict);
            table
                .foreign("id_venta")
                .references("ventas", "id_venta")
                .on_delete(ReferentialAction::SetNull);

            table.index(["fecha", "id_movimiento"]);
        })
        .await?;

    tx.schema()
        .create("configuracion", |table| {
            table.big_increments("id_configuracion");
            table.big_integer("id_usuario").nullable();
            table.string("clave").length(120).unique();
            table.string("valor").length(255);
            table.string("descripcion").length(255).nullable();

            table
                .foreign("id_usuario")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::SetNull);
        })
        .await?;

    tx.schema()
        .create("auditoria", |table| {
            table.big_increments("id_auditoria");
            table.big_integer("id_usuario").nullable();
            table.string("tabla_afectada").length(100);
            table.big_integer("id_registro");
            table.string("accion").length(80);
            table.json("datos_antes").nullable();
            table.json("datos_despues").nullable();
            table.timestamp("fecha").use_current();

            table
                .foreign("id_usuario")
                .references("usuarios", "id_usuario")
                .on_delete(ReferentialAction::SetNull);

            table.index(["tabla_afectada", "fecha"]);
        })
        .await?;

    Ok(())
}
