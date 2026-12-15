<?php
use Illuminate\Support\Facades\DB;

$ventas = DB::table('ventas')
    ->select('id_metodo_pago', DB::raw('count(*) as count'))
    ->groupBy('id_metodo_pago')
    ->get();

foreach($ventas as $v) {
    echo "id_metodo_pago: {$v->id_metodo_pago} -> {$v->count} ventas\n";
}
