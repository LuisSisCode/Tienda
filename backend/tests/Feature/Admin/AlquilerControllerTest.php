<?php

namespace Tests\Feature\Admin;

use App\Models\Alquiler;
use App\Models\Caja;
use App\Models\Cliente;
use App\Models\Color;
use App\Models\DetalleAlquiler;
use App\Models\GarantiaAlquiler;
use App\Models\MetodoPago;
use App\Models\Modulo;
use App\Models\MovimientoFinanciero;
use App\Models\PermisoRolModulo;
use App\Models\PiezaUnica;
use App\Models\Producto;
use App\Models\Rol;
use App\Models\Talla;
use App\Models\Usuario;
use App\Enums\EstadoAlquiler;
use App\Enums\EstadoPieza;
use App\Enums\EstadoUsuario;
use App\Enums\TipoGarantia;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class AlquilerControllerTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $usuarioAdmin;
    private Usuario $usuarioSinPermisos;
    private Cliente $cliente;
    private MetodoPago $metodoPago;
    private Caja $cajaAbierta;
    private Producto $producto;
    private PiezaUnica $pieza;

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();
        Queue::fake();

        // 1. Roles y Permisos
        $rolAdmin = Rol::firstOrCreate(
            ['nombre' => 'Admin Alquiler Test'],
            ['descripcion' => 'Rol admin para pruebas de alquiler']
        );

        $rolSinPermisos = Rol::firstOrCreate(
            ['nombre' => 'Sin Permisos Alquiler Test'],
            ['descripcion' => 'Rol sin permisos']
        );

        $moduloAlquileres = Modulo::firstOrCreate(
            ['nombre' => 'Alquileres']
        );

        $moduloInventario = Modulo::firstOrCreate(
            ['nombre' => 'Inventario']
        );

        PermisoRolModulo::firstOrCreate([
            'id_rol' => $rolAdmin->id_rol,
            'id_modulo' => $moduloAlquileres->id_modulo,
        ], [
            'puede_ver' => true,
            'puede_crear' => true,
            'puede_editar' => true,
            'puede_eliminar' => true,
        ]);

        PermisoRolModulo::firstOrCreate([
            'id_rol' => $rolAdmin->id_rol,
            'id_modulo' => $moduloInventario->id_modulo,
        ], [
            'puede_ver' => true,
            'puede_crear' => true,
            'puede_editar' => true,
            'puede_eliminar' => true,
        ]);

        PermisoRolModulo::firstOrCreate([
            'id_rol' => $rolSinPermisos->id_rol,
            'id_modulo' => $moduloAlquileres->id_modulo,
        ], [
            'puede_ver' => false,
            'puede_crear' => false,
            'puede_editar' => false,
            'puede_eliminar' => false,
        ]);

        // 2. Usuarios
        $this->usuarioAdmin = Usuario::create([
            'nombre' => 'Admin Alquiler',
            'apellidos' => 'Tester',
            'correo' => 'admin.alquiler.test' . uniqid() . '@americangiana.com',
            'contrasena' => Hash::make('Password123!'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO->value,
        ]);
        $this->usuarioAdmin->roles()->attach($rolAdmin->id_rol);

        $this->usuarioSinPermisos = Usuario::create([
            'nombre' => 'Sin Permisos',
            'apellidos' => 'Tester',
            'correo' => 'sinpermisos.alquiler.test' . uniqid() . '@americangiana.com',
            'contrasena' => Hash::make('Password123!'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO->value,
        ]);
        $this->usuarioSinPermisos->roles()->attach($rolSinPermisos->id_rol);

        // 3. Cliente y Método de Pago
        $this->cliente = Cliente::firstOrCreate([
            'cedula_i' => 'CI-TEST-ALQ-001',
        ], [
            'nombre' => 'Cliente Alquiler Test',
            'telefono' => '77712345',
            'direccion' => 'Av. Test 123',
        ]);

        $this->metodoPago = MetodoPago::firstOrCreate([
            'nombre' => 'Efectivo',
        ], [
            'descripcion' => 'Pago en efectivo',
            'activo' => true,
        ]);

        // 4. Caja abierta (cerrar previas abiertas si existen en la BD de pruebas)
        Caja::where('estado', 'abierta')->update([
            'estado' => 'cerrada',
            'fecha_cierre' => now(),
            'id_usuario_cierre' => $this->usuarioAdmin->id_usuario,
            'monto_cierre' => 0,
        ]);

        $this->cajaAbierta = Caja::create([
            'id_usuario_apertura' => $this->usuarioAdmin->id_usuario,
            'fecha_apertura' => now(),
            'monto_apertura' => 200.00,
            'estado' => 'abierta',
        ]);

        // 5. Inventario, Categoria, Talla, Color, Producto y Pieza Única
        $inventario = \App\Models\Inventario::firstOrCreate(
            ['nombre' => 'Inventario Alquiler Test'],
            ['activo' => true]
        );

        $categoria = \App\Models\CategoriaInventario::firstOrCreate(
            ['nombre' => 'Vestidos Alquiler Test'],
            ['id_inventario' => $inventario->id_inventario]
        );
        $talla = Talla::firstOrCreate(['valor' => 'M-ALQ-TEST', 'tipo_talla' => 'general']);
        $color = Color::firstOrCreate(['nombre' => 'Azul Alquiler Test'], ['hex' => '#0000FF']);

        $this->producto = Producto::create([
            'id_categoria' => $categoria->id_categoria,
            'nombre_p' => 'Vestido de Gala Test',
            'descripcion' => 'Vestido para prueba de alquiler',
            'precio_venta_base' => 300.00,
            'precio_alquiler_base' => 150.00,
            'permite_alquiler' => true,
            'activo' => true,
            'tipo_manejo' => 'pieza_unica',
        ]);

        $this->pieza = PiezaUnica::create([
            'id_producto' => $this->producto->id_producto,
            'codigo_barra' => 'PIEZA-ALQ-' . uniqid(),
            'id_talla' => $talla->id_talla,
            'id_color' => $color->id_color,
            'precio_alquiler' => 150.00,
            'estado' => EstadoPieza::DISPONIBLE->value,
            'condicion_actual' => 'Excelente',
        ]);
    }

    public function test_usuario_puede_listar_alquileres_con_permiso(): void
    {
        $response = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->getJson('/api/admin/alquileres');

        $response->assertStatus(200);
    }

    public function test_usuario_sin_permiso_no_puede_listar_alquileres(): void
    {
        $response = $this->actingAs($this->usuarioSinPermisos, 'sanctum')
            ->getJson('/api/admin/alquileres');

        $response->assertStatus(403);
    }

    public function test_registra_alquiler_exitosamente_y_vincula_caja_activa(): void
    {
        $payload = [
            'id_cliente' => $this->cliente->id_cliente,
            'id_metodo_p' => $this->metodoPago->id_metodo_p,
            'fecha_devolucion_estimada' => now()->addDays(3)->toDateTimeString(),
            'garantia' => [
                'tipo' => 'efectivo',
                'monto' => 50.00,
                'detalle' => 'Depósito en efectivo',
            ],
            'monto_recibido' => 200.00,
            'cambio' => 0.00,
            'detalles' => [
                [
                    'id_pieza' => $this->pieza->id_pieza,
                    'condicion_entrega' => 'Excelente estado',
                ]
            ],
        ];

        $response = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->postJson('/api/admin/alquileres', $payload);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.total_alquiler', 150);

        $idAlquiler = $response->json('data.id_alquiler');

        // Verificar que la prenda cambió a alquilada
        $this->assertEquals(EstadoPieza::ALQUILADA, $this->pieza->fresh()->estado);

        // Verificar movimientos financieros con id_caja
        $movimientoAlquiler = MovimientoFinanciero::where('id_alquiler', $idAlquiler)
            ->where('monto', 150.00)
            ->first();

        $this->assertNotNull($movimientoAlquiler);
        $this->assertEquals($this->cajaAbierta->id_caja, $movimientoAlquiler->id_caja);

        $movimientoGarantia = MovimientoFinanciero::where('id_alquiler', $idAlquiler)
            ->where('monto', 50.00)
            ->first();

        $this->assertNotNull($movimientoGarantia);
        $this->assertEquals($this->cajaAbierta->id_caja, $movimientoGarantia->id_caja);
    }

    public function test_no_permite_alquilar_si_caja_esta_cerrada(): void
    {
        // Cerrar caja
        Caja::where('estado', 'abierta')->update(['estado' => 'cerrada', 'fecha_cierre' => now()]);

        $payload = [
            'id_cliente' => $this->cliente->id_cliente,
            'id_metodo_p' => $this->metodoPago->id_metodo_p,
            'fecha_devolucion_estimada' => now()->addDays(3)->toDateTimeString(),
            'garantia' => [
                'tipo' => 'prenda_identidad',
                'detalle' => 'Cédula de identidad',
            ],
            'detalles' => [
                [
                    'id_pieza' => $this->pieza->id_pieza,
                ]
            ],
        ];

        $response = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->postJson('/api/admin/alquileres', $payload);

        $response->assertStatus(409)
            ->assertJsonPath('success', false);
    }

    public function test_no_permite_alquilar_prenda_ya_alquilada(): void
    {
        $this->pieza->update(['estado' => EstadoPieza::ALQUILADA->value]);

        $payload = [
            'id_cliente' => $this->cliente->id_cliente,
            'id_metodo_p' => $this->metodoPago->id_metodo_p,
            'fecha_devolucion_estimada' => now()->addDays(3)->toDateTimeString(),
            'garantia' => [
                'tipo' => 'prenda_identidad',
                'detalle' => 'Licencia de conducir',
            ],
            'detalles' => [
                ['id_pieza' => $this->pieza->id_pieza]
            ],
        ];

        $response = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->postJson('/api/admin/alquileres', $payload);

        $response->assertStatus(422)
            ->assertJsonPath('success', false);
    }

    public function test_aplica_multa_exitosamente_con_id_caja_y_auditoria(): void
    {
        // Crear un alquiler activo
        $garantia = GarantiaAlquiler::create([
            'tipo' => TipoGarantia::EFECTIVO->value,
            'monto' => 50.00,
            'devuelto' => false,
        ]);

        $alquiler = Alquiler::create([
            'id_cliente' => $this->cliente->id_cliente,
            'id_usuario' => $this->usuarioAdmin->id_usuario,
            'id_garantia' => $garantia->id_garantia,
            'id_metodo_p' => $this->metodoPago->id_metodo_p,
            'id_caja' => $this->cajaAbierta->id_caja,
            'fecha_alquiler' => now()->subDays(5),
            'fecha_devolucion_estimada' => now()->subDays(1),
            'estado' => EstadoAlquiler::ACTIVO->value,
            'total_alquiler' => 150.00,
        ]);

        $payload = [
            'tipo' => 'retraso',
            'monto' => 30.00,
            'motivo' => '1 día de retraso en la entrega',
        ];

        $response = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->postJson("/api/admin/alquileres/{$alquiler->id_alquiler}/multa", $payload);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.multa_retraso', 30);

        // Verificar movimiento financiero con id_caja
        $movMulta = MovimientoFinanciero::where('id_alquiler', $alquiler->id_alquiler)
            ->where('monto', 30.00)
            ->first();

        $this->assertNotNull($movMulta);
        $this->assertEquals($this->cajaAbierta->id_caja, $movMulta->id_caja);
    }

    public function test_registra_devolucion_y_restaura_estado_disponible_de_prenda(): void
    {
        $this->pieza->update(['estado' => EstadoPieza::ALQUILADA->value]);

        $garantia = GarantiaAlquiler::create([
            'tipo' => TipoGarantia::EFECTIVO->value,
            'monto' => 50.00,
            'devuelto' => false,
        ]);

        $alquiler = Alquiler::create([
            'id_cliente' => $this->cliente->id_cliente,
            'id_usuario' => $this->usuarioAdmin->id_usuario,
            'id_garantia' => $garantia->id_garantia,
            'id_metodo_p' => $this->metodoPago->id_metodo_p,
            'id_caja' => $this->cajaAbierta->id_caja,
            'fecha_alquiler' => now()->subDays(3),
            'fecha_devolucion_estimada' => now(),
            'estado' => EstadoAlquiler::ACTIVO->value,
            'total_alquiler' => 150.00,
        ]);

        DetalleAlquiler::create([
            'id_alquiler' => $alquiler->id_alquiler,
            'id_pieza' => $this->pieza->id_pieza,
            'precio_alquiler' => 150.00,
            'condicion_entrega' => 'Excelente',
        ]);

        $payload = [
            'multa_retraso' => 0.00,
            'multa_danio' => 20.00,
            'devuelve_garantia' => true,
            'detalles' => [
                [
                    'id_pieza' => $this->pieza->id_pieza,
                    'condicion_devolucion' => 'Pequeña mancha tratable',
                ]
            ],
        ];

        $response = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->postJson("/api/admin/alquileres/{$alquiler->id_alquiler}/devolucion", $payload);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.estado', 'devuelto');

        // Prenda restaurada a disponible
        $this->assertEquals(EstadoPieza::DISPONIBLE, $this->pieza->fresh()->estado);

        // Garantía marcada como devuelta
        $this->assertTrue($garantia->fresh()->devuelto);

        // Movimiento de egreso por devolución de garantía
        $egresoGarantia = MovimientoFinanciero::where('id_alquiler', $alquiler->id_alquiler)
            ->where('monto', 50.00)
            ->first();
        $this->assertNotNull($egresoGarantia);
        $this->assertEquals($this->cajaAbierta->id_caja, $egresoGarantia->id_caja);

        // Movimiento de ingreso por multa de daño
        $ingresoMulta = MovimientoFinanciero::where('id_alquiler', $alquiler->id_alquiler)
            ->where('monto', 20.00)
            ->first();
        $this->assertNotNull($ingresoMulta);
        $this->assertEquals($this->cajaAbierta->id_caja, $ingresoMulta->id_caja);
    }

    public function test_muestra_detalle_de_alquiler_con_relaciones_completas(): void
    {
        $garantia = GarantiaAlquiler::create([
            'tipo' => TipoGarantia::PRENDA_IDENTIDAD->value,
            'detalle' => 'Pasaporte',
            'devuelto' => false,
        ]);

        $alquiler = Alquiler::create([
            'id_cliente' => $this->cliente->id_cliente,
            'id_usuario' => $this->usuarioAdmin->id_usuario,
            'id_garantia' => $garantia->id_garantia,
            'id_metodo_p' => $this->metodoPago->id_metodo_p,
            'id_caja' => $this->cajaAbierta->id_caja,
            'fecha_alquiler' => now(),
            'fecha_devolucion_estimada' => now()->addDays(2),
            'estado' => EstadoAlquiler::ACTIVO->value,
            'total_alquiler' => 150.00,
        ]);

        DetalleAlquiler::create([
            'id_alquiler' => $alquiler->id_alquiler,
            'id_pieza' => $this->pieza->id_pieza,
            'precio_alquiler' => 150.00,
            'condicion_entrega' => 'Excelente',
        ]);

        $response = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->getJson("/api/admin/alquileres/{$alquiler->id_alquiler}");

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.id', $alquiler->id_alquiler)
            ->assertJsonPath('data.garantia.tipo', 'prenda_identidad')
            ->assertJsonPath('data.cliente.id', $this->cliente->id_cliente);
    }

    public function test_renderiza_boleta_de_impresion_correctamente(): void
    {
        $garantia = GarantiaAlquiler::create([
            'tipo' => TipoGarantia::EFECTIVO->value,
            'monto' => 50.00,
            'devuelto' => false,
        ]);

        $alquiler = Alquiler::create([
            'id_cliente' => $this->cliente->id_cliente,
            'id_usuario' => $this->usuarioAdmin->id_usuario,
            'id_garantia' => $garantia->id_garantia,
            'id_metodo_p' => $this->metodoPago->id_metodo_p,
            'id_caja' => $this->cajaAbierta->id_caja,
            'fecha_alquiler' => now(),
            'fecha_devolucion_estimada' => now()->addDays(2),
            'monto_recibido' => 200.00,
            'cambio' => 0.00,
            'estado' => EstadoAlquiler::ACTIVO->value,
            'total_alquiler' => 150.00,
        ]);

        DetalleAlquiler::create([
            'id_alquiler' => $alquiler->id_alquiler,
            'id_pieza' => $this->pieza->id_pieza,
            'precio_alquiler' => 150.00,
            'condicion_entrega' => 'Excelente',
        ]);

        $response = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->getJson("/api/admin/alquileres/{$alquiler->id_alquiler}/boleta");

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('tipo', 'alquiler');
    }

    public function test_crear_alquiler_en_efectivo_con_pago_exacto_por_defecto(): void
    {
        $payload = [
            'id_cliente' => $this->cliente->id_cliente,
            'id_metodo_p' => $this->metodoPago->id_metodo_p,
            'fecha_devolucion_estimada' => now()->addDays(3)->toIso8601String(),
            'garantia' => [
                'tipo' => 'efectivo',
                'monto' => 50.00,
                'detalle' => 'Depósito de prueba',
            ],
            'detalles' => [
                [
                    'id_pieza' => $this->pieza->id_pieza,
                    'condicion_entrega' => 'Excelente',
                ]
            ],
            // monto_recibido y cambio omitidos deliberadamente para probar pago exacto
        ];

        $response = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->postJson('/api/admin/alquileres', $payload);

        $response->assertStatus(201)
            ->assertJsonPath('success', true);

        $this->assertEquals(150.00, $response->json('data.total_alquiler'));
        $this->assertEquals(200.00, $response->json('data.monto_recibido')); // 150.00 (alquiler) + 50.00 (garantía)
        $this->assertEquals(0.00, $response->json('data.cambio'));

        $alquiler = Alquiler::latest('id_alquiler')->first();
        $this->assertEquals(200.00, $alquiler->monto_recibido);
        $this->assertEquals(0.00, $alquiler->cambio);
    }

    public function test_listar_alquileres_filtra_correctamente_estado_virtual_atrasado(): void
    {
        // 1. Alquiler al día (fecha futura)
        $garantia1 = GarantiaAlquiler::create([
            'tipo' => TipoGarantia::EFECTIVO->value,
            'monto' => 50.00,
        ]);
        $alquilerAlDia = Alquiler::create([
            'id_cliente' => $this->cliente->id_cliente,
            'id_usuario' => $this->usuarioAdmin->id_usuario,
            'id_garantia' => $garantia1->id_garantia,
            'id_metodo_p' => $this->metodoPago->id_metodo_p,
            'id_caja' => $this->cajaAbierta->id_caja,
            'fecha_alquiler' => now()->subDay(),
            'fecha_devolucion_estimada' => now()->addDays(2),
            'estado' => EstadoAlquiler::ACTIVO->value,
            'total_alquiler' => 150.00,
        ]);

        // 2. Alquiler atrasado (fecha vencida)
        $garantia2 = GarantiaAlquiler::create([
            'tipo' => TipoGarantia::EFECTIVO->value,
            'monto' => 50.00,
        ]);
        $pieza2 = PiezaUnica::create([
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $this->pieza->id_talla,
            'id_color' => $this->pieza->id_color,
            'codigo_barra' => 'P' . rand(10000000, 99999999),
            'estado' => EstadoPieza::ALQUILADA->value,
            'precio_alquiler' => 150.00,
        ]);
        $alquilerAtrasado = Alquiler::create([
            'id_cliente' => $this->cliente->id_cliente,
            'id_usuario' => $this->usuarioAdmin->id_usuario,
            'id_garantia' => $garantia2->id_garantia,
            'id_metodo_p' => $this->metodoPago->id_metodo_p,
            'id_caja' => $this->cajaAbierta->id_caja,
            'fecha_alquiler' => now()->subDays(5),
            'fecha_devolucion_estimada' => now()->subDays(2), // Venció hace 2 días
            'estado' => EstadoAlquiler::ACTIVO->value,
            'total_alquiler' => 150.00,
        ]);

        // 3. Consultar con filtro ?estado=atrasado
        $response = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->getJson('/api/admin/alquileres?estado=atrasado');

        $response->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->toArray();
        $this->assertContains($alquilerAtrasado->id_alquiler, $ids);
        $this->assertNotContains($alquilerAlDia->id_alquiler, $ids);
    }

    public function test_cache_versionada_en_alquileres_e_invalidacion_automatica(): void
    {
        $versionInicial = Cache::get(\App\Services\AlquilerService::CACHE_KEY_VERSION, 1);

        $response1 = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->getJson('/api/admin/alquileres?per_page=10');
        $response1->assertStatus(200);

        // Crear un nuevo alquiler debe invalidar la versión de caché
        $payload = [
            'id_cliente' => $this->cliente->id_cliente,
            'id_metodo_p' => $this->metodoPago->id_metodo_p,
            'fecha_devolucion_estimada' => now()->addDays(3)->toIso8601String(),
            'garantia' => [
                'tipo' => TipoGarantia::EFECTIVO->value,
                'monto' => 50.00,
            ],
            'detalles' => [
                [
                    'id_pieza' => $this->pieza->id_pieza,
                    'condicion_entrega' => 'Impecable',
                ]
            ],
        ];

        $resCrear = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->postJson('/api/admin/alquileres', $payload);
        $resCrear->assertStatus(201);

        $versionPostCrear = Cache::get(\App\Services\AlquilerService::CACHE_KEY_VERSION);
        $this->assertGreaterThan($versionInicial, $versionPostCrear);

        // La nueva consulta debe reflejar el nuevo registro
        $response2 = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->getJson('/api/admin/alquileres?per_page=10');
        $response2->assertStatus(200);
        $ids = collect($response2->json('data'))->pluck('id')->toArray();
        $nuevoId = $resCrear->json('data.id');
        $this->assertContains($nuevoId, $ids);
    }

    public function test_busqueda_tokenizada_por_palabras_en_alquileres(): void
    {
        $garantia = GarantiaAlquiler::create([
            'tipo' => TipoGarantia::EFECTIVO->value,
            'monto' => 50.00,
        ]);
        $alquiler = Alquiler::create([
            'id_cliente' => $this->cliente->id_cliente,
            'id_usuario' => $this->usuarioAdmin->id_usuario,
            'id_garantia' => $garantia->id_garantia,
            'id_metodo_p' => $this->metodoPago->id_metodo_p,
            'id_caja' => $this->cajaAbierta->id_caja,
            'fecha_alquiler' => now(),
            'fecha_devolucion_estimada' => now()->addDays(2),
            'estado' => EstadoAlquiler::ACTIVO->value,
            'total_alquiler' => 150.00,
        ]);

        DetalleAlquiler::create([
            'id_alquiler' => $alquiler->id_alquiler,
            'id_pieza' => $this->pieza->id_pieza,
            'precio_alquiler' => 150.00,
            'condicion_entrega' => 'Excelente',
        ]);

        // Búsqueda por palabras desordenadas del cliente o producto
        $nombreClientePartes = explode(' ', $this->cliente->nombre);
        $terminoBusqueda = $nombreClientePartes[0];

        $response = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->getJson('/api/admin/alquileres?buscar=' . urlencode($terminoBusqueda));
        $response->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->toArray();
        $this->assertContains($alquiler->id_alquiler, $ids);
    }

    public function test_piezas_unicas_filtra_solo_alquiler_y_disponibles_excluyendo_vendidas(): void
    {
        // 1. Pieza disponible para alquiler
        $piezaDisponibleAlquiler = $this->pieza; // creada en setUp con precio_alquiler = 150 y disponible

        // 2. Pieza vendida (no debe aparecer en el buscador de alquiler)
        $piezaVendida = PiezaUnica::create([
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $this->pieza->id_talla,
            'id_color' => $this->pieza->id_color,
            'codigo_barra' => 'P' . rand(10000000, 99999999),
            'estado' => EstadoPieza::VENDIDA->value,
            'precio_alquiler' => 150.00,
        ]);

        // 3. Pieza de producto exclusivo para venta (sin alquiler)
        $prodSoloVenta = Producto::create([
            'id_categoria' => $this->producto->id_categoria,
            'nombre_p' => 'Faja Exclusiva Venta ' . uniqid(),
            'codigo_barras' => 'P' . rand(10000000, 99999999),
            'tipo_manejo' => \App\Enums\TipoManejoProducto::PIEZA_UNICA->value,
            'permite_alquiler' => false,
            'precio_venta_base' => 300.00,
            'precio_alquiler_base' => null,
            'activo' => true,
        ]);
        $piezaSoloVenta = PiezaUnica::create([
            'id_producto' => $prodSoloVenta->id_producto,
            'id_talla' => $this->pieza->id_talla,
            'id_color' => $this->pieza->id_color,
            'codigo_barra' => 'P' . rand(10000000, 99999999),
            'estado' => EstadoPieza::DISPONIBLE->value,
            'precio_alquiler' => null,
            'precio_venta' => 300.00,
        ]);

        // Consultar endpoint con ?solo_alquiler=true&estado=disponible
        $response = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->getJson('/api/admin/piezas?solo_alquiler=true&estado=disponible');

        $response->assertStatus(200);

        $ids = collect($response->json('data'))->pluck('id')->toArray();
        $this->assertContains($piezaDisponibleAlquiler->id_pieza, $ids);
        $this->assertNotContains($piezaVendida->id_pieza, $ids);
        $this->assertNotContains($piezaSoloVenta->id_pieza, $ids);
    }

    public function test_alquiler_con_pago_mixto_efectivo_y_qr_retorna_desglose_y_cuadra_caja(): void
    {
        $metodoQr = \App\Models\MetodoPago::firstOrCreate(['nombre' => 'Transferencia / QR']);

        // Pieza cuesta 150 + garantía efectivo 100 = 250 total a pagar
        $res = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->postJson('/api/admin/alquileres', [
                'id_cliente' => $this->cliente->id_cliente,
                'fecha_devolucion_estimada' => now()->addDays(2)->toDateTimeString(),
                'garantia' => [
                    'tipo' => TipoGarantia::EFECTIVO->value,
                    'monto' => 100.00,
                ],
                'pagos' => [
                    ['id_metodo_p' => $this->metodoPago->id_metodo_p, 'monto' => 150.00], // Efectivo (incluye 100 garantía + 50 alquiler)
                    ['id_metodo_p' => $metodoQr->id_metodo_p, 'monto' => 100.00], // QR (100 alquiler)
                ],
                'detalles' => [
                    ['id_pieza' => $this->pieza->id_pieza, 'condicion_entrega' => 'Nueva'],
                ],
            ]);

        $res->assertStatus(201);
        $res->assertJsonCount(2, 'data.pagos');

        $resumen = app(\App\Services\CajaService::class)->obtenerResumenCaja($this->cajaAbierta)['resumen'];
        $this->assertEquals(100.00, (float) $resumen['garantias_recibidas']);
        $this->assertEquals(50.00, (float) $resumen['alquileres_efectivo']);
        $this->assertEquals(100.00, (float) $resumen['alquileres_transferencia']);
    }

    public function test_alquiler_mixto_con_garantia_efectivo_rechaza_si_efectivo_no_cubre_garantia(): void
    {
        $metodoQr = \App\Models\MetodoPago::firstOrCreate(['nombre' => 'Transferencia / QR']);

        // Pieza 150 + garantía efectivo 100 = 250; intentar pagar solo 50 en efectivo y 200 en QR debe fallar (422)
        $res = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->postJson('/api/admin/alquileres', [
                'id_cliente' => $this->cliente->id_cliente,
                'fecha_devolucion_estimada' => now()->addDays(2)->toDateTimeString(),
                'garantia' => [
                    'tipo' => TipoGarantia::EFECTIVO->value,
                    'monto' => 100.00,
                ],
                'pagos' => [
                    ['id_metodo_p' => $this->metodoPago->id_metodo_p, 'monto' => 50.00],
                    ['id_metodo_p' => $metodoQr->id_metodo_p, 'monto' => 200.00],
                ],
                'detalles' => [
                    ['id_pieza' => $this->pieza->id_pieza, 'condicion_entrega' => 'Nueva'],
                ],
            ]);

        $res->assertStatus(422);
    }

    public function test_devolucion_alquiler_mixto_devuelve_garantia_en_efectivo_desde_caja_abierta_y_cuadra_arqueo(): void
    {
        $metodoQr = \App\Models\MetodoPago::firstOrCreate(['nombre' => 'Transferencia / QR']);

        // Pieza 150 + garantía efectivo 100 = 250; paga 120 efectivo + 130 QR
        $res = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->postJson('/api/admin/alquileres', [
                'id_cliente' => $this->cliente->id_cliente,
                'fecha_devolucion_estimada' => now()->addDays(2)->toDateTimeString(),
                'garantia' => [
                    'tipo' => TipoGarantia::EFECTIVO->value,
                    'monto' => 100.00,
                ],
                'pagos' => [
                    ['id_metodo_p' => $this->metodoPago->id_metodo_p, 'monto' => 120.00],
                    ['id_metodo_p' => $metodoQr->id_metodo_p, 'monto' => 130.00],
                ],
                'detalles' => [
                    ['id_pieza' => $this->pieza->id_pieza, 'condicion_entrega' => 'Nueva'],
                ],
            ]);
        $res->assertStatus(201);
        $idAlquiler = $res->json('data.id');

        // Devolver prenda devolviendo la garantía en efectivo
        $devRes = $this->actingAs($this->usuarioAdmin, 'sanctum')
            ->postJson("/api/admin/alquileres/{$idAlquiler}/devolucion", [
                'devuelve_garantia' => true,
                'detalles' => [
                    ['id_pieza' => $this->pieza->id_pieza, 'condicion_devolucion' => 'Buen estado'],
                ],
            ]);
        $devRes->assertStatus(200);

        $this->assertDatabaseHas('movimiento_financiero', [
            'id_alquiler' => $idAlquiler,
            'id_caja' => $this->cajaAbierta->id_caja,
            'monto' => 100.00,
        ]);

        // Arqueo: entró 120 en efectivo (100 garantía + 20 alquiler) y salió 100 de garantía => +20 neto en efectivo
        $resumen = app(\App\Services\CajaService::class)->obtenerResumenCaja($this->cajaAbierta)['resumen'];
        $esperado = (float) $this->cajaAbierta->monto_apertura + 20.00;
        $this->assertEquals($esperado, (float) $resumen['monto_esperado_efectivo']);
    }
}
