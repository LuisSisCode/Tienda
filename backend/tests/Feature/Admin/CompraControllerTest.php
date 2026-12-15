<?php

namespace Tests\Feature\Admin;

use App\Models\Compra;
use App\Models\Modulo;
use App\Models\PermisoRolModulo;
use App\Models\Producto;
use App\Models\Rol;
use App\Models\Usuario;
use App\Models\VarianteProducto;
use App\Enums\EstadoUsuario;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class CompraControllerTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $usuarioAdmin;
    private Usuario $usuarioSinPermisos;
    private Usuario $usuarioOperador;
    private VarianteProducto $variante;
    private Producto $producto;

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();
        Queue::fake();

        // 1. Crear roles
        $rolAdmin = Rol::firstOrCreate(
            ['nombre' => 'Administrador'],
            ['descripcion' => 'Rol de Administrador para test']
        );

        $rolSinPermisos = Rol::firstOrCreate(
            ['nombre' => 'Sin Permisos Test'],
            ['descripcion' => 'Rol sin permisos']
        );

        // 2. Crear Modulo 'Inventario'
        $moduloInventario = Modulo::firstOrCreate(
            ['nombre' => 'Inventario']
        );

        // 3. Otorgar permisos al rol admin
        PermisoRolModulo::firstOrCreate([
            'id_rol' => $rolAdmin->id_rol,
            'id_modulo' => $moduloInventario->id_modulo,
        ], [
            'puede_ver' => true,
            'puede_crear' => true,
            'puede_editar' => true,
            'puede_eliminar' => true,
        ]);

        // 4. Crear usuarios de prueba
        $this->usuarioAdmin = Usuario::create([
            'nombre' => 'Admin',
            'apellidos' => 'User',
            'correo' => 'admin.test@tienda.com',
            'contrasena' => Hash::make('AdminPass123!#$'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO,
            'activo' => true
        ]);
        $this->usuarioAdmin->roles()->attach($rolAdmin->id_rol);

        $this->usuarioSinPermisos = Usuario::create([
            'nombre' => 'User',
            'apellidos' => 'SinPermisos',
            'correo' => 'user.test@tienda.com',
            'contrasena' => Hash::make('UserPass123!#$'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO,
            'activo' => true
        ]);
        $this->usuarioSinPermisos->roles()->attach($rolSinPermisos->id_rol);

        $rolOperador = Rol::firstOrCreate(
            ['nombre' => 'Operador Test'],
            ['descripcion' => 'Rol de operador sin privilegios de admin']
        );
        PermisoRolModulo::firstOrCreate([
            'id_rol' => $rolOperador->id_rol,
            'id_modulo' => $moduloInventario->id_modulo,
        ], [
            'puede_ver' => true,
            'puede_crear' => true,
            'puede_editar' => true,
            'puede_eliminar' => true,
        ]);

        $this->usuarioOperador = Usuario::create([
            'nombre' => 'Operador',
            'apellidos' => 'User',
            'correo' => 'operador.test@tienda.com',
            'contrasena' => Hash::make('OperadorPass123!#$'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO,
            'activo' => true
        ]);
        $this->usuarioOperador->roles()->attach($rolOperador->id_rol);

        // 5. Crear Producto y Variante usando fábricas, asociando el creador
        $this->producto = Producto::factory()->conStock()->create([
            'creado_por' => $this->usuarioAdmin->id_usuario,
            'actualizado_por' => $this->usuarioAdmin->id_usuario
        ]);
        $this->variante = VarianteProducto::factory()->create([
            'id_producto' => $this->producto->id_producto,
            'stock_actual' => 10
        ]);

        // 6. Registrar una caja cerrada con saldo disponible para compras con fuente 'caja'
        \App\Models\Caja::insert([
            'id_usuario_apertura' => $this->usuarioAdmin->id_usuario,
            'id_usuario_cierre'   => $this->usuarioAdmin->id_usuario,
            'monto_apertura'      => 0,
            'monto_cierre'        => 100000.00,
            'fecha_apertura'      => now()->subDays(2),
            'fecha_cierre'        => now()->subDay(),
            'estado'              => 'cerrada',
            'es_prueba'           => false,
        ]);
    }

    /**
     * Autentica a un usuario y retorna los headers correspondientes.
     */
    private function authHeaders(Usuario $usuario): array
    {
        $token = $usuario->createToken('test_token')->plainTextToken;
        return [
            'Authorization' => 'Bearer ' . $token,
            'Accept' => 'application/json'
        ];
    }

    /**
     * Test: Un usuario administrador con permisos puede registrar una compra.
     * Verifica que el total sea correcto, se creen registros de detalles, y el stock de la variante aumente.
     */
    public function test_admin_puede_registrar_compra_y_aumenta_stock(): void
    {
        $stockInicial = $this->variante->stock_actual; // 10
        $cantidadCompra = 5;

        $datosCompra = [
            'fecha_compra' => now()->toDateString(),
            'metodo_pago' => 'Transferencia',
            'fuente_fondos' => 'caja',
            'notas' => 'Compra de prueba de stock de camisas.',
            'detalles' => [
                [
                    'id_producto' => $this->producto->id_producto,
                    'id_variante' => $this->variante->id_variante,
                    'cantidad' => $cantidadCompra,
                    'precio_compra_unitario' => 12.50,
                ]
            ]
        ];

        $response = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', $datosCompra);

        $response->assertStatus(201);
        $response->assertJsonPath('success', true);
        $response->assertJsonStructure([
            'success',
            'message',
            'data' => [
                'id_compra',
                'monto_total',
            ]
        ]);

        // El total debe ser 5 * 12.50 = 62.50
        $response->assertJsonPath('data.monto_total', 62.50);

        // Verificar base de datos
        $this->assertDatabaseHas('compras', [
            'metodo_pago' => 'Transferencia',
            'monto_total' => 62.50,
            'id_usuario' => $this->usuarioAdmin->id_usuario,
        ]);

        // Verificar que el stock de la variante aumentó de 10 a 15
        $this->assertEquals($stockInicial + $cantidadCompra, $this->variante->fresh()->stock_actual);
    }

    /**
     * Test: Un usuario administrador sin permisos en Inventario no puede registrar una compra.
     */
    public function test_usuario_sin_permisos_no_puede_registrar_compra(): void
    {
        $datosCompra = [
            'metodo_pago' => 'Efectivo',
            'detalles' => [
                [
                    'id_producto' => $this->producto->id_producto,
                    'id_variante' => $this->variante->id_variante,
                    'cantidad' => 2,
                    'precio_compra_unitario' => 10.00,
                ]
            ]
        ];

        $response = $this->withHeaders($this->authHeaders($this->usuarioSinPermisos))
            ->postJson('/api/admin/compras', $datosCompra);

        $response->assertStatus(403);
    }

    /**
     * Test: La validación previene registrar compra si la variante no pertenece al producto.
     */
    public function test_validacion_evita_variante_de_otro_producto(): void
    {
        // Crear otro producto
        $otroProducto = Producto::factory()->conStock()->create([
            'creado_por' => $this->usuarioAdmin->id_usuario,
            'actualizado_por' => $this->usuarioAdmin->id_usuario
        ]);

        $datosCompra = [
            'metodo_pago' => 'Efectivo',
            'detalles' => [
                [
                    'id_producto' => $otroProducto->id_producto, // Producto incorrecto
                    'id_variante' => $this->variante->id_variante, // Variante que pertenece a $this->producto
                    'cantidad' => 2,
                    'precio_compra_unitario' => 10.00,
                ]
            ]
        ];

        $response = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', $datosCompra);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['detalles.0.id_variante']);
    }

    /**
     * Test: Un administrador con permisos puede listar las compras.
     */
    public function test_admin_puede_listar_compras(): void
    {
        // Registrar una compra primero
        Compra::create([
            'id_usuario' => $this->usuarioAdmin->id_usuario,
            'fecha_compra' => now(),
            'monto_total' => 150.00,
            'metodo_pago' => 'Crédito'
        ]);

        $response = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->getJson('/api/admin/compras');

        $response->assertStatus(200);
        $response->assertJsonStructure([
            'data' => [
                '*' => [
                    'id_compra',
                    'fecha_compra',
                    'monto_total',
                    'metodo_pago'
                ]
            ]
        ]);
    }

    /**
     * Test: Un administrador puede registrar una compra especificando talla y color (nueva variante)
     * y se crea la variante con los atributos correctos (sin ser Talla Única) y con su propio precio_compra.
     */
    public function test_compra_crea_variante_con_talla_y_color_especificos(): void
    {
        $talla = \App\Models\Talla::firstOrCreate(['valor' => 'XL'], ['tipo_talla' => 'Adulto']);
        $color = \App\Models\Color::firstOrCreate(['nombre' => 'Azul Marino'], ['codigo_hex' => '#000080']);

        $datosCompra = [
            'fecha_compra' => now()->toDateString(),
            'metodo_pago' => 'Efectivo',
            'fuente_fondos' => 'caja',
            'detalles' => [
                [
                    'id_producto' => $this->producto->id_producto,
                    'id_talla' => $talla->id_talla,
                    'id_color' => $color->id_color,
                    'cantidad' => 8,
                    'precio_compra_unitario' => 175.50,
                    'precio_venta' => 320.00,
                ]
            ]
        ];

        $response = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', $datosCompra);

        $response->assertStatus(201);
        $response->assertJsonPath('success', true);

        // Verificar que se creó la variante con id_talla y id_color correctos
        $this->assertDatabaseHas('variantes_producto', [
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $talla->id_talla,
            'id_color' => $color->id_color,
            'stock_actual' => 8,
            'precio_compra' => 175.50,
            'precio_venta' => 320.00,
        ]);

        // Verificar que la variante original del producto retiene su precio_compra y actualiza su precio_venta
        $varianteOriginal = $this->variante->fresh();
        $this->assertEquals(320.00, (float)$varianteOriginal->precio_venta);
    }

    /**
     * Test: Un administrador puede registrar una compra con método de pago 'Crédito Proveedor'
     * y genera el movimiento financiero con subtipo 'compra_inventario'.
     */
    public function test_admin_puede_registrar_compra_credito_proveedor_y_genera_subtipo_financiero(): void
    {
        $datosCompra = [
            'fecha_compra'  => now()->toDateString(),
            'metodo_pago'   => 'Crédito Proveedor',
            'fuente_fondos' => 'credito_proveedor',
            'notas'         => 'Compra a crédito proveedor test.',
            'detalles'      => [
                [
                    'id_producto'            => $this->producto->id_producto,
                    'id_variante'            => $this->variante->id_variante,
                    'cantidad'               => 4,
                    'precio_compra_unitario' => 50.00,
                ]
            ]
        ];

        $response = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', $datosCompra);

        $response->assertStatus(201);
        $response->assertJsonPath('success', true);
        $idCompra = $response->json('data.id_compra');

        $this->assertDatabaseHas('compras', [
            'id_compra'   => $idCompra,
            'metodo_pago' => 'Crédito Proveedor',
            'monto_total' => 200.00,
        ]);

        $this->assertDatabaseHas('movimiento_financiero', [
            'monto'       => 200.00,
            'descripcion' => "Compra #{$idCompra} (credito_proveedor)",
            'subtipo'     => 'compra_credito_proveedor',
        ]);
    }

    /**
     * Test: Un administrador puede registrar una compra con fecha y hora precisa (ej. formato datetime-local)
     * y se almacena la hora exacta tanto en compras como en movimiento_financiero.
     */
    public function test_admin_puede_registrar_compra_con_fecha_y_hora_especifica(): void
    {
        $fechaHoraTest = '2026-10-10 14:35:00';

        $datosCompra = [
            'fecha_compra'  => $fechaHoraTest,
            'metodo_pago'   => 'Efectivo',
            'fuente_fondos' => 'caja',
            'notas'         => 'Compra con hora exacta.',
            'detalles'      => [
                [
                    'id_producto'            => $this->producto->id_producto,
                    'id_variante'            => $this->variante->id_variante,
                    'cantidad'               => 2,
                    'precio_compra_unitario' => 25.00,
                ]
            ]
        ];

        $response = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', $datosCompra);

        $response->assertStatus(201);
        $idCompra = $response->json('data.id_compra');

        $compra = Compra::find($idCompra);
        $this->assertNotNull($compra);
        $this->assertEquals('14:35', $compra->fecha_compra->format('H:i'));

        $this->assertDatabaseHas('movimiento_financiero', [
            'descripcion' => "Compra #{$idCompra} (caja)",
            'monto'       => 50.00,
        ]);
    }

    /**
     * Test: Un usuario administrador puede anular una compra, lo cual revierte el stock,
     * marca la compra como anulada y marca el movimiento financiero como anulado.
     */
    public function test_admin_puede_anular_compra_y_revierte_stock_y_marca_movimiento_financiero(): void
    {
        $stockInicial = $this->variante->stock_actual; // 10
        $cantidadCompra = 4;

        // Registrar compra inicial
        $resCompra = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'fecha_compra' => now()->toDateString(),
                'metodo_pago' => 'Efectivo',
                'fuente_fondos' => 'caja',
                'detalles' => [
                    [
                        'id_producto' => $this->producto->id_producto,
                        'id_variante' => $this->variante->id_variante,
                        'cantidad' => $cantidadCompra,
                        'precio_compra_unitario' => 20.00,
                    ]
                ]
            ]);

        $resCompra->assertStatus(201);
        $idCompra = $resCompra->json('data.id_compra');
        $this->assertEquals($stockInicial + $cantidadCompra, $this->variante->fresh()->stock_actual);

        // Anular compra
        $response = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->deleteJson("/api/admin/compras/{$idCompra}", [
                'motivo' => 'Error al registrar comprobante',
            ]);

        $response->assertStatus(200);
        $response->assertJsonPath('success', true);

        // Verificar que el stock se revertió
        $this->assertEquals($stockInicial, $this->variante->fresh()->stock_actual);

        // Verificar compra en BD
        $this->assertDatabaseHas('compras', [
            'id_compra' => $idCompra,
            'estado' => 'anulada',
            'motivo_anulacion' => 'Error al registrar comprobante',
            'id_usuario_anulacion' => $this->usuarioAdmin->id_usuario,
        ]);

        // Verificar detalle anulado
        $this->assertDatabaseHas('detalle_compras', [
            'id_compra' => $idCompra,
            'anulado' => true,
        ]);

        // Verificar movimiento financiero anulado
        $this->assertDatabaseHas('movimiento_financiero', [
            'id_compra' => $idCompra,
            'anulado' => true,
        ]);
    }

    /**
     * Test: Un usuario no administrador no puede anular una compra (403 Forbidden).
     */
    public function test_usuario_no_admin_no_puede_anular_compra(): void
    {
        $resCompra = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'metodo_pago' => 'Efectivo',
                'fuente_fondos' => 'caja',
                'detalles' => [
                    [
                        'id_producto' => $this->producto->id_producto,
                        'id_variante' => $this->variante->id_variante,
                        'cantidad' => 2,
                        'precio_compra_unitario' => 15.00,
                    ]
                ]
            ]);
        $idCompra = $resCompra->json('data.id_compra');

        $this->app['auth']->forgetGuards();
        $response = $this->actingAs($this->usuarioOperador, 'sanctum')
            ->deleteJson("/api/admin/compras/{$idCompra}", [
                'motivo' => 'Intento sin rol admin',
            ]);

        $response->assertStatus(403);
    }

    /**
     * Test: No se puede anular una compra si el stock actual ya no alcanza (unidades ya vendidas).
     */
    public function test_no_se_puede_anular_compra_si_stock_insuficiente(): void
    {
        $resCompra = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'metodo_pago' => 'Efectivo',
                'fuente_fondos' => 'caja',
                'detalles' => [
                    [
                        'id_producto' => $this->producto->id_producto,
                        'id_variante' => $this->variante->id_variante,
                        'cantidad' => 5,
                        'precio_compra_unitario' => 10.00,
                    ]
                ]
            ]);
        $idCompra = $resCompra->json('data.id_compra');

        // Simular que de las 15 unidades totales ya se consumieron/vendieron 13, dejando solo 2
        $this->variante->update(['stock_actual' => 2]);

        // Intentar anular la compra de 5 unidades (faltan 3)
        $response = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->deleteJson("/api/admin/compras/{$idCompra}", [
                'motivo' => 'Intento de anulación con stock vendido',
            ]);

        $this->assertSame(422, $response->status(), $response->getContent());
        $response->assertJsonPath('success', false);
    }

    /**
     * Test: Un administrador puede actualizar metadatos y cantidades/precios de una compra existente.
     */
    public function test_admin_puede_actualizar_metadatos_y_cantidades_de_compra(): void
    {
        $stockOriginal = $this->variante->stock_actual; // 10

        // 1. Crear compra inicial: 4 unidades a 10.00 = 40.00
        $resCompra = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'fecha_compra' => '2026-10-10 10:00:00',
                'metodo_pago' => 'Efectivo',
                'fuente_fondos' => 'caja',
                'notas' => 'Nota original',
                'detalles' => [
                    [
                        'id_producto' => $this->producto->id_producto,
                        'id_variante' => $this->variante->id_variante,
                        'cantidad' => 4,
                        'precio_compra_unitario' => 10.00,
                    ]
                ]
            ]);
        $idCompra = $resCompra->json('data.id_compra');
        $this->assertEquals($stockOriginal + 4, $this->variante->fresh()->stock_actual); // 14

        $detalle = \App\Models\DetalleCompra::where('id_compra', $idCompra)->first();

        // 2. Actualizar compra: cambiar a 6 unidades (+2 de stock) a 15.00 = 90.00, cambiar notas y metodo
        $resUpdate = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->putJson("/api/admin/compras/{$idCompra}", [
                'fecha_compra' => '2026-10-10 12:00:00',
                'metodo_pago' => 'Transferencia',
                'notas' => 'Nota editada por admin',
                'detalles' => [
                    [
                        'id_detalle_compra' => $detalle->id_detalle_compra,
                        'cantidad' => 6,
                        'precio_compra_unitario' => 15.00,
                    ]
                ]
            ]);

        $resUpdate->assertStatus(200);
        $resUpdate->assertJsonPath('success', true);
        $this->assertEquals(90.00, (float)$resUpdate->json('data.monto_total'));

        // Verificar stock de la variante: 10 + 6 = 16
        $this->assertEquals($stockOriginal + 6, $this->variante->fresh()->stock_actual);

        // Verificar compra en BD
        $compraActualizada = Compra::find($idCompra);
        $this->assertEquals('Transferencia', $compraActualizada->metodo_pago);
        $this->assertEquals('Nota editada por admin', $compraActualizada->notas);
        $this->assertEquals(90.00, (float)$compraActualizada->monto_total);

        // Verificar movimiento financiero en BD
        $this->assertDatabaseHas('movimiento_financiero', [
            'id_compra' => $idCompra,
            'monto' => 90.00,
            'anulado' => false,
        ]);
    }

    /**
     * Test: Un usuario no administrador no puede actualizar una compra (403 Forbidden).
     */
    public function test_usuario_no_admin_no_puede_actualizar_compra(): void
    {
        $resCompra = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'metodo_pago' => 'Efectivo',
                'fuente_fondos' => 'caja',
                'detalles' => [
                    [
                        'id_producto' => $this->producto->id_producto,
                        'id_variante' => $this->variante->id_variante,
                        'cantidad' => 2,
                        'precio_compra_unitario' => 10.00,
                    ]
                ]
            ]);
        $idCompra = $resCompra->json('data.id_compra');

        $this->app['auth']->forgetGuards();
        $response = $this->actingAs($this->usuarioOperador, 'sanctum')
            ->putJson("/api/admin/compras/{$idCompra}", [
                'notas' => 'Intento de edicion no autorizada',
            ]);

        $response->assertStatus(403);
    }

    /**
     * Test: No se puede editar una compra que ya se encuentra anulada.
     */
    public function test_no_se_puede_editar_compra_ya_anulada(): void
    {
        $resCompra = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'metodo_pago' => 'Efectivo',
                'fuente_fondos' => 'caja',
                'detalles' => [
                    [
                        'id_producto' => $this->producto->id_producto,
                        'id_variante' => $this->variante->id_variante,
                        'cantidad' => 2,
                        'precio_compra_unitario' => 10.00,
                    ]
                ]
            ]);
        $idCompra = $resCompra->json('data.id_compra');

        // Anular compra
        $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->deleteJson("/api/admin/compras/{$idCompra}", [
                'motivo' => 'Anulación previa',
            ])->assertStatus(200);

        // Intentar actualizar la compra anulada
        $response = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->putJson("/api/admin/compras/{$idCompra}", [
                'notas' => 'Intento de modificar compra anulada',
            ]);

        $response->assertStatus(422);
    }

    /**
     * Test: El filtro de estado (completada, anulada, todas) funciona correctamente en index.
     */
    public function test_filtro_estado_en_listado_compras(): void
    {
        // Compra 1: se mantiene completada
        $res1 = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'metodo_pago' => 'Efectivo',
                'fuente_fondos' => 'caja',
                'detalles' => [
                    ['id_producto' => $this->producto->id_producto, 'id_variante' => $this->variante->id_variante, 'cantidad' => 1, 'precio_compra_unitario' => 10.00]
                ]
            ]);
        $id1 = $res1->json('data.id_compra');

        // Compra 2: se anula
        $res2 = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'metodo_pago' => 'Efectivo',
                'fuente_fondos' => 'caja',
                'detalles' => [
                    ['id_producto' => $this->producto->id_producto, 'id_variante' => $this->variante->id_variante, 'cantidad' => 1, 'precio_compra_unitario' => 15.00]
                ]
            ]);
        $id2 = $res2->json('data.id_compra');

        $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->deleteJson("/api/admin/compras/{$id2}", ['motivo' => 'Prueba filtro'])
            ->assertStatus(200);

        // Listar completadas
        $resCompletadas = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->getJson('/api/admin/compras?estado=completada');
        $resCompletadas->assertStatus(200);
        $idsCompletadas = collect($resCompletadas->json('data'))->pluck('id_compra')->all();
        $this->assertContains($id1, $idsCompletadas);
        $this->assertNotContains($id2, $idsCompletadas);

        // Listar anuladas
        $resAnuladas = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->getJson('/api/admin/compras?estado=anulada');
        $resAnuladas->assertStatus(200);
        $idsAnuladas = collect($resAnuladas->json('data'))->pluck('id_compra')->all();
        $this->assertNotContains($id1, $idsAnuladas);
        $this->assertContains($id2, $idsAnuladas);
    }

    /**
     * Test: Una compra con talla y color nuevos los registra automáticamente en los catálogos maestros
     * e invalida la versión de caché de productos para que aparezcan de inmediato en Inventario.
     */
    public function test_compra_con_nueva_talla_y_color_auto_registra_en_maestro_e_invalida_cache(): void
    {
        $versionInicial = (int) Cache::get(\App\Services\ProductoService::CACHE_KEY_VERSION, 1);

        $tallaInedita = 'T_' . substr(uniqid(), -6);
        $colorInedito = 'Color_' . uniqid();

        $datosCompra = [
            'fecha_compra' => now()->toDateString(),
            'metodo_pago' => 'Efectivo',
            'fuente_fondos' => 'caja',
            'detalles' => [
                [
                    'id_producto' => $this->producto->id_producto,
                    'talla' => $tallaInedita,
                    'color' => $colorInedito,
                    'cantidad' => 3,
                    'precio_compra_unitario' => 120.00,
                    'precio_venta' => 250.00,
                ]
            ]
        ];

        $response = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', $datosCompra);

        $response->assertStatus(201);
        $response->assertJsonPath('success', true);

        // 1. Verificar auto-registro en catálogo maestro de tallas
        $this->assertDatabaseHas('tallas', [
            'valor' => $tallaInedita,
        ]);
        $idTalla = \DB::table('tallas')->where('valor', $tallaInedita)->value('id_talla');
        $this->assertNotNull($idTalla);

        // 2. Verificar auto-registro en catálogo maestro de colores
        $this->assertDatabaseHas('colores', [
            'nombre' => $colorInedito,
        ]);
        $idColor = \DB::table('colores')->where('nombre', $colorInedito)->value('id_color');
        $this->assertNotNull($idColor);

        // 3. Verificar que se creó la variante con el stock ingresado
        $this->assertDatabaseHas('variantes_producto', [
            'id_producto' => $this->producto->id_producto,
            'id_talla' => $idTalla,
            'id_color' => $idColor,
            'stock_actual' => 3,
            'precio_compra' => 120.00,
            'precio_venta' => 250.00,
        ]);

        // 4. Verificar invalidación cruzada de caché de productos
        $versionFinal = (int) Cache::get(\App\Services\ProductoService::CACHE_KEY_VERSION, 1);
        $this->assertGreaterThan($versionInicial, $versionFinal);
    }

    /**
     * Test: Una variante previamente inactiva (activo = false) se reactiva automáticamente (activo = true)
     * al recibir nuevo stock mediante una compra.
     */
    public function test_compra_reactiva_variante_inactiva_al_ingresar_stock(): void
    {
        // 1. Desactivar variante existente
        $this->variante->update(['activo' => false, 'stock_actual' => 0]);
        $this->assertDatabaseHas('variantes_producto', [
            'id_variante' => $this->variante->id_variante,
            'activo' => false,
        ]);

        // 2. Registrar compra para esa variante
        $datosCompra = [
            'fecha_compra'  => now()->toDateString(),
            'metodo_pago'   => 'Efectivo',
            'fuente_fondos' => 'capital_propio',
            'detalles'      => [
                [
                    'id_producto' => $this->producto->id_producto,
                    'id_variante' => $this->variante->id_variante,
                    'cantidad' => 5,
                    'precio_compra_unitario' => 100.00,
                ]
            ]
        ];

        $response = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', $datosCompra);

        $response->assertStatus(201);
        $response->assertJsonPath('success', true);

        // 3. Verificar que la variante se reactivó y tiene el nuevo stock
        $this->assertDatabaseHas('variantes_producto', [
            'id_variante' => $this->variante->id_variante,
            'stock_actual' => 5,
            'activo' => true,
        ]);
    }

    public function test_compra_con_cajas_cerradas_falla_si_no_hay_fondos_suficientes(): void
    {
        $saldoActual = app(\App\Services\Compras\ComprasService::class)->obtenerSaldoCajasCerradas()['saldo_disponible'];
        $precioUnitario = 1000.00;
        $cantidad = (int) floor($saldoActual / $precioUnitario) + 5;

        $datosCompra = [
            'fecha_compra'  => now()->toDateString(),
            'metodo_pago'   => 'Efectivo',
            'fuente_fondos' => 'caja',
            'detalles'      => [
                [
                    'id_producto' => $this->producto->id_producto,
                    'id_variante' => $this->variante->id_variante,
                    'cantidad' => $cantidad,
                    'precio_compra_unitario' => $precioUnitario,
                ]
            ]
        ];

        $response = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', $datosCompra);

        $response->assertStatus(422);
        $response->assertJsonPath('success', false);
        $this->assertStringContainsString('Fondos insuficientes en cajas cerradas', $response->json('message'));
    }

    public function test_editar_compra_caja_cerrada_excluye_monto_previo_y_permite_ajustar(): void
    {
        $service = app(\App\Services\Compras\ComprasService::class);
        $saldoInicial = $service->obtenerSaldoCajasCerradas()['saldo_disponible'];

        // Registrar compra de Bs 60,000 con fuente 'caja'
        $resCreate = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'fecha_compra'  => now()->toDateString(),
                'metodo_pago'   => 'Efectivo',
                'fuente_fondos' => 'caja',
                'detalles'      => [[
                    'id_producto' => $this->producto->id_producto,
                    'id_variante' => $this->variante->id_variante,
                    'cantidad' => 6,
                    'precio_compra_unitario' => 10000.00,
                ]],
            ]);
        $resCreate->assertStatus(201);
        $idCompra = $resCreate->json('data.id_compra');

        $saldoTrasCompra = $service->obtenerSaldoCajasCerradas()['saldo_disponible'];
        $this->assertEquals(round($saldoInicial - 60000.00, 2), $saldoTrasCompra);

        // Obtener detalle para sacar id_detalle_compra
        $detalleRes = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->getJson("/api/admin/compras/{$idCompra}");
        $idDetalle = $detalleRes->json('data.detalles.0.id_detalle_compra');

        // Editar la misma compra a Bs 80,000 (supera los 40,000 libres restantes, pero cabe en los 100,000 porque excluye sus propios 60,000 previos)
        $resUpdate = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->putJson("/api/admin/compras/{$idCompra}", [
                'fuente_fondos' => 'caja',
                'detalles'      => [[
                    'id_detalle_compra' => $idDetalle,
                    'cantidad' => 8,
                    'precio_compra_unitario' => 10000.00,
                ]],
            ]);
        $resUpdate->assertStatus(200);

        $saldoTrasEdit = $service->obtenerSaldoCajasCerradas()['saldo_disponible'];
        $this->assertEquals(round($saldoInicial - 80000.00, 2), $saldoTrasEdit);
    }

    public function test_anular_compra_caja_cerrada_restituye_saldo_disponible(): void
    {
        $service = app(\App\Services\Compras\ComprasService::class);
        $saldoInicial = $service->obtenerSaldoCajasCerradas()['saldo_disponible'];

        $resCreate = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'fecha_compra'  => now()->toDateString(),
                'metodo_pago'   => 'Efectivo',
                'fuente_fondos' => 'caja',
                'detalles'      => [[
                    'id_producto' => $this->producto->id_producto,
                    'id_variante' => $this->variante->id_variante,
                    'cantidad' => 5,
                    'precio_compra_unitario' => 200.00,
                ]],
            ]);
        $resCreate->assertStatus(201);
        $idCompra = $resCreate->json('data.id_compra');

        $this->assertEquals(round($saldoInicial - 1000.00, 2), $service->obtenerSaldoCajasCerradas()['saldo_disponible']);

        // Anular compra
        $resDelete = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->deleteJson("/api/admin/compras/{$idCompra}", [
                'motivo' => 'Anulación de prueba para restitución de saldo',
            ]);
        $resDelete->assertStatus(200);

        $this->assertEquals($saldoInicial, $service->obtenerSaldoCajasCerradas()['saldo_disponible']);
    }

    public function test_cambiar_fuente_fondos_caja_a_capital_propio_y_de_vuelta_a_caja(): void
    {
        $service = app(\App\Services\Compras\ComprasService::class);
        $saldoInicial = $service->obtenerSaldoCajasCerradas()['saldo_disponible'];

        $resCreate = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'fecha_compra'  => now()->toDateString(),
                'metodo_pago'   => 'Efectivo',
                'fuente_fondos' => 'caja',
                'detalles'      => [[
                    'id_producto' => $this->producto->id_producto,
                    'id_variante' => $this->variante->id_variante,
                    'cantidad' => 2,
                    'precio_compra_unitario' => 500.00,
                ]],
            ]);
        $resCreate->assertStatus(201);
        $idCompra = $resCreate->json('data.id_compra');
        $this->assertEquals(round($saldoInicial - 1000.00, 2), $service->obtenerSaldoCajasCerradas()['saldo_disponible']);

        // 1. Cambiar a capital_propio -> el saldo de cajas cerradas se libera
        $resCap = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->putJson("/api/admin/compras/{$idCompra}", [
                'fuente_fondos' => 'capital_propio',
            ]);
        $resCap->assertStatus(200);
        $this->assertEquals($saldoInicial, $service->obtenerSaldoCajasCerradas()['saldo_disponible']);

        // 2. Volver a cambiar a caja -> el saldo vuelve a descontarse
        $resCaja = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->putJson("/api/admin/compras/{$idCompra}", [
                'fuente_fondos' => 'caja',
            ]);
        $resCaja->assertStatus(200);
        $this->assertEquals(round($saldoInicial - 1000.00, 2), $service->obtenerSaldoCajasCerradas()['saldo_disponible']);
    }

    public function test_saldo_cajas_cerradas_no_hace_doble_conteo_en_tres_cajas_consecutivas(): void
    {
        $service = app(\App\Services\Compras\ComprasService::class);
        $saldoBase = $service->obtenerSaldoCajasCerradas()['saldo_disponible'];

        // Tres cajas consecutivas donde cada una abre con el cierre de la anterior:
        // Caja 1: apertura 100 -> cierre 250 (+150 neto)
        // Caja 2: apertura 250 -> cierre 450 (+200 neto)
        // Caja 3: apertura 450 -> cierre 600 (+150 neto)
        // Total neto generado = 500 (sin doble conteo; SUM(monto_cierre) daría 1300)
        $turnos = [
            ['apertura' => 100.00, 'cierre' => 250.00],
            ['apertura' => 250.00, 'cierre' => 450.00],
            ['apertura' => 450.00, 'cierre' => 600.00],
        ];
        foreach ($turnos as $idx => $t) {
            $c = new \App\Models\Caja();
            $c->id_usuario_apertura = $this->usuarioAdmin->id_usuario;
            $c->id_usuario_cierre = $this->usuarioAdmin->id_usuario;
            $c->monto_apertura = $t['apertura'];
            $c->monto_cierre = $t['cierre'];
            $c->fecha_apertura = now()->subDays(3 - $idx);
            $c->fecha_cierre = now()->subDays(3 - $idx)->addHours(8);
            $c->estado = \App\Enums\EstadoCaja::CERRADA->value;
            $c->es_prueba = false;
            $c->save();
        }

        // También una caja de prueba cerrada que NO debe sumar al saldo
        $cajaPrueba = new \App\Models\Caja();
        $cajaPrueba->id_usuario_apertura = $this->usuarioAdmin->id_usuario;
        $cajaPrueba->id_usuario_cierre = $this->usuarioAdmin->id_usuario;
        $cajaPrueba->monto_apertura = 0.00;
        $cajaPrueba->monto_cierre = 9999.00;
        $cajaPrueba->fecha_apertura = now()->subDay();
        $cajaPrueba->fecha_cierre = now()->subDay()->addHours(4);
        $cajaPrueba->estado = \App\Enums\EstadoCaja::CERRADA->value;
        $cajaPrueba->es_prueba = true;
        $cajaPrueba->save();

        $this->assertEquals(
            round($saldoBase + 500.00, 2),
            $service->obtenerSaldoCajasCerradas()['saldo_disponible']
        );

        // Compra con fuente 'caja' de Bs 120.00 debe consumir exactamente Bs 120.00
        $resCompra = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'fecha_compra'  => now()->toDateString(),
                'metodo_pago'   => 'Efectivo',
                'fuente_fondos' => 'caja',
                'detalles'      => [[
                    'id_producto' => $this->producto->id_producto,
                    'id_variante' => $this->variante->id_variante,
                    'cantidad'    => 1,
                    'precio_compra_unitario' => 120.00,
                ]],
            ]);
        $resCompra->assertStatus(201);

        $this->assertEquals(
            round($saldoBase + 500.00 - 120.00, 2),
            $service->obtenerSaldoCajasCerradas()['saldo_disponible']
        );
    }

    public function test_compra_rechaza_caja_abierta_y_compra_caja_cerrada_no_afecta_arqueo_abierto(): void
    {
        // 1. Intentar enviar fuente_fondos = 'caja_abierta' es rechazado con 422
        $resInvalida = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'fecha_compra'  => now()->toDateString(),
                'metodo_pago'   => 'Efectivo',
                'fuente_fondos' => 'caja_abierta',
                'detalles'      => [[
                    'id_producto' => $this->producto->id_producto,
                    'id_variante' => $this->variante->id_variante,
                    'cantidad'    => 1,
                    'precio_compra_unitario' => 100.00,
                ]],
            ]);
        $resInvalida->assertStatus(422);

        // 2. Usar la caja abierta existente (o abrir una) y verificar que una compra con fuente 'caja' (cajas cerradas)
        // NO altera el monto_esperado_efectivo de la caja abierta
        $cajaService = app(\App\Services\CajaService::class);
        $cajaAbierta = \App\Models\Caja::where('estado', \App\Enums\EstadoCaja::ABIERTA->value)->first()
            ?? $cajaService->abrirCaja(300.00, $this->usuarioAdmin->id_usuario, 'Turno paralelo');
        $esperadoAntes = $cajaService->obtenerResumenCaja($cajaAbierta)['resumen']['monto_esperado_efectivo'];

        $resCompra = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'fecha_compra'  => now()->toDateString(),
                'metodo_pago'   => 'Efectivo',
                'fuente_fondos' => 'caja',
                'detalles'      => [[
                    'id_producto' => $this->producto->id_producto,
                    'id_variante' => $this->variante->id_variante,
                    'cantidad'    => 1,
                    'precio_compra_unitario' => 250.00,
                ]],
            ]);
        $resCompra->assertStatus(201);
        $idCompra = $resCompra->json('data.id_compra');

        $this->assertDatabaseHas('movimiento_financiero', [
            'id_compra' => $idCompra,
            'id_caja'   => null,
            'subtipo'   => 'compra_inventario',
            'monto'     => 250.00,
        ]);

        $esperadoDespues = $cajaService->obtenerResumenCaja($cajaAbierta)['resumen']['monto_esperado_efectivo'];
        $this->assertEquals($esperadoAntes, $esperadoDespues);
    }

    public function test_capital_propio_y_credito_proveedor_no_restan_saldo_cajas_cerradas(): void
    {
        $service = app(\App\Services\Compras\ComprasService::class);
        $saldoInicial = $service->obtenerSaldoCajasCerradas()['saldo_disponible'];

        // Compra con capital_propio -> NO resta saldo
        $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'fecha_compra'  => now()->toDateString(),
                'metodo_pago'   => 'Efectivo',
                'fuente_fondos' => 'capital_propio',
                'detalles'      => [[
                    'id_producto' => $this->producto->id_producto,
                    'id_variante' => $this->variante->id_variante,
                    'cantidad'    => 1,
                    'precio_compra_unitario' => 400.00,
                ]],
            ])->assertStatus(201);

        $this->assertEquals($saldoInicial, $service->obtenerSaldoCajasCerradas()['saldo_disponible']);

        // Compra con credito_proveedor -> NO resta saldo
        $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'fecha_compra'  => now()->toDateString(),
                'metodo_pago'   => 'Efectivo',
                'fuente_fondos' => 'credito_proveedor',
                'detalles'      => [[
                    'id_producto' => $this->producto->id_producto,
                    'id_variante' => $this->variante->id_variante,
                    'cantidad'    => 1,
                    'precio_compra_unitario' => 350.00,
                ]],
            ])->assertStatus(201);

        $this->assertEquals($saldoInicial, $service->obtenerSaldoCajasCerradas()['saldo_disponible']);

        // Compra con fuente 'caja' -> SÍ resta saldo exactamente por su monto
        $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'fecha_compra'  => now()->toDateString(),
                'metodo_pago'   => 'Efectivo',
                'fuente_fondos' => 'caja',
                'detalles'      => [[
                    'id_producto' => $this->producto->id_producto,
                    'id_variante' => $this->variante->id_variante,
                    'cantidad'    => 1,
                    'precio_compra_unitario' => 200.00,
                ]],
            ])->assertStatus(201);

        $this->assertEquals(round($saldoInicial - 200.00, 2), $service->obtenerSaldoCajasCerradas()['saldo_disponible']);
    }

    public function test_anular_compra_capital_propio_y_credito_no_alteran_saldo_cajas_cerradas(): void
    {
        $service = app(\App\Services\Compras\ComprasService::class);
        $saldoInicial = $service->obtenerSaldoCajasCerradas()['saldo_disponible'];

        $resCap = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'fecha_compra'  => now()->toDateString(),
                'metodo_pago'   => 'Efectivo',
                'fuente_fondos' => 'capital_propio',
                'detalles'      => [[
                    'id_producto' => $this->producto->id_producto,
                    'id_variante' => $this->variante->id_variante,
                    'cantidad'    => 1,
                    'precio_compra_unitario' => 300.00,
                ]],
            ])->assertStatus(201);
        $idCap = $resCap->json('data.id_compra');

        $resCred = $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->postJson('/api/admin/compras', [
                'fecha_compra'  => now()->toDateString(),
                'metodo_pago'   => 'Efectivo',
                'fuente_fondos' => 'credito_proveedor',
                'detalles'      => [[
                    'id_producto' => $this->producto->id_producto,
                    'id_variante' => $this->variante->id_variante,
                    'cantidad'    => 1,
                    'precio_compra_unitario' => 250.00,
                ]],
            ])->assertStatus(201);
        $idCred = $resCred->json('data.id_compra');

        $this->assertEquals($saldoInicial, $service->obtenerSaldoCajasCerradas()['saldo_disponible']);

        $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->deleteJson("/api/admin/compras/{$idCap}", ['motivo' => 'Anulación capital propio'])
            ->assertStatus(200);
        $this->withHeaders($this->authHeaders($this->usuarioAdmin))
            ->deleteJson("/api/admin/compras/{$idCred}", ['motivo' => 'Anulación crédito proveedor'])
            ->assertStatus(200);

        // El saldo no debe inflarse ni alterarse al anular compras que no usaron cajas cerradas
        $this->assertEquals($saldoInicial, $service->obtenerSaldoCajasCerradas()['saldo_disponible']);
    }
}

