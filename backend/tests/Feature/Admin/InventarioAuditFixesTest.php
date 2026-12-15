<?php

namespace Tests\Feature\Admin;

use App\Enums\EstadoPieza;
use App\Enums\EstadoUsuario;
use App\Models\CategoriaInventario;
use App\Models\Compra;
use App\Models\Inventario;
use App\Models\Modulo;
use App\Models\PermisoRolModulo;
use App\Models\PiezaUnica;
use App\Models\Producto;
use App\Models\Rol;
use App\Models\Usuario;
use App\Models\VarianteProducto;
use App\Services\Compras\ComprasService;
use App\Services\InventarioService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class InventarioAuditFixesTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $adminUser;
    private Usuario $userSinPermiso;
    private Inventario $inventario;
    private CategoriaInventario $categoria;

    protected function setUp(): void
    {
        parent::setUp();

        $rolAdmin = Rol::firstOrCreate(['nombre' => 'Admin Test Audit']);
        $rolSinPermisos = Rol::firstOrCreate(['nombre' => 'Sin Permisos Audit']);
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

        PermisoRolModulo::updateOrCreate([
            'id_rol' => $rolSinPermisos->id_rol,
            'id_modulo' => $modulo->id_modulo,
        ], [
            'puede_ver' => false,
            'puede_crear' => false,
            'puede_editar' => false,
            'puede_eliminar' => false,
        ]);

        $this->adminUser = Usuario::create([
            'nombre' => 'Admin',
            'apellidos' => 'Audit',
            'correo' => 'admin.audit.' . rand(1000, 9999) . '@test.com',
            'contrasena' => Hash::make('password123'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
            'activo' => true,
        ]);
        $this->adminUser->roles()->attach($rolAdmin->id_rol);

        $this->userSinPermiso = Usuario::create([
            'nombre' => 'Sin',
            'apellidos' => 'Permiso',
            'correo' => 'sinpermiso.' . rand(1000, 9999) . '@test.com',
            'contrasena' => Hash::make('password123'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
            'activo' => true,
        ]);
        $this->userSinPermiso->roles()->attach($rolSinPermisos->id_rol);

        $this->inventario = Inventario::create(['nombre' => 'Inv Audit ' . rand(1000, 9999)]);
        $this->categoria = CategoriaInventario::create([
            'nombre' => 'Cat Audit ' . rand(1000, 9999),
            'id_inventario' => $this->inventario->id_inventario,
        ]);
    }

    /**
     * MED-1: Verifica que InventarioService::eliminar() desactive lógicamente sin errores.
     */
    public function test_eliminar_inventario_ejecuta_correctamente_sin_error_de_str(): void
    {
        $inv = Inventario::create(['nombre' => 'Inv Para Borrar ' . rand(1000, 9999)]);
        $service = app(InventarioService::class);

        $service->eliminar($inv, $this->adminUser->id_usuario);

        $this->assertDatabaseHas('inventarios', [
            'id_inventario' => $inv->id_inventario,
            'activo' => false,
        ]);
    }

    /**
     * MED-2: Verifica que no se permita crear una variante con un código de barra de un producto existente.
     */
    public function test_crear_variante_con_codigo_de_barras_de_producto_existente_falla_validacion(): void
    {
        Sanctum::actingAs($this->adminUser);

        $producto = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Prod Test Barcode ' . rand(1000, 9999),
            'codigo_barras' => 'PROD-CODE-' . rand(1000, 9999),
            'tipo_manejo' => 'stock',
            'precio_venta_base' => 100.00,
            'activo' => true,
        ]);

        $response = $this->postJson('/api/admin/variantes', [
            'id_producto' => $producto->id_producto,
            'talla' => 'M',
            'codigo_barra' => $producto->codigo_barras,
            'stock_actual' => 5,
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['codigo_barra']);
    }

    /**
     * MED-2: Verifica que no se permita crear una pieza única con un código de barra de una variante existente.
     */
    public function test_crear_pieza_unica_con_codigo_de_barras_de_variante_existente_falla_validacion(): void
    {
        Sanctum::actingAs($this->adminUser);

        $productoStock = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Prod Stock ' . rand(1000, 9999),
            'codigo_barras' => 'STOCK-P-' . rand(1000, 9999),
            'tipo_manejo' => 'stock',
            'precio_venta_base' => 100.00,
            'activo' => true,
        ]);

        $variante = VarianteProducto::create([
            'id_producto' => $productoStock->id_producto,
            'codigo_barra' => 'VAR-CODE-' . rand(1000, 9999),
            'stock_actual' => 10,
            'activo' => true,
        ]);

        $productoPieza = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Prod Pieza ' . rand(1000, 9999),
            'codigo_barras' => 'PIEZA-P-' . rand(1000, 9999),
            'tipo_manejo' => 'pieza_unica',
            'precio_venta_base' => 200.00,
            'activo' => true,
        ]);

        $response = $this->postJson('/api/admin/piezas', [
            'id_producto' => $productoPieza->id_producto,
            'codigo_barra' => $variante->codigo_barra,
            'talla' => 'S',
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['codigo_barra']);
    }

    /**
     * MEJ-1: Verifica que una compra de piezas únicas solo actualice precio_venta de piezas DISPONIBLES y no de piezas VENDIDAS.
     */
    public function test_compra_nueva_no_altera_precio_venta_de_piezas_vendidas(): void
    {
        $productoPieza = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Vestido Exclusivo ' . rand(1000, 9999),
            'codigo_barras' => 'VEST-' . rand(1000, 9999),
            'tipo_manejo' => 'pieza_unica',
            'precio_venta_base' => 150.00,
            'activo' => true,
        ]);

        $piezaVendida = PiezaUnica::create([
            'id_producto' => $productoPieza->id_producto,
            'codigo_barra' => 'PIEZA-VENDIDA-' . rand(1000, 9999),
            'estado' => EstadoPieza::VENDIDA,
            'precio_venta' => 150.00,
        ]);

        $piezaDisponible = PiezaUnica::create([
            'id_producto' => $productoPieza->id_producto,
            'codigo_barra' => 'PIEZA-DISP-' . rand(1000, 9999),
            'estado' => EstadoPieza::DISPONIBLE,
            'precio_venta' => 150.00,
        ]);

        $comprasService = app(ComprasService::class);
        $comprasService->registrar([
            'metodo_pago' => 'Efectivo',
            'detalles' => [
                [
                    'id_producto' => $productoPieza->id_producto,
                    'precio_venta' => 200.00,
                    'piezas' => [
                        [
                            'codigo_barra' => 'PIEZA-NUEVA-' . rand(1000, 9999),
                            'precio_compra_unitario' => 60.00,
                        ]
                    ]
                ]
            ]
        ], $this->adminUser->id_usuario);

        $piezaVendida->refresh();
        $piezaDisponible->refresh();

        // La pieza vendida debe conservar su precio original histórico de 150.00
        $this->assertEquals(150.00, (float) $piezaVendida->precio_venta);

        // La pieza disponible sí se actualiza al nuevo precio de 200.00
        $this->assertEquals(200.00, (float) $piezaDisponible->precio_venta);
    }

    /**
     * ALTO-1: Verifica que VariantePolicy rechace correctamente usuarios sin permisos.
     */
    public function test_variante_policy_bloquea_usuario_sin_permiso_de_inventario(): void
    {
        $variante = VarianteProducto::create([
            'id_producto' => Producto::create([
                'id_categoria' => $this->categoria->id_categoria,
                'nombre_p' => 'Prod Policy Test ' . rand(1000, 9999),
                'codigo_barras' => 'POLICY-' . rand(1000, 9999),
                'tipo_manejo' => 'stock',
                'precio_venta_base' => 100.00,
                'activo' => true,
            ])->id_producto,
            'codigo_barra' => 'VAR-POL-' . rand(1000, 9999),
            'stock_actual' => 5,
            'activo' => true,
        ]);

        $this->assertFalse($this->userSinPermiso->can('update', $variante));
        $this->assertFalse($this->userSinPermiso->can('delete', $variante));
        $this->assertFalse($this->userSinPermiso->can('create', VarianteProducto::class));

        $this->assertTrue($this->adminUser->can('update', $variante));
        $this->assertTrue($this->adminUser->can('delete', $variante));
        $this->assertTrue($this->adminUser->can('create', VarianteProducto::class));
    }

    /**
     * MED-3: Verifica que app:limpiar-fotos-vendidos procese productos inactivos (activo=false) con piezas vendidas hace > 30 días.
     */
    public function test_comando_limpiar_fotos_procesa_productos_inactivos_con_piezas_vendidas(): void
    {
        // 1. Producto inactivo con tipo_manejo pieza_unica
        $productoInactivo = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Vestido Vintage Inactivo ' . rand(1000, 9999),
            'codigo_barras' => 'INACT-' . rand(1000, 9999),
            'tipo_manejo' => 'pieza_unica',
            'precio_venta_base' => 300.00,
            'activo' => false, // Inactivo explícito
        ]);

        $pieza = PiezaUnica::create([
            'id_producto' => $productoInactivo->id_producto,
            'codigo_barra' => 'PIEZA-INACT-' . rand(1000, 9999),
            'estado' => EstadoPieza::VENDIDA,
            'precio_venta' => 300.00,
            'fecha_ingreso' => now()->subDays(60),
        ]);

        // Registrar venta asociada de hace 45 días (> 30 días)
        $cliente = \App\Models\Cliente::create([
            'nombre' => 'Cliente Test ' . rand(100, 999),
            'telefono' => '7' . rand(1000000, 9999999),
            'tipo_cliente' => 'casual',
        ]);
        $venta = \App\Models\Venta::create([
            'id_usuario' => $this->adminUser->id_usuario,
            'id_cliente' => $cliente->id_cliente,
            'numero_boleta' => rand(10000, 99999),
            'fecha_hora' => now()->subDays(45),
            'subtotal' => 300.00,
            'total' => 300.00,
            'monto_recibido' => 300.00,
            'cambio' => 0.00,
            'estado' => \App\Enums\EstadoVenta::COMPLETADA,
        ]);
        \App\Models\DetalleVenta::create([
            'id_venta' => $venta->id_venta,
            'id_pieza' => $pieza->id_pieza,
            'cantidad' => 1,
            'precio_unitario' => 300.00,
            'subtotal' => 300.00,
        ]);

        // Foto asociada al producto
        $foto = \App\Models\FotoProducto::create([
            'id_producto' => $productoInactivo->id_producto,
            'url' => 'https://storage.test.com/productos/' . $productoInactivo->id_producto . '/frente_test.webp',
            'tipo_foto' => \App\Enums\TipoFoto::FRENTE,
            'es_principal' => true,
            'orden' => 0,
        ]);

        // Ejecutar el comando para purgar fotos de vendidos > 30 días
        \Illuminate\Support\Facades\Artisan::call('app:limpiar-fotos-vendidos', ['--days' => 30]);

        // Confirmar que la foto fue procesada y eliminada de la base de datos
        $this->assertDatabaseMissing('fotos_producto', [
            'id_foto' => $foto->id_foto,
        ]);
    }
}
