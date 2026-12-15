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
use App\Services\NotificacionStockService;
use App\Services\VentaService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class NotificacionConsolidacionTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $usuario;
    private Caja $cajaAbierta;
    private MetodoPago $metodoPago;
    private CategoriaInventario $categoria;
    private Talla $tallaS;
    private Talla $tallaM;
    private Talla $tallaL;
    private Color $colorNegro;
    private Color $colorBlanco;
    private Color $colorAzul;

    protected function setUp(): void
    {
        parent::setUp();

        $rol = Rol::firstOrCreate(['nombre' => 'Admin Consolidacion Test']);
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
            'apellidos' => 'Consolidacion Tester',
            'correo' => 'consolidacion_' . rand(1000, 9999) . '@test.com',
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

        $inventario = Inventario::create(['nombre' => 'Inv Consolidacion ' . rand(100, 999), 'activo' => true]);
        $this->categoria = CategoriaInventario::create([
            'nombre' => 'Cat Consolidacion ' . rand(100, 999),
            'id_inventario' => $inventario->id_inventario,
            'activo' => true,
        ]);

        $this->tallaS = Talla::firstOrCreate(['valor' => 'S-Cons', 'tipo_talla' => 'letras']);
        $this->tallaM = Talla::firstOrCreate(['valor' => 'M-Cons', 'tipo_talla' => 'letras']);
        $this->tallaL = Talla::firstOrCreate(['valor' => 'L-Cons', 'tipo_talla' => 'letras']);

        $this->colorNegro = Color::firstOrCreate(['nombre' => 'Negro Cons'], ['codigo_hex' => '#000000']);
        $this->colorBlanco = Color::firstOrCreate(['nombre' => 'Blanco Cons'], ['codigo_hex' => '#FFFFFF']);
        $this->colorAzul = Color::firstOrCreate(['nombre' => 'Azul Cons'], ['codigo_hex' => '#0000FF']);
    }

    /**
     * Test 1: Producto con 3 variantes al agotarse las 3 genera alerta consolidada _total y cierra individuales
     */
    public function test_producto_con_tres_variantes_al_agotarse_todas_genera_alerta_consolidada_y_cierra_individuales(): void
    {
        Sanctum::actingAs($this->usuario);

        $producto = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Solera Verano ' . uniqid(),
            'tipo_manejo' => TipoManejoProducto::STOCK,
            'precio_venta_base' => 80.00,
            'stock_minimo' => 2,
            'activo' => true,
            'creado_por' => $this->usuario->id_usuario,
        ]);

        $v1 = VarianteProducto::create([
            'id_producto' => $producto->id_producto,
            'id_talla' => $this->tallaS->id_talla,
            'id_color' => $this->colorNegro->id_color,
            'codigo_barra' => 'SOL-1-' . uniqid(),
            'stock_actual' => 5,
            'precio_venta' => 80.00,
            'activo' => true,
        ]);

        $v2 = VarianteProducto::create([
            'id_producto' => $producto->id_producto,
            'id_talla' => $this->tallaM->id_talla,
            'id_color' => $this->colorBlanco->id_color,
            'codigo_barra' => 'SOL-2-' . uniqid(),
            'stock_actual' => 5,
            'precio_venta' => 80.00,
            'activo' => true,
        ]);

        $v3 = VarianteProducto::create([
            'id_producto' => $producto->id_producto,
            'id_talla' => $this->tallaL->id_talla,
            'id_color' => $this->colorAzul->id_color,
            'codigo_barra' => 'SOL-3-' . uniqid(),
            'stock_actual' => 5,
            'precio_venta' => 80.00,
            'activo' => true,
        ]);

        $ventaService = app(VentaService::class);

        // Venta 1: Se agota v1 (v2 y v3 siguen con stock)
        $ventaService->registrarVenta([
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 400.00,
            'detalles' => [['id_variante' => $v1->id_variante, 'cantidad' => 5]],
        ], $this->usuario->id_usuario);

        $alertaTotal1 = Notificacion::where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_total")
            ->where('descartada', false)
            ->first();
        $this->assertNull($alertaTotal1, 'No debe haber alerta consolidada mientras queden variantes con stock');

        // Venta 2: Se agota v2 (v3 sigue con stock)
        $ventaService->registrarVenta([
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 400.00,
            'detalles' => [['id_variante' => $v2->id_variante, 'cantidad' => 5]],
        ], $this->usuario->id_usuario);

        $alertaTotal2 = Notificacion::where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_total")
            ->where('descartada', false)
            ->first();
        $this->assertNull($alertaTotal2, 'No debe haber alerta consolidada todavía');

        // Venta 3: Se agota v3 -> TODAS las variantes activas quedan en 0
        $ventaService->registrarVenta([
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 400.00,
            'detalles' => [['id_variante' => $v3->id_variante, 'cantidad' => 5]],
        ], $this->usuario->id_usuario);

        // 1. Debe existir UNA sola alerta activa consolidada _total
        $alertaTotal = Notificacion::where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_total")
            ->where('descartada', false)
            ->first();
        $this->assertNotNull($alertaTotal, 'Debe existir la alerta consolidada de producto agotado');
        $this->assertEquals('stock_out', $alertaTotal->tipo);
        $this->assertStringContainsString('Producto Agotado', $alertaTotal->titulo);
        $this->assertEquals(3, $alertaTotal->meta['variantes_total']);

        // 2. Las alertas individuales de las 3 variantes deben estar descartadas con motivo 'consolidado_producto'
        $alertasIndiv = Notificacion::where('meta->producto_id', $producto->id_producto)
            ->whereNotNull('meta->variante_id')
            ->get();

        $this->assertCount(3, $alertasIndiv);
        foreach ($alertasIndiv as $ai) {
            $this->assertTrue((bool)$ai->descartada, "Alerta individual ID #{$ai->id} debe estar descartada");
            $this->assertEquals('consolidado_producto', $ai->meta['motivo_cierre']);
        }
    }

    /**
     * Test 2: Al reponer 1 variante se cierra alerta consolidada y se restauran las alertas individuales restantes
     */
    public function test_al_reponer_una_variante_se_cierra_alerta_consolidada_y_restauran_individuales_restantes(): void
    {
        Sanctum::actingAs($this->usuario);

        $producto = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Solera Reposicion ' . uniqid(),
            'tipo_manejo' => TipoManejoProducto::STOCK,
            'precio_venta_base' => 90.00,
            'stock_minimo' => 2,
            'activo' => true,
            'creado_por' => $this->usuario->id_usuario,
        ]);

        $v1 = VarianteProducto::create([
            'id_producto' => $producto->id_producto,
            'id_talla' => $this->tallaS->id_talla,
            'id_color' => $this->colorNegro->id_color,
            'codigo_barra' => 'REP-1-' . uniqid(),
            'stock_actual' => 0,
            'precio_venta' => 90.00,
            'activo' => true,
        ]);

        $v2 = VarianteProducto::create([
            'id_producto' => $producto->id_producto,
            'id_talla' => $this->tallaM->id_talla,
            'id_color' => $this->colorBlanco->id_color,
            'codigo_barra' => 'REP-2-' . uniqid(),
            'stock_actual' => 0,
            'precio_venta' => 90.00,
            'activo' => true,
        ]);

        $v3 = VarianteProducto::create([
            'id_producto' => $producto->id_producto,
            'id_talla' => $this->tallaL->id_talla,
            'id_color' => $this->colorAzul->id_color,
            'codigo_barra' => 'REP-3-' . uniqid(),
            'stock_actual' => 0,
            'precio_venta' => 90.00,
            'activo' => true,
        ]);

        // Al crear las 3 en 0, se consolida la alerta total
        $alertaTotal = Notificacion::where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_total")
            ->where('descartada', false)
            ->first();
        $this->assertNotNull($alertaTotal);

        // Reponer stock SOLO para v1 (10 unidades)
        $comprasService = app(ComprasService::class);
        $comprasService->registrar([
            'metodo_pago' => 'Efectivo',
            'detalles' => [
                [
                    'id_producto' => $producto->id_producto,
                    'id_variante' => $v1->id_variante,
                    'cantidad' => 10,
                    'precio_compra_unitario' => 40.00,
                ],
            ],
        ], $this->usuario->id_usuario);

        $v1->refresh();
        $this->assertEquals(10, $v1->stock_actual);

        // 1. La alerta consolidada debe haberse cerrado
        $alertaTotal->refresh();
        $this->assertTrue((bool)$alertaTotal->descartada, 'La alerta consolidada _total debe cerrarse');
        $this->assertEquals('producto_parcialmente_repuesto', $alertaTotal->meta['motivo_cierre']);

        // 2. v2 y v3 (que siguen en 0) deben tener alerta individual activa
        $alertaV2 = Notificacion::where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_var_{$v2->id_variante}")
            ->where('descartada', false)
            ->first();
        $this->assertNotNull($alertaV2, 'v2 en stock 0 debe tener alerta individual activa');

        $alertaV3 = Notificacion::where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_var_{$v3->id_variante}")
            ->where('descartada', false)
            ->first();
        $this->assertNotNull($alertaV3, 'v3 en stock 0 debe tener alerta individual activa');

        // 3. v1 (stock 10) no debe tener alerta activa
        $alertaV1 = Notificacion::where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_var_{$v1->id_variante}")
            ->where('descartada', false)
            ->first();
        $this->assertNull($alertaV1, 'v1 con stock 10 no debe tener alerta activa');
    }

    /**
     * Test 3: Producto con 2 variantes, solo 1 agotada -> no genera alerta consolidada
     */
    public function test_producto_con_dos_variantes_solo_una_agotada_no_genera_alerta_consolidada(): void
    {
        Sanctum::actingAs($this->usuario);

        $producto = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Solera Parcial ' . uniqid(),
            'tipo_manejo' => TipoManejoProducto::STOCK,
            'precio_venta_base' => 70.00,
            'stock_minimo' => 2,
            'activo' => true,
            'creado_por' => $this->usuario->id_usuario,
        ]);

        $v1 = VarianteProducto::create([
            'id_producto' => $producto->id_producto,
            'id_talla' => $this->tallaS->id_talla,
            'id_color' => $this->colorNegro->id_color,
            'codigo_barra' => 'PAR-1-' . uniqid(),
            'stock_actual' => 5,
            'precio_venta' => 70.00,
            'activo' => true,
        ]);

        $v2 = VarianteProducto::create([
            'id_producto' => $producto->id_producto,
            'id_talla' => $this->tallaM->id_talla,
            'id_color' => $this->colorBlanco->id_color,
            'codigo_barra' => 'PAR-2-' . uniqid(),
            'stock_actual' => 10,
            'precio_venta' => 70.00,
            'activo' => true,
        ]);

        // Venta de las 5 unidades de v1
        $ventaService = app(VentaService::class);
        $ventaService->registrarVenta([
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 350.00,
            'detalles' => [['id_variante' => $v1->id_variante, 'cantidad' => 5]],
        ], $this->usuario->id_usuario);

        // No debe existir alerta consolidada
        $alertaTotal = Notificacion::where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_total")
            ->first();
        $this->assertNull($alertaTotal, 'No debe generarse alerta _total si v2 tiene 10 unidades');

        // v1 debe tener alerta individual activa
        $alertaV1 = Notificacion::where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_var_{$v1->id_variante}")
            ->where('descartada', false)
            ->first();
        $this->assertNotNull($alertaV1, 'v1 agotada debe tener alerta individual activa');
    }

    /**
     * Test 4: Flujo completo cíclico no genera recursión infinita ni bloqueos
     */
    public function test_flujo_completo_no_genera_recursion_infinita_ni_bloqueos(): void
    {
        Sanctum::actingAs($this->usuario);

        $inicio = microtime(true);

        $producto = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Solera Ciclo ' . uniqid(),
            'tipo_manejo' => TipoManejoProducto::STOCK,
            'precio_venta_base' => 100.00,
            'stock_minimo' => 2,
            'activo' => true,
            'creado_por' => $this->usuario->id_usuario,
        ]);

        $v1 = VarianteProducto::create([
            'id_producto' => $producto->id_producto,
            'id_talla' => $this->tallaS->id_talla,
            'id_color' => $this->colorNegro->id_color,
            'codigo_barra' => 'CIC-1-' . uniqid(),
            'stock_actual' => 2,
            'precio_venta' => 100.00,
            'activo' => true,
        ]);

        $v2 = VarianteProducto::create([
            'id_producto' => $producto->id_producto,
            'id_talla' => $this->tallaM->id_talla,
            'id_color' => $this->colorBlanco->id_color,
            'codigo_barra' => 'CIC-2-' . uniqid(),
            'stock_actual' => 2,
            'precio_venta' => 100.00,
            'activo' => true,
        ]);

        $ventaService = app(VentaService::class);
        $comprasService = app(ComprasService::class);

        // Reiniciar contadores antes del ciclo de prueba
        NotificacionStockService::resetCounters();

        // Ciclo 1: Agotar ambas variantes (2 ventas)
        $ventaService->registrarVenta([
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 200.00,
            'detalles' => [['id_variante' => $v1->id_variante, 'cantidad' => 2]],
        ], $this->usuario->id_usuario);

        $ventaService->registrarVenta([
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 200.00,
            'detalles' => [['id_variante' => $v2->id_variante, 'cantidad' => 2]],
        ], $this->usuario->id_usuario);

        // Ciclo 2: Reponer v1 (1 compra) -> genera desconsolidación
        $comprasService->registrar([
            'metodo_pago' => 'Efectivo',
            'detalles' => [
                ['id_producto' => $producto->id_producto, 'id_variante' => $v1->id_variante, 'cantidad' => 5, 'precio_compra_unitario' => 50.00],
            ],
        ], $this->usuario->id_usuario);

        // Ciclo 3: Agotar v1 de nuevo (1 venta)
        $ventaService->registrarVenta([
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 500.00,
            'detalles' => [['id_variante' => $v1->id_variante, 'cantidad' => 5]],
        ], $this->usuario->id_usuario);

        $duracion = microtime(true) - $inicio;

        // Validar conteo acotado y exacto de llamadas (4 operaciones de negocio principales)
        $this->assertLessThanOrEqual(10, NotificacionStockService::$evaluarYSincronizarCalls, 'Las llamadas a evaluarYSincronizar deben estar estrictamente acotadas sin loops');
        $this->assertEquals(4, NotificacionStockService::$evaluarConsolidacionCalls, 'evaluarConsolidacionProducto debe ejecutarse exactamente 1 vez por cada operación de negocio (3 ventas + 1 compra)');
        $this->assertLessThan(5.0, $duracion, 'El ciclo completo debe ejecutarse en tiempo razonable');

        // La alerta consolidada debe estar activa nuevamente
        $alertaFinal = Notificacion::where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_total")
            ->where('descartada', false)
            ->first();
        $this->assertNotNull($alertaFinal, 'Tras volver a agotar todas las variantes, la alerta consolidada debe reactivarse');
    }

    /**
     * Test 5: Producto con 1 sola variante al agotarse mantiene formato individual _var_ y no consolida a _total
     */
    public function test_producto_con_una_sola_variante_al_agotarse_no_se_consolida_y_usa_formato_individual(): void
    {
        Sanctum::actingAs($this->usuario);

        $producto = Producto::create([
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Polera Unitaria ' . uniqid(),
            'tipo_manejo' => TipoManejoProducto::STOCK,
            'precio_venta_base' => 60.00,
            'stock_minimo' => 2,
            'activo' => true,
            'creado_por' => $this->usuario->id_usuario,
        ]);

        $variante = VarianteProducto::create([
            'id_producto' => $producto->id_producto,
            'id_talla' => $this->tallaS->id_talla,
            'id_color' => $this->colorNegro->id_color,
            'codigo_barra' => 'UNI-' . uniqid(),
            'stock_actual' => 3,
            'precio_venta' => 60.00,
            'activo' => true,
        ]);

        $ventaService = app(VentaService::class);
        $ventaService->registrarVenta([
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 180.00,
            'detalles' => [['id_variante' => $variante->id_variante, 'cantidad' => 3]],
        ], $this->usuario->id_usuario);

        // No debe existir alerta consolidada _total
        $alertaTotal = Notificacion::where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_total")
            ->where('descartada', false)
            ->first();
        $this->assertNull($alertaTotal, 'Un producto con 1 sola variante no debe generar alerta _total');

        // Debe existir alerta individual _var_
        $alertaIndividual = Notificacion::where('meta->entity_key', "inventario_stock_out_prod_{$producto->id_producto}_var_{$variante->id_variante}")
            ->where('descartada', false)
            ->first();
        $this->assertNotNull($alertaIndividual, 'Debe generarse alerta individual con formato _var_{id}');
        $this->assertEquals('stock_out', $alertaIndividual->tipo);
    }
}
