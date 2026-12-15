<?php

namespace Tests\Feature\Security;

use Tests\TestCase;
use App\Models\Usuario;
use App\Models\Rol;
use App\Enums\EstadoUsuario;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\PersonalAccessToken;

class SanctumTokenPruneTest extends TestCase
{
    use DatabaseTransactions;

    /**
     * Verifica que el comando de pruning de Sanctum elimine tokens expirados y preserve los vigentes.
     */
    public function test_sanctum_prune_expired_removes_old_tokens_and_keeps_active_ones(): void
    {
        $rol = Rol::firstOrCreate(
            ['nombre' => 'Administrador'],
            ['descripcion' => 'Rol de Administrador']
        );

        $usuario = Usuario::create([
            'nombre'               => 'Test',
            'apellidos'            => 'Pruner',
            'correo'               => 'test.prune@boutique.com',
            'contrasena'           => Hash::make('ValidPass123!@#'),
            'password_changed'     => true,
            'estado'               => EstadoUsuario::ACTIVO,
            'correo_verificado_en' => now(),
        ]);
        $usuario->roles()->attach($rol->id_rol);

        // 1. Token expirado hace 48 horas
        $expiredToken = $usuario->tokens()->create([
            'name'       => 'expired_session',
            'token'      => hash('sha256', 'expired_token_plain_text'),
            'abilities'  => ['*'],
            'expires_at' => now()->subHours(48),
        ]);

        // 2. Token activo con vigencia de 8 horas
        $activeToken = $usuario->tokens()->create([
            'name'       => 'active_session',
            'token'      => hash('sha256', 'active_token_plain_text'),
            'abilities'  => ['*'],
            'expires_at' => now()->addHours(8),
        ]);

        // Ejecutar comando de pruning programado
        Artisan::call('sanctum:prune-expired', ['--hours' => 24]);

        // Validar que el token expirado fue eliminado de la BD
        $this->assertDatabaseMissing('personal_access_tokens', [
            'id' => $expiredToken->id,
        ]);

        // Validar que el token activo sigue existiendo
        $this->assertDatabaseHas('personal_access_tokens', [
            'id' => $activeToken->id,
        ]);
    }
}
