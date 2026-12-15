<?php

namespace Tests\Feature\Admin;

use App\Models\CategoriaInventario;
use App\Models\Inventario;
use App\Models\Producto;
use App\Enums\EstadoUsuario;
use App\Models\Modulo;
use App\Models\PermisoRolModulo;
use App\Models\Rol;
use App\Models\Usuario;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class InventarioPerformanceTest extends TestCase
{
    use DatabaseTransactions;

    public function test_performance_with_thousands_of_records(): void
    {
        $rol = Rol::firstOrCreate(['nombre' => 'Administrador']);
        $modulo = Modulo::firstOrCreate(['nombre' => 'Inventario']);

        PermisoRolModulo::updateOrCreate([
            'id_rol' => $rol->id_rol,
            'id_modulo' => $modulo->id_modulo,
        ], [
            'puede_ver' => true,
            'puede_crear' => true,
            'puede_editar' => true,
            'puede_eliminar' => true,
        ]);

        $user = Usuario::create([
            'nombre' => 'Test',
            'apellidos' => 'Benchmark',
            'correo' => 'test_bench_' . rand(1000, 9999) . '@test.com',
            'contrasena' => Hash::make('password123'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
        ]);
        $user->roles()->attach($rol->id_rol);
        Sanctum::actingAs($user);

        $inv = Inventario::create([
            'nombre'      => 'Inventario Performance ' . rand(1000, 9999),
            'descripcion' => 'Benchmark',
            'creado_por'  => $user->id_usuario,
        ]);

        $categoria = CategoriaInventario::create([
            'id_inventario' => $inv->id_inventario,
            'nombre'        => 'Ropa Performance',
            'creado_por'    => $user->id_usuario,
        ]);

        $now = now();
        $sampleNames = [
            'Polera de algodon clasica',
            'Polera deportiva dry fit',
            'Solera playera floreada',
            'Vestido de 15 de novia dorado',
            'Vestido elegante de gala',
            'Ramo de novia con rosas',
            'Ramillete de flores secas',
            'Faja reductora invisible',
            'Pantalon jean skinny azul',
            'Camisa formal manga larga'
        ];

        $records = [];
        for ($i = 1; $i <= 3000; $i++) {
            $baseName = $sampleNames[$i % count($sampleNames)];
            $records[] = [
                'id_categoria'         => $categoria->id_categoria,
                'nombre_p'             => "{$baseName} mod-{$i}",
                'descripcion'          => "Descripcion detallada del producto {$i} con caracteristicas avanzadas.",
                'codigo_barras'        => sprintf('P%08d', $i),
                'tipo_manejo'          => ($i % 2 === 0) ? 'stock' : 'pieza_unica',
                'permite_alquiler'     => ($i % 3 === 0),
                'precio_compra'        => 50.00,
                'precio_venta_base'    => 120.00,
                'precio_alquiler_base' => ($i % 3 === 0) ? 40.00 : null,
                'stock_minimo'         => 2,
                'activo'               => true,
                'creado_por'           => $user->id_usuario,
                'actualizado_por'      => $user->id_usuario,
                'creado_en'            => $now,
                'actualizado_en'       => $now,
            ];

            if (count($records) === 500) {
                DB::table('productos')->insert($records);
                $records = [];
            }
        }
        if (!empty($records)) {
            DB::table('productos')->insert($records);
        }

        // Medir tiempos de búsqueda por prefijo "ra"
        $startTime = microtime(true);
        $resRa = $this->getJson("/api/admin/productos?id_categoria={$categoria->id_categoria}&buscar=ra&per_page=15");
        $durationRa = (microtime(true) - $startTime) * 1000;

        $resRa->assertStatus(200);
        $dataRa = $resRa->json('data');
        $totalRa = $resRa->json('meta.total');

        foreach ($dataRa as $item) {
            $nombre = strtolower($item['nombre']);
            $this->assertTrue(
                str_starts_with($nombre, 'ra') || str_contains($nombre, ' ra'),
                "El producto '{$nombre}' no contiene palabras que comiencen con 'ra'"
            );
            $this->assertFalse(str_starts_with($nombre, 'solera'));
            $this->assertFalse(str_starts_with($nombre, 'vestido de 15'));
        }

        // Medir tiempos de búsqueda por palabra "polera"
        $startTime = microtime(true);
        $resPolera = $this->getJson("/api/admin/productos?id_categoria={$categoria->id_categoria}&buscar=polera&per_page=15");
        $durationPolera = (microtime(true) - $startTime) * 1000;

        $resPolera->assertStatus(200);
        $dataPolera = $resPolera->json('data');
        $totalPolera = $resPolera->json('meta.total');

        foreach ($dataPolera as $item) {
            $nombre = strtolower($item['nombre']);
            $this->assertTrue(
                str_starts_with($nombre, 'polera') || str_contains($nombre, ' polera'),
                "El producto '{$nombre}' no contiene la palabra 'polera'"
            );
        }

        // Medir tiempos de búsqueda por código de barras exacto "P00001500"
        $startTime = microtime(true);
        $resCodigo = $this->getJson("/api/admin/productos?id_categoria={$categoria->id_categoria}&buscar=P00001500");
        $durationCodigo = (microtime(true) - $startTime) * 1000;

        $resCodigo->assertStatus(200);
        $dataCodigo = $resCodigo->json('data');
        $this->assertCount(1, $dataCodigo);
        $this->assertEquals('P00001500', $dataCodigo[0]['codigo_barras']);

        fwrite(STDERR, sprintf("\n=======================================================\n"));
        fwrite(STDERR, sprintf(" BENCHMARK CON 3,000 REGISTROS EN BASE DE DATOS\n"));
        fwrite(STDERR, sprintf("=======================================================\n"));
        fwrite(STDERR, sprintf(" Búsqueda 'ra'       : %d resultados encontrados en %.2f ms\n", $totalRa, $durationRa));
        fwrite(STDERR, sprintf(" Búsqueda 'polera'   : %d resultados encontrados en %.2f ms\n", $totalPolera, $durationPolera));
        fwrite(STDERR, sprintf(" Búsqueda 'P00001500': %d resultado encontrado en %.2f ms\n", count($dataCodigo), $durationCodigo));
        fwrite(STDERR, sprintf("=======================================================\n"));

        $this->assertLessThan(200.0, $durationRa, "La búsqueda 'ra' tardó demasiado: {$durationRa}ms");
        $this->assertLessThan(200.0, $durationPolera, "La búsqueda 'polera' tardó demasiado: {$durationPolera}ms");
        $this->assertLessThan(200.0, $durationCodigo, "La búsqueda por código tardó demasiado: {$durationCodigo}ms");
    }
}
