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
        // 1. Guard contra egresos con clasificacion NULL
        $affected = DB::update("
            UPDATE categoria_financiero 
            SET clasificacion = 'corriente' 
            WHERE tipo = 'egreso' AND clasificacion IS NULL
        ");

        if ($affected > 0) {
            info("Migration notice: {$affected} egreso(s) with NULL classification were updated to 'corriente'.");
        }

        // 2. Imponer CHECK constraint en PostgreSQL
        DB::statement("ALTER TABLE categoria_financiero DROP CONSTRAINT IF EXISTS chk_categoria_financiero_egreso_clasificacion");
        DB::statement("ALTER TABLE categoria_financiero ADD CONSTRAINT chk_categoria_financiero_egreso_clasificacion CHECK (tipo != 'egreso' OR clasificacion IS NOT NULL)");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::statement("
            ALTER TABLE categoria_financiero 
            DROP CONSTRAINT IF EXISTS chk_categoria_financiero_egreso_clasificacion
        ");
    }
};
