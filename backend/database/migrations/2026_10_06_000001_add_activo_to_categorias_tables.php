<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Agrega la columna `activo` a categoria_inventarios y categoria_financiero
 * para soportar la desactivación lógica (soft delete) con trazabilidad de auditoría.
 * Los registros existentes quedan activos por defecto.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['categoria_inventarios', 'categoria_financiero'] as $tabla) {
            if (!Schema::hasColumn($tabla, 'activo')) {
                Schema::table($tabla, function (Blueprint $table) {
                    $table->boolean('activo')->default(true);
                    $table->index('activo');
                });
            }
        }
    }

    public function down(): void
    {
        foreach (['categoria_inventarios', 'categoria_financiero'] as $tabla) {
            if (Schema::hasColumn($tabla, 'activo')) {
                Schema::table($tabla, function (Blueprint $table) {
                    $table->dropIndex(['activo']);
                    $table->dropColumn('activo');
                });
            }
        }
    }
};
