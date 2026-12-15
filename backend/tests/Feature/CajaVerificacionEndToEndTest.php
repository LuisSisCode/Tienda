<?php

namespace Tests\Feature;

use App\Models\Caja;
use App\Models\Usuario;
use App\Models\Venta;
use App\Models\MetodoPago;
use App\Enums\EstadoCaja;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class CajaVerificacionEndToEndTest extends TestCase
{
    use DatabaseTransactions;
    private function asegurarCliente(): int
    {
        $cliente = \App\Models\Cliente::firstOrCreate(
            ['cedula_i' => '1234567-TEST-E2E'],
            ['nombre' => 'Cliente Test E2E', 'telefono' => '70000000', 'direccion' => 'Central']
        );
        return (int) $cliente->id_cliente;
    }

    private function obtenerAdmin(): Usuario
    {
        $user = Usuario::whereHas('roles', fn($q) => $q->where('nombre', 'ILIKE', 'administrador'))->first() ?? Usuario::find(1);
        if ($user) {
            $user->estado = \App\Enums\EstadoUsuario::ACTIVO;
            $user->save();

            // Asegurar que el rol tenga permisos de Configuracion y Ventas
            $adminRol = \App\Models\Rol::where('nombre', 'ILIKE', 'administrador')->first() ?? \App\Models\Rol::first();
            if ($adminRol) {
                if (!$user->roles()->where('usuario_rol.id_rol', $adminRol->id_rol)->exists()) {
                    $user->roles()->attach($adminRol->id_rol);
                }

                $modConfig = \App\Models\Modulo::where('nombre', 'Configuracion')->first() ?? \App\Models\Modulo::firstOrCreate(['nombre' => 'Configuracion']);
                \App\Models\PermisoRolModulo::firstOrCreate(
                    ['id_rol' => $adminRol->id_rol, 'id_modulo' => $modConfig->id_modulo],
                    ['puede_ver' => true, 'puede_crear' => true, 'puede_editar' => true, 'puede_eliminar' => true]
                );
            }
            \Illuminate\Support\Facades\Cache::flush();
            $user->unsetRelation('roles');
        }
        return $user;
    }

    /**
     * 1. Verificar respuesta de Caja Activa cuando no hay caja abierta y cuando sí la hay.
     */
    public function test_caja_activa_endpoint_behavior(): void
    {
        // Limpiar cajas abiertas para la prueba
        Caja::where('estado', EstadoCaja::ABIERTA->value)->update(['estado' => EstadoCaja::CERRADA->value, 'fecha_cierre' => now()]);

        $admin = $this->obtenerAdmin();

        // Petición cuando NO hay caja abierta
        $response = $this->actingAs($admin)->getJson('/api/admin/cajas/activa');
        $response->assertStatus(200)
                 ->assertJsonPath('success', true)
                 ->assertJsonPath('data.activa', false)
                 ->assertJsonPath('data.caja', null);

        // Abrir caja
        $resAbrir = $this->actingAs($admin)->postJson('/api/admin/cajas/abrir', [
            'monto_apertura' => 150.00,
            'observaciones'  => 'Caja de prueba automatizada'
        ]);
        $resAbrir->assertStatus(201);

        // Petición cuando SÍ hay caja abierta
        $response2 = $this->actingAs($admin)->getJson('/api/admin/cajas/activa');
        $response2->assertStatus(200)
                  ->assertJsonPath('success', true)
                  ->assertJsonPath('data.activa', true)
                  ->assertJsonPath('data.caja.monto_apertura', 150);
    }



    /**
     * 3. Verificar filtros de historial por rango de fecha y cajero.
     */
    public function test_historial_cajas_con_filtros_de_fecha_y_usuario(): void
    {
        $admin = $this->obtenerAdmin();

        // Filtro por fecha válida
        $resFechas = $this->actingAs($admin)->getJson('/api/admin/cajas?desde=2026-01-01&hasta=2026-12-31');
        $resFechas->assertStatus(200)
                  ->assertJsonStructure(['data', 'links', 'meta']);

        // Filtro por fecha sin resultados (debe retornar 200 OK con data vacía)
        $resVacio = $this->actingAs($admin)->getJson('/api/admin/cajas?desde=2099-01-01&hasta=2099-12-31');
        $resVacio->assertStatus(200)
                 ->assertJsonCount(0, 'data');

        // Filtro por usuario
        $resUsuario = $this->actingAs($admin)->getJson("/api/admin/cajas?id_usuario={$admin->id_usuario}");
        $resUsuario->assertStatus(200);
    }

    /**
     * 4. Verificar que las ventas sin caja abierta son estrictamente rechazadas por el backend.
     */
    public function test_backend_rechaza_ventas_sin_caja_abierta(): void
    {
        // Cerrar todas las cajas
        Caja::where('estado', EstadoCaja::ABIERTA->value)->update(['estado' => EstadoCaja::CERRADA->value, 'fecha_cierre' => now()]);

        $admin = $this->obtenerAdmin();
        $metodo = MetodoPago::first();

        // Intentar registrar venta directamente en la capa de servicio
        $this->expectException(\App\Exceptions\VentaException::class);
        $this->expectExceptionMessage('No se puede registrar una venta: no hay ninguna caja abierta en el sistema actualmente.');

        $ventaService = app(\App\Services\VentaService::class);
        $ventaService->registrarVenta([
            'id_metodo_pago' => $metodo?->id_metodo_p ?? 1,
            'descuento'      => 0,
            'detalles'       => []
        ], $admin->id_usuario);
    }

    /**
     * 5. [SEC-02] Verificar que el backend rechaza ingresos manuales (entradas) sin caja abierta.
     */
    public function test_ingresos_manuales_rechazados_sin_caja_abierta(): void
    {
        // Cerrar todas las cajas
        Caja::where('estado', EstadoCaja::ABIERTA->value)->update(['estado' => EstadoCaja::CERRADA->value, 'fecha_cierre' => now()]);

        $admin = $this->obtenerAdmin();

        $response = $this->actingAs($admin)->postJson('/api/admin/cajas/movimientos', [
            'tipo'     => 'entrada',
            'monto'    => 100.00,
            'concepto' => 'Ingreso de prueba sin caja'
        ]);

        $response->assertStatus(422)
                 ->assertJsonPath('success', false)
                 ->assertJsonPath('message', 'No se puede registrar el movimiento financiero: no hay ninguna caja abierta en el sistema actualmente.');
    }

    /**
     * 6. [SEC-05] Verificar que los movimientos manuales generan entrada en la tabla auditorias.
     */
    public function test_auditoria_registrada_en_movimientos_manuales(): void
    {
        // Asegurar caja abierta
        Caja::where('estado', EstadoCaja::ABIERTA->value)->update(['estado' => EstadoCaja::CERRADA->value, 'fecha_cierre' => now()]);

        $admin = $this->obtenerAdmin();
        $caja = Caja::create([
            'id_usuario_apertura' => $admin->id_usuario,
            'monto_apertura'      => 200,
            'estado'              => EstadoCaja::ABIERTA->value,
            'fecha_apertura'      => now(),
        ]);

        $resEntrada = $this->actingAs($admin)->postJson('/api/admin/cajas/movimientos', [
            'tipo'     => 'entrada',
            'monto'    => 50.00,
            'concepto' => 'Ingreso adicional manual'
        ]);
        $resEntrada->assertStatus(201);

        // Verificar que exista registro de auditoría para el movimiento
        $this->assertDatabaseHas('auditoria', [
            'tabla_afectada' => 'movimiento_financiero',
            'accion'         => 'REGISTRAR_MOVIMIENTO',
            'id_usuario'     => $admin->id_usuario,
        ]);
    }

    /**
     * 7. Verificar que obtenerResumenCaja() calcula exactamente el saldo esperado (Bs 614.00) sin duplicar ventas/alquileres.
     */
    public function test_resumen_caja_calcula_saldo_esperado_exacto_sin_duplicar_ventas(): void
    {
        Caja::where('estado', EstadoCaja::ABIERTA->value)->update(['estado' => EstadoCaja::CERRADA->value, 'fecha_cierre' => now()]);
        $admin = $this->obtenerAdmin();

        // 1. Apertura: Bs 25.00
        $caja = Caja::create([
            'id_usuario_apertura' => $admin->id_usuario,
            'monto_apertura'      => 25.00,
            'estado'              => EstadoCaja::ABIERTA->value,
            'fecha_apertura'      => now(),
        ]);

        $metodoEfectivo = MetodoPago::firstOrCreate(
            ['nombre' => 'Efectivo'],
            ['descripcion' => 'Pago en efectivo']
        );

        // 2. Venta efectivo: Bs 399.00
        $venta = Venta::create([
            'id_usuario'     => $admin->id_usuario,
            'id_caja'        => $caja->id_caja,
            'id_metodo_pago' => $metodoEfectivo->id_metodo_p,
            'fecha_hora'     => now(),
            'subtotal'       => 399.00,
            'descuento'      => 0,
            'total'          => 399.00,
            'estado'         => 'completada',
        ]);
        $catVenta = \App\Models\CategoriaFinanciero::firstOrCreate(['nombre' => 'Venta de Productos'], ['tipo' => 'ingreso']);
        \App\Models\MovimientoFinanciero::create([
            'id_movimiento' => $catVenta->id_movimiento,
            'id_usuario'    => $admin->id_usuario,
            'id_venta'      => $venta->id_venta,
            'monto'         => 399.00,
            'descripcion'   => 'Ingreso por venta',
            'fecha'         => now(),
        ]);

        // 3. Alquiler efectivo: Bs 150.00
        $alquiler = \App\Models\Alquiler::create([
            'id_caja'                    => $caja->id_caja,
            'id_usuario'                 => $admin->id_usuario,
            'id_cliente'                 => $this->asegurarCliente(),
            'id_metodo_p'                => $metodoEfectivo->id_metodo_p,
            'fecha_alquiler'             => now(),
            'fecha_devolucion_estimada'  => now()->addDays(2),
            'total_alquiler'             => 150.00,
            'estado'                     => 'activo',
        ]);
        $catAlquiler = \App\Models\CategoriaFinanciero::firstOrCreate(['nombre' => 'Alquiler de Prendas'], ['tipo' => 'ingreso']);
        \App\Models\MovimientoFinanciero::create([
            'id_caja'       => $caja->id_caja,
            'id_movimiento' => $catAlquiler->id_movimiento,
            'id_usuario'    => $admin->id_usuario,
            'id_alquiler'   => $alquiler->id_alquiler,
            'monto'         => 150.00,
            'descripcion'   => 'Ingreso por alquiler',
            'fecha'         => now(),
        ]);

        // 4. Multa de alquiler: Bs 50.00
        $catMulta = \App\Models\CategoriaFinanciero::firstOrCreate(['nombre' => 'Recargos / Multas de Alquiler'], ['tipo' => 'ingreso']);
        \App\Models\MovimientoFinanciero::create([
            'id_caja'       => $caja->id_caja,
            'id_movimiento' => $catMulta->id_movimiento,
            'id_usuario'    => $admin->id_usuario,
            'id_alquiler'   => $alquiler->id_alquiler,
            'monto'         => 50.00,
            'descripcion'   => 'Ingreso por multas de alquiler',
            'fecha'         => now(),
        ]);

        // 5. Retiro manual: Bs 10.00
        $catRetiro = \App\Models\CategoriaFinanciero::firstOrCreate(['nombre' => 'Retiro Manual de Caja'], ['tipo' => 'egreso', 'clasificacion' => 'corriente']);
        \App\Models\MovimientoFinanciero::create([
            'id_caja'       => $caja->id_caja,
            'id_movimiento' => $catRetiro->id_movimiento,
            'id_usuario'    => $admin->id_usuario,
            'monto'         => 10.00,
            'descripcion'   => 'Retiro de dinero',
            'fecha'         => now(),
        ]);

        // 6. Obtener resumen de caja
        $cajaService = app(\App\Services\CajaService::class);
        $resumen = $cajaService->obtenerResumenCaja($caja);

        $this->assertEquals(25.00, $resumen['resumen']['monto_apertura']);
        $this->assertEquals(399.00, $resumen['resumen']['ventas_efectivo']);
        $this->assertEquals(150.00, $resumen['resumen']['alquileres_efectivo']);
        $this->assertEquals(50.00, $resumen['resumen']['entradas_efectivo']);
        $this->assertEquals(10.00, $resumen['resumen']['salidas_efectivo']);

        // 25 + 399 + 150 + 50 - 10 = 614.00
        $this->assertEquals(614.00, $resumen['resumen']['monto_esperado_efectivo']);
    }

    /**
     * 8. Verificar que el reporte de Libro de Caja permite búsqueda por número de comprobante sin error 500.
     */
    public function test_libro_caja_busqueda_con_numero_comprobante_y_usuario(): void
    {
        $admin = $this->obtenerAdmin();

        $response = $this->actingAs($admin)->getJson('/api/admin/reportes/libro-caja?buscar=MF-2026');
        $response->assertStatus(200)
                 ->assertJsonStructure(['data', 'links', 'meta']);
    }

    /**
     * 9. Verificar endpoint de datos de ticket de cierre de caja en JSON.
     */
    public function test_descargar_ticket_cierre_pdf(): void
    {
        Caja::where('estado', EstadoCaja::ABIERTA->value)->update(['estado' => EstadoCaja::CERRADA->value, 'fecha_cierre' => now()]);
        $admin = $this->obtenerAdmin();
        $caja = Caja::create([
            'id_usuario_apertura' => $admin->id_usuario,
            'monto_apertura'      => 100.00,
            'estado'              => EstadoCaja::ABIERTA->value,
            'fecha_apertura'      => now(),
        ]);

        $response = $this->actingAs($admin)->getJson("/api/admin/cajas/{$caja->id_caja}/pdf");
        $response->assertStatus(200)
                 ->assertJsonPath('success', true)
                 ->assertJsonStructure(['caja', 'resumen', 'movimientos']);
    }

    /**
     * 10. Verificar validaciones de FormRequest en RegistrarMovimientoCajaRequest.
     */
    public function test_registrar_movimiento_validaciones_form_request(): void
    {
        $admin = $this->obtenerAdmin();

        // Monto <= 0 debe ser rechazado
        $response = $this->actingAs($admin)->postJson('/api/admin/cajas/movimientos', [
            'tipo'     => 'entrada',
            'monto'    => 0,
            'concepto' => 'Inválido',
        ]);
        $response->assertStatus(422)
                 ->assertJsonValidationErrors(['monto']);

        // Tipo inválido debe ser rechazado
        $response2 = $this->actingAs($admin)->postJson('/api/admin/cajas/movimientos', [
            'tipo'     => 'invalido',
            'monto'    => 50,
            'concepto' => 'Inválido',
        ]);
        $response2->assertStatus(422)
                  ->assertJsonValidationErrors(['tipo']);
    }

    /**
     * 11. Verificar relaciones Eloquent directas en modelo Caja (alquileres, movimientosFinancieros, devoluciones).
     */
    public function test_caja_relaciones_eloquent(): void
    {
        Caja::where('estado', EstadoCaja::ABIERTA->value)->update(['estado' => EstadoCaja::CERRADA->value, 'fecha_cierre' => now()]);
        $admin = $this->obtenerAdmin();
        $caja = Caja::create([
            'id_usuario_apertura' => $admin->id_usuario,
            'monto_apertura'      => 100.00,
            'estado'              => EstadoCaja::ABIERTA->value,
            'fecha_apertura'      => now(),
        ]);

        $this->assertInstanceOf(\Illuminate\Database\Eloquent\Relations\HasMany::class, $caja->alquileres());
        $this->assertInstanceOf(\Illuminate\Database\Eloquent\Relations\HasMany::class, $caja->movimientosFinancieros());
        $this->assertInstanceOf(\Illuminate\Database\Eloquent\Relations\HasMany::class, $caja->devoluciones());
    }
}
