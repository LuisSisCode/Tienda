<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Modulo\IndexModuloRequest;
use App\Http\Resources\ModuloResource;
use App\Models\Modulo;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ModuloController extends Controller
{
    /**
     * Lista todos los módulos disponibles en el sistema para la gestión de permisos.
     *
     * GET /admin/modulos
     */
    public function index(IndexModuloRequest $request): AnonymousResourceCollection
    {
        $query = Modulo::query();

        if ($request->filled('buscar')) {
            $query->where('nombre', 'ILIKE', '%' . trim($request->buscar) . '%');
        }

        $modulos = $query->orderBy('nombre', 'asc')->get();

        return ModuloResource::collection($modulos);
    }
}