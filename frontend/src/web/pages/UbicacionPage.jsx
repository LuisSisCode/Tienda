import React, { useState, useEffect, useRef } from 'react';
import { MapPin, Clock, MessageCircle, Navigation, Store, Maximize2 } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useConfiguracion } from '@/web/components/providers/ConfiguracionProvider';
import { linkWhatsApp } from '@/web/lib/whatsapp';
import { SITE } from '@/web/config/site';

/**
 * Página pública de Ubicación y Sucursal ("Dónde nos encontramos"):
 * - Mapa satelital interactivo HD con Leaflet (Capa Híbrida Satélite + Calles).
 * - Marcador rojo de ubicación con el nombre "Gianna Moda" anclado directamente a las coordenadas.
 * - Coordenadas exactas: -17.4039167, -63.8840000 (17°24'14.1"S 63°53'02.4"W / Gianna Moda).
 * - Enlace directo a navegación por Google Maps GPS.
 */
export default function UbicacionPage() {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);

  useEffect(() => {
    document.title = "Dónde Encontrarnos - Tienda Física | Gianna Moda";
  }, []);

  const configuracion = useConfiguracion() || {};
  const direccion = configuracion.direccion || 'B/24 de Junio, C. Junín, Villa Yapacaní';
  const horario = configuracion.horario_atencion || 'Lunes a Domingo: 07:00 - 23:00';
  const telefono = configuracion.telefono || '+591 78328419';

  const [esFullscreen, setEsFullscreen] = useState(false);

  const linkWa = linkWhatsApp(
    telefono,
    '¡Hola! Quisiera consultar cómo llegar a la tienda de Gianna Moda.'
  );

  // Coordenadas exactas de Gianna Moda
  const LAT = -17.4039167;
  const LNG = -63.8840000;

  // URL exacta de navegación GPS en Google Maps
  const googleMapsUrl = `https://www.google.com/maps?q=${LAT},${LNG}`;

  // Inicializar mapa satelital interactivo con Leaflet
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    // Crear mapa interactivo centrado en Gianna Moda con zoom profundo
    const map = L.map(mapContainerRef.current, {
      center: [LAT, LNG],
      zoom: 19,
      minZoom: 14,
      maxZoom: 21,
      zoomControl: true,
      attributionControl: false,
    });

    // Capa Satelital Híbrida de Alta Definición (Google Satélite + Calles)
    // Sin marcas de agua, soporte hasta zoom 21 y máxima resolución en Yapacaní
    L.tileLayer('https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
      maxZoom: 21,
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    }).addTo(map);

    // Ícono rojo de ubicación con el nombre "Gianna Moda" arriba
    const pinHtml = `
      <div style="display:flex; flex-direction:column; align-items:center; transform: translate(-50%, -100%); cursor:pointer;">
        <div style="background:#800020; color:#fff; font-family:sans-serif; font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px; padding:3px 10px; border-radius:12px; box-shadow:0 3px 10px rgba(0,0,0,0.4); border:1.5px solid #fff; white-space:nowrap; margin-bottom:3px; display:flex; align-items:center; gap:4px;">
          <span>🛍️</span>
          <span>Gianna Moda</span>
        </div>
        <svg width="34" height="44" viewBox="0 0 24 32" fill="none" style="filter: drop-shadow(0 3px 6px rgba(0,0,0,0.45));">
          <path d="M12 0C5.372 0 0 5.372 0 12c0 9 12 20 12 20s12-11 12-20c0-6.628-5.372-12-12-12z" fill="#E53935"/>
          <circle cx="12" cy="11" r="5" fill="#FFFFFF"/>
        </svg>
      </div>
    `;

    const customIcon = L.divIcon({
      html: pinHtml,
      className: 'gianna-boutique-pin',
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });

    const marker = L.marker([LAT, LNG], { icon: customIcon }).addTo(map);

    marker.bindPopup(`
      <div style="font-family:sans-serif; padding:4px;">
        <strong style="color:#800020; font-size:13px; display:block; margin-bottom:2px;">Gianna Moda</strong>
        <span style="font-size:11px; color:#555;">Villa Yapacaní · Atención Presencial</span>
      </div>
    `);

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  const toggleFullscreen = () => {
    setEsFullscreen((prev) => !prev);
    setTimeout(() => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize();
      }
    }, 300);
  };

  return (
    <>
      <title>{`Ubicación y Sucursal — ${SITE.nombre}`}</title>
      <meta
        name="description"
        content="Vení a conocer nuestra tienda física en Villa Yapacaní. Te esperamos con asesoramiento personalizado en fajas colombianas y moda exclusiva."
      />

      <div className="w-full bg-surface min-h-screen py-10 sm:py-16 font-sans">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-12">
          {/* Header de la Página */}
          <div className="text-center max-w-3xl mx-auto mb-12 sm:mb-16">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-muted-strong block mb-2">
              NUESTRA TIENDA FÍSICA
            </span>
            <h2
              className="text-charcoal text-3xl sm:text-4xl lg:text-5xl font-bold uppercase tracking-tight font-serif"
              style={{ fontFamily: 'var(--font-serif, "Playfair Display", serif)' }}
            >
              Dónde Nos Encontramos
            </h2>
            <div className="h-0.5 w-16 bg-cobre mx-auto my-4 rounded-full" />
            <p className="text-muted-strong text-sm sm:text-base leading-relaxed">
              Te esperamos en nuestra sucursal para brindarte un asesoramiento personalizado, probarte nuestras prendas y encontrar la faja perfecta para vos.
            </p>
          </div>

          {/* Grid Principal: Mapa e Información */}
          <div className="grid-cols-1 gap-8 lg:gap-12 items-start">
            {/* Columna Izquierda (7 Cols): Componente Mapa Estilo Mapcn */}
            <div className="lg:col-span-7 flex flex-col space-y-4">
              <div
                className={`relative w-full overflow-hidden border border-cobre/25 rounded-2xl shadow-lg transition-all duration-300 ${esFullscreen
                  ? 'fixed inset-4 z-[60] h-[calc(100vh-2rem)] w-[calc(100vw-2rem)] rounded-2xl shadow-2xl bg-surface'
                  : 'aspect-[4/3] sm:aspect-[16/10] bg-surface-alt'
                  }`}
              >
                {/* Contenedor del mapa satelital interactivo Leaflet */}
                <div
                  ref={mapContainerRef}
                  className="w-full h-full z-0"
                  style={{ minHeight: '380px' }}
                />

                {/* ── Controles flotantes de Mapa estilo Mapcn (MapControl) ── */}
                <div className="absolute top-4 right-4 z-20 flex flex-col gap-1.5 bg-surface/90 backdrop-blur-md p-1.5 rounded-xl border border-cobre/20 shadow-md">
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    title={esFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                    className="w-8 h-8 rounded-lg bg-surface hover:bg-surface-alt flex items-center justify-center text-charcoal font-bold transition-colors cursor-pointer"
                  >
                    <Maximize2 size={15} />
                  </button>
                </div>

                {/* ── Marcador / Popup Badge de Boutique en el Mapa estilo Mapcn ── */}
                <div className="absolute bottom-4 left-4 z-20 bg-surface/95 backdrop-blur-md p-3 sm:p-3.5 rounded-xl border border-cobre/25 shadow-xl flex items-center gap-3">
                  <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-brand text-white shrink-0 shadow-md">
                    <Store size={20} />
                    <span className="absolute -top-0.5 -right-0.5 flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
                    </span>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-charcoal block uppercase tracking-wider">
                      Gianna Moda
                    </span>
                    <span className="text-[11px] text-muted font-medium block">
                      Villa Yapacaní · Atención Presencial
                    </span>
                  </div>
                </div>
              </div>

              {/* Botón GPS Principal en Google Maps */}
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2.5 w-full bg-brand hover:bg-brand-dark text-white py-4 px-6 rounded-xl font-bold text-xs sm:text-sm uppercase tracking-wider shadow-md transition-all duration-300 active:scale-[0.99] cursor-pointer"
              >
                <Navigation size={18} />
                <span>Abrir en Google Maps GPS</span>
              </a>
            </div>

            {/* Columna Derecha (5 Cols): Tarjetas de Información */}
            <div className="grid grid-cols-1 lg:grid-cols-3 py-6 gap-6 items-start">
              {/* Tarjeta 1: Dirección Física */}
              <div className="bg-surface-alt/70 p-6 sm:p-7 rounded-2xl border border-cobre/20 shadow-2xs hover:border-cobre/40 transition-colors h-full">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-cobre/15 text-brand shrink-0">
                    <MapPin size={22} />
                  </div>
                  <div className="flex-1">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-muted mb-1">
                      Dirección de la Tienda
                    </h2>
                    <p className="text-base sm:text-lg font-bold text-charcoal leading-snug">
                      {direccion}
                    </p>
                    <p className="text-xs text-muted mt-1">
                      Contamos con ambiente climatizado y probadores privados.
                    </p>
                  </div>
                </div>
              </div>

              {/* Tarjeta 2: Horarios de Atención */}
              <div className="bg-surface-alt/70 p-6 sm:p-7 rounded-2xl border border-cobre/20 shadow-2xs hover:border-cobre/40 transition-colors h-full">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-cobre/15 text-brand shrink-0">
                    <Clock size={22} />
                  </div>
                  <div className="flex-1">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-muted mb-1">
                      Horarios de Atención
                    </h2>
                    <p className="text-base sm:text-lg font-bold text-charcoal leading-snug">
                      {horario}
                    </p>
                    <p className="text-xs text-muted mt-1">
                      Atención continua para tu mayor comodidad.
                    </p>
                  </div>
                </div>
              </div>

              {/* Tarjeta 3: Contacto & Asesoramiento WhatsApp */}
              <div className="bg-surface-alt/70 p-6 sm:p-7 rounded-2xl border border-cobre/20 shadow-2xs hover:border-cobre/40 transition-colors h-full">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-cobre/15 text-brand shrink-0">
                    <MessageCircle size={22} />
                  </div>
                  <div className="flex-1">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-muted mb-1">
                      Consultas & Reservas
                    </h2>
                    <p className="text-base sm:text-lg font-bold text-charcoal leading-snug">
                      {telefono}
                    </p>

                    {linkWa && (
                      <a
                        href={linkWa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 mt-3 text-xs font-bold uppercase tracking-wider text-brand hover:text-brand-dark transition-colors cursor-pointer"
                      >
                        <MessageCircle size={15} />
                        <span>Escribir por WhatsApp ahora →</span>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
