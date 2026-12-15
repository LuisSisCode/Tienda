<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('categoria_financiero', 'es_sistema')) {
            Schema::table('categoria_financiero', function (Blueprint $table) {
                $table->boolean('es_sistema')->default(false)->after('clasificacion');
            });
        }

        // Marcar categorías del sistema
        $nombresSistema = [
            'Venta de Productos',
            'Alquiler de Prendas',
            'Reversión / Devolución de Venta',
            'Devoluciones y Cambios',
            'Depósito de Garantía (Ingreso)',
            'Devolución de Garantía (Egreso)',
            'Recargos / Multas de Alquiler',
            'Gastos de Limpieza',
            'Compra de Equipos',
            'Retiro de Socios',
            'Compra de Inventario',
        ];

        \Illuminate\Support\Facades\DB::table('categoria_financiero')
            ->whereIn('nombre', $nombresSistema)
            ->update(['es_sistema' => true]);
    }

    public function down(): void
    {
        Schema::table('categoria_financiero', function (Blueprint $table) {
            $table->dropColumn('es_sistema');
        });
    }
};
