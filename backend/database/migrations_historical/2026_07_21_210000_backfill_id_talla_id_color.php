<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (config('database.default') === 'pgsql') {
            // 1. Insertar colores del catálogo faltantes si no existen
            $coloresNuevos = [
                ['nombre' => 'Marfil', 'codigo_hex' => '#FFFFF0'],
                ['nombre' => 'Rosa Coral', 'codigo_hex' => '#E77B7E'],
                ['nombre' => 'Rosa', 'codigo_hex' => '#FFC0CB'],
                ['nombre' => 'Azul', 'codigo_hex' => '#0000FF'],
                ['nombre' => 'Verde', 'codigo_hex' => '#008000'],
            ];

            foreach ($coloresNuevos as $c) {
                DB::statement("
                    INSERT INTO colores (nombre, codigo_hex, creado_en)
                    VALUES ('{$c['nombre']}', '{$c['codigo_hex']}', now())
                    ON CONFLICT (nombre) DO NOTHING;
                ");
            }

            // 2. Backfill coincidencia directa (case-insensitive + trim)
            DB::statement("
                UPDATE variantes_producto vp
                SET id_color = c.id_color
                FROM colores c
                WHERE lower(trim(vp.color)) = lower(trim(c.nombre))
                  AND vp.id_color IS NULL;
            ");

            DB::statement("
                UPDATE variantes_producto vp
                SET id_talla = t.id_talla
                FROM tallas t
                WHERE lower(trim(vp.talla)) = lower(trim(t.valor))
                  AND vp.id_talla IS NULL;
            ");

            DB::statement("
                UPDATE piezas_unicas pu
                SET id_color = c.id_color
                FROM colores c
                WHERE lower(trim(pu.color)) = lower(trim(c.nombre))
                  AND pu.id_color IS NULL;
            ");

            DB::statement("
                UPDATE piezas_unicas pu
                SET id_talla = t.id_talla
                FROM tallas t
                WHERE lower(trim(pu.talla)) = lower(trim(t.valor))
                  AND pu.id_talla IS NULL;
            ");

            // 3. Mapeo de alias específicos según la Fase 1
            // Alias 'U' -> 'Unitalla'
            DB::statement("
                UPDATE variantes_producto vp
                SET id_talla = t.id_talla
                FROM tallas t
                WHERE vp.talla IN ('U', 'u')
                  AND t.valor = 'Unitalla'
                  AND vp.id_talla IS NULL;
            ");

            DB::statement("
                UPDATE piezas_unicas pu
                SET id_talla = t.id_talla
                FROM tallas t
                WHERE pu.talla IN ('U', 'u')
                  AND t.valor = 'Unitalla'
                  AND pu.id_talla IS NULL;
            ");

            // Alias 'Lila' -> 'Lila / Violeta'
            DB::statement("
                UPDATE variantes_producto vp
                SET id_color = c.id_color
                FROM colores c
                WHERE lower(trim(vp.color)) = 'lila'
                  AND c.nombre = 'Lila / Violeta'
                  AND vp.id_color IS NULL;
            ");

            DB::statement("
                UPDATE piezas_unicas pu
                SET id_color = c.id_color
                FROM colores c
                WHERE lower(trim(pu.color)) = 'lila'
                  AND c.nombre = 'Lila / Violeta'
                  AND pu.id_color IS NULL;
            ");
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (config('database.default') === 'pgsql') {
            DB::statement("UPDATE variantes_producto SET id_talla = NULL, id_color = NULL;");
            DB::statement("UPDATE piezas_unicas SET id_talla = NULL, id_color = NULL;");
        }
    }
};
