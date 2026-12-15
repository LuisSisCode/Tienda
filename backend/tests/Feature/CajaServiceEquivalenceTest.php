<?php

namespace Tests\Feature;

use App\Enums\EstadoAlquiler;
use App\Enums\EstadoCaja;
use App\Enums\EstadoVenta;
use App\Enums\TipoGarantia;
use App\Models\Alquiler;
use App\Models\AlquilerPago;
use App\Models\Caja;
use App\Models\Cliente;
use App\Models\GarantiaAlquiler;
use App\Models\MetodoPago;
use App\Models\Rol;
use App\Models\Usuario;
use App\Models\Venta;
use App\Models\VentaPago;
use App\Services\CajaService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class CajaServiceEquivalenceTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $usuario;
    private Cliente $cliente;
    private MetodoPago $metodoEfectivo;
    private MetodoPago $metodoQr;

    protected function setUp(): void
    {
        parent::setUp();

        $rol = Rol::firstOrCreate(['nombre' => 'Administrador']);
        $this->usuario = Usuario::create([
            'nombre' => 'Equivalence',
            'apellidos' => 'Tester',
            'correo' => 'eq_' . uniqid() . '@test.com',
            'contrasena' => Hash::make('secret'),
            'estado' => 'activo',
            'password_changed' => true,
        ]);
        $this->usuario->roles()->attach($rol->id_rol);

        $this->cliente = Cliente::create([
            'nombre' => 'Cliente Equivalencia',
            'cedula_i' => 'CI-' . uniqid(),
            'telefono' => '70000000',
        ]);

        $this->metodoEfectivo = MetodoPago::firstOrCreate(['nombre' => 'Efectivo']);
        $this->metodoQr = MetodoPago::firstOrCreate(['nombre' => 'QR']);
    }

    public function test_equivalencia_exacta_con_legacy_en_datos_historicos_sin_tablas_pagos(): void
    {
        Caja::where('estado', 'abierta')->update(['estado' => 'cerrada', 'fecha_cierre' => now(), 'monto_cierre' => 0]);

        $caja = (new Caja())->forceFill([
            'id_usuario_apertura' => $this->usuario->id_usuario,
            'monto_apertura' => 150.00,
            'fecha_apertura' => now(),
            'estado' => EstadoCaja::ABIERTA->value,
        ]);
        $caja->save();

        // Ventas históricas: efectivo, QR, anulada, devuelta parcial
        Venta::create([
            'id_usuario' => $this->usuario->id_usuario,
            'id_caja' => $caja->id_caja,
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'subtotal' => 120.00,
            'total' => 120.00,
            'estado' => EstadoVenta::COMPLETADA,
            'fecha_hora' => now(),
        ]);
        Venta::create([
            'id_usuario' => $this->usuario->id_usuario,
            'id_caja' => $caja->id_caja,
            'id_metodo_pago' => $this->metodoQr->id_metodo_p,
            'subtotal' => 230.00,
            'total' => 230.00,
            'estado' => EstadoVenta::COMPLETADA,
            'fecha_hora' => now(),
        ]);
        Venta::create([
            'id_usuario' => $this->usuario->id_usuario,
            'id_caja' => $caja->id_caja,
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'subtotal' => 999.00,
            'total' => 999.00,
            'estado' => EstadoVenta::ANULADA,
            'fecha_hora' => now(),
        ]);
        Venta::create([
            'id_usuario' => $this->usuario->id_usuario,
            'id_caja' => $caja->id_caja,
            'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p,
            'subtotal' => 80.00,
            'total' => 80.00,
            'estado' => EstadoVenta::DEVUELTA,
            'fecha_hora' => now(),
        ]);

        // Alquileres históricos sin alquiler_pagos
        $gEf = GarantiaAlquiler::create(['tipo' => TipoGarantia::EFECTIVO->value, 'monto' => 50.00, 'devuelto' => false]);
        Alquiler::create([
            'id_cliente' => $this->cliente->id_cliente,
            'id_usuario' => $this->usuario->id_usuario,
            'id_garantia' => $gEf->id_garantia,
            'id_metodo_p' => $this->metodoEfectivo->id_metodo_p,
            'id_caja' => $caja->id_caja,
            'fecha_alquiler' => now(),
            'fecha_devolucion_estimada' => now()->addDay(),
            'total_alquiler' => 100.00,
            'estado' => EstadoAlquiler::ACTIVO,
        ]);

        $gDoc = GarantiaAlquiler::create(['tipo' => TipoGarantia::PRENDA_IDENTIDAD->value, 'monto' => 0.00, 'detalle' => 'CI', 'devuelto' => false]);
        Alquiler::create([
            'id_cliente' => $this->cliente->id_cliente,
            'id_usuario' => $this->usuario->id_usuario,
            'id_garantia' => $gDoc->id_garantia,
            'id_metodo_p' => $this->metodoQr->id_metodo_p,
            'id_caja' => $caja->id_caja,
            'fecha_alquiler' => now(),
            'fecha_devolucion_estimada' => now()->addDay(),
            'total_alquiler' => 140.00,
            'estado' => EstadoAlquiler::ACTIVO,
        ]);

        $resNuevo = app(CajaService::class)->obtenerResumenCaja($caja)['resumen'];

        $legacyPath = base_path('tests/Support/CajaServiceLegacy.php');
        if (file_exists($legacyPath)) {
            require_once $legacyPath;
            $resLegacy = (new \Tests\Support\CajaServiceLegacy())->obtenerResumenCaja($caja)['resumen'];

            foreach (array_keys($resLegacy) as $campo) {
                $this->assertSame(
                    $resLegacy[$campo],
                    $resNuevo[$campo],
                    "Diferencia en campo '{$campo}' entre CajaServiceLegacy y CajaService nuevo."
                );
            }
        }

        $this->assertEquals(430.00, $resNuevo['ventas_total']);
        $this->assertEquals(200.00, $resNuevo['ventas_efectivo']);
        $this->assertEquals(230.00, $resNuevo['ventas_transferencia']);
        $this->assertEquals(3, $resNuevo['cantidad_ventas']);
        $this->assertEquals(240.00, $resNuevo['alquileres_total']);
        $this->assertEquals(100.00, $resNuevo['alquileres_efectivo']);
        $this->assertEquals(140.00, $resNuevo['alquileres_transferencia']);
        $this->assertEquals(2, $resNuevo['cantidad_alquileres']);
        $this->assertEquals(450.00, $resNuevo['monto_esperado_efectivo']); // 150 + 200 + 100
    }

    public function test_pagos_mixtos_y_bordes_no_duplican_filas_ni_conteos_en_left_join_sub(): void
    {
        Caja::where('estado', 'abierta')->update(['estado' => 'cerrada', 'fecha_cierre' => now(), 'monto_cierre' => 0]);

        $caja = (new Caja())->forceFill([
            'id_usuario_apertura' => $this->usuario->id_usuario,
            'monto_apertura' => 100.00,
            'fecha_apertura' => now(),
            'estado' => EstadoCaja::ABIERTA->value,
        ]);
        $caja->save();

        // 1) Venta histórica efectivo (50) y QR (70) sin venta_pagos
        Venta::create(['id_usuario' => $this->usuario->id_usuario, 'id_caja' => $caja->id_caja, 'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'subtotal' => 50, 'total' => 50, 'estado' => EstadoVenta::COMPLETADA, 'fecha_hora' => now()]);
        Venta::create(['id_usuario' => $this->usuario->id_usuario, 'id_caja' => $caja->id_caja, 'id_metodo_pago' => $this->metodoQr->id_metodo_p, 'subtotal' => 70, 'total' => 70, 'estado' => EstadoVenta::COMPLETADA, 'fecha_hora' => now()]);

        // 2) Venta mixta Efectivo > QR (80 + 20 = 100)
        $v1 = Venta::create(['id_usuario' => $this->usuario->id_usuario, 'id_caja' => $caja->id_caja, 'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'subtotal' => 100, 'total' => 100, 'estado' => EstadoVenta::COMPLETADA, 'fecha_hora' => now()]);
        VentaPago::create(['id_venta' => $v1->id_venta, 'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'monto' => 80, 'creado_en' => now()]);
        VentaPago::create(['id_venta' => $v1->id_venta, 'id_metodo_pago' => $this->metodoQr->id_metodo_p, 'monto' => 20, 'creado_en' => now()]);

        // 3) Venta mixta QR > Efectivo (30 + 90 = 120)
        $v2 = Venta::create(['id_usuario' => $this->usuario->id_usuario, 'id_caja' => $caja->id_caja, 'id_metodo_pago' => $this->metodoQr->id_metodo_p, 'subtotal' => 120, 'total' => 120, 'estado' => EstadoVenta::COMPLETADA, 'fecha_hora' => now()]);
        VentaPago::create(['id_venta' => $v2->id_venta, 'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'monto' => 30, 'creado_en' => now()]);
        VentaPago::create(['id_venta' => $v2->id_venta, 'id_metodo_pago' => $this->metodoQr->id_metodo_p, 'monto' => 90, 'creado_en' => now()]);

        // 4) Venta mixta iguales (45 + 45 = 90)
        $v3 = Venta::create(['id_usuario' => $this->usuario->id_usuario, 'id_caja' => $caja->id_caja, 'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'subtotal' => 90, 'total' => 90, 'estado' => EstadoVenta::COMPLETADA, 'fecha_hora' => now()]);
        VentaPago::create(['id_venta' => $v3->id_venta, 'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'monto' => 45, 'creado_en' => now()]);
        VentaPago::create(['id_venta' => $v3->id_venta, 'id_metodo_pago' => $this->metodoQr->id_metodo_p, 'monto' => 45, 'creado_en' => now()]);

        // 5) Venta 100% efectivo y 100% QR con filas en venta_pagos
        $v4 = Venta::create(['id_usuario' => $this->usuario->id_usuario, 'id_caja' => $caja->id_caja, 'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'subtotal' => 60, 'total' => 60, 'estado' => EstadoVenta::COMPLETADA, 'fecha_hora' => now()]);
        VentaPago::create(['id_venta' => $v4->id_venta, 'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'monto' => 60, 'creado_en' => now()]);
        $v5 = Venta::create(['id_usuario' => $this->usuario->id_usuario, 'id_caja' => $caja->id_caja, 'id_metodo_pago' => $this->metodoQr->id_metodo_p, 'subtotal' => 40, 'total' => 40, 'estado' => EstadoVenta::COMPLETADA, 'fecha_hora' => now()]);
        VentaPago::create(['id_venta' => $v5->id_venta, 'id_metodo_pago' => $this->metodoQr->id_metodo_p, 'monto' => 40, 'creado_en' => now()]);

        // 6) Venta anulada con venta_pagos (no debe sumar nada)
        $vAnul = Venta::create(['id_usuario' => $this->usuario->id_usuario, 'id_caja' => $caja->id_caja, 'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'subtotal' => 500, 'total' => 500, 'estado' => EstadoVenta::ANULADA, 'fecha_hora' => now()]);
        VentaPago::create(['id_venta' => $vAnul->id_venta, 'id_metodo_pago' => $this->metodoEfectivo->id_metodo_p, 'monto' => 250, 'creado_en' => now()]);
        VentaPago::create(['id_venta' => $vAnul->id_venta, 'id_metodo_pago' => $this->metodoQr->id_metodo_p, 'monto' => 250, 'creado_en' => now()]);

        // Alquileres:
        // A1: histórico sin alquiler_pagos (efectivo 100)
        $gNone = GarantiaAlquiler::create(['tipo' => TipoGarantia::OTRO->value, 'monto' => 0, 'detalle' => 'CI', 'devuelto' => false]);
        Alquiler::create(['id_cliente' => $this->cliente->id_cliente, 'id_usuario' => $this->usuario->id_usuario, 'id_garantia' => $gNone->id_garantia, 'id_metodo_p' => $this->metodoEfectivo->id_metodo_p, 'id_caja' => $caja->id_caja, 'fecha_alquiler' => now(), 'fecha_devolucion_estimada' => now()->addDay(), 'total_alquiler' => 100, 'estado' => EstadoAlquiler::ACTIVO]);

        // A2: mixto con garantía efectivo (alquiler 150 + garantía 50 = 200; paga 90 ef + 110 QR -> neto alquiler ef = 40, QR = 110)
        $gEf = GarantiaAlquiler::create(['tipo' => TipoGarantia::EFECTIVO->value, 'monto' => 50, 'devuelto' => false]);
        $a2 = Alquiler::create(['id_cliente' => $this->cliente->id_cliente, 'id_usuario' => $this->usuario->id_usuario, 'id_garantia' => $gEf->id_garantia, 'id_metodo_p' => $this->metodoQr->id_metodo_p, 'id_caja' => $caja->id_caja, 'fecha_alquiler' => now(), 'fecha_devolucion_estimada' => now()->addDay(), 'total_alquiler' => 150, 'estado' => EstadoAlquiler::ACTIVO]);
        AlquilerPago::create(['id_alquiler' => $a2->id_alquiler, 'id_metodo_p' => $this->metodoEfectivo->id_metodo_p, 'monto' => 90, 'creado_en' => now()]);
        AlquilerPago::create(['id_alquiler' => $a2->id_alquiler, 'id_metodo_p' => $this->metodoQr->id_metodo_p, 'monto' => 110, 'creado_en' => now()]);

        // A3: mixto con efectivo EXACTAMENTE igual a la garantía (GREATEST borde 0: alquiler 120 + garantía 80 = 200; paga 80 ef + 120 QR -> neto ef = 0, QR = 120)
        $gBorde = GarantiaAlquiler::create(['tipo' => TipoGarantia::EFECTIVO->value, 'monto' => 80, 'devuelto' => false]);
        $a3 = Alquiler::create(['id_cliente' => $this->cliente->id_cliente, 'id_usuario' => $this->usuario->id_usuario, 'id_garantia' => $gBorde->id_garantia, 'id_metodo_p' => $this->metodoQr->id_metodo_p, 'id_caja' => $caja->id_caja, 'fecha_alquiler' => now(), 'fecha_devolucion_estimada' => now()->addDay(), 'total_alquiler' => 120, 'estado' => EstadoAlquiler::ACTIVO]);
        AlquilerPago::create(['id_alquiler' => $a3->id_alquiler, 'id_metodo_p' => $this->metodoEfectivo->id_metodo_p, 'monto' => 80, 'creado_en' => now()]);
        AlquilerPago::create(['id_alquiler' => $a3->id_alquiler, 'id_metodo_p' => $this->metodoQr->id_metodo_p, 'monto' => 120, 'creado_en' => now()]);

        // A4: mixto con garantía documento (alquiler 80; paga 30 ef + 50 QR)
        $gDoc2 = GarantiaAlquiler::create(['tipo' => TipoGarantia::PRENDA_IDENTIDAD->value, 'monto' => 0, 'detalle' => 'Licencia', 'devuelto' => false]);
        $a4 = Alquiler::create(['id_cliente' => $this->cliente->id_cliente, 'id_usuario' => $this->usuario->id_usuario, 'id_garantia' => $gDoc2->id_garantia, 'id_metodo_p' => $this->metodoQr->id_metodo_p, 'id_caja' => $caja->id_caja, 'fecha_alquiler' => now(), 'fecha_devolucion_estimada' => now()->addDay(), 'total_alquiler' => 80, 'estado' => EstadoAlquiler::ACTIVO]);
        AlquilerPago::create(['id_alquiler' => $a4->id_alquiler, 'id_metodo_p' => $this->metodoEfectivo->id_metodo_p, 'monto' => 30, 'creado_en' => now()]);
        AlquilerPago::create(['id_alquiler' => $a4->id_alquiler, 'id_metodo_p' => $this->metodoQr->id_metodo_p, 'monto' => 50, 'creado_en' => now()]);

        $res = app(CajaService::class)->obtenerResumenCaja($caja)['resumen'];

        // Ventas completadas = 7 (sin contar la anulada, y sin duplicar por N pagos)
        $this->assertEquals(7, $res['cantidad_ventas']);
        $this->assertEquals(530.00, $res['ventas_total']);          // 50+70+100+120+90+60+40
        $this->assertEquals(265.00, $res['ventas_efectivo']);       // 50+80+30+45+60
        $this->assertEquals(265.00, $res['ventas_transferencia']);  // 70+20+90+45+40

        // Alquileres = 4 (sin duplicar por N pagos)
        $this->assertEquals(4, $res['cantidad_alquileres']);
        $this->assertEquals(450.00, $res['alquileres_total']);         // 100+150+120+80
        $this->assertEquals(170.00, $res['alquileres_efectivo']);      // 100+40+0+30
        $this->assertEquals(280.00, $res['alquileres_transferencia']); // 110+120+50

        // Efectivo esperado: apertura (100) + ventas_ef (265) + alquileres_ef (170) = 535.00
        $this->assertEquals(535.00, $res['monto_esperado_efectivo']);
    }
}
