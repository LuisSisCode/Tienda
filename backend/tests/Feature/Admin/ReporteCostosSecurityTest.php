<?php

namespace Tests\Feature\Admin;

use App\Enums\EstadoUsuario;
use App\Models\Modulo;
use App\Models\PermisoRolModulo;
use App\Models\Rol;
use App\Models\Usuario;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ReporteCostosSecurityTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $usuarioVendedor;
    private Usuario $usuarioEncargado;
    private Usuario $usuarioAdmin;

    protected function setUp(): void
    {
        parent::setUp();

        $rolVendedor = Rol::firstOrCreate(['nombre' => 'Vendedor'], ['descripcion' => 'Vendedor']);
        $rolEncargado = Rol::firstOrCreate(['nombre' => 'Encargado'], ['descripcion' => 'Encargado']);
        $rolAdmin = Rol::firstOrCreate(['nombre' => 'Administrador'], ['descripcion' => 'Administrador']);

        $moduloFinanzas = Modulo::firstOrCreate(['nombre' => 'Finanzas']);

        // Incluso si al rol Vendedor se le asignara Finanzas.puede_ver por error, verCostos debe bloquear costos/rentabilidad
        PermisoRolModulo::updateOrCreate(
            ['id_rol' => $rolVendedor->id_rol, 'id_modulo' => $moduloFinanzas->id_modulo],
            ['puede_ver' => true, 'puede_crear' => false, 'puede_editar' => false, 'puede_eliminar' => false, 'puede_revertir' => false]
        );
        PermisoRolModulo::updateOrCreate(
            ['id_rol' => $rolEncargado->id_rol, 'id_modulo' => $moduloFinanzas->id_modulo],
            ['puede_ver' => true, 'puede_crear' => false, 'puede_editar' => false, 'puede_eliminar' => false, 'puede_revertir' => false]
        );
        PermisoRolModulo::updateOrCreate(
            ['id_rol' => $rolAdmin->id_rol, 'id_modulo' => $moduloFinanzas->id_modulo],
            ['puede_ver' => true, 'puede_crear' => true, 'puede_editar' => true, 'puede_eliminar' => true, 'puede_revertir' => true]
        );

        $this->usuarioVendedor = Usuario::create([
            'nombre' => 'Vendedor',
            'apellidos' => 'Costos Test',
            'correo' => 'vendedor_costos_' . uniqid() . '@test.com',
            'contrasena' => Hash::make('secret'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
        ]);
        $this->usuarioVendedor->roles()->attach($rolVendedor->id_rol);

        $this->usuarioEncargado = Usuario::create([
            'nombre' => 'Encargado',
            'apellidos' => 'Costos Test',
            'correo' => 'encargado_costos_' . uniqid() . '@test.com',
            'contrasena' => Hash::make('secret'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
        ]);
        $this->usuarioEncargado->roles()->attach($rolEncargado->id_rol);

        $this->usuarioAdmin = Usuario::create([
            'nombre' => 'Admin',
            'apellidos' => 'Costos Test',
            'correo' => 'admin_costos_' . uniqid() . '@test.com',
            'contrasena' => Hash::make('secret'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
        ]);
        $this->usuarioAdmin->roles()->attach($rolAdmin->id_rol);
    }

    public function test_vendedor_recibe_403_en_reportes_y_exports_con_costos_aunque_tenga_permiso_finanzas(): void
    {
        $this->actingAs($this->usuarioVendedor, 'sanctum')
            ->getJson('/api/admin/reportes/inventario')
            ->assertStatus(403);

        $this->actingAs($this->usuarioVendedor, 'sanctum')
            ->getJson('/api/admin/reportes/rentabilidad')
            ->assertStatus(403);

        $this->actingAs($this->usuarioVendedor, 'sanctum')
            ->getJson('/api/admin/reportes/v2/productos')
            ->assertStatus(403);

        $this->actingAs($this->usuarioVendedor, 'sanctum')
            ->getJson('/api/admin/reportes/v2/productos?formato=excel')
            ->assertStatus(403);

        $this->actingAs($this->usuarioVendedor, 'sanctum')
            ->getJson('/api/admin/reportes/v2/financiero')
            ->assertStatus(403);

        $this->actingAs($this->usuarioVendedor, 'sanctum')
            ->getJson('/api/admin/reportes/v2/financiero?formato=excel')
            ->assertStatus(403);
    }

    public function test_dashboard_vendedor_no_expone_precio_compra_ni_costos(): void
    {
        $res = $this->actingAs($this->usuarioVendedor, 'sanctum')
            ->getJson('/api/admin/reportes/dashboard');

        $res->assertStatus(200);
        $raw = json_encode($res->json());
        $this->assertStringNotContainsString('precio_compra', $raw);
        $this->assertStringNotContainsString('valoracion_costo', $raw);
        $this->assertStringNotContainsString('costo_unitario', $raw);
    }

    public function test_encargado_y_admin_pueden_consultar_reportes_de_costos(): void
    {
        $this->actingAs($this->usuarioEncargado, 'sanctum')
            ->getJson('/api/admin/reportes/rentabilidad')
            ->assertStatus(200);

        $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->getJson('/api/admin/reportes/rentabilidad')
            ->assertStatus(200);

        $invRes = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->getJson('/api/admin/reportes/inventario');
        $invRes->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'resumen' => ['valoracion_costo', 'valoracion_venta', 'items_totales'],
                    'inventario',
                ],
            ]);
    }
}
