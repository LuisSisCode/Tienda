<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('compras', function (Blueprint $table) {
            if (!Schema::hasColumn('compras', 'estado')) {
                $table->string('estado', 20)->default('completada')->after('monto_total');
                $table->index('estado', 'idx_compras_estado');
            }
            if (!Schema::hasColumn('compras', 'fecha_anulacion')) {
                $table->timestampTz('fecha_anulacion')->nullable()->after('estado');
            }
            if (!Schema::hasColumn('compras', 'id_usuario_anulacion')) {
                $table->integer('id_usuario_anulacion')->nullable()->after('fecha_anulacion');
                $table->foreign('id_usuario_anulacion')
                    ->references('id_usuario')
                    ->on('usuarios')
                    ->onDelete('restrict');
            }
            if (!Schema::hasColumn('compras', 'motivo_anulacion')) {
                $table->string('motivo_anulacion', 500)->nullable()->after('id_usuario_anulacion');
            }
        });

        Schema::table('detalle_compras', function (Blueprint $table) {
            if (!Schema::hasColumn('detalle_compras', 'anulado')) {
                $table->boolean('anulado')->default(false)->after('subtotal');
                $table->index('anulado', 'idx_detalle_compras_anulado');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('detalle_compras', function (Blueprint $table) {
            if (Schema::hasColumn('detalle_compras', 'anulado')) {
                $table->dropIndex('idx_detalle_compras_anulado');
                $table->dropColumn('anulado');
            }
        });

        Schema::table('compras', function (Blueprint $table) {
            if (Schema::hasColumn('compras', 'id_usuario_anulacion')) {
                $table->dropForeign(['id_usuario_anulacion']);
            }
            if (Schema::hasColumn('compras', 'estado')) {
                $table->dropIndex('idx_compras_estado');
            }
            $table->dropColumn(array_filter([
                Schema::hasColumn('compras', 'motivo_anulacion') ? 'motivo_anulacion' : null,
                Schema::hasColumn('compras', 'id_usuario_anulacion') ? 'id_usuario_anulacion' : null,
                Schema::hasColumn('compras', 'fecha_anulacion') ? 'fecha_anulacion' : null,
                Schema::hasColumn('compras', 'estado') ? 'estado' : null,
            ]));
        });
    }
};
