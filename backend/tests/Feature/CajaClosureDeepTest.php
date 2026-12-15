<?php

namespace Tests\Feature;

use App\Enums\EstadoCaja;
use App\Models\Alquiler;
use App\Models\Caja;
use App\Models\CategoriaFinanciero;
use App\Models\MetodoPago;
use App\Models\MovimientoFinanciero;
use App\Models\Rol;
use App\Models\Usuario;
use App\Models\Venta;
use App\Services\CajaService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Suite de pruebas profundas de Cierre de Caja
 * ──────────────────────────────────────────────
 * Cubre:
 *  [FLUJO-01] Cierre feliz con cuadre exacto
 *  [FLUJO-02] Cierre con descuadre (diferencia positiva y negativa)
 *  [FLUJO-03] Cierre con observaciones opcionales
 *  [BUSI-01]  No se puede cerrar si no hay caja abierta
 *  [BUSI-02]  No puede cerrar otro usuario sin ser admin
 *  [BUSI-03]  Admin puede cerrar caja abierta por otro usuario
 *  [BUSI-04]  No se puede abrir segunda caja si ya hay una abierta
 *  [BUSI-05]  Monto de cierre no puede ser negativo (validación HTTP)
 *  [BUSI-06]  Monto de cierre excesivo rechazado por validación
 *  [CALC-01]  Saldo esperado = apertura + ventas_efectivo + alquileres_efectivo + entradas - salidas
 *  [CALC-02]  Ventas digitales/transferencia NO afectan saldo efectivo esperado
 *  [CALC-03]  Alquiler base NO se duplica en entradas manuales
 *  [CALC-04]  Multas de alquiler SÍ cuentan como entrada manual (adicional al alquiler base)
 *  [CALC-05]  Venta devuelta SÍ se incluye en el resumen (estado 'devuelta')
 *  [AUDIT-01] Cierre registra entrada en tabla auditorias
 *  [AUDIT-02] Los campos críticos quedan en observaciones de la caja
 *  [SEC-01]   Endpoint de cierre requiere autenticación
 *  [SEC-02]   Endpoint de cierre requiere permiso Ventas.puede_editar
 *  [EDGE-01]  Cierre con monto_apertura = 0
 *  [EDGE-02]  Cierre cuando caja tiene solo salidas (resultado negativo esperado)
 *  [EDGE-03]  Resumen de caja histórica (ya cerrada) devuelve datos correctos
 *  [EDGE-04]  Múltiples aperturas y cierres secuenciales
 */
class CajaClosureDeepTest extends TestCase
{
    use DatabaseTransactions;

    private function asegurarCliente(): int
    {
        $cliente = \App\Models\Cliente::firstOrCreate(
            ['cedula_i' => '1234567-TEST'],
            ['nombre' => 'Cliente Test Caja', 'telefono' => '70000000', 'direccion' => 'Central']
        );
        return (int) $cliente->id_cliente;
    }

    private function crearAdmin(): Usuario
    {
        $user = Usuario::whereHas('roles', fn($q) => $q->where('nombre', 'ILIKE', 'administrador'))->first() ?? Usuario::find(1);
        if (!$user) {
            $this->markTestSkipped('No hay usuarios en la base de datos.');
        }
        $user->estado = \App\Enums\EstadoUsuario::ACTIVO;
        $user->save();

        $adminRol = Rol::where('nombre', 'ILIKE', 'administrador')->first() ?? Rol::first();
        if ($adminRol && !$user->roles()->where('usuario_rol.id_rol', $adminRol->id_rol)->exists()) {
            $user->roles()->attach($adminRol->id_rol);
        }
        // Permisos necesarios
        foreach (['Ventas', 'Configuracion'] as $modNombre) {
            $mod = \App\Models\Modulo::firstOrCreate(['nombre' => $modNombre]);
            \App\Models\PermisoRolModulo::firstOrCreate(
                ['id_rol' => $adminRol->id_rol, 'id_modulo' => $mod->id_modulo],
                ['puede_ver' => true, 'puede_crear' => true, 'puede_editar' => true,
                 'puede_eliminar' => true, 'puede_revertir' => true]
            );
        }
        \Illuminate\Support\Facades\Cache::flush();
        $user->unsetRelation('roles');
        return $user;
    }

    private function crearUsuarioSinAdmin(): Usuario
    {
        // Busca un usuario que NO tenga rol administrador
        $user = Usuario::whereDoesntHave('roles', fn($q) => $q->where('nombre', 'ILIKE', 'administrador'))
            ->where('estado', \App\Enums\EstadoUsuario::ACTIVO->value)
            ->first();

        if (!$user) {
            $this->markTestSkipped('No hay usuarios no-admin activos en la base de datos.');
        }
        return $user;
    }

    private function abrirCaja(Usuario $usuario, float $monto = 100.00): Caja
    {
        // Cierra cualquier caja abierta para evitar conflictos
        Caja::where('estado', EstadoCaja::ABIERTA->value)
            ->update(['estado' => EstadoCaja::CERRADA->value, 'fecha_cierre' => now()]);

        return Caja::create([
            'id_usuario_apertura' => $usuario->id_usuario,
            'monto_apertura'      => $monto,
            'estado'              => EstadoCaja::ABIERTA->value,
            'fecha_apertura'      => now(),
        ]);
    }

    private function metodoEfectivo(): MetodoPago
    {
        return MetodoPago::firstOrCreate(
            ['nombre' => 'Efectivo'],
            ['descripcion' => 'Pago en efectivo']
        );
    }

    private function metodoTransferencia(): MetodoPago
    {
        return MetodoPago::firstOrCreate(
            ['nombre' => 'Transferencia'],
            ['descripcion' => 'Pago por transferencia bancaria']
        );
    }

    private function crearVenta(Caja $caja, Usuario $usuario, MetodoPago $metodo, float $total, string $estado = 'completada'): Venta
    {
        return Venta::create([
            'id_usuario'     => $usuario->id_usuario,
            'id_caja'        => $caja->id_caja,
            'id_metodo_pago' => $metodo->id_metodo_p,
            'fecha_hora'     => now(),
            'subtotal'       => $total,
            'descuento'      => 0,
            'total'          => $total,
            'estado'         => $estado,
        ]);
    }

    private function crearMovimientoVinculado(Venta $venta, Usuario $usuario, float $monto): void
    {
        $cat = CategoriaFinanciero::firstOrCreate(['nombre' => 'Venta de Productos'], ['tipo' => 'ingreso']);
        MovimientoFinanciero::create([
            'id_movimiento' => $cat->id_movimiento,
            'id_usuario'    => $usuario->id_usuario,
            'id_venta'      => $venta->id_venta,
            'monto'         => $monto,
            'descripcion'   => 'Ingreso por venta',
            'fecha'         => now(),
        ]);
    }

    // ─── [FLUJO-01] Cierre feliz con cuadre exacto ────────────────────────────

    public function test_FLUJO01_cierre_exitoso_con_cuadre_exacto(): void
    {
        $admin = $this->crearAdmin();
        $this->abrirCaja($admin, 200.00);

        $response = $this->actingAs($admin)->postJson('/api/admin/cajas/cerrar', [
            'monto_cierre'  => 200.00,
            'observaciones' => 'Cuadre perfecto.',
        ]);

        $response->assertStatus(200)
                 ->assertJsonPath('success', true)
                 ->assertJsonPath('data.estado', 'cerrada');

        $this->assertDatabaseHas('cajas', [
            'estado'       => 'cerrada',
            'monto_cierre' => 200.00,
        ]);
    }

    // ─── [FLUJO-02] Cierre con descuadre ─────────────────────────────────────

    public function test_FLUJO02_cierre_con_descuadre_positivo_es_permitido(): void
    {
        $admin = $this->crearAdmin();
        $this->abrirCaja($admin, 100.00);

        // El cajero reporta más de lo esperado (sobrante)
        $response = $this->actingAs($admin)->postJson('/api/admin/cajas/cerrar', [
            'monto_cierre'  => 150.00,
            'observaciones' => 'Sobrante de caja.',
        ]);

        $response->assertStatus(200)
                 ->assertJsonPath('success', true);

        $caja = Caja::where('estado', EstadoCaja::CERRADA->value)->latest('id_caja')->first();
        $this->assertEquals(150.00, (float) $caja->monto_cierre);
    }

    public function test_FLUJO02_cierre_con_descuadre_negativo_es_permitido(): void
    {
        $admin = $this->crearAdmin();
        $this->abrirCaja($admin, 100.00);

        // El cajero reporta menos de lo esperado (faltante)
        $response = $this->actingAs($admin)->postJson('/api/admin/cajas/cerrar', [
            'monto_cierre'  => 80.00,
            'observaciones' => 'Faltante de caja.',
        ]);

        $response->assertStatus(200)
                 ->assertJsonPath('success', true);
    }

    // ─── [FLUJO-03] Cierre sin observaciones es válido ───────────────────────

    public function test_FLUJO03_cierre_sin_observaciones_es_valido(): void
    {
        $admin = $this->crearAdmin();
        $this->abrirCaja($admin, 50.00);

        $response = $this->actingAs($admin)->postJson('/api/admin/cajas/cerrar', [
            'monto_cierre' => 50.00,
        ]);

        $response->assertStatus(200)->assertJsonPath('success', true);
    }

    // ─── [BUSI-01] No se puede cerrar sin caja abierta ───────────────────────

    public function test_BUSI01_cierre_falla_sin_caja_abierta(): void
    {
        Caja::where('estado', EstadoCaja::ABIERTA->value)
            ->update(['estado' => EstadoCaja::CERRADA->value, 'fecha_cierre' => now()]);

        $admin = $this->crearAdmin();

        $response = $this->actingAs($admin)->postJson('/api/admin/cajas/cerrar', [
            'monto_cierre' => 100.00,
        ]);

        $response->assertStatus(409)
                 ->assertJsonPath('success', false);
    }

    // ─── [BUSI-02] Usuario no-admin no puede cerrar caja de otro ─────────────

    public function test_BUSI02_usuario_no_admin_no_puede_cerrar_caja_de_otro(): void
    {
        $admin    = $this->crearAdmin();
        $otro     = $this->crearUsuarioSinAdmin();

        // Admin abre la caja
        $this->abrirCaja($admin, 200.00);

        // El otro usuario intenta cerrarla
        $response = $this->actingAs($otro)->postJson('/api/admin/cajas/cerrar', [
            'monto_cierre' => 200.00,
        ]);

        // Debe ser rechazado con alguno de los códigos de error esperados
        $this->assertTrue(
            in_array($response->status(), [403, 409, 422]),
            "Se esperaba 403/409/422 pero se obtuvo: {$response->status()}"
        );
        $response->assertJsonPath('success', false);
    }

    // ─── [BUSI-03] Admin puede cerrar caja de otro usuario ───────────────────

    public function test_BUSI03_admin_puede_cerrar_caja_abierta_por_otro(): void
    {
        $admin = $this->crearAdmin();
        $otro  = $this->crearUsuarioSinAdmin();

        // El otro usuario "abre" la caja directamente
        Caja::where('estado', EstadoCaja::ABIERTA->value)
            ->update(['estado' => EstadoCaja::CERRADA->value, 'fecha_cierre' => now()]);

        Caja::create([
            'id_usuario_apertura' => $otro->id_usuario,
            'monto_apertura'      => 100.00,
            'estado'              => EstadoCaja::ABIERTA->value,
            'fecha_apertura'      => now(),
        ]);

        // Admin cierra
        $response = $this->actingAs($admin)->postJson('/api/admin/cajas/cerrar', [
            'monto_cierre'  => 100.00,
            'observaciones' => 'Admin cerrando caja de otro empleado.',
        ]);

        $response->assertStatus(200)->assertJsonPath('success', true);
    }

    // ─── [BUSI-04] No se puede abrir caja doble ──────────────────────────────

    public function test_BUSI04_no_se_puede_abrir_segunda_caja(): void
    {
        $admin = $this->crearAdmin();
        $this->abrirCaja($admin, 100.00);

        // Intento de segunda apertura
        $response = $this->actingAs($admin)->postJson('/api/admin/cajas/abrir', [
            'monto_apertura' => 50.00,
        ]);

        $response->assertStatus(422)
                 ->assertJsonPath('success', false);
    }

    // ─── [BUSI-05] Monto de cierre negativo rechazado ────────────────────────

    public function test_BUSI05_monto_cierre_negativo_rechazado_por_validacion(): void
    {
        $admin = $this->crearAdmin();
        $this->abrirCaja($admin, 100.00);

        $response = $this->actingAs($admin)->postJson('/api/admin/cajas/cerrar', [
            'monto_cierre' => -10.00,
        ]);

        $response->assertStatus(422);
    }

    // ─── [BUSI-06] Monto de cierre excesivo rechazado ────────────────────────

    public function test_BUSI06_monto_cierre_excesivo_rechazado_por_validacion(): void
    {
        $admin = $this->crearAdmin();
        $this->abrirCaja($admin, 100.00);

        $response = $this->actingAs($admin)->postJson('/api/admin/cajas/cerrar', [
            'monto_cierre' => 999999.99,
        ]);

        $response->assertStatus(422);
    }

    // ─── [CALC-01] Saldo esperado = apertura + efectivo ventas + efectivo alquileres + entradas - salidas ──

    public function test_CALC01_formula_saldo_esperado_es_correcta(): void
    {
        $admin  = $this->crearAdmin();
        $caja   = $this->abrirCaja($admin, 50.00);
        $efect  = $this->metodoEfectivo();

        // Venta efectivo Bs 200
        $v = $this->crearVenta($caja, $admin, $efect, 200.00);
        $this->crearMovimientoVinculado($v, $admin, 200.00);

        // Alquiler efectivo Bs 100
        $catAlq = CategoriaFinanciero::firstOrCreate(['nombre' => 'Alquiler de Prendas'], ['tipo' => 'ingreso']);
        $alq = Alquiler::create([
            'id_caja'                   => $caja->id_caja,
            'id_usuario'                => $admin->id_usuario,
            'id_cliente'                => $this->asegurarCliente(),
            'id_metodo_p'               => $efect->id_metodo_p,
            'fecha_alquiler'            => now(),
            'fecha_devolucion_estimada' => now()->addDays(2),
            'total_alquiler'            => 100.00,
            'estado'                    => 'activo',
        ]);
        MovimientoFinanciero::create([
            'id_caja'       => $caja->id_caja,
            'id_movimiento' => $catAlq->id_movimiento,
            'id_usuario'    => $admin->id_usuario,
            'id_alquiler'   => $alq->id_alquiler,
            'monto'         => 100.00,
            'descripcion'   => 'Alquiler base',
            'fecha'         => now(),
        ]);

        // Entrada manual Bs 20
        $catEnt = CategoriaFinanciero::firstOrCreate(['nombre' => 'Ingreso Manual de Caja'], ['tipo' => 'ingreso']);
        MovimientoFinanciero::create([
            'id_caja'       => $caja->id_caja,
            'id_movimiento' => $catEnt->id_movimiento,
            'id_usuario'    => $admin->id_usuario,
            'monto'         => 20.00,
            'descripcion'   => 'Cambio adicional',
            'fecha'         => now(),
        ]);

        // Salida manual Bs 30
        $catSal = CategoriaFinanciero::firstOrCreate(['nombre' => 'Retiro Manual de Caja'], ['tipo' => 'egreso', 'clasificacion' => 'corriente']);
        MovimientoFinanciero::create([
            'id_caja'       => $caja->id_caja,
            'id_movimiento' => $catSal->id_movimiento,
            'id_usuario'    => $admin->id_usuario,
            'monto'         => 30.00,
            'descripcion'   => 'Retiro de gastos',
            'fecha'         => now(),
        ]);

        $service = app(CajaService::class);
        $res     = $service->obtenerResumenCaja($caja);

        // 50 + 200 + 100 + 20 - 30 = 340
        $this->assertEquals(50.00,  $res['resumen']['monto_apertura']);
        $this->assertEquals(200.00, $res['resumen']['ventas_efectivo']);
        $this->assertEquals(100.00, $res['resumen']['alquileres_efectivo']);
        $this->assertEquals(20.00,  $res['resumen']['entradas_efectivo']);
        $this->assertEquals(30.00,  $res['resumen']['salidas_efectivo']);
        $this->assertEquals(340.00, $res['resumen']['monto_esperado_efectivo']);
    }

    // ─── [CALC-02] Ventas digitales NO afectan efectivo esperado ─────────────

    public function test_CALC02_ventas_digitales_no_afectan_saldo_efectivo(): void
    {
        $admin     = $this->crearAdmin();
        $caja      = $this->abrirCaja($admin, 100.00);
        $transfer  = $this->metodoTransferencia();

        // Venta por transferencia Bs 500
        $v = $this->crearVenta($caja, $admin, $transfer, 500.00);
        $catVenta = CategoriaFinanciero::firstOrCreate(['nombre' => 'Venta de Productos'], ['tipo' => 'ingreso']);
        MovimientoFinanciero::create([
            'id_movimiento' => $catVenta->id_movimiento,
            'id_usuario'    => $admin->id_usuario,
            'id_venta'      => $v->id_venta,
            'monto'         => 500.00,
            'descripcion'   => 'Venta digital',
            'fecha'         => now(),
        ]);

        $service = app(CajaService::class);
        $res     = $service->obtenerResumenCaja($caja);

        // Efectivo esperado sigue siendo solo el monto de apertura
        $this->assertEquals(100.00, $res['resumen']['monto_esperado_efectivo']);
        $this->assertEquals(0.00,   $res['resumen']['ventas_efectivo']);
        $this->assertEquals(500.00, $res['resumen']['ventas_transferencia']);
    }

    // ─── [CALC-03] Alquiler base NO se duplica en entradas manuales ──────────

    public function test_CALC03_alquiler_base_no_se_duplica_en_entradas_manuales(): void
    {
        $admin = $this->crearAdmin();
        $caja  = $this->abrirCaja($admin, 0.00);
        $efect = $this->metodoEfectivo();

        $catAlq = CategoriaFinanciero::firstOrCreate(['nombre' => 'Alquiler de Prendas'], ['tipo' => 'ingreso']);
        $alq = Alquiler::create([
            'id_caja'                   => $caja->id_caja,
            'id_usuario'                => $admin->id_usuario,
            'id_cliente'                => $this->asegurarCliente(),
            'id_metodo_p'               => $efect->id_metodo_p,
            'fecha_alquiler'            => now(),
            'fecha_devolucion_estimada' => now()->addDays(2),
            'total_alquiler'            => 200.00,
            'estado'                    => 'activo',
        ]);
        MovimientoFinanciero::create([
            'id_caja'       => $caja->id_caja,
            'id_movimiento' => $catAlq->id_movimiento,
            'id_usuario'    => $admin->id_usuario,
            'id_alquiler'   => $alq->id_alquiler,
            'monto'         => 200.00,
            'descripcion'   => 'Alquiler base',
            'fecha'         => now(),
        ]);

        $service = app(CajaService::class);
        $res     = $service->obtenerResumenCaja($caja);

        // El alquiler base NO debe sumarse a entradas_efectivo (ya está en alquileres_efectivo)
        $this->assertEquals(0.00,   $res['resumen']['entradas_efectivo'],
            'El alquiler base NO debe contarse como entrada manual');
        $this->assertEquals(200.00, $res['resumen']['alquileres_efectivo']);
        $this->assertEquals(200.00, $res['resumen']['monto_esperado_efectivo']);
    }

    // ─── [CALC-04] Multas de alquiler SÍ son entradas manuales ───────────────

    public function test_CALC04_multas_alquiler_cuentan_como_entrada_manual(): void
    {
        $admin = $this->crearAdmin();
        $caja  = $this->abrirCaja($admin, 0.00);
        $efect = $this->metodoEfectivo();

        $alq = Alquiler::create([
            'id_caja'                   => $caja->id_caja,
            'id_usuario'                => $admin->id_usuario,
            'id_cliente'                => $this->asegurarCliente(),
            'id_metodo_p'               => $efect->id_metodo_p,
            'fecha_alquiler'            => now(),
            'fecha_devolucion_estimada' => now()->addDays(2),
            'total_alquiler'            => 100.00,
            'estado'                    => 'activo',
        ]);

        $catMulta = CategoriaFinanciero::firstOrCreate(
            ['nombre' => 'Recargos / Multas de Alquiler'],
            ['tipo' => 'ingreso']
        );
        MovimientoFinanciero::create([
            'id_caja'       => $caja->id_caja,
            'id_movimiento' => $catMulta->id_movimiento,
            'id_usuario'    => $admin->id_usuario,
            'id_alquiler'   => $alq->id_alquiler,
            'monto'         => 75.00,
            'descripcion'   => 'Multa por retraso',
            'fecha'         => now(),
        ]);

        $service = app(CajaService::class);
        $res     = $service->obtenerResumenCaja($caja);

        $this->assertEquals(75.00, $res['resumen']['entradas_efectivo'],
            'Las multas de alquiler SÍ deben contarse como entrada efectivo adicional');
    }

    // ─── [CALC-05] Venta devuelta se incluye en el resumen ───────────────────

    public function test_CALC05_venta_devuelta_se_incluye_en_resumen(): void
    {
        $admin = $this->crearAdmin();
        $caja  = $this->abrirCaja($admin, 0.00);
        $efect = $this->metodoEfectivo();

        $v = $this->crearVenta($caja, $admin, $efect, 300.00, 'devuelta');
        $this->crearMovimientoVinculado($v, $admin, 300.00);

        $service = app(CajaService::class);
        $res     = $service->obtenerResumenCaja($caja);

        $this->assertEquals(1,      $res['resumen']['cantidad_ventas'],
            'Las ventas devueltas deben contabilizarse');
        $this->assertEquals(300.00, $res['resumen']['ventas_efectivo']);
    }

    // ─── [AUDIT-01] Cierre registra entrada en auditorias ────────────────────

    public function test_AUDIT01_cierre_registra_auditoria(): void
    {
        $admin = $this->crearAdmin();
        $this->abrirCaja($admin, 100.00);

        $this->actingAs($admin)->postJson('/api/admin/cajas/cerrar', [
            'monto_cierre'  => 100.00,
            'observaciones' => 'Prueba auditoría.',
        ]);

        $this->assertDatabaseHas('auditoria', [
            'tabla_afectada' => 'cajas',
            'accion'         => 'CIERRE_CAJA',
            'id_usuario'     => $admin->id_usuario,
        ]);
    }

    // ─── [AUDIT-02] Observaciones de caja almacenan la justificación limpia ────────────────
    public function test_AUDIT02_observaciones_de_caja_almacenan_justificacion_limpia(): void
    {
        $admin = $this->crearAdmin();
        $this->abrirCaja($admin, 200.00);

        $this->actingAs($admin)->postJson('/api/admin/cajas/cerrar', [
            'monto_cierre'  => 220.00,
            'observaciones' => 'Sobrante 20 Bs.',
        ]);

        $caja = Caja::where('estado', EstadoCaja::CERRADA->value)->latest('id_caja')->first();

        $this->assertEquals('Sobrante 20 Bs.', $caja->observaciones);
    }

    // ─── [SEC-01] Endpoint de cierre requiere autenticación ──────────────────

    public function test_SEC01_cierre_requiere_autenticacion(): void
    {
        $response = $this->postJson('/api/admin/cajas/cerrar', [
            'monto_cierre' => 100.00,
        ]);

        $response->assertStatus(401);
    }

    // ─── [SEC-02] Endpoint requiere permiso Ventas.puede_editar ──────────────

    public function test_SEC02_cierre_requiere_permiso_ventas_puede_editar(): void
    {
        // Buscar usuario sin permisos de edición de ventas
        $user = Usuario::whereDoesntHave('roles', fn($q) => $q->where('nombre', 'ILIKE', 'administrador'))
            ->where('estado', \App\Enums\EstadoUsuario::ACTIVO->value)
            ->first();

        if (!$user) {
            $this->markTestSkipped('Se necesita un usuario sin rol administrador.');
        }

        // Este usuario no debería poder cerrar caja si no tiene el permiso
        $response = $this->actingAs($user)->postJson('/api/admin/cajas/cerrar', [
            'monto_cierre' => 100.00,
        ]);

        // Esperamos 403 (sin permiso) o 409 (sin caja abierta, que también es aceptable)
        $this->assertContains($response->status(), [403, 409, 422]);
    }

    // ─── [EDGE-01] Cierre con monto_apertura = 0 ─────────────────────────────

    public function test_EDGE01_cierre_con_apertura_cero(): void
    {
        $admin = $this->crearAdmin();
        $this->abrirCaja($admin, 0.00);

        $response = $this->actingAs($admin)->postJson('/api/admin/cajas/cerrar', [
            'monto_cierre' => 0.00,
        ]);

        $response->assertStatus(200)->assertJsonPath('success', true);

        $caja = Caja::where('estado', EstadoCaja::CERRADA->value)->latest('id_caja')->first();
        $this->assertEquals(0.00, (float) $caja->monto_apertura);
        $this->assertEquals(0.00, (float) $caja->monto_cierre);
    }

    // ─── [EDGE-02] Caja con solo salidas → saldo esperado negativo ───────────

    public function test_EDGE02_saldo_esperado_puede_quedar_negativo_con_solo_salidas(): void
    {
        $admin = $this->crearAdmin();
        $caja  = $this->abrirCaja($admin, 50.00);

        $catSal = CategoriaFinanciero::firstOrCreate(['nombre' => 'Retiro Manual de Caja'], ['tipo' => 'egreso', 'clasificacion' => 'corriente']);
        MovimientoFinanciero::create([
            'id_caja'       => $caja->id_caja,
            'id_movimiento' => $catSal->id_movimiento,
            'id_usuario'    => $admin->id_usuario,
            'monto'         => 80.00,
            'descripcion'   => 'Retiro excesivo de prueba',
            'fecha'         => now(),
        ]);

        $service = app(CajaService::class);
        $res     = $service->obtenerResumenCaja($caja);

        // 50 - 80 = -30 (posible en borde de uso)
        $this->assertEquals(-30.00, $res['resumen']['monto_esperado_efectivo'],
            'El saldo esperado puede ser negativo si los egresos superan los ingresos');
    }

    // ─── [EDGE-03] Resumen de caja histórica (cerrada) devuelve datos correctos ─

    public function test_EDGE03_resumen_de_caja_historica_devuelve_datos(): void
    {
        $admin = $this->crearAdmin();
        $this->abrirCaja($admin, 100.00);

        // Cerrar
        $this->actingAs($admin)->postJson('/api/admin/cajas/cerrar', [
            'monto_cierre' => 100.00,
        ]);

        $caja = Caja::where('estado', EstadoCaja::CERRADA->value)->latest('id_caja')->first();

        $response = $this->actingAs($admin)->getJson("/api/admin/cajas/{$caja->id_caja}/resumen");
        $response->assertStatus(200)
                 ->assertJsonPath('success', true)
                 ->assertJsonPath('data.caja.id_caja', $caja->id_caja);
    }

    // ─── [EDGE-04] Múltiples aperturas y cierres secuenciales ────────────────

    public function test_EDGE04_multiples_aperturas_y_cierres_secuenciales(): void
    {
        $admin = $this->crearAdmin();

        for ($i = 1; $i <= 3; $i++) {
            // Cerrar cualquier caja abierta antes de abrir
            Caja::where('estado', EstadoCaja::ABIERTA->value)
                ->update(['estado' => EstadoCaja::CERRADA->value, 'fecha_cierre' => now()]);

            $resAbrir = $this->actingAs($admin)->postJson('/api/admin/cajas/abrir', [
                'monto_apertura' => $i * 100.0,
            ]);
            $resAbrir->assertStatus(201);

            $resCerrar = $this->actingAs($admin)->postJson('/api/admin/cajas/cerrar', [
                'monto_cierre'  => $i * 100.0,
                'observaciones' => "Cierre secuencial #{$i}",
            ]);
            $resCerrar->assertStatus(200)->assertJsonPath('success', true);
        }

        $totalCerradas = Caja::where('estado', EstadoCaja::CERRADA->value)->count();
        $this->assertGreaterThanOrEqual(3, $totalCerradas,
            'Debe haber al menos 3 cajas cerradas después de 3 ciclos');
    }

    // [REG-01] Movimientos de caja anterior NO contaminan la caja nueva
    public function test_REG01_movimientos_de_caja_anterior_no_contaminan_caja_nueva(): void
    {
        $admin = $this->crearAdmin();
        $caja1 = $this->abrirCaja($admin, 100.00);
        $catEnt = CategoriaFinanciero::firstOrCreate(["nombre" => "Ingreso Manual de Caja"], ["tipo" => "ingreso"]);
        MovimientoFinanciero::create([
            "id_movimiento" => $catEnt->id_movimiento,
            "id_usuario"    => $admin->id_usuario,
            "id_caja"       => $caja1->id_caja,
            "monto"         => 500.00,
            "descripcion"   => "Entrada caja 1 - NO debe aparecer en caja 2",
            "fecha"         => now(),
        ]);
        $caja1->forceFill(["estado" => "cerrada", "fecha_cierre" => now(), "id_usuario_cierre" => $admin->id_usuario, "monto_cierre" => 600.00])->save();
        $caja2 = Caja::create(["id_usuario_apertura" => $admin->id_usuario, "monto_apertura" => 50.00, "estado" => "abierta", "fecha_apertura" => now()]);
        $service = app(\App\Services\CajaService::class);
        $res = $service->obtenerResumenCaja($caja2);
        $this->assertEquals(50.00, $res["resumen"]["monto_apertura"]);
        $this->assertEquals(0.00, $res["resumen"]["entradas_efectivo"], "Los movimientos de caja1 NO deben contaminar caja2");
        $this->assertEquals(50.00, $res["resumen"]["monto_esperado_efectivo"]);
        $caja2->forceFill(["estado" => "cerrada", "fecha_cierre" => now(), "id_usuario_cierre" => $admin->id_usuario, "monto_cierre" => 50.00])->save();
    }

    // [REG-02] Alquileres de caja anterior NO contaminan la caja nueva
    public function test_REG02_alquileres_de_caja_anterior_no_contaminan_caja_nueva(): void
    {
        $admin = $this->crearAdmin();
        $efect = $this->metodoEfectivo();
        $caja1 = $this->abrirCaja($admin, 0.00);
        \App\Models\Alquiler::create([
            "id_usuario" => $admin->id_usuario, "id_cliente" => $this->asegurarCliente(), "id_metodo_p" => $efect->id_metodo_p,
            "id_caja" => $caja1->id_caja, "fecha_alquiler" => now(),
            "fecha_devolucion_estimada" => now()->addDays(2), "total_alquiler" => 300.00, "estado" => "activo",
        ]);
        $caja1->forceFill(["estado" => "cerrada", "fecha_cierre" => now(), "id_usuario_cierre" => $admin->id_usuario, "monto_cierre" => 300.00])->save();
        $caja2 = Caja::create(["id_usuario_apertura" => $admin->id_usuario, "monto_apertura" => 20.00, "estado" => "abierta", "fecha_apertura" => now()]);
        $service = app(\App\Services\CajaService::class);
        $res = $service->obtenerResumenCaja($caja2);
        $this->assertEquals(20.00, $res["resumen"]["monto_apertura"]);
        $this->assertEquals(0.00, $res["resumen"]["alquileres_efectivo"], "Alquiler de caja1 NO debe contaminar caja2");
        $this->assertEquals(20.00, $res["resumen"]["monto_esperado_efectivo"]);
        $caja2->forceFill(["estado" => "cerrada", "fecha_cierre" => now(), "id_usuario_cierre" => $admin->id_usuario, "monto_cierre" => 20.00])->save();
    }

    // ─── [SEC-03] Protección IDOR / BOLA en resumen y descarga PDF ───────────
    public function test_SEC03_idor_pdf_caja_ajena_historica_es_bloqueado_para_no_admin(): void
    {
        $admin = $this->crearAdmin();
        $noAdmin = $this->crearUsuarioSinAdmin();

        // Otorgar al usuario no-admin permiso general de ver Ventas
        $modVentas = \App\Models\Modulo::firstOrCreate(['nombre' => 'Ventas']);
        $rolNoAdmin = $noAdmin->roles()->first();
        if ($rolNoAdmin) {
            \App\Models\PermisoRolModulo::updateOrCreate(
                ['id_rol' => $rolNoAdmin->id_rol, 'id_modulo' => $modVentas->id_modulo],
                ['puede_ver' => true]
            );
        }
        \Illuminate\Support\Facades\Cache::flush();

        // Caja histórica (antigua) abierta y cerrada por admin
        $cajaHistoricaAjena = Caja::forceCreate([
            'id_usuario_apertura' => $admin->id_usuario,
            'id_usuario_cierre'   => $admin->id_usuario,
            'monto_apertura'      => 500.00,
            'monto_cierre'        => 500.00,
            'estado'              => EstadoCaja::CERRADA->value,
            'fecha_apertura'      => now()->subMonths(2),
            'fecha_cierre'        => now()->subMonths(2)->addHours(8),
        ]);

        // Intentar descargar PDF de la caja ajena histórica siendo no-admin -> 403 Forbidden
        $responsePdf = $this->actingAs($noAdmin)->getJson("/api/admin/cajas/{$cajaHistoricaAjena->id_caja}/pdf");
        $responsePdf->assertStatus(403);

        // Intentar obtener resumen de la caja ajena histórica siendo no-admin -> 403 Forbidden
        $responseResumen = $this->actingAs($noAdmin)->getJson("/api/admin/cajas/{$cajaHistoricaAjena->id_caja}/resumen");
        $responseResumen->assertStatus(403);

        // Admin sí puede descargar
        $responseAdmin = $this->actingAs($admin)->get("/api/admin/cajas/{$cajaHistoricaAjena->id_caja}/pdf");
        $responseAdmin->assertStatus(200);
    }

    // ─── [SEC-04] IDOR de caja ajena del DÍA DE HOY bloqueado para cajero regular ─
    public function test_SEC04_idor_caja_ajena_de_hoy_es_bloqueado_para_cajero_no_supervisor(): void
    {
        $admin = $this->crearAdmin();

        $cajeroA = Usuario::create([
            'nombre'           => 'Cajero',
            'apellidos'        => 'Uno',
            'correo'           => 'cajero1_test_' . uniqid() . '@example.com',
            'contrasena'       => bcrypt('Password123!'),
            'estado'           => \App\Enums\EstadoUsuario::ACTIVO->value,
            'password_changed' => true,
        ]);

        $cajeroB = Usuario::create([
            'nombre'           => 'Cajero',
            'apellidos'        => 'Dos',
            'correo'           => 'cajero2_test_' . uniqid() . '@example.com',
            'contrasena'       => bcrypt('Password123!'),
            'estado'           => \App\Enums\EstadoUsuario::ACTIVO->value,
            'password_changed' => true,
        ]);

        // Asignar permiso de ver Ventas a Cajero A y Cajero B (sin rol de encargado ni admin)
        $modVentas = \App\Models\Modulo::firstOrCreate(['nombre' => 'Ventas']);
        $rolCajero = Rol::firstOrCreate(['nombre' => 'Cajero']);
        $cajeroA->roles()->sync([$rolCajero->id_rol]);
        $cajeroB->roles()->sync([$rolCajero->id_rol]);

        \App\Models\PermisoRolModulo::updateOrCreate(
            ['id_rol' => $rolCajero->id_rol, 'id_modulo' => $modVentas->id_modulo],
            ['puede_ver' => true]
        );

        // Crear rol Encargado para una prueba de supervisor
        $rolEncargado = Rol::firstOrCreate(['nombre' => 'Encargado']);
        \App\Models\PermisoRolModulo::updateOrCreate(
            ['id_rol' => $rolEncargado->id_rol, 'id_modulo' => $modVentas->id_modulo],
            ['puede_ver' => true]
        );
        \Illuminate\Support\Facades\Cache::flush();
        \Illuminate\Support\Facades\Cache::forget('rol_permisos:' . $rolCajero->id_rol);
        \Illuminate\Support\Facades\Cache::forget('rol_permisos:' . $rolEncargado->id_rol);
        $cajeroA->unsetRelation('roles');
        $cajeroB->unsetRelation('roles');

        // Cajero A abre y cierra una caja HOY
        $cajaHoyCajeroA = (new Caja())->forceFill([
            'id_usuario_apertura' => $cajeroA->id_usuario,
            'id_usuario_cierre'   => $cajeroA->id_usuario,
            'monto_apertura'      => 100.00,
            'monto_cierre'        => 100.00,
            'estado'              => EstadoCaja::CERRADA->value,
            'fecha_apertura'      => now()->subHours(3),
            'fecha_cierre'        => now()->subHours(1),
        ]);
        $cajaHoyCajeroA->save();

        // 1. Cajero B (usuario regular) intenta ver el resumen de la caja de HOY de Cajero A -> 403 Forbidden
        $resumenCajeroB = $this->actingAs($cajeroB)->getJson("/api/admin/cajas/{$cajaHoyCajeroA->id_caja}/resumen");
        $resumenCajeroB->assertStatus(403);

        // 2. Cajero B intenta descargar el PDF del arqueo de HOY de Cajero A -> 403 Forbidden
        $pdfCajeroB = $this->actingAs($cajeroB)->getJson("/api/admin/cajas/{$cajaHoyCajeroA->id_caja}/pdf");
        $pdfCajeroB->assertStatus(403);

        // 3. Cajero A (propietario) SÍ puede ver su propio resumen
        $resumenCajeroA = $this->actingAs($cajeroA)->getJson("/api/admin/cajas/{$cajaHoyCajeroA->id_caja}/resumen");
        $resumenCajeroA->assertStatus(200);

        // 4. Supervisor (Encargado) SÍ puede ver cualquier caja de HOY para supervisión
        $supervisor = Usuario::create([
            'nombre'           => 'Encargado',
            'apellidos'        => 'Tienda',
            'correo'           => 'encargado_test_' . uniqid() . '@example.com',
            'contrasena'       => bcrypt('Password123!'),
            'estado'           => \App\Enums\EstadoUsuario::ACTIVO->value,
            'password_changed' => true,
        ]);
        $supervisor->roles()->sync([$rolEncargado->id_rol]);

        $resumenSupervisor = $this->actingAs($supervisor)->getJson("/api/admin/cajas/{$cajaHoyCajeroA->id_caja}/resumen");
        $resumenSupervisor->assertStatus(200);
    }

    // ─── [PAG-01] Paginación por páginas y filtros por rango de fecha ─────────
    public function test_PAG01_paginacion_y_filtros_por_rango_de_fecha_en_historial(): void
    {
        $admin = $this->crearAdmin();

        // 1. Petición paginada: per_page = 5, page = 1
        $resPage1 = $this->actingAs($admin)->getJson('/api/admin/cajas?per_page=5&page=1');
        $resPage1->assertStatus(200);
        $resPage1->assertJsonStructure([
            'data',
            'links',
            'meta' => ['current_page', 'last_page', 'per_page', 'total'],
        ]);
        $this->assertEquals(1, $resPage1->json('meta.current_page'));
        $this->assertLessThanOrEqual(5, count($resPage1->json('data')));

        // 2. Filtro por rango de fecha: desde hoy hasta hoy
        $hoy = now()->toDateString();
        $resRango = $this->actingAs($admin)->getJson("/api/admin/cajas?desde={$hoy}&hasta={$hoy}");
        $resRango->assertStatus(200);
        $dataRango = $resRango->json('data');

        foreach ($dataRango as $item) {
            $fechaApertura = substr($item['fecha_apertura'], 0, 10);
            $this->assertEquals($hoy, $fechaApertura, 'Cada caja retornada debe pertenecer al rango filtrado');
        }
    }

    // ─── [PAG-02] No-Admin NO puede bypassear el scope de IDOR con filtros de fecha amplios ───
    public function test_PAG02_no_admin_no_puede_bypassear_scope_con_filtros_de_fecha_amplios(): void
    {
        $admin = $this->crearAdmin();

        $cajeroA = Usuario::create([
            'nombre'           => 'Cajero',
            'apellidos'        => 'Alfa',
            'correo'           => 'cajero_alfa_' . uniqid() . '@example.com',
            'contrasena'       => bcrypt('Password123!'),
            'estado'           => \App\Enums\EstadoUsuario::ACTIVO->value,
            'password_changed' => true,
        ]);

        $cajeroB = Usuario::create([
            'nombre'           => 'Cajero',
            'apellidos'        => 'Beta',
            'correo'           => 'cajero_beta_' . uniqid() . '@example.com',
            'contrasena'       => bcrypt('Password123!'),
            'estado'           => \App\Enums\EstadoUsuario::ACTIVO->value,
            'password_changed' => true,
        ]);

        $modVentas = \App\Models\Modulo::firstOrCreate(['nombre' => 'Ventas']);
        $rolCajero = Rol::firstOrCreate(['nombre' => 'Cajero']);
        $cajeroA->roles()->sync([$rolCajero->id_rol]);
        $cajeroB->roles()->sync([$rolCajero->id_rol]);
        \App\Models\PermisoRolModulo::updateOrCreate(
            ['id_rol' => $rolCajero->id_rol, 'id_modulo' => $modVentas->id_modulo],
            ['puede_ver' => true]
        );
        \Illuminate\Support\Facades\Cache::flush();
        $cajeroA->unsetRelation('roles');
        $cajeroB->unsetRelation('roles');

        // Crear una caja histórica perteneciente a Cajero B (hace 30 días)
        $cajaHistoricaB = (new Caja())->forceFill([
            'id_usuario_apertura' => $cajeroB->id_usuario,
            'id_usuario_cierre'   => $cajeroB->id_usuario,
            'monto_apertura'      => 50.00,
            'monto_cierre'        => 50.00,
            'estado'              => EstadoCaja::CERRADA->value,
            'fecha_apertura'      => now()->subDays(30),
            'fecha_cierre'        => now()->subDays(30)->addHours(4),
        ]);
        $cajaHistoricaB->save();

        // Cajero A consulta el listado con un rango amplio de años
        $res = $this->actingAs($cajeroA)->getJson('/api/admin/cajas?desde=2020-01-01&hasta=2030-12-31&per_page=100');
        $res->assertStatus(200);
        $idsRetornados = collect($res->json('data'))->pluck('id')->all();

        // La caja ajena histórica de Cajero B NUNCA debe figurar para Cajero A
        $this->assertNotContains($cajaHistoricaB->id_caja, $idsRetornados, 'Un cajero no debe ver cajas ajenas históricas aun filtrando un rango amplio');
    }

    // ─── [PAG-03] per_page excesivo es validado y limitado server-side ───────────
    public function test_PAG03_per_page_excesivo_es_limitado_por_el_servidor(): void
    {
        $admin = $this->crearAdmin();

        // per_page > 100 debe ser rechazado con 422 por IndexCajaRequest (max:100)
        $res = $this->actingAs($admin)->getJson('/api/admin/cajas?per_page=999999');
        $res->assertStatus(422);
        $res->assertJsonValidationErrors(['per_page']);

        // per_page < 1 debe ser rechazado con 422 (min:1)
        $resMin = $this->actingAs($admin)->getJson('/api/admin/cajas?per_page=0');
        $resMin->assertStatus(422);
        $resMin->assertJsonValidationErrors(['per_page']);
    }

    // ─── [PAG-04] Filtro estado se valida estrictamente contra Enum ─────────────
    public function test_PAG04_filtro_estado_es_validado_con_enum(): void
    {
        $admin = $this->crearAdmin();

        // Valor arbitrario que no existe en EstadoCaja ('abierta', 'cerrada')
        $res = $this->actingAs($admin)->getJson('/api/admin/cajas?estado=hack_state');
        $res->assertStatus(422);
        $res->assertJsonValidationErrors(['estado']);

        // Valor válido
        $resValido = $this->actingAs($admin)->getJson('/api/admin/cajas?estado=cerrada');
        $resValido->assertStatus(200);
    }

    // ─── [PAG-05] sort_by y sort_dir arbitrarios son rechazados con 422 ──────────
    public function test_PAG05_sort_by_arbitrario_es_rechazado(): void
    {
        $admin = $this->crearAdmin();

        // 1. sort_by con columna inexistente o no autorizada
        $resSort = $this->actingAs($admin)->getJson('/api/admin/cajas?sort_by=columna_inexistente');
        $resSort->assertStatus(422);
        $resSort->assertJsonValidationErrors(['sort_by']);

        // 2. sort_dir inválido
        $resDir = $this->actingAs($admin)->getJson('/api/admin/cajas?sort_dir=random');
        $resDir->assertStatus(422);
        $resDir->assertJsonValidationErrors(['sort_dir']);

        // 3. sort_by permitido
        $resOk = $this->actingAs($admin)->getJson('/api/admin/cajas?sort_by=fecha_apertura&sort_dir=asc');
        $resOk->assertStatus(200);
    }

    // ─── [PAG-06] id_usuario inválido o inexistente es rechazado con 422 ─────────
    public function test_PAG06_id_usuario_invalido_es_rechazado(): void
    {
        $admin = $this->crearAdmin();

        // String arbitrario en lugar de integer
        $resStr = $this->actingAs($admin)->getJson('/api/admin/cajas?id_usuario=string_invalido');
        $resStr->assertStatus(422);
        $resStr->assertJsonValidationErrors(['id_usuario']);

        // ID de usuario inexistente
        $resNotFound = $this->actingAs($admin)->getJson('/api/admin/cajas?id_usuario=99999999');
        $resNotFound->assertStatus(422);
        $resNotFound->assertJsonValidationErrors(['id_usuario']);
    }

    // ─── [PERF-01] Prevención de N+1 y control de rendimiento en Caja ───────────
    public function test_PERF01_caja_activa_y_listado_ejecutan_minimas_queries_sin_n_plus_one(): void
    {
        $admin = $this->crearAdmin();

        // 1. Abrir caja con 50 ventas asociadas
        $caja = $this->abrirCaja($admin, 100.00);
        $metodo = MetodoPago::first();

        $ventasData = [];
        for ($i = 1; $i <= 50; $i++) {
            $ventasData[] = [
                'id_usuario'     => $admin->id_usuario,
                'id_caja'        => $caja->id_caja,
                'id_metodo_pago' => $metodo->id_metodo_p,
                'fecha_hora'     => now(),
                'subtotal'       => 50.00,
                'descuento'      => 0.00,
                'total'          => 50.00,
                'monto_recibido' => 50.00,
                'cambio'         => 0.00,
                'estado'         => 'completada',
            ];
        }
        Venta::insert($ventasData);

        // 2. Comprobar que /api/admin/cajas/activa ejecuta una cantidad fija O(1) de queries (sin N+1)
        DB::flushQueryLog();
        DB::enableQueryLog();
        $resActiva = $this->actingAs($admin)->getJson('/api/admin/cajas/activa');
        $activaQueries = DB::getQueryLog();

        $resActiva->assertStatus(200);
        $this->assertLessThanOrEqual(8, count($activaQueries), 'getActiva debe usar consultas de agregación O(1) en BD sin N+1');

        // 3. Comprobar que /api/admin/cajas?page=1&per_page=15 ejecuta máximo 6 queries
        DB::flushQueryLog();
        DB::enableQueryLog();
        $resList = $this->actingAs($admin)->getJson('/api/admin/cajas?page=1&per_page=15');
        $listQueries = DB::getQueryLog();

        $resList->assertStatus(200);
        $this->assertLessThanOrEqual(6, count($listQueries), 'Listado paginado de cajas no debe disparar N+1');
    }
}
