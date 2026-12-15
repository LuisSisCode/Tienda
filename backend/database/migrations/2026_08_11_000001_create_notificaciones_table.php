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
        if (!Schema::hasTable('notificaciones')) {
            Schema::create('notificaciones', function (Blueprint $table) {
                $table->bigIncrements('id');
                $table->string('tipo', 50);          // 'stock_low', 'alquiler_expired', 'alquiler_warning', 'caja_closure', 'info'
                $table->string('categoria', 50);     // 'inventario', 'alquileres', 'caja', 'sistema'
                $table->string('titulo', 255);
                $table->text('mensaje');
                $table->boolean('leida')->default(false);
                $table->boolean('descartada')->default(false);
                $table->string('link', 255)->nullable();
                $table->jsonb('meta')->nullable();   // Datos estructurados adicionales
                $table->unsignedBigInteger('usuario_id')->nullable();
                $table->timestamp('fecha_leida')->nullable();
                $table->timestamps();

                $table->foreign('usuario_id')
                      ->references('id_usuario')
                      ->on('usuarios')
                      ->onDelete('cascade');

                $table->index(['categoria', 'leida']);
                $table->index(['usuario_id', 'leida']);
                $table->index('created_at');
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('notificaciones');
    }
};
