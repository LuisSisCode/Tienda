<?php

namespace App\Models;

use App\Enums\TipoManejoProducto;
use App\Models\Concerns\Auditable;
use App\Models\Concerns\HasCustomTimestamps;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Producto extends Model
{
    use HasFactory;
    use HasCustomTimestamps;
    use Auditable;

    protected $table = 'productos';
    protected $primaryKey = 'id_producto';

    public $timestamps = false;

    const CREATED_AT = 'creado_en';
    const UPDATED_AT = 'actualizado_en';

    protected $fillable = [
        'id_categoria',
        'nombre_p',
        'descripcion',
        'codigo_barras',
        'id_marca',
        'tipo_manejo',
        'permite_alquiler',
        'precio_compra',
        'precio_venta_base',
        'precio_alquiler_base',
        'stock_minimo',
        'activo',
        'creado_por',
        'actualizado_por',
    ];

    protected $casts = [
        'tipo_manejo' => TipoManejoProducto::class,
        'id_marca' => 'integer',
        'permite_alquiler' => 'boolean',
        'precio_compra' => 'decimal:2',
        'precio_venta_base' => 'decimal:2',
        'precio_alquiler_base' => 'decimal:2',
        'activo' => 'boolean',
        'creado_en' => 'datetime',
        'actualizado_en' => 'datetime',
    ];

    /**
     * Relation with Categoria.
     */
    public function categoria()
    {
        return $this->belongsTo(CategoriaInventario::class, 'id_categoria', 'id_categoria');
    }

    /**
     * Relation with Creador.
     */
    public function creador()
    {
        return $this->belongsTo(Usuario::class, 'creado_por', 'id_usuario');
    }

    /**
     * Relation with Actualizador.
     */
    public function actualizador()
    {
        return $this->belongsTo(Usuario::class, 'actualizado_por', 'id_usuario');
    }

    /**
     * Relation with Variantes.
     */
    public function variantes()
    {
        return $this->hasMany(VarianteProducto::class, 'id_producto', 'id_producto');
    }

    /**
     * Relation with Piezas Unicas.
     */
    public function piezasUnicas()
    {
        return $this->hasMany(PiezaUnica::class, 'id_producto', 'id_producto');
    }

    /**
     * Relation with Fotos.
     */
    public function fotos()
    {
        return $this->hasMany(FotoProducto::class, 'id_producto', 'id_producto');
    }

    /**
     * Relation with Detalles Compra.
     */
    public function detallesCompra()
    {
        return $this->hasMany(DetalleCompra::class, 'id_producto', 'id_producto');
    }

    /**
     * Relation with Marca.
     */
    public function marca()
    {
        return $this->belongsTo(MarcaP::class, 'id_marca', 'id_marca');
    }
}
