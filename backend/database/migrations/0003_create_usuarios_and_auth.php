<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Usuarios
        Schema::create('usuarios', function (Blueprint $table) {
            $table->increments('id_usuario');
            $table->string('nombre', 100);
            $table->string('apellidos', 100);
            $table->string('correo', 150)->unique('usuarios_correo_unique');
            $table->string('estado')->default('activo'); // DB enum: estado_usuario
            $table->timestampTz('ultimo_acceso')->nullable();
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
            $table->timestampTz('actualizado_en')->default(DB::raw('now()'));
            $table->string('contrasena', 255);
            $table->boolean('password_changed')->default(false);
            $table->boolean('mfa_enabled')->default(false);
            $table->text('google2fa_secret')->nullable();
            $table->smallInteger('intentos_fallidos')->default(0);
            $table->timestampTz('bloqueado_hasta')->nullable();
            $table->string('cargo', 80)->nullable();
            $table->string('codigo_verificacion', 6)->nullable();
            $table->timestampTz('correo_verificado_en')->nullable();
            $table->timestampTz('email_verified_at')->nullable();
        });

        // 2. Usuario Rol
        Schema::create('usuario_rol', function (Blueprint $table) {
            $table->integer('id_usuario');
            $table->smallInteger('id_rol');

            $table->primary(['id_usuario', 'id_rol']);
            $table->foreign('id_usuario')->references('id_usuario')->on('usuarios')->onDelete('restrict');
            $table->foreign('id_rol')->references('id_rol')->on('roles')->onDelete('restrict');
        });

        // 3. Permisos Rol Módulo
        Schema::create('permisos_rol_modulo', function (Blueprint $table) {
            $table->increments('id_permiso');
            $table->smallInteger('id_rol');
            $table->smallInteger('id_modulo');
            $table->boolean('puede_ver')->default(false);
            $table->boolean('puede_crear')->default(false);
            $table->boolean('puede_editar')->default(false);
            $table->boolean('puede_eliminar')->default(false);
            $table->boolean('puede_revertir')->default(false);

            $table->foreign('id_rol')->references('id_rol')->on('roles')->onDelete('restrict');
            $table->foreign('id_modulo')->references('id_modulo')->on('modulos')->onDelete('restrict');
        });

        // 4. Personal Access Tokens
        Schema::create('personal_access_tokens', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->string('tokenable_type');
            $table->bigInteger('tokenable_id');
            $table->string('name');
            $table->string('token', 64)->unique();
            $table->text('abilities')->nullable();
            $table->timestamp('last_used_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();

            $table->index(['tokenable_type', 'tokenable_id']);
            $table->index('expires_at');
        });

        // 5. Historial Passwords
        Schema::create('historial_passwords', function (Blueprint $table) {
            $table->increments('id_historial');
            $table->integer('id_usuario');
            $table->string('password_hash', 255);
            $table->timestampTz('creado_en')->default(DB::raw('now()'));

            $table->foreign('id_usuario')->references('id_usuario')->on('usuarios')->onDelete('cascade');
        });

        // 6. Auditoría Seguridad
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
        Schema::dropIfExists('historial_passwords');
        Schema::dropIfExists('personal_access_tokens');
        Schema::dropIfExists('permisos_rol_modulo');
        Schema::dropIfExists('usuario_rol');
        Schema::dropIfExists('usuarios');
    }
};
