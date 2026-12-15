<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Configuración
        Schema::create('configuracion', function (Blueprint $table) {
            $table->increments('id_configuracion');
            $table->string('clave', 50);
            $table->text('valor')->nullable();
            $table->string('descripcion', 200)->nullable();
            $table->integer('id_usuario')->nullable();
            $table->timestampTz('actualizado_en')->default(DB::raw('now()'));

            $table->foreign('id_usuario')->references('id_usuario')->on('usuarios')->onDelete('restrict');
        });

        // 2. Auditoría
        Schema::create('auditoria', function (Blueprint $table) {
            $table->bigIncrements('id_auditoria');
            $table->integer('id_usuario')->nullable();
            $table->string('tabla_afectada', 50);
            $table->bigInteger('id_registro');
            $table->string('accion', 30);
            $table->jsonb('datos_antes')->nullable();
            $table->jsonb('datos_despues')->nullable();
            $table->timestampTz('fecha')->default(DB::raw('now()'));

            $table->foreign('id_usuario')->references('id_usuario')->on('usuarios')->onDelete('restrict');
            $table->index('tabla_afectada', 'idx_auditoria_tabla_registro'); // B-Tree compuesto (tabla_afectada, id_registro)
        });

        if (config('database.default') === 'pgsql') {
            DB::statement("DROP INDEX IF EXISTS idx_auditoria_tabla_registro;");
            DB::statement("CREATE INDEX idx_auditoria_tabla_registro ON public.auditoria USING btree (tabla_afectada, id_registro);");
            DB::statement("CREATE INDEX idx_auditoria_fecha ON public.auditoria USING btree (fecha DESC);");
            DB::statement("CREATE INDEX idx_auditoria_usuario_fecha ON public.auditoria USING btree (id_usuario, fecha DESC);");
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('auditoria');
        Schema::dropIfExists('configuracion');
    }
};
