<?php

namespace Tests\Feature\Admin;

use App\Enums\EstadoCaja;
use App\Enums\EstadoPieza;
use App\Enums\EstadoUsuario;
use App\Enums\EstadoVenta;
use App\Models\Caja;
use App\Models\CategoriaInventario;
use App\Models\Color;
use App\Models\DetalleVenta;
use App\Models\Inventario;
use App\Models\MetodoPago;
use App\Models\Modulo;
use App\Models\MovimientoFinanciero;
use App\Models\PermisoRolModulo;
use App\Models\PiezaUnica;
use App\Models\Producto;
use App\Models\Rol;
use App\Models\Talla;
use App\Models\Usuario;
use App\Models\VarianteProducto;
use App\Models\Venta;
use App\Services\CajaService;
use App\Services\ReversionVentaService;
use App\Services\VentaService;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class VentaControllerTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $usuarioAdmin;

    private Usuario $usuarioSinPermisos;

    private MetodoPago $metodoEfectivo;

    private MetodoPago $metodoTransferencia;

    private Caja $cajaAbierta;

    private Producto $producto;

    private VarianteProducto $variante;

    private PiezaUnica $pieza;

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();
        Queue::fake();

        // 1. Roles y Permisos
        $rolAdmin = Rol::firstOrCreate(
            ['nombre' => 'Admin Ventas Test'],
            ['descripcion' => 'Rol admin para pruebas de ventas']
        );

        $rolSinPermisos = Rol::firstOrCreate(
            ['nombre' => 'Sin Permisos Ventas Test'],
            ['descripcion' => 'Rol sin permisos']
        );

        $moduloVentas = Modulo::firstOrCreate(['nombre' => 'Ventas']);

        PermisoRolModulo::firstOrCreate([
            'id_rol' => $rolAdmin->id_rol,
            'id_modulo' => $moduloVentas->id_modulo,
        ], [
            'puede_ver' => true,
            'puede_crear' => true,
            'puede_editar' => true,
            'puede_eliminar' => true,
            'puede_revertir' => true,
        ]);

        PermisoRolModulo::firstOrCreate([
            'id_rol' => $rolSinPermisos->id_rol,
            'id_modulo' => $moduloVentas->id_modulo,
        ], [
            'puede_ver' => false,
            'puede_crear' => false,
            'puede_editar' => false,
            'puede_eliminar' => false,
            'puede_revertir' => false,
        ]);

        // 2. Usuarios
        $this->usuarioAdmin = Usuario::create([
            'nombre' => 'Admin Venta',
            'apellidos' => 'Tester',
            'correo' => 'admin.ventas.test'.uniqid().'@americangiana.com',
            'contrasena' => Hash::make('Password123!'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO->value,
        ]);
        $this->usuarioAdmin->roles()->attach($rolAdmin->id_rol);

        $this->usuarioSinPermisos = Usuario::create([
            'nombre' => 'Sin Permisos',
            'apellidos' => 'Tester',
            'correo' => 'sinpermisos.ventas.test'.uniqid().'@americangiana.com',
            'contrasena' => Hash::make('Password123!'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO->value,
        ]);
        $this->usuarioSinPermisos->roles()->attach($rolSinPermisos->id_rol);

        // 3. Métodos de Pago
        $this->metodoEfectivo = MetodoPago::firstOrCreate(
            ['nombre' => 'Efectivo'],
            ['descripcion' => 'Pago en efectivo', 'activo' => true]
        );

        $this->metodoTransferencia = MetodoPago::firstOrCreate(
            ['nombre' => 'Transferencia Bancaria'],
            ['descripcion' => 'Pago digital transferencia', 'activo' => true]
        );

        // 4. Caja Abierta (cerrar cualquier caja abierta previa en la BD de pruebas)
        Caja::where('estado', EstadoCaja::ABIERTA->value)->update([
            'estado' => EstadoCaja::CERRADA->value,
            'fecha_cierre' => now(),
        ]);

        $this->cajaAbierta = Caja::create([
            'id_usuario_apertura' => $this->usuarioAdmin->id_usuario,
            'monto_apertura' => 200.00,
            'fecha_apertura' => now(),
            'estado' => EstadoCaja::ABIERTA->value,
            'es_prueba' => true,
        ]);

        // 5. Catálogos auxiliares
        $talla = Talla::firstOrCreate(
            ['valor' => 'M'.uniqid()],
            ['tipo_talla' => 'ropa']
        );
        $color = Color::firstOrCreate(['nombre' => 'Rojo Test'.uniqid()], ['codigo_hex' => '#FF0000']);
        $inventario = Inventario::firstOrCreate(['nombre' => 'Inventario Test '.uniqid()]);
        $cat = CategoriaInventario::firstOrCreate(
            ['nombre' => 'Vestidos Test'.uniqid()],
            ['id_inventario' => $inventario->id_inventario]
        );

        // 6. Producto y Variante
        $this->producto = Producto::create([
            'id_categoria' => $cat->id_categoria,
            'nombre_p' => 'Vestido Gala Test '.uniqid(),
            'tipo_manejo' => 'stock',
            'permite_alquiler' => false,
            'precio_compra' => 120.00,
            'precio_venta_base' => 300.00,
            'stock_minimo' => 1,
            'activo' => true,
            'creado_por' => $this->usuarioAdmin->id_usuario,
        ]);

        $this->variante = VarianteProducto::create([
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $talla->id_talla,
            'id_color' => $color->id_color,
            'codigo_barra' => 'P'.rand(10000000, 99999999),
            'stock_actual' => 5,
            'precio_compra' => 110.00,
            'precio_venta' => 300.00,
            'activo' => true,
        ]);

        // 7. Pieza Única
        $this->pieza = PiezaUnica::create([
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $talla->id_talla,
            'id_color' => $color->id_color,
            'codigo_barra' => 'P'.rand(10000000, 99999999),
            'estado' => EstadoPieza::DISPONIBLE->value,
            'precio_compra' => 130.00,
            'precio_venta' => 450.00,
            'precio_alquiler' => 150.00,
        ]);
    }

    public function test_no_puede_crear_venta_si_no_hay_caja_abierta(): void
    {
        // Cerrar todas las cajas
        Caja::query()->update([
            'estado' => EstadoCaja::CERRADA->value,
            'fecha_cierre' => now(),
        ]);

        $payload = [
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'detalles' => [
                [
                    'id_variante' => $this->variante->id_variante,
                    'cantidad' => 1,
                ],
            ],
        ];

        $response = $this->actingAs($this->usuarioAdmin)
            ->postJson('/api/admin/ventas', $payload);

        $response->assertStatus(422)
            ->assertJson([
                'success' => false,
            ]);
    }

    public function test_no_puede_crear_venta_con_stock_insuficiente(): void
    {
        $payload = [
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'detalles' => [
                [
                    'id_variante' => $this->variante->id_variante,
                    'cantidad' => 999, // Stock disponible es 5
                ],
            ],
        ];

        $response = $this->actingAs($this->usuarioAdmin)
            ->postJson('/api/admin/ventas', $payload);

        $response->assertStatus(422)
            ->assertJson([
                'success' => false,
            ]);
    }

    public function test_crear_venta_en_efectivo_con_pago_exacto_por_defecto(): void
    {
        $payload = [
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'detalles' => [
                [
                    'id_variante' => $this->variante->id_variante,
                    'cantidad' => 2,
                ],
            ],
        ];

        $response = $this->actingAs($this->usuarioAdmin)
            ->postJson('/api/admin/ventas', $payload);

        $response->assertStatus(201)
            ->assertJsonPath('success', true);

        $this->assertEquals(600.00, (float) $response->json('data.total'));
        $this->assertEquals(600.00, (float) $response->json('data.monto_recibido'));
        $this->assertEquals(0.00, (float) $response->json('data.cambio'));

        // Verificar descuento de stock
        $this->assertEquals(3, $this->variante->fresh()->stock_actual);

        // Verificar detalle con costo específico de la variante
        $detalle = DetalleVenta::where('id_variante', $this->variante->id_variante)->latest('id_detalle_v')->first();
        $this->assertEquals(110.00, $detalle->costo_unitario);
    }

    public function test_crear_venta_con_pieza_unica_cambia_estado_a_vendida_y_asigna_costo(): void
    {
        $payload = [
            'id_metodo_pago' => $this->metodoTransferencia->id_metodo_p,
            'detalles' => [
                [
                    'id_pieza' => $this->pieza->id_pieza,
                    'cantidad' => 1,
                ],
            ],
        ];

        $response = $this->actingAs($this->usuarioAdmin)
            ->postJson('/api/admin/ventas', $payload);

        $response->assertStatus(201);
        $this->assertEquals(450.00, (float) $response->json('data.total'));
        $response->assertJsonPath('data.monto_recibido', null)
            ->assertJsonPath('data.cambio', null);

        // Verificar que la pieza única quedó VENDIDA
        $this->assertEquals(EstadoPieza::VENDIDA, $this->pieza->fresh()->estado);

        // Verificar costo específico de la pieza
        $detalle = DetalleVenta::where('id_pieza', $this->pieza->id_pieza)->first();
        $this->assertEquals(130.00, $detalle->costo_unitario);
    }

    public function test_revertir_venta_en_efectivo_asigna_id_caja_y_restaura_stock(): void
    {
        // 1. Crear la venta en efectivo
        $venta = app(VentaService::class)->registrarVenta([
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'detalles' => [
                ['id_variante' => $this->variante->id_variante, 'cantidad' => 2],
            ],
        ], $this->usuarioAdmin->id_usuario);

        $this->assertEquals(3, $this->variante->fresh()->stock_actual);

        // 2. Revertir
        $response = $this->actingAs($this->usuarioAdmin)
            ->postJson("/api/admin/ventas/{$venta->id_venta}/revert", [
                'motivo' => 'Devolución de cliente por talla incorrecta',
            ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.estado', EstadoVenta::ANULADA->value);

        // 3. Stock restaurado
        $this->assertEquals(5, $this->variante->fresh()->stock_actual);

        // 4. Movimiento de egreso con id_caja asignado (porque fue efectivo)
        $movimiento = MovimientoFinanciero::where('id_venta', $venta->id_venta)
            ->where('descripcion', 'LIKE', '%Anulación%')
            ->first();

        $this->assertNotNull($movimiento);
        $this->assertEquals($this->cajaAbierta->id_caja, $movimiento->id_caja);
    }

    public function test_revertir_venta_digital_asigna_id_caja_null(): void
    {
        // 1. Crear venta por Transferencia
        $venta = app(VentaService::class)->registrarVenta([
            'id_metodo_pago' => $this->metodoTransferencia->id_metodo_p,
            'detalles' => [
                ['id_pieza' => $this->pieza->id_pieza, 'cantidad' => 1],
            ],
        ], $this->usuarioAdmin->id_usuario);

        $this->assertEquals(EstadoPieza::VENDIDA, $this->pieza->fresh()->estado);

        // 2. Revertir
        $response = $this->actingAs($this->usuarioAdmin)
            ->postJson("/api/admin/ventas/{$venta->id_venta}/revert", [
                'motivo' => 'Cancelación de transferencia digital',
            ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true);

        // 3. Pieza restaurada a DISPONIBLE
        $this->assertEquals(EstadoPieza::DISPONIBLE, $this->pieza->fresh()->estado);

        // 4. Movimiento de egreso con id_caja NULL (no descuenta efectivo físico)
        $movimiento = MovimientoFinanciero::where('id_venta', $venta->id_venta)
            ->where('descripcion', 'LIKE', '%Anulación%')
            ->first();

        $this->assertNotNull($movimiento);
        $this->assertNull($movimiento->id_caja);
    }

    public function test_usuario_sin_permiso_no_puede_revertir_venta(): void
    {
        $venta = app(VentaService::class)->registrarVenta([
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'detalles' => [
                ['id_variante' => $this->variante->id_variante, 'cantidad' => 1],
            ],
        ], $this->usuarioAdmin->id_usuario);

        $response = $this->actingAs($this->usuarioSinPermisos)
            ->postJson("/api/admin/ventas/{$venta->id_venta}/revert", [
                'motivo' => 'Intento sin permisos',
            ]);

        $response->assertStatus(403);
    }

    public function test_eliminar_venta_via_delete_ejecuta_reversion(): void
    {
        $venta = app(VentaService::class)->registrarVenta([
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'detalles' => [
                ['id_variante' => $this->variante->id_variante, 'cantidad' => 1],
            ],
        ], $this->usuarioAdmin->id_usuario);

        $response = $this->actingAs($this->usuarioAdmin)
            ->deleteJson("/api/admin/ventas/{$venta->id_venta}", [
                'motivo' => 'Eliminación administrativa de prueba',
            ]);

        $response->assertStatus(200);
        $response->assertJsonPath('success', true);
        $this->assertEquals(\App\Enums\EstadoVenta::ANULADA, $venta->fresh()->estado);
    }

    public function test_crear_venta_con_descuento_mayor_a_cien_bs(): void
    {
        $payload = [
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'descuento' => 150.00, // Comprueba que decimal(10,2) no desborda
            'detalles' => [
                [
                    'id_variante' => $this->variante->id_variante,
                    'cantidad' => 2, // Subtotal 600 - 150 = 450
                ],
            ],
        ];

        $response = $this->actingAs($this->usuarioAdmin)
            ->postJson('/api/admin/ventas', $payload);

        $response->assertStatus(201)
            ->assertJsonPath('success', true);

        $this->assertEquals(600.00, (float) $response->json('data.subtotal'));
        $this->assertEquals(150.00, (float) $response->json('data.descuento'));
        $this->assertEquals(450.00, (float) $response->json('data.total'));
    }

    public function test_anulacion_de_venta_en_efectivo_no_duplica_deduccion_en_resumen_caja(): void
    {
        $cajaService = app(CajaService::class);
        $reversionService = app(ReversionVentaService::class);

        // 1. Registrar venta en efectivo por Bs 300
        $venta = app(VentaService::class)->registrarVenta([
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'detalles' => [
                ['id_variante' => $this->variante->id_variante, 'cantidad' => 1],
            ],
        ], $this->usuarioAdmin->id_usuario);

        // Esperado con venta: 200 (apertura) + 300 (venta) = 500
        $resumenConVenta = $cajaService->obtenerResumenCaja($this->cajaAbierta);
        $this->assertEquals(500.00, $resumenConVenta['resumen']['monto_esperado_efectivo']);
        $this->assertEquals(300.00, $resumenConVenta['resumen']['ventas_efectivo']);

        // 2. Anular la venta
        $reversionService->revertirVenta($venta, 'Anulación de prueba', $this->usuarioAdmin->id_usuario);

        // Esperado tras anulación: dinero devuelto al cliente -> 200 (apertura) + 0 (ventas) - 0 (salidas dobles) = 200
        $resumenTrasAnulacion = $cajaService->obtenerResumenCaja($this->cajaAbierta);
        $this->assertEquals(0.00, $resumenTrasAnulacion['resumen']['ventas_efectivo']);
        $this->assertEquals(0.00, $resumenTrasAnulacion['resumen']['salidas_efectivo']);
        $this->assertEquals(200.00, $resumenTrasAnulacion['resumen']['monto_esperado_efectivo']);
    }

    public function test_buscar_venta_por_numero_boleta_exacto(): void
    {
        $venta1 = app(VentaService::class)->registrarVenta([
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'detalles' => [
                ['id_variante' => $this->variante->id_variante, 'cantidad' => 1],
            ],
        ], $this->usuarioAdmin->id_usuario);

        $response = $this->actingAs($this->usuarioAdmin)
            ->getJson("/api/admin/ventas?buscar={$venta1->numero_boleta}");

        $response->assertStatus(200)
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $venta1->id_venta)
            ->assertJsonPath('data.0.numero_boleta', $venta1->numero_boleta);
    }

    public function test_buscar_venta_por_codigo_barra_de_variante(): void
    {
        $venta = app(VentaService::class)->registrarVenta([
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'detalles' => [
                ['id_variante' => $this->variante->id_variante, 'cantidad' => 1],
            ],
        ], $this->usuarioAdmin->id_usuario);

        $response = $this->actingAs($this->usuarioAdmin)
            ->getJson("/api/admin/ventas?buscar={$this->variante->codigo_barra}");

        $response->assertStatus(200);
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($venta->id_venta, $ids);
    }

    public function test_buscar_venta_por_codigo_barra_de_pieza_unica(): void
    {
        $venta = app(VentaService::class)->registrarVenta([
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'detalles' => [
                ['id_pieza' => $this->pieza->id_pieza, 'cantidad' => 1],
            ],
        ], $this->usuarioAdmin->id_usuario);

        $response = $this->actingAs($this->usuarioAdmin)
            ->getJson("/api/admin/ventas?buscar={$this->pieza->codigo_barra}");

        $response->assertStatus(200);
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($venta->id_venta, $ids);
    }

    public function test_paginacion_de_ventas_retorna_metadata_correcta(): void
    {
        // Registrar al menos 3 ventas
        for ($i = 0; $i < 3; $i++) {
            app(VentaService::class)->registrarVenta([
                'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
                'detalles' => [
                    ['id_variante' => $this->variante->id_variante, 'cantidad' => 1],
                ],
            ], $this->usuarioAdmin->id_usuario);
        }

        $response = $this->actingAs($this->usuarioAdmin)
            ->getJson('/api/admin/ventas?page=1&per_page=2');

        $response->assertStatus(200)
            ->assertJsonPath('meta.current_page', 1)
            ->assertJsonPath('meta.per_page', 2)
            ->assertJsonStructure([
                'data',
                'meta' => [
                    'current_page',
                    'last_page',
                    'per_page',
                    'total',
                ],
                'links',
            ]);

        $this->assertGreaterThanOrEqual(3, (int) $response->json('meta.total'));
        $this->assertGreaterThanOrEqual(2, (int) $response->json('meta.last_page'));
    }

    public function test_invalidacion_de_cache_al_crear_venta_refleja_cambios_inmediatamente(): void
    {
        // 1. Primera consulta: puebla la caché
        $res1 = $this->actingAs($this->usuarioAdmin)
            ->getJson('/api/admin/ventas?per_page=15');
        $res1->assertStatus(200);
        $totalInicial = (int) $res1->json('meta.total');

        // 2. Registrar nueva venta vía HTTP
        $resStore = $this->actingAs($this->usuarioAdmin)
            ->postJson('/api/admin/ventas', [
                'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
                'detalles' => [
                    ['id_variante' => $this->variante->id_variante, 'cantidad' => 1],
                ],
            ]);
        $resStore->assertStatus(201);
        $nuevaVentaId = $resStore->json('data.id');

        // 3. Segunda consulta inmediata: debe reflejar el nuevo total sin esperar TTL
        $res2 = $this->actingAs($this->usuarioAdmin)
            ->getJson('/api/admin/ventas?per_page=15');
        $res2->assertStatus(200);

        $this->assertEquals($totalInicial + 1, (int) $res2->json('meta.total'));
        $ids = collect($res2->json('data'))->pluck('id')->all();
        $this->assertContains($nuevaVentaId, $ids);
    }

    public function test_primera_invalidacion_en_frio_de_cache_version_funciona_correctamente(): void
    {
        // Olvidar la clave de versión para simular caché en frío / primer arranque
        Cache::forget(VentaService::CACHE_VERSION_KEY);
        $this->assertFalse(Cache::has(VentaService::CACHE_VERSION_KEY));

        // Ejecutar invalidación en frío
        VentaService::invalidarCacheVentas();

        // Debe inicializar en 1 e incrementar a 2 sin arrojar excepción
        $this->assertTrue(Cache::has(VentaService::CACHE_VERSION_KEY));
        $this->assertEquals(2, (int) Cache::get(VentaService::CACHE_VERSION_KEY));
    }

    public function test_obtener_resumen_caja_sigue_en_tiempo_real_sin_cache(): void
    {
        $cajaService = app(CajaService::class);

        // Modificar versión de ventas en caché no afecta el cálculo en vivo de resumen de caja
        VentaService::invalidarCacheVentas();

        $resumen = $cajaService->obtenerResumenCaja($this->cajaAbierta);
        $this->assertArrayHasKey('monto_esperado_efectivo', $resumen['resumen']);
        $this->assertArrayHasKey('ventas_efectivo', $resumen['resumen']);
        $this->assertEquals(200.00, (float) $resumen['resumen']['monto_esperado_efectivo']);
    }

    public function test_cache_incompleto_o_corrupto_degrada_a_db_sin_lanzar_type_error(): void
    {
        // 1. Simular que la caché tiene una entrada corrupta / no es instancia de paginador
        $version = (int) Cache::get(VentaService::CACHE_VERSION_KEY, 1);
        $filtros = ['page' => 1, 'per_page' => 15];
        $filtrosClave = $filtros;
        unset($filtrosClave['page']);
        ksort($filtrosClave);
        $hashFiltros = md5(serialize($filtrosClave));
        $cacheKey = "ventas:list:v{$version}:page_1:per_15:filters_{$hashFiltros}";

        // Guardar un objeto/string corrupto en la clave
        Cache::put($cacheKey, 'corrupted_payload_or_incomplete_class', 600);

        // 2. Ejecutar listar(): debe detectar la anomalía, purgar la clave y retornar el paginador fresco desde DB
        $resultado = app(VentaService::class)->listar($filtros);

        $this->assertInstanceOf(LengthAwarePaginator::class, $resultado);
    }

    public function test_show_venta_retorna_monto_devuelto_prorrateado_con_descuento(): void
    {
        $this->actingAs($this->usuarioAdmin);

        // Venta: 2 unidades de variante a 150 Bs = Subtotal 300 Bs. Descuento 50 Bs. Total 250 Bs.
        $venta = Venta::create([
            'id_usuario'     => $this->usuarioAdmin->id_usuario,
            'id_metodo_p'    => $this->metodoEfectivo->id_metodo_p,
            'id_caja'        => $this->cajaAbierta->id_caja,
            'numero_boleta'  => 889911,
            'fecha_hora'     => now(),
            'subtotal'       => 300.00,
            'descuento'      => 50.00,
            'total'          => 250.00,
            'monto_recibido' => 250.00,
            'cambio'         => 0.00,
            'estado'         => EstadoVenta::COMPLETADA,
        ]);

        $detalle = DetalleVenta::create([
            'id_venta'        => $venta->id_venta,
            'id_variante'     => $this->variante->id_variante,
            'cantidad'        => 2,
            'precio_unitario' => 150.00,
            'subtotal'        => 300.00,
        ]);

        // Registrar devolución parcial de 1 unidad
        // Con descuento prorrateado (50/300 = 16.6667%), precio efectivo = 150 * (250/300) = 125.00 Bs
        $responseDev = $this->postJson("/api/admin/ventas/{$venta->id_venta}/devolucion", [
            'motivo'   => 'Devolución parcial de prenda con descuento',
            'detalles' => [
                [
                    'id_detalle_v' => $detalle->id_detalle_v,
                    'cantidad'     => 1,
                ],
            ],
        ]);

        $responseDev->assertStatus(201);
        $this->assertEquals(125.00, (float) $responseDev->json('data.monto_reembolso'));

        // Consultar el detalle de la venta mediante GET /api/admin/ventas/{venta}
        $responseShow = $this->getJson("/api/admin/ventas/{$venta->id_venta}");

        $responseShow->assertStatus(200);
        $responseShow->assertJsonPath('success', true);
        $responseShow->assertJsonPath('data.id', $venta->id_venta);
        $this->assertEquals(125.00, (float) $responseShow->json('data.total_devuelto'));
        $this->assertEquals(125.00, (float) $responseShow->json('data.total_neto'));
        $this->assertEquals(1, $responseShow->json('data.detalles.0.cantidad_devuelta'));
        $this->assertEquals(125.00, (float) $responseShow->json('data.detalles.0.monto_devuelto'));
    }

    public function test_venta_con_pago_mixto_efectivo_y_qr_cuadra_caja_y_retorna_desglose(): void
    {
        $metodoQr = \App\Models\MetodoPago::firstOrCreate(['nombre' => 'Transferencia / QR']);

        $res = $this->actingAs($this->usuarioAdmin)
            ->postJson('/api/admin/ventas', [
                'pagos' => [
                    ['id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'monto' => 200.00],
                    ['id_metodo_pago' => $metodoQr->id_metodo_p, 'monto' => 400.00],
                ],
                'monto_recibido' => 220.00,
                'cambio' => 20.00,
                'detalles' => [
                    ['id_variante' => $this->variante->id_variante, 'cantidad' => 2], // 2 * 300 = 600
                ],
            ]);

        $res->assertStatus(201);
        $res->assertJsonCount(2, 'data.pagos');
        $this->assertEquals(220.00, (float) $res->json('data.monto_recibido'));
        $this->assertEquals(20.00, (float) $res->json('data.cambio'));

        $resumen = app(CajaService::class)->obtenerResumenCaja($this->cajaAbierta)['resumen'];
        $this->assertEquals(200.00, (float) $resumen['ventas_efectivo']);
        $this->assertEquals(400.00, (float) $resumen['ventas_transferencia']);
        $this->assertEquals(600.00, (float) $resumen['ventas_total']);
    }

    public function test_venta_guarda_cliente_nombre_opcional_y_permite_buscar_por_nombre(): void
    {
        $res = $this->actingAs($this->usuarioAdmin)
            ->postJson('/api/admin/ventas', [
                'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
                'cliente_nombre' => 'María Fernanda López',
                'detalles' => [
                    ['id_variante' => $this->variante->id_variante, 'cantidad' => 1],
                ],
            ]);

        $res->assertStatus(201);
        $this->assertEquals('María Fernanda López', $res->json('data.cliente_nombre'));

        $searchRes = $this->actingAs($this->usuarioAdmin)
            ->getJson('/api/admin/ventas?buscar=Fernanda');
        $searchRes->assertStatus(200);
        $this->assertGreaterThanOrEqual(1, count($searchRes->json('data')));
        $this->assertEquals('María Fernanda López', $searchRes->json('data.0.cliente_nombre'));
    }

    public function test_revertir_venta_mixta_con_qr_mayor_a_efectivo_exige_caja_y_separa_egresos(): void
    {
        $metodoQr = MetodoPago::firstOrCreate(['nombre' => 'QR']);

        $res = $this->actingAs($this->usuarioAdmin)
            ->postJson('/api/admin/ventas', [
                'pagos' => [
                    ['id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'monto' => 200.00],
                    ['id_metodo_pago' => $metodoQr->id_metodo_p, 'monto' => 400.00],
                ],
                'detalles' => [
                    ['id_variante' => $this->variante->id_variante, 'cantidad' => 2], // 600
                ],
            ]);

        $res->assertStatus(201);
        $idVenta = $res->json('data.id');

        $revRes = $this->actingAs($this->usuarioAdmin)
            ->postJson("/api/admin/ventas/{$idVenta}/revert", [
                'motivo' => 'Anulación de prueba pago mixto',
            ]);

        $revRes->assertStatus(200);

        // Debe registrar dos egresos separados: Bs 200 con id_caja y Bs 400 con id_caja null
        $this->assertDatabaseHas('movimiento_financiero', [
            'id_venta' => $idVenta,
            'subtipo' => 'anulacion_venta',
            'id_caja' => $this->cajaAbierta->id_caja,
            'monto' => 200.00,
        ]);
        $this->assertDatabaseHas('movimiento_financiero', [
            'id_venta' => $idVenta,
            'subtipo' => 'anulacion_venta',
            'id_caja' => null,
            'monto' => 400.00,
        ]);

        $resumen = app(CajaService::class)->obtenerResumenCaja($this->cajaAbierta)['resumen'];
        $this->assertEquals((float) $this->cajaAbierta->monto_apertura, (float) $resumen['monto_esperado_efectivo']);
    }

    public function test_revertir_venta_mixta_escenarios_completos_y_devolucion_parcial(): void
    {
        $metodoQr = MetodoPago::firstOrCreate(['nombre' => 'QR']);

        // 1. Efectivo > QR (400 Efectivo + 200 QR = 600)
        $res1 = $this->actingAs($this->usuarioAdmin)->postJson('/api/admin/ventas', [
            'pagos' => [
                ['id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'monto' => 400.00],
                ['id_metodo_pago' => $metodoQr->id_metodo_p, 'monto' => 200.00],
            ],
            'detalles' => [['id_variante' => $this->variante->id_variante, 'cantidad' => 2]],
        ]);
        $res1->assertStatus(201);
        $id1 = $res1->json('data.id');
        $this->actingAs($this->usuarioAdmin)->postJson("/api/admin/ventas/{$id1}/revert", ['motivo' => 'Efectivo > QR'])->assertStatus(200);
        $this->assertDatabaseHas('movimiento_financiero', ['id_venta' => $id1, 'subtipo' => 'anulacion_venta', 'id_caja' => $this->cajaAbierta->id_caja, 'monto' => 400.00]);
        $this->assertDatabaseHas('movimiento_financiero', ['id_venta' => $id1, 'subtipo' => 'anulacion_venta', 'id_caja' => null, 'monto' => 200.00]);

        // 2. Efectivo = QR (300 Efectivo + 300 QR = 600)
        $res2 = $this->actingAs($this->usuarioAdmin)->postJson('/api/admin/ventas', [
            'pagos' => [
                ['id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'monto' => 300.00],
                ['id_metodo_pago' => $metodoQr->id_metodo_p, 'monto' => 300.00],
            ],
            'detalles' => [['id_variante' => $this->variante->id_variante, 'cantidad' => 2]],
        ]);
        $res2->assertStatus(201);
        $id2 = $res2->json('data.id');
        $this->actingAs($this->usuarioAdmin)->postJson("/api/admin/ventas/{$id2}/revert", ['motivo' => 'Efectivo = QR'])->assertStatus(200);
        $this->assertDatabaseHas('movimiento_financiero', ['id_venta' => $id2, 'subtipo' => 'anulacion_venta', 'id_caja' => $this->cajaAbierta->id_caja, 'monto' => 300.00]);
        $this->assertDatabaseHas('movimiento_financiero', ['id_venta' => $id2, 'subtipo' => 'anulacion_venta', 'id_caja' => null, 'monto' => 300.00]);

        // 3. 100% Efectivo (300)
        $res3 = $this->actingAs($this->usuarioAdmin)->postJson('/api/admin/ventas', [
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'detalles' => [['id_variante' => $this->variante->id_variante, 'cantidad' => 1]],
        ]);
        $res3->assertStatus(201);
        $id3 = $res3->json('data.id');
        $this->actingAs($this->usuarioAdmin)->postJson("/api/admin/ventas/{$id3}/revert", ['motivo' => '100% Efectivo'])->assertStatus(200);
        $this->assertDatabaseHas('movimiento_financiero', ['id_venta' => $id3, 'subtipo' => 'anulacion_venta', 'id_caja' => $this->cajaAbierta->id_caja, 'monto' => 300.00]);

        // 4. Anulación con devolución parcial previa en venta mixta (100 Efectivo + 500 QR = 600; devuelve 1 unidad = 300, queda 300 -> 50 Efectivo + 250 QR)
        $res4 = $this->actingAs($this->usuarioAdmin)->postJson('/api/admin/ventas', [
            'pagos' => [
                ['id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'monto' => 100.00],
                ['id_metodo_pago' => $metodoQr->id_metodo_p, 'monto' => 500.00],
            ],
            'detalles' => [['id_variante' => $this->variante->id_variante, 'cantidad' => 2]],
        ]);
        $res4->assertStatus(201);
        $id4 = $res4->json('data.id');
        $idDetalle4 = \App\Models\DetalleVenta::where('id_venta', $id4)->firstOrFail()->id_detalle_v;
        $this->actingAs($this->usuarioAdmin)->postJson("/api/admin/ventas/{$id4}/devolucion", [
            'motivo' => 'Devolución parcial 1 prenda',
            'detalles' => [['id_detalle_v' => $idDetalle4, 'cantidad' => 1]],
        ])->assertStatus(201);

        $this->actingAs($this->usuarioAdmin)->postJson("/api/admin/ventas/{$id4}/revert", ['motivo' => 'Anulación saldo restante'])->assertStatus(200);
        $egresosAnulacion4 = \App\Models\MovimientoFinanciero::where('id_venta', $id4)->where('subtipo', 'anulacion_venta')->get();
        $this->assertEquals(300.00, round((float) $egresosAnulacion4->sum('monto'), 2));
        $this->assertEquals(50.00, (float) $egresosAnulacion4->whereNotNull('id_caja')->sum('monto'));
        $this->assertEquals(250.00, (float) $egresosAnulacion4->whereNull('id_caja')->sum('monto'));

        // 5. 100% QR y Mixta sin caja abierta: 100% QR pasa sin caja; Mixta con efectivo > 0 rechaza con 422
        $res5 = $this->actingAs($this->usuarioAdmin)->postJson('/api/admin/ventas', [
            'id_metodo_pago' => $metodoQr->id_metodo_p,
            'detalles' => [['id_variante' => $this->variante->id_variante, 'cantidad' => 1]],
        ]);
        $res5->assertStatus(201);
        $id5 = $res5->json('data.id');

        $res6 = $this->actingAs($this->usuarioAdmin)->postJson('/api/admin/ventas', [
            'pagos' => [
                ['id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'monto' => 100.00],
                ['id_metodo_pago' => $metodoQr->id_metodo_p, 'monto' => 200.00],
            ],
            'detalles' => [['id_variante' => $this->variante->id_variante, 'cantidad' => 1]],
        ]);
        $res6->assertStatus(201);
        $id6 = $res6->json('data.id');

        // Cerrar caja para probar sin caja abierta (estado no está en $fillable de Caja)
        $this->cajaAbierta->forceFill(['estado' => 'cerrada', 'fecha_cierre' => now(), 'monto_cierre' => 500.00])->save();

        $this->actingAs($this->usuarioAdmin)->postJson("/api/admin/ventas/{$id5}/revert", ['motivo' => '100% QR sin caja'])->assertStatus(200);
        $this->assertDatabaseHas('movimiento_financiero', ['id_venta' => $id5, 'subtipo' => 'anulacion_venta', 'id_caja' => null, 'monto' => 300.00]);

        $this->actingAs($this->usuarioAdmin)->postJson("/api/admin/ventas/{$id6}/revert", ['motivo' => 'Mixta sin caja'])->assertStatus(422);
    }

    public function test_devolucion_parcial_venta_mixta_prorratea_egreso_y_cuadra_arqueo(): void
    {
        $metodoQr = MetodoPago::firstOrCreate(['nombre' => 'QR']);

        // Venta 600: 150 Efectivo (25%) + 450 QR (75%)
        $res = $this->actingAs($this->usuarioAdmin)->postJson('/api/admin/ventas', [
            'pagos' => [
                ['id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'monto' => 150.00],
                ['id_metodo_pago' => $metodoQr->id_metodo_p, 'monto' => 450.00],
            ],
            'detalles' => [['id_variante' => $this->variante->id_variante, 'cantidad' => 2]],
        ]);
        $res->assertStatus(201);
        $idVenta = $res->json('data.id');
        $idDetalle = \App\Models\DetalleVenta::where('id_venta', $idVenta)->firstOrFail()->id_detalle_v;

        // Devolver 1 unidad (300): debe salir 75 de caja (efectivo) y 225 digital (id_caja = null)
        $this->actingAs($this->usuarioAdmin)->postJson("/api/admin/ventas/{$idVenta}/devolucion", [
            'motivo' => 'Devolución parcial mixta',
            'detalles' => [['id_detalle_v' => $idDetalle, 'cantidad' => 1]],
        ])->assertStatus(201);

        $this->assertDatabaseHas('movimiento_financiero', [
            'id_venta' => $idVenta,
            'subtipo' => 'devolucion_venta',
            'id_caja' => $this->cajaAbierta->id_caja,
            'monto' => 75.00,
        ]);
        $this->assertDatabaseHas('movimiento_financiero', [
            'id_venta' => $idVenta,
            'subtipo' => 'devolucion_venta',
            'id_caja' => null,
            'monto' => 225.00,
        ]);

        // En caja entró 150 efectivo y salió 75 efectivo => +75 neto en efectivo
        $resumen = app(CajaService::class)->obtenerResumenCaja($this->cajaAbierta)['resumen'];
        $this->assertEquals((float) $this->cajaAbierta->monto_apertura + 75.00, (float) $resumen['monto_esperado_efectivo']);
    }

    public function test_venta_con_shared_lock_y_cierre_de_caja_rechaza_venta_posterior(): void
    {
        $resVenta = $this->actingAs($this->usuarioAdmin)->postJson('/api/admin/ventas', [
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'detalles' => [['id_variante' => $this->variante->id_variante, 'cantidad' => 1]],
        ]);
        $resVenta->assertStatus(201);

        $cajaService = app(CajaService::class);
        $esperado = $cajaService->obtenerResumenCaja($this->cajaAbierta)['resumen']['monto_esperado_efectivo'];
        $cajaCerrada = $cajaService->cerrarCaja($esperado, $this->usuarioAdmin->id_usuario, 'Cierre de verificación');
        $this->assertEquals('cerrada', $cajaCerrada->estado->value);

        $resPosterior = $this->actingAs($this->usuarioAdmin)->postJson('/api/admin/ventas', [
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'detalles' => [['id_variante' => $this->variante->id_variante, 'cantidad' => 1]],
        ]);
        $resPosterior->assertStatus(422);
    }
}
