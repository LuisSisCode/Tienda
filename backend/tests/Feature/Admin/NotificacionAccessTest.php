<?php

namespace Tests\Feature\Admin;

use App\Enums\EstadoUsuario;
use App\Models\Notificacion;
use App\Models\Rol;
use App\Models\Usuario;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class NotificacionAccessTest extends TestCase
{
    use DatabaseTransactions;

    public function test_authenticated_user_without_configuracion_permission_can_access_notifications(): void
    {
        $rolVendedor = Rol::create(['nombre' => 'Vendedor ' . rand(1000, 9999)]);

        $user = Usuario::create([
            'nombre' => 'Cajero',
            'apellidos' => 'Prueba',
            'correo' => 'cajero_' . rand(1000, 9999) . '@test.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('password123'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
            'activo' => true,
        ]);
        $user->roles()->attach($rolVendedor->id_rol);

        Sanctum::actingAs($user);

        $response = $this->getJson('/api/admin/notificaciones?per_page=20');
        $response->assertStatus(200);
        $response->assertJsonStructure([
            'status',
            'data',
            'meta' => ['current_page', 'last_page', 'per_page', 'total'],
        ]);

        $responseStore = $this->postJson('/api/admin/notificaciones', [
            'tipo' => 'info',
            'categoria' => 'inventario',
            'titulo' => 'Alerta de prueba',
            'mensaje' => 'Mensaje de prueba',
        ]);
        $responseStore->assertStatus(201);
        $notifId = $responseStore->json('data.id');

        $responseRead = $this->putJson("/api/admin/notificaciones/{$notifId}/leida");
        $responseRead->assertStatus(200);

        $responseReadAll = $this->putJson('/api/admin/notificaciones/marcar-todas-leidas');
        $responseReadAll->assertStatus(200);

        $responseDelete = $this->deleteJson("/api/admin/notificaciones/{$notifId}");
        $responseDelete->assertStatus(200);
    }
}
