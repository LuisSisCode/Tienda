<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        $adminId = DB::table('usuarios')->where('id_usuario', 1)->exists() ? 1 : null;

        DB::table('configuracion')->updateOrInsert(
            ['clave' => 'nombre_tienda'],
            [
                'valor' => 'GIANNA MODA',
                'descripcion' => 'Nombre comercial de la tienda para boletas y facturas',
                'id_usuario' => $adminId,
                'actualizado_en' => now(),
            ]
        );
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        $adminId = DB::table('usuarios')->where('id_usuario', 1)->exists() ? 1 : null;

        DB::table('configuracion')->updateOrInsert(
            ['clave' => 'nombre_tienda'],
            [
                'valor' => 'GIANNA BOUTIQUE',
                'descripcion' => 'Nombre comercial de la tienda para boletas y facturas',
                'id_usuario' => $adminId,
                'actualizado_en' => now(),
            ]
        );
    }
};
