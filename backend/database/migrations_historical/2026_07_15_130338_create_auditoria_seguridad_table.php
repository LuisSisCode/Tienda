<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('auditoria_seguridad', function (Blueprint $table) {
            $table->id('id_auditoria');
            $table->timestampTz('fecha_hora')->useCurrent();
            $table->string('evento', 50);
            $table->string('direccion_ip', 45);
            $table->string('user_agent', 300);
            $table->string('sistema_operativo', 50);
            $table->string('navegador', 50);
            $table->string('dispositivo', 50);
            $table->unsignedInteger('id_usuario_actor')->nullable();
            $table->unsignedInteger('id_usuario_afectado')->nullable();
            $table->jsonb('metadatos_adicionales')->nullable();

            $table->foreign('id_usuario_actor')->references('id_usuario')->on('usuarios')->onDelete('set null');
            $table->foreign('id_usuario_afectado')->references('id_usuario')->on('usuarios')->onDelete('set null');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('auditoria_seguridad');
    }
};
