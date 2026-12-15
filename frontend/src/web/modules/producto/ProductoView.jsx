import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Plus, Minus, Share2, Check } from 'lucide-react';
import GaleriaProducto from './components/GaleriaProducto';
import SelectorUnidad from './components/SelectorUnidad';
import CarruselNovedades from '@/web/components/catalogo/CarruselNovedades';
import Badge from '@/web/components/ui/Badge';
import { formatearBs } from '@/web/lib/catalogo';

export default function ProductoView({ product, recomendados = [] }) {
  const [acordeonAbierto, setAcordeonAbierto] = useState(null); // 'cambios' | 'envios' | 'tallas' | null
  const [copiado, setCopiado] = useState(false);

  if (!product) return null;

  const tieneAlquiler = product.opciones?.some((o) => o.permiteAlquiler) ?? false;
  const tieneDescuento =
    product.precioOriginal &&
    Number(product.precioOriginal) > Number(product.precioVenta);

  const alternarAcordeon = (clave) => {
    setAcordeonAbierto((prev) => (prev === clave ? null : clave));
  };

  const alCompartir = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: product.nombre,
          url: window.location.href,
        });
      } catch (e) {
        // Ignorar cancelación del diálogo nativo
      }
    } else {
      try {
        await navigator.clipboard.writeText(window.location.href);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2000);
      } catch (e) {}
    }
  };

  return (
    <div className="w-full bg-surface py-4 sm:py-8 font-sans">
      <div className="w-full px-4 sm:px-8 lg:px-12 xl:px-16">
        {/* ── 1. BREADCRUMB SUPERIOR (Inicio > Categoría > Subcategoría) ────────────── */}
        <nav
          aria-label="Breadcrumb"
          className="mb-6 flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-muted-strong border-b border-cobre/15 pb-3.5 select-none"
        >
          <Link
            to={
              typeof window !== 'undefined' && sessionStorage.getItem('gianna_inicio_scroll_section')
                ? `/#${sessionStorage.getItem('gianna_inicio_scroll_section')}`
                : product?.categoriaSlug?.toLowerCase().includes('faja') ||
                  product?.categoria?.toLowerCase().includes('faja')
                ? '/#seccion-fajas'
                : '/'
            }
            className="hover:text-brand transition-colors"
          >
            Inicio
          </Link>
          <ChevronRight size={13} className="text-cobre/60 shrink-0" />
          {product.categoria && (
            <>
              <Link
                to={`/catalogo?cat=${encodeURIComponent(product.categoriaSlug || '')}`}
                className="hover:text-brand transition-colors"
              >
                {product.categoria}
              </Link>
              <ChevronRight size={13} className="text-cobre/60 shrink-0" />
            </>
          )}
          {product.subcategoria && (
            <>
              <Link
                to={`/catalogo?cat=${encodeURIComponent(product.categoriaSlug || '')}&sub=${encodeURIComponent(product.subcategoriaSlug || '')}`}
                className="hover:text-brand transition-colors"
              >
                {product.subcategoria}
              </Link>
              <ChevronRight size={13} className="text-cobre/60 shrink-0" />
            </>
          )}
          <span className="text-charcoal font-semibold truncate max-w-[200px] sm:max-w-none">
            {product.nombre}
          </span>
        </nav>

        {/* ── 2. LAYOUT PRINCIPAL DE 2 COLUMNAS (Galería Izquierda + Detalles Derecha) ── */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Columna Izquierda: Galería de Fotos (2 fotos lado a lado en desktop) */}
          <div className="md:col-span-7 lg:col-span-7 w-full">
            <GaleriaProducto
              fotos={product.fotos}
              nombre={product.nombre}
              tieneAlquiler={tieneAlquiler}
              precioVenta={product.precioVenta}
              precioOriginal={product.precioOriginal}
            />
          </div>

          {/* Columna Derecha: Información del Producto y Selección */}
          <div className="md:col-span-5 lg:col-span-5 flex flex-col justify-start">
            {/* Categoría y Badges */}
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-bold uppercase tracking-widest text-cobre">
                {product.categoria}
              </span>
              {product.esNuevo && <Badge variante="cobre">Nuevo</Badge>}
              {tieneAlquiler && <Badge variante="marca">Alquiler</Badge>}
            </div>

            {/* Nombre del Producto: Mayúsculas, bold, sans (~22-26px) */}
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold uppercase tracking-wide text-charcoal leading-tight font-sans">
              {product.nombre}
            </h1>

            {/* Descripción del producto */}
            {product.descripcion && (
              <p className="mt-4 text-xs sm:text-sm leading-relaxed text-muted-strong font-sans">
                {product.descripcion}
              </p>
            )}

            {/* Selector de Talle, Color, Modalidad y Botón Comprar */}
            <SelectorUnidad
              product={product}
              opciones={product.opciones}
              tipoTalla={product.tipoTalla || 'Talle'}
            />

            {/* ── 3. ACORDEONES INFORMATIVOS (Estilo Patrón + / −) ───────────────────── */}
            <div className="mt-8 border-t border-cobre/20 divide-y divide-cobre/15">
              {/* Acordeón 1: Cambios y Devoluciones */}
              <div className="py-3.5">
                <button
                  type="button"
                  onClick={() => alternarAcordeon('cambios')}
                  className="flex w-full items-center justify-between text-xs sm:text-sm font-bold uppercase tracking-wider text-charcoal hover:text-brand transition-colors cursor-pointer"
                >
                  <span>Cambios y Devoluciones</span>
                  {acordeonAbierto === 'cambios' ? (
                    <Minus size={16} className="text-cobre shrink-0" />
                  ) : (
                    <Plus size={16} className="text-cobre shrink-0" />
                  )}
                </button>
                {acordeonAbierto === 'cambios' && (
                  <div className="mt-3 text-xs leading-relaxed text-muted-strong space-y-1.5 animate-fade-in">
                    <p>• Podés solicitar el cambio de tu prenda en un plazo de hasta 7 días tras recibir tu compra.</p>
                    <p>• Las prendas deben conservarse sin uso, con etiqueta original y en perfecto estado.</p>
                    <p>• Los cambios se pueden coordinar de forma presencial en tienda o vía envío de encomienda.</p>
                  </div>
                )}
              </div>

              {/* Acordeón 2: Envíos y Entregas */}
              <div className="py-3.5">
                <button
                  type="button"
                  onClick={() => alternarAcordeon('envios')}
                  className="flex w-full items-center justify-between text-xs sm:text-sm font-bold uppercase tracking-wider text-charcoal hover:text-brand transition-colors cursor-pointer"
                >
                  <span>Envíos y Entregas</span>
                  {acordeonAbierto === 'envios' ? (
                    <Minus size={16} className="text-cobre shrink-0" />
                  ) : (
                    <Plus size={16} className="text-cobre shrink-0" />
                  )}
                </button>
                {acordeonAbierto === 'envios' && (
                  <div className="mt-3 text-xs leading-relaxed text-muted-strong space-y-1.5 animate-fade-in">
                    <p>• Realizamos despachos a todo el país coordinando directamente el transporte por WhatsApp.</p>
                    <p>• En Yapacaní podés retirar personalmente en nuestra tienda física o solicitar delivery local.</p>
                  </div>
                )}
              </div>

              {/* Acordeón 3: Guía de Tallas y Medidas */}
              <div className="py-3.5">
                <button
                  type="button"
                  onClick={() => alternarAcordeon('tallas')}
                  className="flex w-full items-center justify-between text-xs sm:text-sm font-bold uppercase tracking-wider text-charcoal hover:text-brand transition-colors cursor-pointer"
                >
                  <span>Guía de Tallas y Medidas</span>
                  {acordeonAbierto === 'tallas' ? (
                    <Minus size={16} className="text-cobre shrink-0" />
                  ) : (
                    <Plus size={16} className="text-cobre shrink-0" />
                  )}
                </button>
                {acordeonAbierto === 'tallas' && (
                  <div className="mt-3 text-xs leading-relaxed text-muted-strong space-y-1.5 animate-fade-in">
                    <p>• Nuestras fajas colombianas y ropa brasilera cuentan con horma estilizada de alta definición.</p>
                    <p>• Si tenés dudas con tu talle exacto en centímetros (busto, cintura, cadera), escribinos por WhatsApp y te asesoramos al instante.</p>
                  </div>
                )}
              </div>
            </div>

            {/* ── 4. BOTÓN COMPARTIR CON ÍCONO ────────────────────────────────────── */}
            <div className="mt-6 pt-4 border-t border-cobre/15 flex items-center justify-between">
              <button
                type="button"
                onClick={alCompartir}
                className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-strong hover:text-brand transition-colors cursor-pointer"
              >
                {copiado ? (
                  <>
                    <Check size={16} className="text-whatsapp" />
                    <span className="text-whatsapp">¡Enlace copiado!</span>
                  </>
                ) : (
                  <>
                    <Share2 size={16} />
                    <span>Compartir prenda</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* ── 5. SECCIÓN DE PRENDAS RELACIONADAS ("TAMBIÉN TE PUEDE INTERESAR") ────────── */}
        {recomendados.length > 0 && (
          <div className="mt-16 sm:mt-24 border-t border-cobre/15 pt-10 sm:pt-14">
            <div className="mb-6 sm:mb-8">
              <h2 className="text-xl sm:text-2xl lg:text-3xl font-bold uppercase tracking-wide text-charcoal font-sans">
                TAMBIÉN TE PUEDE INTERESAR
              </h2>
            </div>
            <CarruselNovedades productos={recomendados} variante="minimal" />
          </div>
        )}
      </div>
    </div>
  );
}
