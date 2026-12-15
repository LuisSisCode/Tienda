<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('permisos_rol_modulo', function (Blueprint $table) {
            $table->boolean('puede_revertir')->default(false)->after('puede_eliminar');
        });

        // Otorgar el permiso al rol Administrador en el módulo Ventas.
        // Ajusta el nombre del módulo/rol si difieren en tu seeder original.
        DB::statement("
            UPDATE permisos_rol_modulo prm
            SET puede_revertir = true
            FROM roles r, modulos m
            WHERE prm.id_rol = r.id_rol
              AND prm.id_modulo = m.id_modulo
              AND r.nombre ILIKE 'administrador'
              AND m.nombre = 'Ventas'
        ");
    }

    public function down(): void
    {
        Schema::table('permisos_rol_modulo', function (Blueprint $table) {
            $table->dropColumn('puede_revertir');
        });
    }
};