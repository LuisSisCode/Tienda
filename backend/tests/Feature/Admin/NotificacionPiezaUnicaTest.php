<?php

namespace Tests\Feature\Admin;

use App\Enums\EstadoCaja;
use App\Enums\EstadoPieza;
use App\Enums\EstadoUsuario;
use App\Enums\TipoManejoProducto;
use App\Models\Caja;
use App\Models\CategoriaInventario;
use App\Models\Color;
use App\Models\Inventario;
use App\Models\MetodoPago;
use App\Models\Modulo;
use App\Models\Notificacion;
use App\Models\PermisoRolModulo;
use App\Models\PiezaUnica;
use App\Models\Producto;
use App\Models\Rol;
use App\Models\Talla;
use App\Models\Usuario;
use App\Services\Compras\ComprasService;
use App\Services\DevolucionService;
use App\Services\NotificacionStockService;
use App\Services\VentaService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class NotificacionPiezaUnicaTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $usuario;
    private Caja $cajaAbierta;
    private MetodoPago $metodoPago;
    private CategoriaInventario $categoria;
    private Talla $talla;
    private Color $color;

    protected function setUp(): void
    {
        parent::setUp();

        $rol = Rol::firstOrCreate(['nombre' => 'Admin Piezas Unicas Test']);
        $modulos = ['Ventas', 'Inventario', 'Compras', 'Alquileres'];

        foreach ($modulos as $modNombre) {
            $modulo = Modulo::firstOrCreate(['nombre' => $modNombre]);
            PermisoRolModulo::updateOrCreate([
                'id_rol' => $rol->id_rol,
                'id_modulo' => $modulo->id_modulo,
            ], [
                'puede_ver' => true,
                'puede_crear' => true,
                'puede_editar' => true,
                'puede_eliminar' => true,
                'puede_revertir' => true,
            ]);
        }

        $this->usuario = Usuario::create([
            'nombre' => 'Admin',
            'apellidos' => 'Pieza Tester',
            'correo' => 'pieza_tester_' . rand(1000, 9999) . '@test.com',
            'contrasena' => Hash::make('password123'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
            'activo' => true,
        ]);
        $this->usuario->roles()->attach($rol->id_rol);

        $this->cajaAbierta = Caja::where('estado', EstadoCaja::ABIERTA->value)->first()
            ?? Caja::create([
                'id_usuario_apertura' => $this->usuario->id_usuario,
                'monto_apertura' => 500.00,
                'fecha_apertura' => now(),
                'estado' => EstadoCaja::ABIERTA->value,
                'es_prueba' => true,
            ]);

        $this->metodoPago = MetodoPago::firstOrCreate(
            ['nombre' => 'Efectivo'],
            ['activo' => true]
        );

        $inventario = Inventario::create(['nombre' => 'Inv Piezas ' . rand(100, 999), 'activo' => true]);
        $this->categoria = CategoriaInventario::create([
            'nombre' => 'Cat Piezas ' . rand(100, 999),
            'id_inventario' => $inventario->id_inventario,
            'activo' => true,
        ]);

        $this->talla = Talla::firstOrCreate(['valor' => 'M-PU', 'tipo_talla' => 'letras']);
        $this->color = Color::firstOrCreate(['nombre' => 'Rojo PU'], ['codigo_hex' => '#FF0000']);
    }

    /**
     * Test 1: Producto con 1 pieza disponible al venderse genera stock_out
     */
    public function test_producto_con_una_pieza_disponible_al_venderse_genera_stock_out(): void
    {
        Sanctum::actingAs($this->usuario);

        $producto = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Vestido Exclusivo ' . uniqid(),
            'tipo_manejo' => TipoManejoProducto::PIEZA_UNICA,
            'precio_venta_base' => 350.00,
            'activo' => true,
            'creado_por' => $this->usuario->id_usuario,
        ]);

        $pieza = PiezaUnica::create([
            'id_producto' => $producto->id_producto,
            'codigo_barra' => 'PU-' . rand(10000, 99999),
            'estado' => EstadoPieza::DISPONIBLE,
            'id_talla' => $this->talla->id_talla,
            'id_color' => $this->color->id_color,
            'fecha_ingreso' => now(),
        ]);

        // Vender la única pieza disponible
        $ventaService = app(VentaService::class);
        $ventaService->registrarVenta([
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 350.00,
            'detalles' => [
                ['id_pieza' => $pieza->id_pieza, 'cantidad' => 1],
            ],
        ], $this->usuario->id_usuario);

        $pieza->refresh();
        $this->assertEquals(EstadoPieza::VENDIDA, $pieza->estado);

        $alerta = Notificacion::where('categoria', 'inventario')
            ->where('tipo', 'stock_out')
            ->where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_piezas")
            ->where('descartada', false)
            ->first();

        $this->assertNotNull($alerta, 'Debe generarse alerta stock_out para el producto sin piezas disponibles');
        $this->assertEquals($producto->id_producto, $alerta->meta['producto_id']);
        $this->assertEquals(0, $alerta->meta['piezas_disponibles']);
    }

    /**
     * Test 2: Producto en stock_out al ingresar pieza por compra resuelve la alerta automáticamente
     */
    public function test_producto_en_stock_out_al_ingresar_pieza_por_compra_resuelve_alerta(): void
    {
        $producto = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Traje Gala ' . uniqid(),
            'tipo_manejo' => TipoManejoProducto::PIEZA_UNICA,
            'precio_venta_base' => 500.00,
            'activo' => true,
            'creado_por' => $this->usuario->id_usuario,
        ]);

        // Sincronizar alerta inicial stock_out (0 piezas disponibles)
        NotificacionStockService::evaluarYSincronizarProductoPiezaUnica($producto);

        $alerta = Notificacion::where('categoria', 'inventario')
            ->where('tipo', 'stock_out')
            ->where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_piezas")
            ->where('descartada', false)
            ->first();

        $this->assertNotNull($alerta, 'Debe existir alerta stock_out inicial');

        // Ingresar 1 pieza por compras
        $comprasService = app(ComprasService::class);
        $comprasService->registrar([
            'metodo_pago' => 'Efectivo',
            'detalles' => [
                [
                    'id_producto' => $producto->id_producto,
                    'piezas' => [
                        [
                            'talla' => 'M-PU',
                            'color' => 'Rojo PU',
                            'precio_compra_unitario' => 200.00,
                        ],
                    ],
                ],
            ],
        ], $this->usuario->id_usuario);

        $alerta->refresh();
        $this->assertTrue((bool) $alerta->descartada, 'La alerta debe descartarse tras ingresar la pieza');
        $this->assertEquals('pieza_repuesta', $alerta->meta['motivo_cierre']);
    }

    /**
     * Test 3: Producto en stock_out al devolverse una pieza resuelve la alerta automáticamente
     */
    public function test_producto_en_stock_out_al_devolverse_pieza_resuelve_alerta(): void
    {
        Sanctum::actingAs($this->usuario);

        $producto = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Vestido Fiesta ' . uniqid(),
            'tipo_manejo' => TipoManejoProducto::PIEZA_UNICA,
            'precio_venta_base' => 400.00,
            'activo' => true,
            'creado_por' => $this->usuario->id_usuario,
        ]);

        $pieza = PiezaUnica::create([
            'id_producto' => $producto->id_producto,
            'codigo_barra' => 'PU-' . rand(10000, 99999),
            'estado' => EstadoPieza::DISPONIBLE,
            'id_talla' => $this->talla->id_talla,
            'id_color' => $this->color->id_color,
            'fecha_ingreso' => now(),
        ]);

        // Vender la pieza -> stock_out generado
        $ventaService = app(VentaService::class);
        $venta = $ventaService->registrarVenta([
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 400.00,
            'detalles' => [
                ['id_pieza' => $pieza->id_pieza, 'cantidad' => 1],
            ],
        ], $this->usuario->id_usuario);

        $alerta = Notificacion::where('categoria', 'inventario')
            ->where('tipo', 'stock_out')
            ->where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_piezas")
            ->where('descartada', false)
            ->first();

        $this->assertNotNull($alerta);

        // Devolución de la venta
        $detalleVenta = $venta->detalles()->first();
        $devolucionService = app(DevolucionService::class);
        $devolucionService->registrarDevolucion($venta, [
            'motivo' => 'Devolución prenda',
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'detalles' => [
                [
                    'id_detalle_v' => $detalleVenta->id_detalle_v,
                    'cantidad' => 1,
                ],
            ],
        ], $this->usuario->id_usuario);

        $alerta->refresh();
        $this->assertTrue((bool) $alerta->descartada, 'Al devolver la pieza, la alerta debe resolverse');
        $this->assertEquals('pieza_repuesta', $alerta->meta['motivo_cierre']);
    }

    /**
     * Test 4: Producto con 2 piezas disponibles al vender 1 NO genera stock_out ni stock_low
     */
    public function test_producto_con_dos_piezas_al_vender_una_no_genera_stock_out(): void
    {
        Sanctum::actingAs($this->usuario);

        $producto = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Traje 2 Piezas ' . uniqid(),
            'tipo_manejo' => TipoManejoProducto::PIEZA_UNICA,
            'precio_venta_base' => 300.00,
            'activo' => true,
            'creado_por' => $this->usuario->id_usuario,
        ]);

        $pieza1 = PiezaUnica::create([
            'id_producto' => $producto->id_producto,
            'codigo_barra' => 'PU-1-' . rand(10000, 99999),
            'estado' => EstadoPieza::DISPONIBLE,
            'id_talla' => $this->talla->id_talla,
            'id_color' => $this->color->id_color,
            'fecha_ingreso' => now(),
        ]);

        $pieza2 = PiezaUnica::create([
            'id_producto' => $producto->id_producto,
            'codigo_barra' => 'PU-2-' . rand(10000, 99999),
            'estado' => EstadoPieza::DISPONIBLE,
            'id_talla' => $this->talla->id_talla,
            'id_color' => $this->color->id_color,
            'fecha_ingreso' => now(),
        ]);

        // Vender 1 sola pieza (queda 1 disponible)
        $ventaService = app(VentaService::class);
        $ventaService->registrarVenta([
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 300.00,
            'detalles' => [
                ['id_pieza' => $pieza1->id_pieza, 'cantidad' => 1],
            ],
        ], $this->usuario->id_usuario);

        $alerta = Notificacion::where('categoria', 'inventario')
            ->where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_piezas")
            ->first();

        $this->assertNull($alerta, 'No debe generarse ninguna alerta de stock_out mientras quede al menos 1 pieza disponible');
    }

    /**
     * Test 5: Producto de pieza única inactivo con 0 piezas disponibles no genera alerta
     */
    public function test_producto_pieza_unica_inactivo_con_cero_piezas_no_genera_alerta(): void
    {
        $producto = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Vestido Inactivo ' . uniqid(),
            'tipo_manejo' => TipoManejoProducto::PIEZA_UNICA,
            'precio_venta_base' => 300.00,
            'activo' => false,
            'creado_por' => $this->usuario->id_usuario,
        ]);

        // Evaluar stock en producto inactivo
        NotificacionStockService::evaluarYSincronizarProductoPiezaUnica($producto);

        $alerta = Notificacion::where('categoria', 'inventario')
            ->where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_piezas")
            ->first();

        $this->assertNull($alerta, 'Un producto inactivo con 0 piezas disponibles no debe generar alertas');
    }

    /**
     * Test 6: Producto de pieza única en stock_out al desactivarse resuelve la alerta
     */
    public function test_producto_pieza_unica_en_stock_out_al_desactivarse_resuelve_alerta(): void
    {
        $producto = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Vestido Desactivable ' . uniqid(),
            'tipo_manejo' => TipoManejoProducto::PIEZA_UNICA,
            'precio_venta_base' => 300.00,
            'activo' => true,
            'creado_por' => $this->usuario->id_usuario,
        ]);

        // Sincronizar alerta de 0 piezas disponibles
        NotificacionStockService::evaluarYSincronizarProductoPiezaUnica($producto);

        $alerta = Notificacion::where('categoria', 'inventario')
            ->where('tipo', 'stock_out')
            ->where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_piezas")
            ->where('descartada', false)
            ->first();

        $this->assertNotNull($alerta, 'Debe existir alerta activa inicial');

        // Desactivar el producto
        $producto->activo = false;
        $producto->save();

        $alerta->refresh();
        $this->assertTrue((bool) $alerta->descartada, 'Al desactivar el producto, la alerta de stock_out debe resolverse');
        $this->assertEquals('producto_desactivado', $alerta->meta['motivo_cierre']);
    }
}
