<?php

namespace Tests\Feature\Admin;

use App\Enums\EstadoPieza;
use App\Enums\EstadoUsuario;
use App\Enums\EstadoVenta;
use App\Models\Caja;
use App\Models\CategoriaInventario;
use App\Models\Color;
use App\Models\DetalleVenta;
use App\Models\Devolucion;
use App\Models\Inventario;
use App\Models\MetodoPago;
use App\Models\Modulo;
use App\Models\PermisoRolModulo;
use App\Models\PiezaUnica;
use App\Models\Producto;
use App\Models\Rol;
use App\Models\Talla;
use App\Models\Usuario;
use App\Models\VarianteProducto;
use App\Models\Venta;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DevolucionTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $userConPermiso;
    private Usuario $userSinPermiso;
    private Caja $caja;
    private MetodoPago $metodoPago;
    private Producto $productoStock;
    private Producto $productoPieza;
    private VarianteProducto $variante;
    private PiezaUnica $pieza;

    protected function setUp(): void
    {
        parent::setUp();

        // 1. Crear roles y permisos
        $rolConPermiso = Rol::firstOrCreate(['nombre' => 'Rol Permitido']);
        $rolSinPermiso = Rol::firstOrCreate(['nombre' => 'Rol Sin Permiso']);
        $moduloVentas = Modulo::firstOrCreate(['nombre' => 'Ventas']);

        PermisoRolModulo::updateOrCreate([
            'id_rol' => $rolConPermiso->id_rol,
            'id_modulo' => $moduloVentas->id_modulo,
        ], [
            'puede_ver' => true,
            'puede_crear' => true,
            'puede_editar' => true,
            'puede_eliminar' => true,
            'puede_revertir' => true,
        ]);

        PermisoRolModulo::updateOrCreate([
            'id_rol' => $rolSinPermiso->id_rol,
            'id_modulo' => $moduloVentas->id_modulo,
        ], [
            'puede_ver' => true,
            'puede_crear' => false,
            'puede_editar' => false,
            'puede_eliminar' => false,
            'puede_revertir' => false,
        ]);

        // 2. Crear usuarios
        $this->userConPermiso = Usuario::create([
            'nombre' => 'Permitido',
            'apellidos' => 'User',
            'correo' => 'permitido_' . rand(1000, 9999) . '@test.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('password123'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
        ]);
        $this->userConPermiso->roles()->attach($rolConPermiso->id_rol);

        $this->userSinPermiso = Usuario::create([
            'nombre' => 'SinPermiso',
            'apellidos' => 'User',
            'correo' => 'sinpermiso_' . rand(1000, 9999) . '@test.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('password123'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
        ]);
        $this->userSinPermiso->roles()->attach($rolSinPermiso->id_rol);

        // 3. Crear caja abierta
        // Cierra cualquier caja abierta previa para evitar violar el constraint cajas_solo_una_abierta
        Caja::where('estado', 'abierta')->update(['estado' => 'cerrada', 'fecha_cierre' => now()]);

        $this->caja = Caja::create([
            'id_usuario_apertura' => $this->userConPermiso->id_usuario,
            'monto_apertura' => 500.00,
            'fecha_apertura' => now(),
            'estado' => 'abierta',
        ]);

        // 4. Crear método de pago
        $this->metodoPago = MetodoPago::firstOrCreate([
            'nombre' => 'Efectivo',
        ], [
            'activo' => true,
        ]);

        // 5. Crear tallas, colores, inventarios, productos y variantes/piezas
        $inventario = Inventario::create(['nombre' => 'Inventario Test ' . rand(1000, 9999)]);
        $categoria = CategoriaInventario::create([
            'id_inventario' => $inventario->id_inventario,
            'nombre' => 'Categoria Test ' . rand(1000, 9999),
        ]);
        
        $talla = Talla::create(['tipo_talla' => 'Test', 'valor' => 'M']);
        $color = Color::create(['nombre' => 'Color Test ' . rand(1000, 9999), 'codigo_hex' => '#000000']);

        // Producto tipo stock
        $suffix = rand(10000, 99999);
        $this->productoStock = Producto::create([
            'id_categoria' => $categoria->id_categoria,
            'nombre_p' => "Producto Stock DevTest {$suffix}",
            'tipo_manejo' => 'stock',
            'precio_venta_base' => 100.00,
            'activo' => true,
        ]);

        $this->variante = VarianteProducto::create([
            'id_producto' => $this->productoStock->id_producto,
            'codigo_barra' => 'VAR-' . rand(100000, 999999),
            'stock_actual' => 10,
            'precio_venta' => 100.00,
            'id_talla' => $talla->id_talla,
            'id_color' => $color->id_color,
            'activo' => true,
        ]);

        // Producto tipo pieza única
        $this->productoPieza = Producto::create([
            'id_categoria' => $categoria->id_categoria,
            'nombre_p' => "Producto Pieza DevTest {$suffix}",
            'tipo_manejo' => 'pieza_unica',
            'precio_venta_base' => 250.00,
            'activo' => true,
        ]);

        $this->pieza = PiezaUnica::create([
            'id_producto' => $this->productoPieza->id_producto,
            'codigo_barra' => 'PZ-' . rand(100000, 999999),
            'estado' => EstadoPieza::VENDIDA,
            'precio_venta' => 250.00,
            'id_talla' => $talla->id_talla,
            'id_color' => $color->id_color,
        ]);
    }

    protected function tearDown(): void
    {
        // Cierra la caja de prueba para no contaminar el siguiente test
        // (DatabaseTransactions hace rollback, pero el constraint UNIQUE puede romperse
        // si el rollback no llega a tiempo en entornos con transacciones anidadas)
        Caja::where('estado', 'abierta')->update(['estado' => 'cerrada', 'fecha_cierre' => now()]);
        parent::tearDown();
    }

    public function test_devolucion_exitosa_total_variante(): void
    {
        Sanctum::actingAs($this->userConPermiso);

        // Crear una venta completada con 2 unidades de variante
        $venta = Venta::create([
            'id_usuario' => $this->userConPermiso->id_usuario,
            'id_caja' => $this->caja->id_caja,
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'subtotal' => 200.00,
            'total' => 200.00,
            'estado' => EstadoVenta::COMPLETADA,
        ]);
        $venta->refresh();

        $detalle = DetalleVenta::create([
            'id_venta' => $venta->id_venta,
            'id_variante' => $this->variante->id_variante,
            'cantidad' => 2,
            'precio_unitario' => 100.00,
            'subtotal' => 200.00,
        ]);

        $stockInicial = $this->variante->stock_actual;

        $response = $this->postJson("/api/admin/ventas/{$venta->id_venta}/devolucion", [
            'motivo' => 'Devolución de prueba total',
            'detalles' => [
                [
                    'id_detalle_v' => $detalle->id_detalle_v,
                    'cantidad' => 2,
                ]
            ]
        ]);

        $response->assertStatus(201);
        $response->assertJsonPath('success', true);
        $response->assertJsonStructure([
            'success',
            'message',
            'data' => [
                'id',
                'id_venta',
                'monto_reembolso',
                'motivo',
                'detalles',
            ]
        ]);

        // Verificar que el stock aumentó en 2
        $this->variante->refresh();
        $this->assertEquals($stockInicial + 2, $this->variante->stock_actual);

        // Verificar que se registró el movimiento financiero de egreso
        $this->assertDatabaseHas('movimiento_financiero', [
            'id_venta' => $venta->id_venta,
            'monto' => 200.00,
            'descripcion' => "Devolución en Venta boleta Nro {$venta->numero_boleta}. Devolución ID {$response->json('data.id')}. Motivo: Devolución de prueba total",
        ]);
    }

    public function test_devolucion_parcial_variante_y_pieza(): void
    {
        Sanctum::actingAs($this->userConPermiso);

        // Crear una venta con la variante (3 unidades) y la pieza única
        $venta = Venta::create([
            'id_usuario' => $this->userConPermiso->id_usuario,
            'id_caja' => $this->caja->id_caja,
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'subtotal' => 550.00,
            'total' => 550.00,
            'estado' => EstadoVenta::COMPLETADA,
        ]);

        $detalleVar = DetalleVenta::create([
            'id_venta' => $venta->id_venta,
            'id_variante' => $this->variante->id_variante,
            'cantidad' => 3,
            'precio_unitario' => 100.00,
            'subtotal' => 300.00,
        ]);

        $detallePz = DetalleVenta::create([
            'id_venta' => $venta->id_venta,
            'id_pieza' => $this->pieza->id_pieza,
            'cantidad' => 1,
            'precio_unitario' => 250.00,
            'subtotal' => 250.00,
        ]);

        $stockInicial = $this->variante->stock_actual;

        // Devolver 1 unidad de variante y la pieza única
        $response = $this->postJson("/api/admin/ventas/{$venta->id_venta}/devolucion", [
            'motivo' => 'Devolución parcial mixta',
            'detalles' => [
                [
                    'id_detalle_v' => $detalleVar->id_detalle_v,
                    'cantidad' => 1,
                ],
                [
                    'id_detalle_v' => $detallePz->id_detalle_v,
                    'cantidad' => 1,
                ]
            ]
        ]);

        $response->assertStatus(201);
        $response->assertJsonPath('success', true);
        $response->assertJsonPath('data.monto_reembolso', 350); // 100.00 + 250.00

        // Verificar variante stock aumentó por 1
        $this->variante->refresh();
        $this->assertEquals($stockInicial + 1, $this->variante->stock_actual);

        // Verificar pieza única volvió a disponible
        $this->pieza->refresh();
        $this->assertEquals(EstadoPieza::DISPONIBLE, $this->pieza->estado);

        // Verificar movimiento financiero de 350.00
        $this->assertDatabaseHas('movimiento_financiero', [
            'id_venta' => $venta->id_venta,
            'monto' => 350.00,
        ]);
    }

    public function test_devolucion_falla_si_supera_cantidad_comprada(): void
    {
        Sanctum::actingAs($this->userConPermiso);

        $venta = Venta::create([
            'id_usuario' => $this->userConPermiso->id_usuario,
            'id_caja' => $this->caja->id_caja,
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'subtotal' => 100.00,
            'total' => 100.00,
            'estado' => EstadoVenta::COMPLETADA,
        ]);

        $detalle = DetalleVenta::create([
            'id_venta' => $venta->id_venta,
            'id_variante' => $this->variante->id_variante,
            'cantidad' => 1,
            'precio_unitario' => 100.00,
            'subtotal' => 100.00,
        ]);

        // Intentar devolver 2 unidades cuando solo se compró 1
        $response = $this->postJson("/api/admin/ventas/{$venta->id_venta}/devolucion", [
            'motivo' => 'Devolución excesiva',
            'detalles' => [
                [
                    'id_detalle_v' => $detalle->id_detalle_v,
                    'cantidad' => 2,
                ]
            ]
        ]);

        $response->assertStatus(422);
        $response->assertJsonPath('success', false);
    }

    public function test_devolucion_falla_sin_permiso(): void
    {
        Sanctum::actingAs($this->userSinPermiso);

        $venta = Venta::create([
            'id_usuario' => $this->userConPermiso->id_usuario,
            'id_caja' => $this->caja->id_caja,
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'subtotal' => 100.00,
            'total' => 100.00,
            'estado' => EstadoVenta::COMPLETADA,
        ]);

        $response = $this->postJson("/api/admin/ventas/{$venta->id_venta}/devolucion", [
            'motivo' => 'Devolución sin permiso',
            'detalles' => [
                [
                    'id_detalle_v' => 1,
                    'cantidad' => 1,
                ]
            ]
        ]);

        $response->assertStatus(403);
    }

    public function test_devolucion_falla_si_caja_esta_cerrada(): void
    {
        Sanctum::actingAs($this->userConPermiso);

        // Cerrar todas las cajas activas
        Caja::where('estado', 'abierta')->update([
            'estado' => 'cerrada',
            'fecha_cierre' => now(),
            'monto_cierre' => 500.00,
        ]);

        $venta = Venta::create([
            'id_usuario' => $this->userConPermiso->id_usuario,
            'id_caja' => $this->caja->id_caja,
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'subtotal' => 100.00,
            'total' => 100.00,
            'estado' => EstadoVenta::COMPLETADA,
        ]);

        $detalle = DetalleVenta::create([
            'id_venta' => $venta->id_venta,
            'id_variante' => $this->variante->id_variante,
            'cantidad' => 1,
            'precio_unitario' => 100.00,
            'subtotal' => 100.00,
        ]);

        $response = $this->postJson("/api/admin/ventas/{$venta->id_venta}/devolucion", [
            'motivo' => 'Devolución con caja cerrada',
            'detalles' => [
                [
                    'id_detalle_v' => $detalle->id_detalle_v,
                    'cantidad' => 1,
                ]
            ]
        ]);

        $response->assertStatus(422);
        $response->assertJsonPath('success', false);
        $response->assertSee('no hay ninguna caja abierta');
    }

    public function test_devolucion_falla_si_venta_es_de_otro_dia(): void
    {
        Sanctum::actingAs($this->userConPermiso);

        $venta = Venta::create([
            'id_usuario' => $this->userConPermiso->id_usuario,
            'id_caja' => $this->caja->id_caja,
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'subtotal' => 100.00,
            'total' => 100.00,
            'estado' => EstadoVenta::COMPLETADA,
            'fecha_hora' => now()->subDay(),
        ]);

        $detalle = DetalleVenta::create([
            'id_venta' => $venta->id_venta,
            'id_variante' => $this->variante->id_variante,
            'cantidad' => 1,
            'precio_unitario' => 100.00,
            'subtotal' => 100.00,
        ]);

        $response = $this->postJson("/api/admin/ventas/{$venta->id_venta}/devolucion", [
            'motivo' => 'Devolución de ayer',
            'detalles' => [
                [
                    'id_detalle_v' => $detalle->id_detalle_v,
                    'cantidad' => 1,
                ]
            ]
        ]);

        $response->assertStatus(422);
        $response->assertJsonPath('success', false);
        $response->assertSee('devoluciones de prendas');
    }

    public function test_devolucion_cambia_estado_venta_a_devuelta_al_ser_total(): void
    {
        Sanctum::actingAs($this->userConPermiso);

        $venta = Venta::create([
            'id_usuario' => $this->userConPermiso->id_usuario,
            'id_caja' => $this->caja->id_caja,
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'subtotal' => 100.00,
            'total' => 100.00,
            'estado' => EstadoVenta::COMPLETADA,
            'fecha_hora' => now(),
        ]);

        $detalle = DetalleVenta::create([
            'id_venta' => $venta->id_venta,
            'id_variante' => $this->variante->id_variante,
            'cantidad' => 1,
            'precio_unitario' => 100.00,
            'subtotal' => 100.00,
        ]);

        $response = $this->postJson("/api/admin/ventas/{$venta->id_venta}/devolucion", [
            'motivo' => 'Devolución total',
            'detalles' => [
                [
                    'id_detalle_v' => $detalle->id_detalle_v,
                    'cantidad' => 1,
                ]
            ]
        ]);

        $response->assertStatus(201);
        $response->assertJsonPath('success', true);

        $venta->refresh();
        $this->assertEquals(EstadoVenta::DEVUELTA, $venta->estado);
    }

    public function test_devolucion_sin_caja_abierta_segun_metodo_pago(): void
    {
        Sanctum::actingAs($this->userConPermiso);

        $metodoQr = MetodoPago::firstOrCreate(['nombre' => 'QR']);

        // Cerrar todas las cajas abiertas
        Caja::where('estado', 'abierta')->update([
            'estado' => 'cerrada',
            'fecha_cierre' => now(),
            'monto_cierre' => 500.00,
        ]);

        // 1. Venta 100% efectivo sin caja -> 422 y sin movimientos
        $ventaEfectivo = Venta::create([
            'id_usuario' => $this->userConPermiso->id_usuario,
            'id_caja' => $this->caja->id_caja,
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'subtotal' => 100.00,
            'total' => 100.00,
            'estado' => EstadoVenta::COMPLETADA,
            'fecha_hora' => now(),
        ]);
        $detEfectivo = DetalleVenta::create([
            'id_venta' => $ventaEfectivo->id_venta,
            'id_variante' => $this->variante->id_variante,
            'cantidad' => 1,
            'precio_unitario' => 100.00,
            'subtotal' => 100.00,
        ]);

        $this->postJson("/api/admin/ventas/{$ventaEfectivo->id_venta}/devolucion", [
            'motivo' => 'Efectivo sin caja',
            'detalles' => [['id_detalle_v' => $detEfectivo->id_detalle_v, 'cantidad' => 1]],
        ])->assertStatus(422);
        $this->assertDatabaseMissing('movimiento_financiero', ['id_venta' => $ventaEfectivo->id_venta]);

        // 2. Venta mixta (Efectivo + QR) sin caja -> 422 y sin movimientos
        $ventaMixta = Venta::create([
            'id_usuario' => $this->userConPermiso->id_usuario,
            'id_caja' => $this->caja->id_caja,
            'id_metodo_pago' => $metodoQr->id_metodo_p,
            'subtotal' => 100.00,
            'total' => 100.00,
            'estado' => EstadoVenta::COMPLETADA,
            'fecha_hora' => now(),
        ]);
        \App\Models\VentaPago::create([
            'id_venta' => $ventaMixta->id_venta,
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto' => 40.00,
            'creado_en' => now(),
        ]);
        \App\Models\VentaPago::create([
            'id_venta' => $ventaMixta->id_venta,
            'id_metodo_pago' => $metodoQr->id_metodo_p,
            'monto' => 60.00,
            'creado_en' => now(),
        ]);
        $detMixta = DetalleVenta::create([
            'id_venta' => $ventaMixta->id_venta,
            'id_variante' => $this->variante->id_variante,
            'cantidad' => 1,
            'precio_unitario' => 100.00,
            'subtotal' => 100.00,
        ]);

        $this->postJson("/api/admin/ventas/{$ventaMixta->id_venta}/devolucion", [
            'motivo' => 'Mixta sin caja',
            'detalles' => [['id_detalle_v' => $detMixta->id_detalle_v, 'cantidad' => 1]],
        ])->assertStatus(422);
        $this->assertDatabaseMissing('movimiento_financiero', ['id_venta' => $ventaMixta->id_venta]);

        // 3. Venta 100% QR sin caja -> 201 y movimiento con id_caja = null
        $ventaQr = Venta::create([
            'id_usuario' => $this->userConPermiso->id_usuario,
            'id_caja' => $this->caja->id_caja,
            'id_metodo_pago' => $metodoQr->id_metodo_p,
            'subtotal' => 100.00,
            'total' => 100.00,
            'estado' => EstadoVenta::COMPLETADA,
            'fecha_hora' => now(),
        ]);
        \App\Models\VentaPago::create([
            'id_venta' => $ventaQr->id_venta,
            'id_metodo_pago' => $metodoQr->id_metodo_p,
            'monto' => 100.00,
            'creado_en' => now(),
        ]);
        $detQr = DetalleVenta::create([
            'id_venta' => $ventaQr->id_venta,
            'id_variante' => $this->variante->id_variante,
            'cantidad' => 1,
            'precio_unitario' => 100.00,
            'subtotal' => 100.00,
        ]);

        $devRes = $this->postJson("/api/admin/ventas/{$ventaQr->id_venta}/devolucion", [
            'motivo' => '100% QR sin caja',
            'detalles' => [['id_detalle_v' => $detQr->id_detalle_v, 'cantidad' => 1]],
        ])->assertStatus(201);

        $idDevolucionQr = $devRes->json('data.id');

        // Verificar listado y detalle con DevolucionResource cuando caja es null (evita crash 500)
        $this->getJson('/api/admin/devoluciones')->assertStatus(200);
        $this->getJson("/api/admin/devoluciones/{$idDevolucionQr}")
            ->assertStatus(200)
            ->assertJsonPath('data.id_caja', null)
            ->assertJsonPath('data.caja', null);

        $this->assertDatabaseHas('devoluciones', [
            'id_venta' => $ventaQr->id_venta,
            'id_caja' => null,
        ]);
        $this->assertDatabaseHas('movimiento_financiero', [
            'id_venta' => $ventaQr->id_venta,
            'subtipo' => 'devolucion_venta',
            'id_caja' => null,
            'monto' => 100.00,
        ]);
    }
}
