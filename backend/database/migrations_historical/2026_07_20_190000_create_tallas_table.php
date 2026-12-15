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
        Schema::create('tallas', function (Blueprint $table) {
            $table->increments('id_talla');
            $table->string('tipo_talla', 50);
            $table->string('valor', 20);
            $table->timestampTz('creado_en')->default(DB::raw('now()'));
        });

        // Seed sizes catalog
        $tallas = [];

        // Ropa (Letras)
        foreach (['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'] as $v) {
            $tallas[] = ['tipo_talla' => 'Ropa (Letras)', 'valor' => $v];
        }

        // Ropa Brasil
        foreach (['PP', 'P', 'M', 'G', 'GG', 'XGG', 'EXG'] as $v) {
            $tallas[] = ['tipo_talla' => 'Ropa Brasil', 'valor' => $v];
        }

        // Ropa Numérica
        for ($i = 30; $i <= 64; $i += 2) {
            $tallas[] = ['tipo_talla' => 'Ropa Numérica', 'valor' => (string)$i];
        }

        // Jeans
        for ($i = 24; $i <= 44; $i += 2) {
            $tallas[] = ['tipo_talla' => 'Jeans', 'valor' => (string)$i];
        }

        // Calzado
        for ($i = 33; $i <= 48; $i++) {
            $tallas[] = ['tipo_talla' => 'Calzado', 'valor' => (string)$i];
        }

        // Brasier (Contorno)
        for ($i = 30; $i <= 56; $i += 2) {
            $tallas[] = ['tipo_talla' => 'Brasier (Contorno)', 'valor' => (string)$i];
        }

        // Brasier (Copa)
        foreach (['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'E', 'F', 'G', 'H'] as $v) {
            $tallas[] = ['tipo_talla' => 'Brasier (Copa)', 'valor' => $v];
        }

        // Fajas
        foreach (['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', '6XL', '7XL', '8XL'] as $v) {
            $tallas[] = ['tipo_talla' => 'Fajas', 'valor' => $v];
        }

        // Unitalla
        foreach (['Única', 'Unitalla', 'Ajustable', 'Universal', 'One Size'] as $v) {
            $tallas[] = ['tipo_talla' => 'Unitalla', 'valor' => $v];
        }

        foreach ($tallas as $t) {
            DB::table('tallas')->insert(array_merge($t, ['creado_en' => now()]));
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('tallas');
    }
};
