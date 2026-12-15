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
        Schema::table('variantes_producto', function (Blueprint $table) {
            $table->integer('id_talla')->nullable();
            $table->integer('id_color')->nullable();

            $table->foreign('id_talla')->references('id_talla')->on('tallas')->onDelete('restrict');
            $table->foreign('id_color')->references('id_color')->on('colores')->onDelete('restrict');

            $table->index('id_talla', 'idx_variantes_id_talla');
            $table->index('id_color', 'idx_variantes_id_color');
        });

        Schema::table('tallas', function (Blueprint $table) {
            $table->index('valor', 'idx_tallas_valor');
            $table->index(['tipo_talla', 'valor'], 'idx_tallas_tipo_valor');
        });

        Schema::table('piezas_unicas', function (Blueprint $table) {
            $table->integer('id_talla')->nullable();
            $table->integer('id_color')->nullable();

            $table->foreign('id_talla')->references('id_talla')->on('tallas')->onDelete('restrict');
            $table->foreign('id_color')->references('id_color')->on('colores')->onDelete('restrict');

            $table->index('id_talla', 'idx_piezas_id_talla');
            $table->index('id_color', 'idx_piezas_id_color');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('piezas_unicas', function (Blueprint $table) {
            $table->dropForeign(['id_color']);
            $table->dropForeign(['id_talla']);

            $table->dropIndex('idx_piezas_id_color');
            $table->dropIndex('idx_piezas_id_talla');

            $table->dropColumn(['id_talla', 'id_color']);
        });

        Schema::table('variantes_producto', function (Blueprint $table) {
            $table->dropForeign(['id_color']);
            $table->dropForeign(['id_talla']);

            $table->dropIndex('idx_variantes_id_color');
            $table->dropIndex('idx_variantes_id_talla');

            $table->dropColumn(['id_talla', 'id_color']);
        });
    }
};
