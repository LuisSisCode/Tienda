<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;
use App\Services\RolService;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // 1. Crear el módulo Compras si no existe
        $modulo = DB::table('modulos')->where('nombre', 'Compras')->first();
        if (!$modulo) {
            $idModulo = DB::table('modulos')->insertGetId([
                'nombre' => 'Compras',
            ], 'id_modulo');
        } else {
            $idModulo = $modulo->id_modulo;
        }

        // 2. Obtener IDs de roles
        $adminRol = DB::table('roles')->where('nombre', 'Administrador')->first();
        $encargadoRol = DB::table('roles')->where('nombre', 'Encargado')->first();

        // 3. Asignar permisos a Administrador
        if ($adminRol) {
            $existeAdmin = DB::table('permisos_rol_modulo')
                ->where('id_rol', $adminRol->id_rol)
                ->where('id_modulo', $idModulo)
                ->exists();

            if (!$existeAdmin) {
                DB::table('permisos_rol_modulo')->insert([
                    'id_rol'         => $adminRol->id_rol,
                    'id_modulo'      => $idModulo,
                    'puede_ver'      => true,
                    'puede_crear'    => true,
                    'puede_editar'   => true,
                    'puede_eliminar' => true,
                    'puede_revertir' => true,
                ]);
            } else {
                DB::table('permisos_rol_modulo')
                    ->where('id_rol', $adminRol->id_rol)
                    ->where('id_modulo', $idModulo)
                    ->update([
                        'puede_ver'      => true,
                        'puede_crear'    => true,
                        'puede_editar'   => true,
                        'puede_eliminar' => true,
                        'puede_revertir' => true,
                    ]);
            }
            Cache::forget(RolService::CACHE_KEY_ROL_PERMISOS . $adminRol->id_rol);
        }

        // 4. Asignar permisos a Encargado (puede ver, registrar y editar compras)
        if ($encargadoRol) {
            $existeEncargado = DB::table('permisos_rol_modulo')
                ->where('id_rol', $encargadoRol->id_rol)
                ->where('id_modulo', $idModulo)
                ->exists();

            if (!$existeEncargado) {
                DB::table('permisos_rol_modulo')->insert([
                    'id_rol'         => $encargadoRol->id_rol,
                    'id_modulo'      => $idModulo,
                    'puede_ver'      => true,
                    'puede_crear'    => true,
                    'puede_editar'   => true,
                    'puede_eliminar' => false,
                    'puede_revertir' => false,
                ]);
            } else {
                DB::table('permisos_rol_modulo')
                    ->where('id_rol', $encargadoRol->id_rol)
                    ->where('id_modulo', $idModulo)
                    ->update([
                        'puede_ver'      => true,
                        'puede_crear'    => true,
                        'puede_editar'   => true,
                        'puede_eliminar' => false,
                        'puede_revertir' => false,
                    ]);
            }
            Cache::forget(RolService::CACHE_KEY_ROL_PERMISOS . $encargadoRol->id_rol);
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        $modulo = DB::table('modulos')->where('nombre', 'Compras')->first();
        if ($modulo) {
            DB::table('permisos_rol_modulo')->where('id_modulo', $modulo->id_modulo)->delete();
            DB::table('modulos')->where('id_modulo', $modulo->id_modulo)->delete();
        }
    }
};
