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

class ProductoBarcodeTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $userConPermiso;
    private Usuario $userSinPermiso;
    private Producto $producto;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();

        $rolPermitido = Rol::firstOrCreate(['nombre' => 'Rol Ver Inventario']);
        $rolDenegado = Rol::firstOrCreate(['nombre' => 'Rol Sin Inventario']);
        $modulo = Modulo::firstOrCreate(['nombre' => 'Inventario']);

        PermisoRolModulo::updateOrCreate([
            'id_rol' => $rolPermitido->id_rol,
            'id_modulo' => $modulo->id_modulo,
        ], [
            'puede_ver' => true,
            'puede_crear' => false,
            'puede_editar' => false,
            'puede_eliminar' => false,
        ]);

        PermisoRolModulo::updateOrCreate([
            'id_rol' => $rolDenegado->id_rol,
            'id_modulo' => $modulo->id_modulo,
        ], [
            'puede_ver' => false,
            'puede_crear' => false,
            'puede_editar' => false,
            'puede_eliminar' => false,
        ]);

        $this->userConPermiso = Usuario::create([
            'nombre' => 'Usuario',
            'apellidos' => 'Ver',
            'correo' => 'user_ver_' . rand(1000, 9999) . '@test.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('password123'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
        ]);
        $this->userConPermiso->roles()->attach($rolPermitido->id_rol);
 
        $this->userSinPermiso = Usuario::create([
            'nombre' => 'Usuario',
            'apellidos' => 'Denegado',
            'correo' => 'user_denegado_' . rand(1000, 9999) . '@test.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('password123'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
        ]);
        $this->userSinPermiso->roles()->attach($rolDenegado->id_rol);

        $inventario = \App\Models\Inventario::first() ?? \App\Models\Inventario::create(['nombre' => 'Inventario Test']);
        $categoria = CategoriaInventario::firstOrCreate(['nombre' => 'Cat Test Barcode'], ['id_inventario' => $inventario->id_inventario]);

        $this->producto = Producto::create([
            'id_categoria' => $categoria->id_categoria,
            'nombre_p' => 'Producto Barcode Test ' . rand(1000, 9999),
            'tipo_manejo' => TipoManejoProducto::STOCK,
            'precio_venta_base' => 100.00,
            'codigo_barras' => 'AG-TEST-BARCODE-' . rand(1000, 9999),
            'activo' => true,
        ]);
    }

    public function test_request_sin_token_retorna_401(): void
    {
        $response = $this->getJson("/api/admin/productos/{$this->producto->id_producto}/codigo-barras");
        $response->assertStatus(401);
    }

    public function test_request_con_token_pero_sin_permiso_inventario_retorna_403(): void
    {
        Sanctum::actingAs($this->userSinPermiso);

        $response = $this->getJson("/api/admin/productos/{$this->producto->id_producto}/codigo-barras");
        $response->assertStatus(403);
    }

    public function test_request_autorizado_retorna_200_con_content_type_image_png(): void
    {
        Sanctum::actingAs($this->userConPermiso);

        $response = $this->getJson("/api/admin/productos/{$this->producto->id_producto}/codigo-barras");

        $response->assertStatus(200);
        $response->assertHeader('Content-Type', 'image/png');
    }
}
