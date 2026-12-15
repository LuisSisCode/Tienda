<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ventas', function (Blueprint $table) {
            if (! Schema::hasColumn('ventas', 'cliente_nombre')) {
                $table->string('cliente_nombre', 150)->nullable()->after('id_metodo_pago');
            }
        });
    }

    public function down(): void
    {
        Schema::table('ventas', function (Blueprint $table) {
            if (Schema::hasColumn('ventas', 'cliente_nombre')) {
                $table->dropColumn('cliente_nombre');
            }
        });
    }
};
