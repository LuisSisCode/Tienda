<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('detalle_compras', function (Blueprint $table) {
            $table->integer('id_pieza')->nullable()->after('id_variante');
            $table->foreign('id_pieza')->references('id_pieza')->on('piezas_unicas')->onDelete('restrict');
        });

        if (config('database.default') === 'pgsql') {
            DB::statement("
                ALTER TABLE public.detalle_compras
                ADD CONSTRAINT chk_detalle_compras_origen
                CHECK ((((id_variante IS NOT NULL) AND (id_pieza IS NULL))
                    OR ((id_variante IS NULL) AND (id_pieza IS NOT NULL))));
            ");
        }

        // Asegurar que la categoría financiera exista
        if (DB::table('categoria_financiero')->where('nombre', 'Compra de Inventario')->count() === 0) {
            DB::table('categoria_financiero')->insert([
                'nombre' => 'Compra de Inventario',
                'tipo' => 'egreso',
                'clasificacion' => 'corriente'
            ]);
        }
    }

    public function down(): void
    {
        if (config('database.default') === 'pgsql') {
            DB::statement("ALTER TABLE public.detalle_compras DROP CONSTRAINT IF EXISTS chk_detalle_compras_origen;");
        }

        Schema::table('detalle_compras', function (Blueprint $table) {
            $table->dropForeign(['id_pieza']);
            $table->dropColumn('id_pieza');
        });
    }
};
