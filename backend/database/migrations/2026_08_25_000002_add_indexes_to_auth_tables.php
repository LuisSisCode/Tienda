<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Optimizar consultas de historial de contraseñas (NIST SP 800-63B)
        Schema::table('historial_passwords', function (Blueprint $table) {
            $table->index(['id_usuario', 'id_historial'], 'idx_historial_passwords_usuario_id');
        });

        // 2. Optimizar consultas de eventos de auditoría y actividad de seguridad por usuario
        Schema::table('auditoria_seguridad', function (Blueprint $table) {
            $table->index(['id_usuario_afectado', 'fecha_hora'], 'idx_auditoria_usuario_afectado_fecha');
            $table->index(['id_usuario_actor', 'fecha_hora'], 'idx_auditoria_usuario_actor_fecha');
        });
    }

    public function down(): void
    {
        Schema::table('historial_passwords', function (Blueprint $table) {
            $table->dropIndex('idx_historial_passwords_usuario_id');
        });

        Schema::table('auditoria_seguridad', function (Blueprint $table) {
            $table->dropIndex('idx_auditoria_usuario_afectado_fecha');
            $table->dropIndex('idx_auditoria_usuario_actor_fecha');
        });
    }
};
