<?php

namespace Tests\Feature\Admin;

use App\Models\CategoriaInventario;
use App\Models\Inventario;
use App\Models\Modulo;
use App\Models\PermisoRolModulo;
use App\Models\Producto;
use App\Models\Rol;
use App\Models\Usuario;
use App\Services\ProductoService;
use App\Services\PiezaUnicaService;
use App\Services\AlquilerService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SearchWildcardEscapeTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $adminUser;
    private Inventario $inventario;
    private CategoriaInventario $categoria;

    protected function setUp(): void
    {
        parent::setUp();

        $rolAdmin = Rol::firstOrCreate(['nombre' => 'Admin Search Audit']);
        $modulo = Modulo::firstOrCreate(['nombre' => 'Inventario']);

        PermisoRolModulo::updateOrCreate([
            'id_rol' => $rolAdmin->id_rol,
            'id_modulo' => $modulo->id_modulo,
        ], [
            'puede_ver' => true,
            'puede_crear' => true,
            'puede_editar' => true,
            'puede_eliminar' => true,
        ]);

        $this->adminUser = Usuario::create([
            'nombre' => 'Admin',
            'apellidos' => 'Search',
            'correo' => 'admin.search.' . rand(1000, 9999) . '@test.com',
            'contrasena' => Hash::make('password123'),
            'estado' => 'activo',
            'password_changed' => true,
            'activo' => true,
        ]);
        $this->adminUser->roles()->attach($rolAdmin->id_rol);

        $this->inventario = Inventario::firstOrCreate(
            ['nombre' => 'Inventario Test Search ' . rand(1000, 9999)],
            ['descripcion' => 'Inventario para test de búsqueda', 'activo' => true]
        );

        $this->categoria = CategoriaInventario::firstOrCreate(
            ['id_inventario' => $this->inventario->id_inventario, 'nombre' => 'Categoria Search ' . rand(1000, 9999)],
            ['descripcion' => 'Categoria de prueba', 'activo' => true]
        );
    }

    public function test_search_with_percent_wildcard_escapes_properly_and_does_not_match_all_records()
    {
        Sanctum::actingAs($this->adminUser);

        $prodPercent = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Camisa 100% Algodon',
            'descripcion' => 'Tela pura de algodon',
            'codigo_barras' => 'PROD-PCT-' . rand(10000, 99999),
            'tipo_manejo' => 'stock',
            'precio_venta_base' => 50.0,
            'stock_minimo' => 2,
            'activo' => true,
        ]);

        $prodNormal = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Vestido Seda Natural',
            'descripcion' => 'Sin porcentaje',
            'codigo_barras' => 'PROD-NRM-' . rand(10000, 99999),
            'tipo_manejo' => 'stock',
            'precio_venta_base' => 120.0,
            'stock_minimo' => 2,
            'activo' => true,
        ]);

        $service = app(ProductoService::class);
        $res = $service->listar(['buscar' => '100%']);

        $nombres = collect($res->items())->pluck('nombre_p')->all();

        $this->assertContains('Camisa 100% Algodon', $nombres);
        $this->assertNotContains('Vestido Seda Natural', $nombres);
    }

    public function test_search_with_underscore_wildcard_escapes_properly_and_does_not_act_as_single_char_wildcard()
    {
        Sanctum::actingAs($this->adminUser);

        $prodUnderscore = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Falda_Larga_Especial',
            'descripcion' => 'Con guiones bajos',
            'codigo_barras' => 'PROD-UND-' . rand(10000, 99999),
            'tipo_manejo' => 'stock',
            'precio_venta_base' => 80.0,
            'stock_minimo' => 2,
            'activo' => true,
        ]);

        $prodSimilar = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'FaldaXLargaYEspecial',
            'descripcion' => 'Misma longitud sin guiones',
            'codigo_barras' => 'PROD-SIM-' . rand(10000, 99999),
            'tipo_manejo' => 'stock',
            'precio_venta_base' => 80.0,
            'stock_minimo' => 2,
            'activo' => true,
        ]);

        $service = app(ProductoService::class);
        $res = $service->listar(['buscar' => 'Falda_Larga']);

        $nombres = collect($res->items())->pluck('nombre_p')->all();

        $this->assertContains('Falda_Larga_Especial', $nombres);
        $this->assertNotContains('FaldaXLargaYEspecial', $nombres);
    }
}
