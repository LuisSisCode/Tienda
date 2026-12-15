<?php

namespace Tests\Feature\Admin;

use App\Models\Usuario;
use App\Models\Rol;
use App\Models\Modulo;
use App\Models\PermisoRolModulo;
use App\Services\ReporteService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class DashboardEjecutivoKpiTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $usuario;

    protected function setUp(): void
    {
        parent::setUp();

        $rol = Rol::firstOrCreate(
            ['nombre' => 'Admin Dashboard Test'],
            ['descripcion' => 'Rol admin dashboard']
        );

        $modulo = Modulo::firstOrCreate(
            ['nombre' => 'Finanzas'],
            ['descripcion' => 'Módulo de Finanzas']
        );

        PermisoRolModulo::updateOrCreate(
            ['id_rol' => $rol->id_rol, 'id_modulo' => $modulo->id_modulo],
            [
                'puede_ver' => true,
                'puede_crear' => true,
                'puede_editar' => true,
                'puede_eliminar' => true,
            ]
        );

        $this->usuario = Usuario::create([
            'nombre' => 'Admin',
            'apellidos' => 'Dashboard',
            'correo' => 'dashboard_test_' . uniqid() . '@americangiana.com',
            'contrasena' => bcrypt('password123'),
            'estado' => \App\Enums\EstadoUsuario::ACTIVO->value,
            'password_changed' => true,
        ]);
        $this->usuario->roles()->attach($rol->id_rol);
    }

    public function test_reporte_service_calcula_metricas_y_sparklines_dinamicos()
    {
        $service = app(ReporteService::class);
        $data = $service->obtenerDashboardEjecutivo([]);

        $this->assertArrayHasKey('ventas_hoy', $data);
        $this->assertArrayHasKey('ventas_hoy_monto', $data);
        $this->assertArrayHasKey('ventas_hoy_cantidad', $data);
        $this->assertArrayHasKey('ventas_hoy_sparkline', $data);
        $this->assertIsArray($data['ventas_hoy_sparkline']);

        $this->assertArrayHasKey('ingresos_mes', $data);
        $this->assertArrayHasKey('ingresos_mes_monto', $data);
        $this->assertArrayHasKey('ingresos_mes_sparkline', $data);
        $this->assertIsArray($data['ingresos_mes_sparkline']);

        $this->assertArrayHasKey('alquileres_activos', $data);
        $this->assertArrayHasKey('alquileres_activos_cantidad', $data);
        $this->assertArrayHasKey('alquileres_sparkline', $data);
        $this->assertIsArray($data['alquileres_sparkline']);

        $this->assertArrayHasKey('bajo_stock', $data);
        $this->assertArrayHasKey('bajo_stock_count', $data);
        $this->assertArrayHasKey('bajo_stock_sparkline', $data);
        $this->assertIsArray($data['bajo_stock_sparkline']);
    }

    public function test_endpoint_dashboard_retorna_estructura_completa_y_dinamica()
    {
        $response = $this->actingAs($this->usuario, 'sanctum')
            ->getJson('/api/admin/reportes/dashboard');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
            ])
            ->assertJsonStructure([
                'success',
                'data' => [
                    'ventas_hoy',
                    'ventas_hoy_monto',
                    'ventas_hoy_cantidad',
                    'ventas_hoy_sparkline',
                    'ingresos_mes',
                    'ingresos_mes_monto',
                    'ingresos_mes_sparkline',
                    'alquileres_activos',
                    'alquileres_activos_cantidad',
                    'alquileres_sparkline',
                    'bajo_stock',
                    'bajo_stock_count',
                    'bajo_stock_sparkline',
                ],
            ]);
    }
}
