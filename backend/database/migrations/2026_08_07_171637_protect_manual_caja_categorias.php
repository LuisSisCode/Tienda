<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $nombresManualCaja = [
            'Retiro Manual de Caja',
            'Ingreso Manual de Caja'
        ];

        \Illuminate\Support\Facades\DB::table('categoria_financiero')
            ->whereIn('nombre', $nombresManualCaja)
            ->update(['es_sistema' => true]);
    }

    public function down(): void
    {
        $nombresManualCaja = [
            'Retiro Manual de Caja',
            'Ingreso Manual de Caja'
        ];

        \Illuminate\Support\Facades\DB::table('categoria_financiero')
            ->whereIn('nombre', $nombresManualCaja)
            ->update(['es_sistema' => false]);
    }
};
