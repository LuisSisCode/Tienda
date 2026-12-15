<?php

namespace Database\Seeders;

use App\Models\Caja;
use App\Models\CategoriaFinanciero;
use App\Models\Cliente;
use App\Models\MovimientoFinanciero;
use App\Models\Producto;
use App\Models\Usuario;
use App\Models\VarianteProducto;
use App\Services\AuditoriaService;
use App\Services\CajaService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Auth;

class AuditoriaDemoSeeder extends Seeder
{
    /**
     * Ejecuta operaciones representativas para poblar la bitácora de auditoría
     * con datos directamente revisables en desarrollo local.
     */
    public function run(): void
    {
        $admin = Usuario::first();

        if (!$admin) {
            $this->command->error('Se requiere al menos un usuario en la tabla usuarios para ejecutar AuditoriaDemoSeeder.');
            return;
        }

        // Simular autenticación para que el trait Auditable capture id_usuario
        Auth::login($admin);

        // 1. Creación de un Producto y Variante (Auditoría: CREAR)
        $inventario = \App\Models\Inventario::firstOrCreate(['nombre' => 'Tienda Principal']);
        $catInv = \App\Models\CategoriaInventario::firstOrCreate(
            ['nombre' => 'Vestidos de Gala Demo'],
            ['id_inventario' => $inventario->id_inventario, 'descripcion' => 'Pruebas de auditoría']
        );

        $producto = Producto::create([
            'id_categoria'        => $catInv->id_categoria,
            'nombre_p'            => 'Vestido Gala Noche Demo Audit',
            'descripcion'         => 'Vestido de seda para pruebas de auditoría',
            'tipo_manejo'         => 'stock',
            'permite_alquiler'    => true,
            'precio_compra'       => 45.00,
            'precio_venta_base'   => 120.00,
            'precio_alquiler_base'=> 50.00,
            'stock_minimo'        => 2,
            'activo'              => true,
        ]);

        $tallaM = \App\Models\Talla::where('valor', 'M')->first();
        $colorNegro = \App\Models\Color::where('nombre', 'Negro')->first();

        $variante = VarianteProducto::create([
            'id_producto'  => $producto->id_producto,
            'id_talla'     => $tallaM?->id_talla,
            'id_color'     => $colorNegro?->id_color,
            'stock_actual' => 5,
            'codigo_barra' => 'AUD-DEMO-VAR-' . time(),
        ]);

        // 2. Modificación de Variante (Auditoría: ACTUALIZAR)
        $variante->update([
            'stock_actual' => 8,
        ]);

        // 3. Creación de Cliente (Auditoría: CREAR)
        $cliente = Cliente::create([
            'nombre'   => 'María Alejandra Auditoría',
            'telefono' => '+59171234567',
            'cedula_i' => 'V-99887766',
        ]);

        // 4. Apertura y Cierre de Caja (Auditoría Especial: ABRIR_CAJA / CIERRE_CAJA)
        $cajaService = new CajaService();
        try {
            $caja = $cajaService->abrirCaja(150.00, $admin->id_usuario, 'Apertura de demostración de auditoría');
            $cajaService->cerrarCaja(150.00, $admin->id_usuario, 'Cierre de demostración de auditoría');
        } catch (\Throwable $e) {
            // Si ya existía una caja abierta, continuar de forma tolerante
        }

        // 5. Categoría y Movimiento Financiero (Auditoría: CREAR)
        $catFin = CategoriaFinanciero::firstOrCreate(
            ['nombre' => 'Gastos Operativos Demo'],
            ['tipo' => 'egreso', 'clasificacion' => 'corriente']
        );

        MovimientoFinanciero::create([
            'id_movimiento'      => $catFin->id_movimiento,
            'id_usuario'         => $admin->id_usuario,
            'monto'              => 35.50,
            'descripcion'        => 'Compra de insumos de empaque de prueba',
            'numero_comprobante' => 'F-001294',
        ]);

        // 6. Registro de Acción Especial de Seguridad/Permisos (Auditoría Especial: CAMBIO_PERMISOS)
        AuditoriaService::registrarAccionEspecial(
            $admin->id_usuario,
            'permisos_rol_modulo',
            1,
            'CAMBIO_PERMISOS',
            ['puede_revertir' => false],
            ['puede_revertir' => true]
        );
    }
}
