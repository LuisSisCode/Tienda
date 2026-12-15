<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('dispositivos_confiables', function (Blueprint $table) {
            $table->bigIncrements('id_dispositivo');
            $table->integer('id_usuario');
            $table->string('device_token_hash', 64)->unique('idx_dispositivos_token_hash');
            $table->string('user_agent', 500)->nullable();
            $table->string('ip_registro', 45)->nullable();
            $table->timestampTz('last_used_at');
            $table->timestampTz('revoked_at')->nullable();
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->timestampTz('actualizado_en')->default(DB::raw('now()'));

            $table->foreign('id_usuario')->references('id_usuario')->on('usuarios')->onDelete('cascade');
            $table->index(['id_usuario', 'revoked_at', 'last_used_at'], 'idx_dispositivos_usuario_status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('dispositivos_confiables');
    }
};
