<?php
$basePath = 'D:\\Proyect\\amercian-giana\\backend';
$content = file_get_contents($basePath . '\\tests\\Feature\\CajaClosureDeepTest.php');
// Remove the final closing brace
$lastBrace = strrpos($content, '}');
$content = substr($content, 0, $lastBrace);

$addition = '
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
        $caja1->update(["estado" => "cerrada", "fecha_cierre" => now(), "id_usuario_cierre" => $admin->id_usuario, "monto_cierre" => 600.00]);
        $caja2 = Caja::create(["id_usuario_apertura" => $admin->id_usuario, "monto_apertura" => 50.00, "estado" => "abierta", "fecha_apertura" => now()]);
        $service = app(\App\Services\CajaService::class);
        $res = $service->obtenerResumenCaja($caja2);
        $this->assertEquals(50.00, $res["resumen"]["monto_apertura"]);
        $this->assertEquals(0.00, $res["resumen"]["entradas_efectivo"], "Los movimientos de caja1 NO deben contaminar caja2");
        $this->assertEquals(50.00, $res["resumen"]["monto_esperado_efectivo"]);
    }

    // [REG-02] Alquileres de caja anterior NO contaminan la caja nueva
    public function test_REG02_alquileres_de_caja_anterior_no_contaminan_caja_nueva(): void
    {
        $admin = $this->crearAdmin();
        $efect = $this->metodoEfectivo();
        $caja1 = $this->abrirCaja($admin, 0.00);
        \App\Models\Alquiler::create([
            "id_usuario" => $admin->id_usuario, "id_cliente" => 1, "id_metodo_p" => $efect->id_metodo_p,
            "id_caja" => $caja1->id_caja, "fecha_alquiler" => now(),
            "fecha_devolucion_estimada" => now()->addDays(2), "total_alquiler" => 300.00, "estado" => "activo",
        ]);
        $caja1->update(["estado" => "cerrada", "fecha_cierre" => now(), "id_usuario_cierre" => $admin->id_usuario, "monto_cierre" => 300.00]);
        $caja2 = Caja::create(["id_usuario_apertura" => $admin->id_usuario, "monto_apertura" => 20.00, "estado" => "abierta", "fecha_apertura" => now()]);
        $service = app(\App\Services\CajaService::class);
        $res = $service->obtenerResumenCaja($caja2);
        $this->assertEquals(20.00, $res["resumen"]["monto_apertura"]);
        $this->assertEquals(0.00, $res["resumen"]["alquileres_efectivo"], "Alquiler de caja1 NO debe contaminar caja2");
        $this->assertEquals(20.00, $res["resumen"]["monto_esperado_efectivo"]);
    }
}
';

$content .= $addition;
file_put_contents($basePath . '\\tests\\Feature\\CajaClosureDeepTest.php', $content);
echo "Tests appended OK\n";
