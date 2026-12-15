<?php
require 'vendor/autoload.php';
$app = require_once 'bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Models\FotoProducto;

$fotos = FotoProducto::take(10)->get();
echo "=== FOTOS PRODUCTO SAMPLE ===\n";
foreach ($fotos as $f) {
    echo "ID Foto: {$f->id_foto} | ID Producto: {$f->id_producto} | ID Variante: {$f->id_variante} | ID Pieza: {$f->id_pieza} | URL: {$f->url}\n";
}
