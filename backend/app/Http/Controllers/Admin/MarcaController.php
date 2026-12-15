<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Marca\StoreMarcaRequest;
use App\Models\MarcaP;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

class MarcaController extends Controller
{
    private const CACHE_KEY = 'admin:marcas:all';

    /**
     * Listar marcas activas.
     * La autorización está cubierta por check_permission:Inventario,puede_ver en la ruta.
     */
    public function index(): JsonResponse
    {
        $marcas = Cache::remember(self::CACHE_KEY, 3600, function () {
            return MarcaP::orderBy('nombre', 'asc')
                ->get()
                ->map(fn ($m) => [
                    'id'          => $m->id_marca,
                    'nombre'      => $m->nombre,
                    'descripcion' => $m->descripcion,
                ])
                ->values()
                ->all();
        });

        return response()->json($marcas);
    }

    /**
     * Crear una nueva marca al vuelo.
     * La autorización está cubierta por check_permission:Inventario,puede_crear en la ruta.
     */
    public function store(StoreMarcaRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $marca = MarcaP::create([
            'nombre'      => trim($validated['nombre']),
            'descripcion' => isset($validated['descripcion']) ? trim($validated['descripcion']) : null,
        ]);

        Cache::forget(self::CACHE_KEY);

        return response()->json([
            'success' => true,
            'message' => 'Marca creada exitosamente.',
            'data'    => [
                'id'          => $marca->id_marca,
                'nombre'      => $marca->nombre,
                'descripcion' => $marca->descripcion,
            ],
        ], 201);
    }
}

