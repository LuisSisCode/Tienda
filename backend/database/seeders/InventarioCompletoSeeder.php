<?php

namespace Database\Seeders;

use App\Enums\EstadoPieza;
use App\Enums\TipoFoto;
use App\Enums\TipoManejoProducto;
use App\Models\CategoriaInventario;
use App\Models\Color;
use App\Models\FotoProducto;
use App\Models\Inventario;
use App\Models\MarcaP;
use App\Models\PiezaUnica;
use App\Models\Producto;
use App\Models\Talla;
use App\Models\Usuario;
use App\Models\VarianteProducto;
use App\Services\BarcodeService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class InventarioCompletoSeeder extends Seeder
{
    public function run(): void
    {
        $admin = Usuario::first();
        $adminId = $admin?->id_usuario ?? 1;

        $r2BaseUrl = rtrim(config('filesystems.disks.r2.url', 'https://pub-6a5f6fee314c4f78971084e5aa8f7357.r2.dev'), '/');

        // 1. Inventarios principales (7 oficiales)
        $inventariosDef = [
            'Fajas'               => 'Fajas reductoras, post-quirúrgicas y de látex',
            'Ropa Colombiana'     => 'Moda exclusiva y jeans colombianos levantacola',
            'Ropa Brasilera'      => 'Moda deportiva y casual importada de Brasil',
            'Lencería y Brasiers' => 'Lencería fina, conjuntos y pijamas de seda',
            'Calzados Brasileros' => 'Calzados elegantes, tacones y confort de Brasil',
            'Carteras'            => 'Bolsos de mano, clutch de fiesta y accesorios',
            'Vestidos'            => 'Vestidos de novia, quinceañera, gala y alquiler',
        ];

        $invMap = [];
        foreach ($inventariosDef as $nombre => $desc) {
            $inv = Inventario::firstOrCreate(
                ['nombre' => $nombre],
                ['descripcion' => $desc, 'activo' => true]
            );
            $invMap[$nombre] = $inv;
        }

        // 2. Subcategorías (categoria_inventarios)
        $subcategoriasDef = [
            'Vestidos' => [
                ['nombre' => 'Novia Corte A', 'descripcion' => 'Vestidos de novia corte A y princesa'],
                ['nombre' => 'Novia Sirena', 'descripcion' => 'Vestidos de novia corte sirena y trompeta'],
                ['nombre' => 'Quinceañera', 'descripcion' => 'Vestidos de quinceañera y sweet 16'],
                ['nombre' => 'Velos y Tocados', 'descripcion' => 'Velos nupciales, coronas y tiaras'],
                ['nombre' => 'Vestidos de Gala y Noche', 'descripcion' => 'Vestidos largos de gala y fiesta'],
            ],
            'Fajas' => [
                ['nombre' => 'Fajas Colombianas Post-Quirúrgicas', 'descripcion' => 'Fajas de alta compresión post-quirúrgica'],
                ['nombre' => 'Fajas Reductoras Modeladoras', 'descripcion' => 'Fajas térmicas y de uso diario'],
                ['nombre' => 'Cinturillas de Látex', 'descripcion' => 'Cinturillas moldeadoras para ejercicio y diario'],
            ],
            'Ropa Colombiana' => [
                ['nombre' => 'Jeans Levantacola Colombianos', 'descripcion' => 'Jeans con realce y pretina alta'],
                ['nombre' => 'Blusas y Tops Colombianos', 'descripcion' => 'Blusas elegantes y tops de diseñador'],
                ['nombre' => 'Enterizos y Jumpsuits', 'descripcion' => 'Enterizos moldeadores de una pieza'],
            ],
            'Ropa Brasilera' => [
                ['nombre' => 'Leggings Deportivos Brasileros', 'descripcion' => 'Leggings anticelulitis y de alta elasticidad'],
                ['nombre' => 'Tops y Bikinis Brasileros', 'descripcion' => 'Trajes de baño y tops deportivos'],
                ['nombre' => 'Vestidos Playeros Brasileros', 'descripcion' => 'Moda fresca y veraniega de Brasil'],
            ],
            'Lencería y Brasiers' => [
                ['nombre' => 'Conjuntos de Lencería Fina', 'descripcion' => 'Encaje bordado y satén premium'],
                ['nombre' => 'Brasiers Push Up y Strapless', 'descripcion' => 'Copas realce y sujeción invisible'],
                ['nombre' => 'Baby Dolls y Pijamas de Seda', 'descripcion' => 'Prendas nocturnas suaves y elegantes'],
            ],
            'Calzados Brasileros' => [
                ['nombre' => 'Tacones de Gala Brasileros', 'descripcion' => 'Stilettos y sandalias altas de fiesta'],
                ['nombre' => 'Sandalias y Plataformas', 'descripcion' => 'Sandalias veraniegas y cómodas'],
                ['nombre' => 'Calzados Confort y Casuales', 'descripcion' => 'Zapatos casuales y mocasines confort'],
            ],
            'Carteras' => [
                ['nombre' => 'Carteras de Mano y Clutch', 'descripcion' => 'Sobres y clutch elegantes para fiestas'],
                ['nombre' => 'Bolsos de Cuero Elegantes', 'descripcion' => 'Bolsos espaciosos de cuero genuino'],
                ['nombre' => 'Billeteras y Accesorios', 'descripcion' => 'Billeteras compactas y tarjeteros'],
            ],
        ];

        $catMap = [];
        foreach ($subcategoriasDef as $invNombre => $subList) {
            $invId = $invMap[$invNombre]->id_inventario;
            foreach ($subList as $subData) {
                $cat = CategoriaInventario::firstOrCreate(
                    ['nombre' => $subData['nombre']],
                    [
                        'id_inventario' => $invId,
                        'descripcion'   => $subData['descripcion'],
                        'creado_por'    => $adminId,
                    ]
                );
                $catMap[$subData['nombre']] = $cat;
            }
        }

        // 3. Marcas
        $marcasDef = [
            ['nombre' => 'Gianna Exclusive', 'descripcion' => 'Línea nupcial y de alta costura'],
            ['nombre' => 'Salomé Fajas', 'descripcion' => 'Fajas y fajas reductoras colombianas'],
            ['nombre' => 'Pitbull Jeans', 'descripcion' => 'Jeans levantacola originales de Colombia'],
            ['nombre' => 'Dulce Veneno Brasil', 'descripcion' => 'Moda deportiva y casual brasileña'],
            ['nombre' => 'Victoria Secret & Boutique', 'descripcion' => 'Lencería fina y perfumería'],
            ['nombre' => 'Vizzano Brasil', 'descripcion' => 'Calzados confort y tacones finos'],
        ];

        $marcaMap = [];
        foreach ($marcasDef as $mDef) {
            $marca = MarcaP::firstOrCreate(
                ['nombre' => $mDef['nombre']],
                ['descripcion' => $mDef['descripcion']]
            );
            $marcaMap[$mDef['nombre']] = $marca;
        }

        // Catálogo de tallas y colores
        $tallaS = Talla::where('valor', 'S')->first() ?? Talla::first();
        $tallaM = Talla::where('valor', 'M')->first() ?? $tallaS;
        $tallaL = Talla::where('valor', 'L')->first() ?? $tallaS;
        $tallaXL = Talla::where('valor', 'XL')->first() ?? $tallaS;
        $talla36 = Talla::where('valor', '36')->first() ?? $tallaS;
        $talla37 = Talla::where('valor', '37')->first() ?? $tallaS;
        $talla38 = Talla::where('valor', '38')->first() ?? $tallaS;

        $colorBlanco = Color::whereRaw('LOWER(nombre) LIKE ?', ['%blanco%'])->first() ?? Color::first();
        $colorNegro = Color::whereRaw('LOWER(nombre) LIKE ?', ['%negro%'])->first() ?? Color::first();
        $colorRojo = Color::whereRaw('LOWER(nombre) LIKE ?', ['%rojo%'])->first() ?? Color::first();
        $colorAzul = Color::whereRaw('LOWER(nombre) LIKE ?', ['%azul%'])->first() ?? Color::first();
        $colorNude = Color::whereRaw('LOWER(nombre) LIKE ?', ['%nude%'])->orWhereRaw('LOWER(nombre) LIKE ?', ['%beige%'])->first() ?? Color::first();
        $colorDorado = Color::whereRaw('LOWER(nombre) LIKE ?', ['%dorado%'])->first() ?? Color::first();

        // 4. Productos de inventario
        $productosData = [
            // --- VESTIDOS (Piezas Únicas con Alquiler y Venta) ---
            [
                'cat' => 'Novia Corte A',
                'marca' => 'Gianna Exclusive',
                'nombre' => 'Vestido de Novia Princesa Marfil',
                'desc' => 'Vestido de novia corte princesa con bordados a mano, pedrería fina y cola catedral.',
                'tipo' => 'pieza_unica',
                'permite_alquiler' => true,
                'compra' => 350.00,
                'venta' => 1200.00,
                'alquiler' => 250.00,
                'stock_minimo' => null,
                'piezas' => [
                    ['talla' => $tallaM, 'color' => $colorBlanco, 'precio_v' => 1200.00, 'precio_a' => 250.00, 'notas' => 'Pieza exclusiva para showroom principal.'],
                    ['talla' => $tallaL, 'color' => $colorBlanco, 'precio_v' => 1250.00, 'precio_a' => 260.00, 'notas' => 'Incluye velo catedral a juego.'],
                ],
            ],
            [
                'cat' => 'Novia Sirena',
                'marca' => 'Gianna Exclusive',
                'nombre' => 'Vestido de Novia Sirena Encaje Francés',
                'desc' => 'Elegante vestido corte sirena en encaje francés con espalda descubierta.',
                'tipo' => 'pieza_unica',
                'permite_alquiler' => true,
                'compra' => 280.00,
                'venta' => 950.00,
                'alquiler' => 200.00,
                'stock_minimo' => null,
                'piezas' => [
                    ['talla' => $tallaS, 'color' => $colorBlanco, 'precio_v' => 950.00, 'precio_a' => 200.00, 'notas' => 'Ajuste entallado en cintura.'],
                ],
            ],
            [
                'cat' => 'Quinceañera',
                'marca' => 'Gianna Exclusive',
                'nombre' => 'Vestido Quinceañera Rosa Coral con Corsé',
                'desc' => 'Vestido de 15 años con corsé bordado en canutillos, falda de tul brillante y cancán.',
                'tipo' => 'pieza_unica',
                'permite_alquiler' => true,
                'compra' => 200.00,
                'venta' => 750.00,
                'alquiler' => 150.00,
                'stock_minimo' => null,
                'piezas' => [
                    ['talla' => $tallaS, 'color' => $colorRojo, 'precio_v' => 750.00, 'precio_a' => 150.00, 'notas' => 'Incluye corona y tiara decorativa.'],
                    ['talla' => $tallaM, 'color' => $colorDorado, 'precio_v' => 780.00, 'precio_a' => 160.00, 'notas' => 'Detalles en hilo de oro.'],
                ],
            ],
            [
                'cat' => 'Vestidos de Gala y Noche',
                'marca' => 'Gianna Exclusive',
                'nombre' => 'Vestido de Gala Esmeralda con Abertura',
                'desc' => 'Vestido largo de satén de seda verde esmeralda con abertura lateral y escote en V.',
                'tipo' => 'pieza_unica',
                'permite_alquiler' => true,
                'compra' => 110.00,
                'venta' => 450.00,
                'alquiler' => 90.00,
                'stock_minimo' => null,
                'piezas' => [
                    ['talla' => $tallaM, 'color' => $colorAzul, 'precio_v' => 450.00, 'precio_a' => 90.00, 'notas' => 'Ideal para graduaciones y eventos de noche.'],
                ],
            ],
            [
                'cat' => 'Velos y Tocados',
                'marca' => 'Gianna Exclusive',
                'nombre' => 'Velo Catedral Bordado con Cristales',
                'desc' => 'Velo de novia de 3 metros con aplicaciones de cristal austriaco y peineta metálica.',
                'tipo' => 'stock',
                'permite_alquiler' => true,
                'compra' => 25.00,
                'venta' => 85.00,
                'alquiler' => 30.00,
                'stock_minimo' => 2,
                'variantes' => [
                    ['talla' => $tallaS, 'color' => $colorBlanco, 'stock' => 5, 'precio' => 85.00],
                ],
            ],

            // --- FAJAS (Stock con Variantes) ---
            [
                'cat' => 'Fajas Colombianas Post-Quirúrgicas',
                'marca' => 'Salomé Fajas',
                'nombre' => 'Faja Post-Quirúrgica 3 Hileras Powernet',
                'desc' => 'Faja completa hasta la rodilla con 3 hileras de broches, forro de algodón y cierre perineal.',
                'tipo' => 'stock',
                'permite_alquiler' => false,
                'compra' => 35.00,
                'venta' => 89.00,
                'alquiler' => null,
                'stock_minimo' => 3,
                'variantes' => [
                    ['talla' => $tallaS, 'color' => $colorNude, 'stock' => 8, 'precio' => 89.00],
                    ['talla' => $tallaM, 'color' => $colorNude, 'stock' => 12, 'precio' => 89.00],
                    ['talla' => $tallaL, 'color' => $colorNegro, 'stock' => 6, 'precio' => 89.00],
                    ['talla' => $tallaXL, 'color' => $colorNegro, 'stock' => 4, 'precio' => 92.00],
                ],
            ],
            [
                'cat' => 'Cinturillas de Látex',
                'marca' => 'Salomé Fajas',
                'nombre' => 'Cinturilla Modeladora Látex Fussion',
                'desc' => 'Cinturilla deportiva de látex natural con varillas flexibles para definición de cintura.',
                'tipo' => 'stock',
                'permite_alquiler' => false,
                'compra' => 22.00,
                'venta' => 58.00,
                'alquiler' => null,
                'stock_minimo' => 4,
                'variantes' => [
                    ['talla' => $tallaS, 'color' => $colorNegro, 'stock' => 10, 'precio' => 58.00],
                    ['talla' => $tallaM, 'color' => $colorNegro, 'stock' => 15, 'precio' => 58.00],
                    ['talla' => $tallaL, 'color' => $colorRojo, 'stock' => 7, 'precio' => 58.00],
                ],
            ],

            // --- ROPA COLOMBIANA (Stock con Variantes) ---
            [
                'cat' => 'Jeans Levantacola Colombianos',
                'marca' => 'Pitbull Jeans',
                'nombre' => 'Jean Colombiano Tiro Alto 4 Botones Push-Up',
                'desc' => 'Jean levantacola con pretina ancha, control de abdomen y mezclilla strech de exportación.',
                'tipo' => 'stock',
                'permite_alquiler' => false,
                'compra' => 28.00,
                'venta' => 75.00,
                'alquiler' => null,
                'stock_minimo' => 5,
                'variantes' => [
                    ['talla' => $tallaS, 'color' => $colorAzul, 'stock' => 14, 'precio' => 75.00],
                    ['talla' => $tallaM, 'color' => $colorAzul, 'stock' => 18, 'precio' => 75.00],
                    ['talla' => $tallaL, 'color' => $colorAzul, 'stock' => 9, 'precio' => 75.00],
                ],
            ],
            [
                'cat' => 'Blusas y Tops Colombianos',
                'marca' => 'Pitbull Jeans',
                'nombre' => 'Blusa Asimétrica con Volantes y Lentejuelas',
                'desc' => 'Blusa de fiesta colombiana en tela satinada con detalles brillantes.',
                'tipo' => 'stock',
                'permite_alquiler' => false,
                'compra' => 14.00,
                'venta' => 38.00,
                'alquiler' => null,
                'stock_minimo' => 2,
                'variantes' => [
                    ['talla' => $tallaS, 'color' => $colorNegro, 'stock' => 6, 'precio' => 38.00],
                    ['talla' => $tallaM, 'color' => $colorRojo, 'stock' => 8, 'precio' => 38.00],
                ],
            ],

            // --- ROPA BRASILERA ---
            [
                'cat' => 'Leggings Deportivos Brasileros',
                'marca' => 'Dulce Veneno Brasil',
                'nombre' => 'Legging Brasilero Emana Anticelulitis',
                'desc' => 'Legging con tecnología de fibra inteligente Emana, no transparenta y moldea glúteos.',
                'tipo' => 'stock',
                'permite_alquiler' => false,
                'compra' => 20.00,
                'venta' => 52.00,
                'alquiler' => null,
                'stock_minimo' => 3,
                'variantes' => [
                    ['talla' => $tallaS, 'color' => $colorNegro, 'stock' => 10, 'precio' => 52.00],
                    ['talla' => $tallaM, 'color' => $colorAzul, 'stock' => 12, 'precio' => 52.00],
                ],
            ],

            // --- LENCERÍA Y BRASIERS ---
            [
                'cat' => 'Conjuntos de Lencería Fina',
                'marca' => 'Victoria Secret & Boutique',
                'nombre' => 'Conjunto Lencería Encaje Royale 3 Piezas',
                'desc' => 'Conjunto con bralette, panty brasilera y liguero en encaje floral importado.',
                'tipo' => 'stock',
                'permite_alquiler' => false,
                'compra' => 16.00,
                'venta' => 48.00,
                'alquiler' => null,
                'stock_minimo' => 2,
                'variantes' => [
                    ['talla' => $tallaS, 'color' => $colorRojo, 'stock' => 7, 'precio' => 48.00],
                    ['talla' => $tallaM, 'color' => $colorNegro, 'stock' => 11, 'precio' => 48.00],
                ],
            ],

            // --- CALZADOS BRASILEROS ---
            [
                'cat' => 'Tacones de Gala Brasileros',
                'marca' => 'Vizzano Brasil',
                'nombre' => 'Stiletto Glam Vizzano Taco 10cm Plantilla Confort',
                'desc' => 'Zapatos stiletto brasileros con acabado charol y plantilla acolchada premium.',
                'tipo' => 'stock',
                'permite_alquiler' => false,
                'compra' => 26.00,
                'venta' => 69.00,
                'alquiler' => null,
                'stock_minimo' => 2,
                'variantes' => [
                    ['talla' => $talla36, 'color' => $colorNude, 'stock' => 5, 'precio' => 69.00],
                    ['talla' => $talla37, 'color' => $colorNegro, 'stock' => 8, 'precio' => 69.00],
                    ['talla' => $talla38, 'color' => $colorDorado, 'stock' => 4, 'precio' => 69.00],
                ],
            ],

            // --- CARTERAS ---
            [
                'cat' => 'Carteras de Mano y Clutch',
                'marca' => 'Gianna Exclusive',
                'nombre' => 'Clutch Nupcial con Incrustaciones de Nácar',
                'desc' => 'Bolso de mano rígido para eventos de gala con cadena metálica desmontable.',
                'tipo' => 'stock',
                'permite_alquiler' => true,
                'compra' => 18.00,
                'venta' => 62.00,
                'alquiler' => 20.00,
                'stock_minimo' => 2,
                'variantes' => [
                    ['talla' => $tallaS, 'color' => $colorDorado, 'stock' => 6, 'precio' => 62.00],
                    ['talla' => $tallaS, 'color' => $colorBlanco, 'stock' => 4, 'precio' => 62.00],
                ],
            ],
        ];

        DB::transaction(function () use ($productosData, $catMap, $marcaMap, $adminId, $r2BaseUrl) {
            foreach ($productosData as $pData) {
                $categoria = $catMap[$pData['cat']] ?? null;
                $marca = $marcaMap[$pData['marca']] ?? null;

                if (!$categoria) continue;

                $barcodeProducto = BarcodeService::generarCodigoBarrasUnico();

                $producto = Producto::create([
                    'id_categoria'        => $categoria->id_categoria,
                    'id_marca'            => $marca?->id_marca,
                    'nombre_p'            => $pData['nombre'],
                    'descripcion'         => $pData['desc'],
                    'tipo_manejo'         => $pData['tipo'],
                    'permite_alquiler'    => $pData['permite_alquiler'],
                    'precio_compra'       => $pData['compra'],
                    'precio_venta_base'   => $pData['venta'],
                    'precio_alquiler_base'=> $pData['alquiler'],
                    'stock_minimo'        => $pData['stock_minimo'],
                    'activo'              => true,
                    'codigo_barras'       => $barcodeProducto,
                    'creado_por'          => $adminId,
                ]);

                // Crear 4 fotos por producto en Cloudflare R2
                $tiposFotos = ['frente', 'atras', 'costado', 'detalle'];
                foreach ($tiposFotos as $idx => $tf) {
                    FotoProducto::create([
                        'id_producto'  => $producto->id_producto,
                        'url'          => "{$r2BaseUrl}/productos/{$producto->id_producto}/{$tf}.webp",
                        'tipo_foto'    => $tf,
                        'es_principal' => ($tf === 'frente'),
                        'orden'        => $idx,
                    ]);
                }

                // Variantes (para productos por stock)
                if (isset($pData['variantes'])) {
                    foreach ($pData['variantes'] as $vData) {
                        VarianteProducto::create([
                            'id_producto'  => $producto->id_producto,
                            'id_talla'     => $vData['talla']?->id_talla,
                            'id_color'     => $vData['color']?->id_color,
                            'stock_actual' => $vData['stock'],
                            'precio_venta' => $vData['precio'],
                            'codigo_barra' => BarcodeService::generarCodigoBarrasUnico(),
                            'activo'       => true,
                        ]);
                    }
                }

                // Piezas únicas (para productos de pieza única)
                if (isset($pData['piezas'])) {
                    foreach ($pData['piezas'] as $piezaData) {
                        PiezaUnica::create([
                            'id_producto'     => $producto->id_producto,
                            'id_talla'        => $piezaData['talla']?->id_talla,
                            'id_color'        => $piezaData['color']?->id_color,
                            'estado'          => EstadoPieza::DISPONIBLE->value,
                            'precio_venta'    => $piezaData['precio_v'],
                            'precio_alquiler' => $piezaData['precio_a'],
                            'codigo_barra'    => BarcodeService::generarCodigoBarrasUnico(),
                            'notas'           => $piezaData['notas'],
                            'fecha_ingreso'   => now(),
                        ]);
                    }
                }
            }
        });

        Cache::flush();
        $this->command->info("🎉 Inventario completo generado con éxito con imágenes vinculadas a Cloudflare R2!");
    }
}
