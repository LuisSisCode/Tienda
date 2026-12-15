<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('historial_passwords', function (Blueprint $table) {
            $table->id('id_historial');
            $table->unsignedInteger('id_usuario');
            $table->string('password_hash', 255);
            $table->timestampTz('creado_en')->useCurrent();

            $table->foreign('id_usuario')->references('id_usuario')->on('usuarios')->onDelete('cascade');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('historial_passwords');
    }
};
