<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('devoluciones', function (Blueprint $table) {
            $table->integer('id_caja')->nullable()->change();
        });
    }

    public function down(): void
    {
        if (DB::table('devoluciones')->whereNull('id_caja')->exists()) {
            throw new RuntimeException(
                'No se puede revertir 2026_12_07_000004: existen devoluciones con id_caja NULL (ventas 100% QR sin caja). '
                . 'Asigna un id_caja válido o restaura el respaldo pg_dump en lugar de hacer rollback.'
            );
        }

        Schema::table('devoluciones', function (Blueprint $table) {
            $table->integer('id_caja')->nullable(false)->change();
        });
    }
};
