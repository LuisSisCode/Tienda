<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Agrega el campo fuente_fondos a compras para distinguir si el dinero
 * viene de la caja física, del capital propio de la dueña, o es un
 * crédito del proveedor.
 * Solo las compras con fuente 'caja' descuentan del saldo de caja.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('compras', function (Blueprint $table) {
            // Valores: 'caja' | 'capital_propio' | 'credito_proveedor'
            $table->string('fuente_fondos', 30)->default('caja')->after('metodo_pago');
        });
    }

    public function down(): void
    {
        Schema::table('compras', function (Blueprint $table) {
            $table->dropColumn('fuente_fondos');
        });
    }
};
