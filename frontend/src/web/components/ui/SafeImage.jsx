import { useState, useEffect, useRef } from 'react';
import DressPlaceholder from './DressPlaceholder';
import { cn } from '@/web/lib/cn';

/**
 * Imagen con red de seguridad: muestra un shimmer mientras carga y cae
 * al DressPlaceholder si la URL falla o no existe.
 *
 * FIX: Evita la condición de carrera donde imágenes cacheadas nunca disparan
 * onLoad (quedando con opacity-0 para siempre). Se usa un ref para detectar
 * si la imagen ya está cargada al momento de montarse.
 */
export default function SafeImage({
  src,
  fallbackSrc = null,
  alt = '',
  className,
  fit = 'cover',
  priority = false,
  width,
  height,
  placeholderProps = {},
}) {
  const imgRef = useRef(null);

  function resolverSrc(rawSrc) {
    if (!rawSrc) return '';
    // Solo reescribir URLs de almacenamiento LOCAL (no tocar URLs externas como R2)
    if (rawSrc.startsWith('http://localhost/storage/')) {
      return rawSrc.replace('http://localhost/storage/', 'http://127.0.0.1:8000/storage/');
    }
    if (rawSrc.startsWith('/storage/')) {
      return `http://127.0.0.1:8000${rawSrc}`;
    }
    return rawSrc;
  }

  const srcResuelto = resolverSrc(src || fallbackSrc || '');

  const [imgSrc, setImgSrc] = useState(srcResuelto);
  const [fallo, setFallo] = useState(!srcResuelto);
  const [cargando, setCargando] = useState(Boolean(srcResuelto));

  useEffect(() => {
    const nextSrc = resolverSrc(src || fallbackSrc || '');
    setImgSrc(nextSrc);
    setFallo(!nextSrc);
    if (nextSrc) {
      setCargando(true);
    } else {
      setCargando(false);
    }
  }, [src, fallbackSrc]);

  // FIX: Si la imagen ya está cacheada/cargada al montarse, onLoad no dispara.
  // Verificamos con el ref inmediatamente después de que el DOM se monta.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setCargando(false);
    }
  });

  const handleOnError = () => {
    if (imgSrc && fallbackSrc && imgSrc !== fallbackSrc) {
      setImgSrc(resolverSrc(fallbackSrc));
      setCargando(true);
    } else {
      setFallo(true);
      setCargando(false);
    }
  };

  const handleOnLoad = () => {
    setCargando(false);
  };

  if (!imgSrc || fallo) {
    return (
      <DressPlaceholder
        className={cn('w-full h-full', className)}
        {...placeholderProps}
      />
    );
  }

  const usarFill = !width || !height;

  return (
    <>
      {cargando && (
        <div
          className="absolute inset-0 bg-surface-alt animate-pulse z-0"
          aria-hidden="true"
        />
      )}
      <img
        ref={imgRef}
        src={imgSrc}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        onError={handleOnError}
        onLoad={handleOnLoad}
        className={cn(
          usarFill ? 'absolute inset-0 w-full h-full' : '',
          fit === 'contain' ? 'object-contain' : 'object-cover',
          'transition-opacity duration-300',
          cargando ? 'opacity-0' : 'opacity-100',
          className
        )}
        style={!usarFill && width && height ? { width: `${width}px`, height: `${height}px` } : undefined}
      />
    </>
  );
}
