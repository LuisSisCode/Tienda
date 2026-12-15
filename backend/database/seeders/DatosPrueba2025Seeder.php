<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class DatosPrueba2025Seeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // 1. Safety check for environment
        if (!app()->environment(['local', 'testing', 'staging'])) {
            throw new \RuntimeException("❌ Seeder de prueba de 2025 no está permitido en este entorno.");
        }

        // 2. Check if rollback was requested
        if (getenv('SEEDER_ROLLBACK') === 'true' || in_array('--rollback', $_SERVER['argv'])) {
            $this->rollback();
            return;
        }

        $this->command->info("🚀 Starting 2025 test data generation (Unique Pieces mode)...");

        // 3. Fetch catalogs
        $usuarios = DB::table('usuarios')->pluck('id_usuario')->toArray();
        if (empty($usuarios)) {
            $this->command->error("❌ No users found in database. Seed catalog data first.");
            return;
        }

        $metodosPago = DB::table('metodo_pago')->where('activo', true)->pluck('id_metodo_p')->toArray();
        if (empty($metodosPago)) {
            $this->command->error("❌ No active payment methods found. Seed catalog data first.");
            return;
        }

        // Since the store handles products as unique pieces (piezas_unicas) for both sales and rentals:
        $piezas = DB::table('piezas_unicas as pu')
            ->join('productos as p', 'p.id_producto', '=', 'pu.id_producto')
            ->select('pu.id_pieza', 'pu.precio_venta', 'pu.precio_alquiler', 'p.id_producto', 'p.precio_compra')
            ->get();

        if ($piezas->isEmpty()) {
            $this->command->error("❌ No unique pieces found. Seed catalog data first.");
            return;
        }

        // 4. Fetch finance categories
        $catVenta = DB::table('categoria_financiero')->where('nombre', 'Venta de Productos')->first();
        $catAlquiler = DB::table('categoria_financiero')->where('nombre', 'Alquiler de Prendas')->first();
        $catGasto = DB::table('categoria_financiero')
            ->where('tipo', 'egreso')
            ->where('nombre', '!=', 'Retiro de Socios')
            ->first();

        // 5. Initialize log array for rollback
        $loggedIds = [
            'clientes'                => [],
            'ventas'                  => [],
            'detalle_venta'           => [],
            'alquileres'              => [],
            'detalle_alquileres'      => [],
            'garantias_alquiler'      => [],
            'movimientos_financieros' => [],
        ];

        DB::transaction(function () use ($usuarios, $metodosPago, $piezas, $catVenta, $catAlquiler, $catGasto, &$loggedIds) {
            // -----------------------------------------------------------------
            // A. Create test clients for 2025
            // -----------------------------------------------------------------
            for ($i = 0; $i < 6; $i++) {
                $id = DB::table('clientes')->insertGetId([
                    'nombre'    => "Cliente Prueba 2025 " . chr(65 + $i),
                    'telefono'  => "7" . rand(1000000, 9999999),
                    'cedula_i'  => (string) rand(1000000, 9999999),
                    'direccion' => 'Calle de prueba 2025 #' . rand(10, 200),
                    'creado_en' => Carbon::create(2025, 1, 1),
                ], 'id_cliente');
                $loggedIds['clientes'][] = $id;
            }

            // -----------------------------------------------------------------
            // B. Generate Sales (Ventas + DetalleVenta + Movimientos)
            // -----------------------------------------------------------------
            // Monthly distribution for 2025 (seasonality peak in Nov/Dec)
            $monthlySalesCounts = [
                1 => 6,  2 => 7,  3 => 7,  4 => 8,  5 => 11, 6 => 8,
                7 => 9,  8 => 8,  9 => 10, 10 => 11, 11 => 22, 12 => 31
            ];

            $boletaCounter = 1000;

            foreach ($monthlySalesCounts as $month => $count) {
                for ($s = 0; $s < $count; $s++) {
                    $day = rand(1, 28);
                    $hour = rand(9, 20);
                    $minute = rand(0, 59);
                    $second = rand(0, 59);
                    $dateStr = sprintf("2025-%02d-%02d %02d:%02d:%02d", $month, $day, $hour, $minute, $second);
                    $date = Carbon::parse($dateStr);

                    $client = $loggedIds['clientes'][array_rand($loggedIds['clientes'])];
                    $user = $usuarios[array_rand($usuarios)];
                    $payment = $metodosPago[array_rand($metodosPago)];

                    // Select 1 random unique piece for detail (since they are unique pieces, quantity is 1)
                    $p = $piezas->random();
                    $price = (float) ($p->precio_venta ?: 250.00);
                    $cost = (float) ($p->precio_compra ?: ($price * 0.45));
                    $subtotal = $price;

                    $discount = rand(0, 10) > 8 ? min(round($subtotal * 0.10, 2), 99.99) : 0.00;
                    $total = round($subtotal - $discount, 2);
                    $montoRecibido = ceil($total / 50) * 50;
                    $cambio = round($montoRecibido - $total, 2);

                    $estado = rand(1, 100) > 97 ? 'anulada' : 'completada';

                    $numeroBoletaInt = 20250000 + (++$boletaCounter);

                    $idVenta = DB::table('ventas')->insertGetId([
                        'numero_boleta'  => $numeroBoletaInt,
                        'id_usuario'     => $user,
                        'id_caja'        => 1, // sample link
                        'id_metodo_pago' => $payment,
                        'fecha_hora'     => $date,
                        'subtotal'       => $subtotal,
                        'descuento'      => $discount,
                        'total'          => $total,
                        'estado'         => $estado,
                        'creado_en'      => $date,
                        'monto_recibido' => $montoRecibido,
                        'cambio'         => $cambio,
                    ], 'id_venta');

                    $loggedIds['ventas'][] = $idVenta;

                    $idDet = DB::table('detalle_venta')->insertGetId([
                        'id_venta'        => $idVenta,
                        'id_variante'     => null,
                        'id_pieza'        => $p->id_pieza,
                        'cantidad'        => 1,
                        'precio_unitario' => $price,
                        'subtotal'        => $subtotal,
                        'costo_unitario'  => $cost,
                        'anulado'         => false,
                    ], 'id_detalle_v');
                    $loggedIds['detalle_venta'][] = $idDet;

                    // Financial movement if completed
                    if ($estado === 'completada' && $catVenta) {
                        $idFin = DB::table('movimiento_financiero')->insertGetId([
                            'id_movimiento'      => $catVenta->id_movimiento,
                            'id_usuario'         => $user,
                            'id_venta'           => $idVenta,
                            'id_alquiler'        => null,
                            'monto'              => $total,
                            'descripcion'        => "Ingreso por venta boleta #{$numeroBoletaInt}",
                            'numero_comprobante' => (string) $numeroBoletaInt,
                            'fecha'              => $date,
                        ], 'id_financiero');
                        $loggedIds['movimientos_financieros'][] = $idFin;
                    }
                }
            }

            // -----------------------------------------------------------------
            // C. Generate Rentals (Alquileres + DetalleAlquileres + Garantias)
            // -----------------------------------------------------------------
            $monthlyRentCounts = [
                1 => 3,  2 => 3,  3 => 3,  4 => 4,  5 => 5,  6 => 4,
                7 => 5,  8 => 4,  9 => 5,  10 => 6, 11 => 8,  12 => 12
            ];

            foreach ($monthlyRentCounts as $month => $count) {
                for ($r = 0; $r < $count; $r++) {
                    $day = rand(1, 24);
                    $hour = rand(9, 18);
                    $dateStr = sprintf("2025-%02d-%02d %02d:00:00", $month, $day, $hour);
                    $date = Carbon::parse($dateStr);

                    $client = $loggedIds['clientes'][array_rand($loggedIds['clientes'])];
                    $user = $usuarios[array_rand($usuarios)];
                    $payment = $metodosPago[array_rand($metodosPago)];

                    // Pick random unique piece
                    $p = $piezas->random();
                    $rentalPrice = (float) ($p->precio_alquiler ?: 200.00);

                    // Insert Warranty
                    $idGarantia = DB::table('garantias_alquiler')->insertGetId([
                        'tipo'     => 'efectivo',
                        'monto'    => 100.00,
                        'devuelto' => true,
                        'detalle'  => 'Garantía histórica 2025',
                    ], 'id_garantia');
                    $loggedIds['garantias_alquiler'][] = $idGarantia;

                    // Insert Rental
                    $dateEstimada = $date->copy()->addDays(3);
                    $dateReal = $dateEstimada->copy();

                    $idAlquiler = DB::table('alquileres')->insertGetId([
                        'id_cliente'                => $client,
                        'id_usuario'                => $user,
                        'id_garantia'               => $idGarantia,
                        'id_metodo_p'               => $payment,
                        'fecha_alquiler'            => $date,
                        'fecha_devolucion_estimada' => $dateEstimada,
                        'fecha_devolucion_real'     => $dateReal,
                        'multa_retraso'             => 0.00,
                        'multa_danio'               => 0.00,
                        'estado'                    => 'devuelto',
                        'total_alquiler'            => $rentalPrice,
                        'creado_en'                 => $date,
                        'monto_recibido'            => $rentalPrice,
                        'cambio'                    => 0.00,
                    ], 'id_alquiler');
                    $loggedIds['alquileres'][] = $idAlquiler;

                    // Insert Detail
                    $idDet = DB::table('detalle_alquileres')->insertGetId([
                        'id_alquiler'          => $idAlquiler,
                        'id_pieza'             => $p->id_pieza,
                        'precio_alquiler'      => $rentalPrice,
                        'condicion_entrega'    => 'Buena',
                        'condicion_devolucion' => 'Buena',
                    ], 'id_detalle_a');
                    $loggedIds['detalle_alquileres'][] = $idDet;

                    // Financial movement
                    if ($catAlquiler) {
                        $idFin = DB::table('movimiento_financiero')->insertGetId([
                            'id_movimiento'      => $catAlquiler->id_movimiento,
                            'id_usuario'         => $user,
                            'id_venta'           => null,
                            'id_alquiler'        => $idAlquiler,
                            'monto'              => $rentalPrice,
                            'descripcion'        => "Ingreso por alquiler contrato #{$idAlquiler}",
                            'numero_comprobante' => "ALQ-{$idAlquiler}",
                            'fecha'              => $date,
                        ], 'id_financiero');
                        $loggedIds['movimientos_financieros'][] = $idFin;
                    }
                }
            }

            // -----------------------------------------------------------------
            // D. Generate Expenses (Gastos/Egresos)
            // -----------------------------------------------------------------
            if ($catGasto) {
                for ($month = 1; $month <= 12; $month++) {
                    // 2 expenses per month
                    for ($e = 0; $e < 2; $e++) {
                        $date = Carbon::create(2025, $month, rand(5, 25), rand(9, 18), rand(0, 59));
                        $monto = (float) rand(100, 350);

                        $idFin = DB::table('movimiento_financiero')->insertGetId([
                            'id_movimiento'      => $catGasto->id_movimiento,
                            'id_usuario'         => $usuarios[array_rand($usuarios)],
                            'id_venta'           => null,
                            'id_alquiler'        => null,
                            'monto'              => $monto,
                            'descripcion'        => "Pago de servicios / gasto operativo 2025",
                            'numero_comprobante' => "EX-2025-" . rand(1000, 9999),
                            'fecha'              => $date,
                        ], 'id_financiero');
                        $loggedIds['movimientos_financieros'][] = $idFin;
                    }
                }
            }
        });

        // 6. Write log file for surgical rollback
        $logPath = storage_path('app/seeder-2025-ids.json');
        file_put_contents($logPath, json_encode($loggedIds, JSON_PRETTY_PRINT));

        $this->command->info("✅ Successfully generated 2025 test data:");
        $this->command->info("- Clients: " . count($loggedIds['clientes']));
        $this->command->info("- Sales: " . count($loggedIds['ventas']));
        $this->command->info("- Rentals: " . count($loggedIds['alquileres']));
        $this->command->info("- Financial Movements: " . count($loggedIds['movimientos_financieros']));
        $this->command->info("📄 Log written to: {$logPath}");
    }

    /**
     * surgical rollback method.
     */
    private function rollback(): void
    {
        $logPath = storage_path('app/seeder-2025-ids.json');
        if (!file_exists($logPath)) {
            $this->command->error("❌ No log file found at {$logPath}. Cannot rollback.");
            return;
        }

        $loggedIds = json_decode(file_get_contents($logPath), true);
        $this->command->info("↩️ Rolling back 2025 test data...");

        DB::transaction(function () use ($loggedIds) {
            // Delete financial movements
            if (!empty($loggedIds['movimientos_financieros'])) {
                $deleted = DB::table('movimiento_financiero')
                    ->whereIn('id_financiero', $loggedIds['movimientos_financieros'])
                    ->delete();
                $this->command->info("- Deleted {$deleted} financial movements.");
            }

            // Delete rental details
            if (!empty($loggedIds['detalle_alquileres'])) {
                $deleted = DB::table('detalle_alquileres')
                    ->whereIn('id_detalle_a', $loggedIds['detalle_alquileres'])
                    ->delete();
                $this->command->info("- Deleted {$deleted} rental details.");
            }

            // Delete rentals
            if (!empty($loggedIds['alquileres'])) {
                $deleted = DB::table('alquileres')
                    ->whereIn('id_alquiler', $loggedIds['alquileres'])
                    ->delete();
                $this->command->info("- Deleted {$deleted} rentals.");
            }

            // Delete warranties
            if (!empty($loggedIds['garantias_alquiler'])) {
                $deleted = DB::table('garantias_alquiler')
                    ->whereIn('id_garantia', $loggedIds['garantias_alquiler'])
                    ->delete();
                $this->command->info("- Deleted {$deleted} warranties.");
            }

            // Delete sales details
            if (!empty($loggedIds['detalle_venta'])) {
                $deleted = DB::table('detalle_venta')
                    ->whereIn('id_detalle_v', $loggedIds['detalle_venta'])
                    ->delete();
                $this->command->info("- Deleted {$deleted} sales details.");
            }

            // Delete sales
            if (!empty($loggedIds['ventas'])) {
                $deleted = DB::table('ventas')
                    ->whereIn('id_venta', $loggedIds['ventas'])
                    ->delete();
                $this->command->info("- Deleted {$deleted} sales.");
            }

            // Delete clients
            if (!empty($loggedIds['clientes'])) {
                $deleted = DB::table('clientes')
                    ->whereIn('id_cliente', $loggedIds['clientes'])
                    ->delete();
                $this->command->info("- Deleted {$deleted} clients.");
            }
        });

        unlink($logPath);
        $this->command->info("✅ Rollback completed successfully.");
    }
}
