<?php

namespace Tests\Feature\Admin;

use App\Models\CategoriaInventario;
use App\Models\Modulo;
use App\Models\PermisoRolModulo;
use App\Models\Producto;
use App\Models\Rol;
use App\Models\Usuario;
use App\Enums\EstadoUsuario;
use App\Enums\TipoManejoProducto;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProductoUpdatePermissionTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $userBasicEditor;
    private Usuario $userAdvancedEditor;
    private Usuario $userEncargado;
    private Producto $producto;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();

        $rolBasic = Rol::firstOrCreate(['nombre' => 'Rol Editor Basico']);
        $rolAdvanced = Rol::firstOrCreate(['nombre' => 'Administrador']);
        $modulo = Modulo::firstOrCreate(['nombre' => 'Inventario']);

        PermisoRolModulo::updateOrCreate([
            'id_rol' => $rolBasic->id_rol,
            'id_modulo' => $modulo->id_modulo,
        ], [
            'puede_ver' => true,
            'puede_crear' => true,
            'puede_editar' => true,
            'puede_eliminar' => false,
            'puede_editar_avanzado' => false,
        ]);

        PermisoRolModulo::updateOrCreate([
            'id_rol' => $rolAdvanced->id_rol,
            'id_modulo' => $modulo->id_modulo,
        ], [
            'puede_ver' => true,
            'puede_crear' => true,
            'puede_editar' => true,
            'puede_eliminar' => true,
            'puede_editar_avanzado' => true,
        ]);

        $this->userBasicEditor = Usuario::create([
            'nombre' => 'User',
            'apellidos' => 'Basic',
            'correo' => 'basic_editor_' . rand(1000, 9999) . '@test.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('password123'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
        ]);
        $this->userBasicEditor->roles()->attach($rolBasic->id_rol);
 
        $this->userAdvancedEditor = Usuario::create([
            'nombre' => 'User',
            'apellidos' => 'Advanced',
            'correo' => 'advanced_editor_' . rand(1000, 9999) . '@test.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('password123'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
        ]);
        $this->userAdvancedEditor->roles()->attach($rolAdvanced->id_rol);

        $rolEncargado = Rol::firstOrCreate(['nombre' => 'Encargado']);
        PermisoRolModulo::updateOrCreate([
            'id_rol' => $rolEncargado->id_rol,
            'id_modulo' => $modulo->id_modulo,
        ], [
            'puede_ver' => true,
            'puede_crear' => true,
            'puede_editar' => true,
            'puede_eliminar' => false,
        ]);

        $this->userEncargado = Usuario::create([
            'nombre' => 'Encargado',
            'apellidos' => 'Tienda',
            'correo' => 'encargado_perm_' . rand(1000, 9999) . '@test.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('password123'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
        ]);
        $this->userEncargado->roles()->attach($rolEncargado->id_rol);

        $inventario = \App\Models\Inventario::first() ?? \App\Models\Inventario::create(['nombre' => 'Inventario Test']);
        $categoria = CategoriaInventario::firstOrCreate(['nombre' => 'Cat Update Perm Test'], ['id_inventario' => $inventario->id_inventario]);

        $this->producto = Producto::create([
            'id_categoria' => $categoria->id_categoria,
            'nombre_p' => 'Producto Perm Test ' . rand(1000, 9999),
            'tipo_manejo' => TipoManejoProducto::STOCK,
            'precio_compra' => 90.00,
            'precio_venta_base' => 150.00,
            'codigo_barras' => 'AG-SAME-BARCODE-123',
            'activo' => true,
        ]);
    }

    public function test_usuario_sin_permiso_avanzado_envia_put_con_campo_avanzado_devuelve_403(): void
    {
        Sanctum::actingAs($this->userBasicEditor);

        // Envía PUT especificando un campo avanzado (ej. tipo_manejo)
        $response = $this->putJson("/api/admin/productos/{$this->producto->id_producto}", [
            'nombre_p' => 'Nombre Modificado Basico',
            'precio_venta_base' => 160.00,
            'tipo_manejo' => 'pieza_unica',
        ]);

        $response->assertStatus(403);
    }

    public function test_usuario_sin_permiso_avanzado_envia_put_solo_campos_basicos_devuelve_200(): void
    {
        Sanctum::actingAs($this->userBasicEditor);

        // Envía PUT omitiendo campos avanzados
        $response = $this->putJson("/api/admin/productos/{$this->producto->id_producto}", [
            'nombre_p' => 'Nombre Actualizado Solo Basico',
            'precio_venta_base' => 160.00,
        ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('productos', [
            'id_producto' => $this->producto->id_producto,
            'nombre_p' => 'Nombre Actualizado Solo Basico',
        ]);
    }

    public function test_usuario_con_permiso_avanzado_puede_enviar_put_con_campos_avanzados(): void
    {
        Sanctum::actingAs($this->userAdvancedEditor);

        $response = $this->putJson("/api/admin/productos/{$this->producto->id_producto}", [
            'nombre_p' => 'Nombre Actualizado Avanzado',
            'precio_venta_base' => 170.00,
            'tipo_manejo' => 'pieza_unica',
        ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('productos', [
            'id_producto' => $this->producto->id_producto,
            'tipo_manejo' => 'pieza_unica',
        ]);
    }

    public function test_encargado_puede_ver_precio_compra_en_detalle_de_producto(): void
    {
        Sanctum::actingAs($this->userEncargado);

        $response = $this->getJson("/api/admin/productos/{$this->producto->id_producto}");

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertArrayHasKey('precio_compra', $data);
        $this->assertEquals(90.00, $data['precio_compra']);
        $this->assertEquals(150.00, $data['precio_venta_base']);
    }

    public function test_admin_si_puede_ver_precio_compra_en_detalle_de_producto(): void
    {
        Sanctum::actingAs($this->userAdvancedEditor);

        $response = $this->getJson("/api/admin/productos/{$this->producto->id_producto}");

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertArrayHasKey('precio_compra', $data);
        $this->assertEquals(90.00, $data['precio_compra']);
    }

    public function test_encargado_puede_enviar_precio_compra_en_put(): void
    {
        Sanctum::actingAs($this->userEncargado);

        $response = $this->putJson("/api/admin/productos/{$this->producto->id_producto}", [
            'precio_compra' => 50.00,
            'precio_venta_base' => 160.00,
        ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('productos', [
            'id_producto' => $this->producto->id_producto,
            'precio_compra' => 50.00,
            'precio_venta_base' => 160.00,
        ]);
    }

    public function test_encargado_puede_modificar_datos_permitidos_sin_precio_compra(): void
    {
        Sanctum::actingAs($this->userEncargado);

        $response = $this->putJson("/api/admin/productos/{$this->producto->id_producto}", [
            'nombre_p' => 'Nombre Editado por Encargado',
            'descripcion' => 'Nueva descripcion agregada',
            'precio_venta_base' => 195.00,
        ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('productos', [
            'id_producto' => $this->producto->id_producto,
            'nombre_p' => 'Nombre Editado por Encargado',
            'descripcion' => 'Nueva descripcion agregada',
            'precio_venta_base' => 195.00,
            'precio_compra' => 90.00, // Costo preservado intacto
        ]);
    }

    public function test_admin_puede_modificar_precio_compra(): void
    {
        Sanctum::actingAs($this->userAdvancedEditor);

        $response = $this->putJson("/api/admin/productos/{$this->producto->id_producto}", [
            'precio_compra' => 110.00,
            'precio_venta_base' => 200.00,
        ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('productos', [
            'id_producto' => $this->producto->id_producto,
            'precio_compra' => 110.00,
            'precio_venta_base' => 200.00,
        ]);
    }

    public function test_vendedor_no_recibe_precio_compra_en_producto_admin_resource(): void
    {
        $rolVendedor = Rol::firstOrCreate(
            ['nombre' => 'Vendedor'],
            ['descripcion' => 'Vendedor con lectura de inventario']
        );
        $moduloInventario = Modulo::where('nombre', 'Inventario')->firstOrFail();
        PermisoRolModulo::firstOrCreate([
            'id_rol' => $rolVendedor->id_rol,
            'id_modulo' => $moduloInventario->id_modulo,
        ], [
            'puede_ver' => true,
            'puede_crear' => false,
            'puede_editar' => false,
            'puede_eliminar' => false,
        ]);

        $userVendedor = Usuario::create([
            'nombre' => 'Vendedor',
            'apellidos' => 'Test',
            'correo' => 'vendedor.costos.test@tienda.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('Password123!'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO,
            'activo' => true,
        ]);
        $userVendedor->roles()->attach($rolVendedor->id_rol);

        Sanctum::actingAs($userVendedor);

        $responseShow = $this->getJson("/api/admin/productos/{$this->producto->id_producto}");
        $responseShow->assertStatus(200);
        $this->assertArrayNotHasKey('precio_compra', $responseShow->json('data'));

        $responseList = $this->getJson('/api/admin/productos');
        $responseList->assertStatus(200);
        $firstItem = $responseList->json('data.0');
        $this->assertArrayNotHasKey('precio_compra', $firstItem ?? []);
    }
}
