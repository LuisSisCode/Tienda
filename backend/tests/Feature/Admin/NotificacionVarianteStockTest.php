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
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class NotificacionVarianteStockTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $usuario;
    private Caja $cajaAbierta;
    private MetodoPago $metodoPago;
    private Producto $producto;

    protected function setUp(): void
    {
        parent::setUp();

        $rol = Rol::firstOrCreate(['nombre' => 'Admin Stock Notif Test']);
        $modulo = Modulo::firstOrCreate(['nombre' => 'Ventas']);

        PermisoRolModulo::updateOrCreate([
            'id_rol' => $rol->id_rol,
            'id_modulo' => $modulo->id_modulo,
        ], [
            'puede_ver' => true,
            'puede_crear' => true,
            'puede_editar' => true,
            'puede_eliminar' => true,
        ]);

        $this->usuario = Usuario::create([
            'nombre' => 'Vendedor Notif',
            'apellidos' => 'Test',
            'correo' => 'vendedor_notif_' . rand(1000, 9999) . '@test.com',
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

        $this->metodoPago = MetodoPago::firstOrCreate([
            'nombre' => 'Efectivo',
        ], [
            'activo' => true,
        ]);

        $inventario = Inventario::create(['nombre' => 'Inv Notif Test ' . rand(100, 999), 'activo' => true]);
        $categoria = CategoriaInventario::create([
            'nombre' => 'Cat Notif ' . rand(100, 999),
            'id_inventario' => $inventario->id_inventario,
            'activo' => true,
        ]);

        $this->producto = Producto::create([
            'id_categoria' => $categoria->id_categoria,
            'nombre_p' => 'Polera Premium Test ' . rand(100, 999),
            'tipo_manejo' => TipoManejoProducto::STOCK,
            'precio_venta_base' => 100.00,
            'stock_minimo' => 2,
            'activo' => true,
            'creado_por' => $this->usuario->id_usuario,
        ]);
    }

    public function test_venta_que_agota_variante_genera_notificacion_stock_out(): void
    {
        Sanctum::actingAs($this->usuario);

        $talla = Talla::firstOrCreate(['valor' => 'M']);
        $color = Color::firstOrCreate(['nombre' => 'Negro'], ['codigo_hex' => '#000000']);

        $variante = VarianteProducto::create([
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $talla->id_talla,
            'id_color' => $color->id_color,
            'codigo_barra' => 'PNOTIF' . rand(10000, 99999),
            'stock_actual' => 3,
            'precio_venta' => 100.00,
            'activo' => true,
        ]);

        $payload = [
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 300.00,
            'detalles' => [
                [
                    'id_variante' => $variante->id_variante,
                    'cantidad' => 3,
                ],
            ],
        ];

        $response = $this->postJson('/api/admin/ventas', $payload);
        $response->assertStatus(201);

        $variante->refresh();
        $this->assertEquals(0, $variante->stock_actual);

        $notificacion = Notificacion::where('categoria', 'inventario')
            ->where('tipo', 'stock_out')
            ->where('meta->variante_id', $variante->id_variante)
            ->first();

        $this->assertNotNull($notificacion);
        $this->assertEquals('stock_out', $notificacion->tipo);
        $this->assertEquals("inventario_stock_out_prod_{$this->producto->id_producto}_var_{$variante->id_variante}", $notificacion->meta['entity_key']);
        $this->assertFalse($notificacion->descartada);
    }

    public function test_venta_que_deja_variante_en_stock_minimo_genera_notificacion_stock_low(): void
    {
        Sanctum::actingAs($this->usuario);

        $talla = Talla::firstOrCreate(['valor' => 'L']);
        $color = Color::firstOrCreate(['nombre' => 'Blanco'], ['codigo_hex' => '#FFFFFF']);

        $variante = VarianteProducto::create([
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $talla->id_talla,
            'id_color' => $color->id_color,
            'codigo_barra' => 'PNOTIF' . rand(10000, 99999),
            'stock_actual' => 5,
            'precio_venta' => 100.00,
            'activo' => true,
        ]);

        $payload = [
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 300.00,
            'detalles' => [
                [
                    'id_variante' => $variante->id_variante,
                    'cantidad' => 3, // Quedan 2 (igual a stock_minimo = 2)
                ],
            ],
        ];

        $response = $this->postJson('/api/admin/ventas', $payload);
        $response->assertStatus(201);

        $variante->refresh();
        $this->assertEquals(2, $variante->stock_actual);

        $notificacion = Notificacion::where('categoria', 'inventario')
            ->where('tipo', 'stock_low')
            ->where('meta->variante_id', $variante->id_variante)
            ->first();

        $this->assertNotNull($notificacion);
        $this->assertEquals('stock_low', $notificacion->tipo);
        $this->assertEquals(2, $notificacion->meta['stock_actual']);
    }

    public function test_no_duplica_notificacion_si_ya_existe_activa(): void
    {
        Sanctum::actingAs($this->usuario);

        $talla = Talla::firstOrCreate(['valor' => 'XL']);
        $color = Color::firstOrCreate(['nombre' => 'Rojo'], ['codigo_hex' => '#FF0000']);

        $variante = VarianteProducto::create([
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $talla->id_talla,
            'id_color' => $color->id_color,
            'codigo_barra' => 'PNOTIF' . rand(10000, 99999),
            'stock_actual' => 3,
            'precio_venta' => 100.00,
            'activo' => true,
        ]);

        // Primera venta deja stock en 2 (stock_low)
        $this->postJson('/api/admin/ventas', [
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 100.00,
            'detalles' => [
                ['id_variante' => $variante->id_variante, 'cantidad' => 1],
            ],
        ])->assertStatus(201);

        // Segunda venta deja stock en 1 (sigue siendo stock_low)
        $this->postJson('/api/admin/ventas', [
            'id_metodo_pago' => $this->metodoPago->id_metodo_p,
            'monto_recibido' => 100.00,
            'detalles' => [
                ['id_variante' => $variante->id_variante, 'cantidad' => 1],
            ],
        ])->assertStatus(201);

        $count = Notificacion::where('categoria', 'inventario')
            ->where('tipo', 'stock_low')
            ->where('meta->variante_id', $variante->id_variante)
            ->count();

        $this->assertEquals(1, $count);
    }
}
