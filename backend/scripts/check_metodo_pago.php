<?php
use Illuminate\Support\Facades\DB;

$metodos = DB::table('metodo_pago')->orderBy('id_metodo_p')->get();
foreach($metodos as $m) {
    echo "[{$m->id_metodo_p}] {$m->nombre} | activo=" . ($m->activo ? 'true' : 'false') . "\n";
}
echo "Total: " . count($metodos) . " métodos\n";
