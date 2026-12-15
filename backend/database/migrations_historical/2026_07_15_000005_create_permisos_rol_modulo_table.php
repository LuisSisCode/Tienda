<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('permisos_rol_modulo', function (Blueprint $table) {
            $table->increments('id_permiso');
            $table->smallInteger('id_rol');
            $table->smallInteger('id_modulo');
            $table->boolean('puede_ver')->default(false);
            $table->boolean('puede_crear')->default(false);
            $table->boolean('puede_editar')->default(false);
            $table->boolean('puede_eliminar')->default(false);
            $table->foreign('id_rol')->references('id_rol')->on('roles')->onDelete('restrict');
            $table->foreign('id_modulo')->references('id_modulo')->on('modulos')->onDelete('restrict');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('permisos_rol_modulo');
    }
};