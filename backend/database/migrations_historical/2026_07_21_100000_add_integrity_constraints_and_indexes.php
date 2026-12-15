<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (config('database.default') === 'pgsql') {
            // 1. Restricción UNIQUE en usuarios.correo
            DB::statement("ALTER TABLE usuarios ADD CONSTRAINT usuarios_correo_unique UNIQUE (correo);");

            // 2. Índice UNIQUE en piezas_unicas.codigo_barra
            DB::statement("CREATE UNIQUE INDEX idx_piezas_unicas_codigo_barra_unique ON piezas_unicas (codigo_barra);");

            // 3. Restricción CHECK temporal en cajas (sanear datos de prueba corruptos primero)
            DB::statement("UPDATE cajas SET fecha_cierre = fecha_apertura + interval '30 minutes' WHERE fecha_cierre < fecha_apertura;");
            DB::statement("ALTER TABLE cajas ADD CONSTRAINT chk_cajas_fecha_cierre CHECK (fecha_cierre IS NULL OR fecha_cierre >= fecha_apertura);");

            // 4. Restricciones XOR en detalle_venta, fotos_producto y movimiento_financiero
            DB::statement("ALTER TABLE detalle_venta ADD CONSTRAINT chk_detalle_venta_origen CHECK ((id_variante IS NOT NULL)::int + (id_pieza IS NOT NULL)::int = 1);");

            DB::statement("ALTER TABLE fotos_producto ADD CONSTRAINT chk_fotos_producto_origen CHECK ((id_producto IS NOT NULL)::int + (id_variante IS NOT NULL)::int + (id_pieza IS NOT NULL)::int = 1);");

            DB::statement("ALTER TABLE movimiento_financiero ADD CONSTRAINT chk_movimiento_financiero_origen CHECK ((id_venta IS NOT NULL)::int + (id_alquiler IS NOT NULL)::int <= 1);");

            // 5. Ampliación de auditoria.accion a varchar(30)
            DB::statement("ALTER TABLE auditoria ALTER COLUMN accion TYPE varchar(30);");

            // 6. Índices de rendimiento para la tabla auditoria
            DB::statement("CREATE INDEX idx_auditoria_tabla_registro ON auditoria (tabla_afectada, id_registro);");
            DB::statement("CREATE INDEX idx_auditoria_usuario_fecha ON auditoria (id_usuario, fecha DESC);");
            DB::statement("CREATE INDEX idx_auditoria_fecha ON auditoria (fecha DESC);");
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (config('database.default') === 'pgsql') {
            DB::statement("DROP INDEX IF EXISTS idx_auditoria_fecha;");
            DB::statement("DROP INDEX IF EXISTS idx_auditoria_usuario_fecha;");
            DB::statement("DROP INDEX IF EXISTS idx_auditoria_tabla_registro;");

            DB::statement("ALTER TABLE auditoria ALTER COLUMN accion TYPE varchar(10);");

            DB::statement("ALTER TABLE movimiento_financiero DROP CONSTRAINT IF EXISTS chk_movimiento_financiero_origen;");
            DB::statement("ALTER TABLE fotos_producto DROP CONSTRAINT IF EXISTS chk_fotos_producto_origen;");
            DB::statement("ALTER TABLE detalle_venta DROP CONSTRAINT IF EXISTS chk_detalle_venta_origen;");
            DB::statement("ALTER TABLE cajas DROP CONSTRAINT IF EXISTS chk_cajas_fecha_cierre;");

            DB::statement("DROP INDEX IF EXISTS idx_piezas_unicas_codigo_barra_unique;");
            DB::statement("ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_correo_unique;");
        }
    }
};
