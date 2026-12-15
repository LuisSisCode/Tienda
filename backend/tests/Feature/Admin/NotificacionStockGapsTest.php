<?php

namespace Tests\Feature\Admin;

use App\Enums\EstadoCaja;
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
use App\Models\Producto;
use App\Models\Rol;
use App\Models\Talla;
use App\Models\Usuario;
use App\Models\VarianteProducto;
use App\Services\Compras\ComprasService;
use App\Services\DevolucionService;
use App\Services\NotificacionStockService;
use App\Services\ReversionVentaService;
use App\Services\VarianteService;
use App\Services\VentaService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class NotificacionStockGapsTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $usuario;
    private Caja $cajaAbierta;
    private MetodoPago $metodoPago;
    private Producto $producto;
    private Talla $talla;
    private Color $color;

    protected function setUp(): void
    {
        parent::setUp();

        $rol = Rol::firstOrCreate(['nombre' => 'Admin Stock Gaps Test']);
        $modulos = ['Ventas', 'Inventario', 'Compras'];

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
            'apellidos' => 'Gaps Tester',
            'correo' => 'gaps_tester_' . rand(1000, 9999) . '@test.com',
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

        $inventario = Inventario::create(['nombre' => 'Inv Gaps ' . rand(100, 999), 'activo' => true]);
        $categoria = CategoriaInventario::create([
            'nombre' => 'Cat Gaps ' . rand(100, 999),
            'id_inventario' => $inventario->id_inventario,
            'activo' => true,
        ]);

        $this->producto = Producto::create([
            'id_categoria' => $categoria->id_categoria,
            'nombre_p' => 'Traje de Prueba Gaps ' . rand(100, 999),
            'tipo_manejo' => TipoManejoProducto::STOCK,
            'precio_venta_base' => 120.00,
            'stock_minimo' => 2,
            'activo' => true,
            'creado_por' => $this->usuario->id_usuario,
        ]);

        $this->talla = Talla::firstOrCreate(['valor' => 'M', 'tipo_talla' => 'letras']);
        $this->color = Color::firstOrCreate(['nombre' => 'Negro Gaps'], ['codigo_hex' => '#000000']);
    }

    /**
     * Test 1: Crear variante con stock inicial 0 genera automáticamente stock_out
     */
    public function test_crear_variante_con_stock_cero_genera_notificacion_stock_out(): void
    {
        $varianteService = app(VarianteService::class);
        $variante = $varianteService->crearVariante([
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $this->talla->id_talla,
            'id_color' => $this->color->id_color,
            'stock_actual' => 0,
            'precio_venta' => 120.00,
            'activo' => true,
        ], $this->usuario->id_usuario);

        $notif = Notificacion::where('categoria', 'inventario')
            ->where('tipo', 'stock_out')
            ->where('meta->variante_id', $variante->id_variante)
            ->where('descartada', false)
            ->first();

        $this->assertNotNull($notif, 'Debe crearse la notificación stock_out automáticamente al crear la variante');
        $this->assertEquals("inventario_stock_out_prod_{$this->producto->id_producto}_var_{$variante->id_variante}", $notif->meta['entity_key']);
    }

    /**
     * Test 2: Ajuste manual de stock a valor <= stock_minimo genera stock_low
     */
    public function test_ajuste_manual_de_stock_a_nivel_critico_genera_notificacion_stock_low(): void
    {
        $variante = VarianteProducto::create([
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $this->talla->id_talla,
            'id_color' => $this->color->id_color,
            'codigo_barra' => 'GAP' . rand(10000, 99999),
            'stock_actual' => 10,
            'precio_venta' => 120.00,
            'activo' => true,
        ]);

        $varianteService = app(VarianteService::class);
        $varianteService->actualizarVariante($variante, [
            'stock_actual' => 2, // Igual a stock_minimo = 2
        ], $this->usuario->id_usuario);

        $notif = Notificacion::where('categoria', 'inventario')
            ->where('tipo', 'stock_low')
            ->where('meta->variante_id', $variante->id_variante)
            ->where('descartada', false)
            ->first();

        $this->assertNotNull($notif, 'El ajuste manual a stock_minimo debe generar stock_low');
        $this->assertEquals(2, $notif->meta['stock_actual']);
    }

    /**
     * Test 3: Compra que repone stock de una variante en stock_out cierra la alerta previa
     */
    public function test_compra_que_repone_stock_cierra_notificacion_previa_automaticamente(): void
    {
        // 1. Crear variante con stock 0 (se genera stock_out)
        $variante = VarianteProducto::create([
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $this->talla->id_talla,
            'id_color' => $this->color->id_color,
            'codigo_barra' => 'GAP' . rand(10000, 99999),
            'stock_actual' => 0,
            'precio_venta' => 120.00,
            'activo' => true,
        ]);

        $alertaAntes = Notificacion::where('categoria', 'inventario')
            ->where('tipo', 'stock_out')
            ->where('meta->variante_id', $variante->id_variante)
            ->where('descartada', false)
            ->first();
        $this->assertNotNull($alertaAntes, 'Debe existir alerta stock_out previa');

        // 2. Registrar compra de 20 unidades vía ComprasService
        $comprasService = app(ComprasService::class);
        $comprasService->registrar([
            'metodo_pago' => 'Efectivo',
            'detalles' => [
                [
                    'id_producto' => $this->producto->id_producto,
                    'id_talla' => $this->talla->id_talla,
                    'id_color' => $this->color->id_color,
                    'id_variante' => $variante->id_variante,
                    'cantidad' => 20,
                    'precio_compra_unitario' => 50.00,
                ],
            ],
        ], $this->usuario->id_usuario);

        $variante->refresh();
        $this->assertEquals(20, $variante->stock_actual);

        // 3. Verificar que la alerta previa se cerró automáticamente
        $alertaDespues = Notificacion::find($alertaAntes->id);
        $this->assertTrue((bool) $alertaDespues->descartada, 'La alerta previa debe quedar descartada = true');
        $this->assertEquals('stock_repuesto', $alertaDespues->meta['motivo_cierre']);
        $this->assertEquals(20, $alertaDespues->meta['stock_repuesto_a']);
    }

    /**
     * Test 4: Reversión/Anulación de venta que restaura stock cierra la alerta previa
     */
    public function test_reversion_de_venta_que_restaura_stock_cierra_notificacion_previa(): void
    {
        Sanctum::actingAs($this->usuario);

        $variante = VarianteProducto::create([
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $this->talla->id_talla,
            'id_color' => $this->color->id_color,
            'codigo_barra' => 'GAP' . rand(10000, 99999),
            'stock_actual' => 5,
            'precio_venta' => 120.00,
            'activo' => true,
        ]);

        // Venta de 5 unidades deja stock en 0 (genera stock_out)
        $ventaService = app(VentaService::class);
        $venta = $ventaService->registrarVenta([
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 600.00,
            'detalles' => [
                ['id_variante' => $variante->id_variante, 'cantidad' => 5],
            ],
        ], $this->usuario->id_usuario);

        $variante->refresh();
        $this->assertEquals(0, $variante->stock_actual);

        $alertaStockOut = Notificacion::where('categoria', 'inventario')
            ->where('tipo', 'stock_out')
            ->where('meta->variante_id', $variante->id_variante)
            ->where('descartada', false)
            ->first();
        $this->assertNotNull($alertaStockOut);

        // Anular la venta
        $reversionService = app(ReversionVentaService::class);
        $reversionService->revertirVenta($venta, 'Error en digitación por cliente', $this->usuario->id_usuario);

        $variante->refresh();
        $this->assertEquals(5, $variante->stock_actual);

        $alertaStockOut->refresh();
        $this->assertTrue((bool) $alertaStockOut->descartada, 'Al anular la venta y restaurar stock, la alerta debe cerrarse');
        $this->assertEquals('stock_repuesto', $alertaStockOut->meta['motivo_cierre']);
    }

    /**
     * Test 5: Devolución de venta que restaura stock cierra la alerta previa
     */
    public function test_devolucion_de_venta_que_restaura_stock_cierra_notificacion_previa(): void
    {
        Sanctum::actingAs($this->usuario);

        $variante = VarianteProducto::create([
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $this->talla->id_talla,
            'id_color' => $this->color->id_color,
            'codigo_barra' => 'GAP' . rand(10000, 99999),
            'stock_actual' => 5,
            'precio_venta' => 120.00,
            'activo' => true,
        ]);

        $ventaService = app(VentaService::class);
        $venta = $ventaService->registrarVenta([
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 600.00,
            'detalles' => [
                ['id_variante' => $variante->id_variante, 'cantidad' => 5],
            ],
        ], $this->usuario->id_usuario);

        $variante->refresh();
        $this->assertEquals(0, $variante->stock_actual);

        $alerta = Notificacion::where('categoria', 'inventario')
            ->where('tipo', 'stock_out')
            ->where('meta->variante_id', $variante->id_variante)
            ->where('descartada', false)
            ->first();
        $this->assertNotNull($alerta);

        // Procesar devolución de las 5 prendas
        $detalleVenta = $venta->detalles()->first();
        $devolucionService = app(DevolucionService::class);
        $devolucionService->registrarDevolucion($venta, [
            'motivo' => 'Talla incorrecta',
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'detalles' => [
                [
                    'id_detalle_v' => $detalleVenta->id_detalle_v,
                    'cantidad' => 5,
                ],
            ],
        ], $this->usuario->id_usuario);

        $variante->refresh();
        $this->assertEquals(5, $variante->stock_actual);

        $alerta->refresh();
        $this->assertTrue((bool) $alerta->descartada);
        $this->assertEquals('stock_repuesto', $alerta->meta['motivo_cierre']);
    }

    /**
     * Test 6: Índice único previene duplicados bajo concurrencia
     */
    public function test_indice_unico_parcial_previene_duplicados_concurrentes(): void
    {
        $entityKey = "inventario_stock_out_prod_99999_var_88888";

        // Primera inserción exitosa
        $notif1 = Notificacion::create([
            'tipo' => 'stock_out',
            'categoria' => 'inventario',
            'titulo' => 'Alerta Concurrencia 1',
            'mensaje' => 'Mensaje 1',
            'descartada' => false,
            'meta' => ['entity_key' => $entityKey],
        ]);
        $this->assertNotNull($notif1->id);

        // Segunda inserción directa contra BD con la misma entity_key activa debe violar el constraint único
        $this->expectException(\Illuminate\Database\QueryException::class);
        Notificacion::create([
            'tipo' => 'stock_out',
            'categoria' => 'inventario',
            'titulo' => 'Alerta Concurrencia 2',
            'mensaje' => 'Mensaje 2',
            'descartada' => false,
            'meta' => ['entity_key' => $entityKey],
        ]);
    }

    /**
     * Test 7 (Fase 1): Variante con stock 0 activa se desactiva -> alerta stock_out se resuelve
     */
    public function test_variante_con_stock_cero_al_desactivarse_cierra_alerta_stock_out(): void
    {
        $variante = VarianteProducto::create([
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $this->talla->id_talla,
            'id_color' => $this->color->id_color,
            'codigo_barra' => 'GAP' . rand(10000, 99999),
            'stock_actual' => 0,
            'precio_venta' => 120.00,
            'activo' => true,
        ]);

        $alerta = Notificacion::where('categoria', 'inventario')
            ->where('tipo', 'stock_out')
            ->where('meta->variante_id', $variante->id_variante)
            ->where('descartada', false)
            ->first();

        $this->assertNotNull($alerta, 'Debe existir alerta activa inicial');

        // Desactivar variante
        $variante->activo = false;
        $variante->save();

        $alerta->refresh();
        $this->assertTrue((bool) $alerta->descartada, 'Al desactivar la variante, la alerta debe descartarse');
        $this->assertEquals('variante_desactivada', $alerta->meta['motivo_cierre']);
    }

    /**
     * Test 8 (Fase 1): Variante inactiva con stock crítico al activarse genera la alerta
     */
    public function test_variante_inactiva_con_stock_critico_al_activarse_genera_alerta(): void
    {
        $talla2 = Talla::firstOrCreate(['valor' => 'S', 'tipo_talla' => 'letras']);

        $variante = VarianteProducto::create([
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $talla2->id_talla,
            'id_color' => $this->color->id_color,
            'codigo_barra' => 'GAP' . rand(10000, 99999),
            'stock_actual' => 1,
            'precio_venta' => 120.00,
            'activo' => false,
        ]);

        $alertaAntes = Notificacion::where('categoria', 'inventario')
            ->where('meta->variante_id', $variante->id_variante)
            ->where('descartada', false)
            ->first();

        $this->assertNull($alertaAntes, 'Una variante inactiva no debe tener alertas activas al crearse');

        // Activar la variante
        $variante->activo = true;
        $variante->save();

        $alertaDespues = Notificacion::where('categoria', 'inventario')
            ->where('tipo', 'stock_low')
            ->where('meta->variante_id', $variante->id_variante)
            ->where('descartada', false)
            ->first();

        $this->assertNotNull($alertaDespues, 'Al activar la variante, debe generarse la alerta de stock crítico');
        $this->assertEquals(1, $alertaDespues->meta['stock_actual']);
    }

    /**
     * Test 9 (Fase 1): Variante activa con stock normal al desactivarse no genera alertas
     */
    public function test_variante_activa_con_stock_normal_al_desactivarse_no_genera_alertas(): void
    {
        $talla3 = Talla::firstOrCreate(['valor' => 'XL', 'tipo_talla' => 'letras']);

        $variante = VarianteProducto::create([
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $talla3->id_talla,
            'id_color' => $this->color->id_color,
            'codigo_barra' => 'GAP' . rand(10000, 99999),
            'stock_actual' => 10,
            'precio_venta' => 120.00,
            'activo' => true,
        ]);

        // Desactivar
        $variante->activo = false;
        $variante->save();

        $alerta = Notificacion::where('categoria', 'inventario')
            ->where('meta->variante_id', $variante->id_variante)
            ->first();

        $this->assertNull($alerta, 'No debe existir ninguna notificación');
    }
}
