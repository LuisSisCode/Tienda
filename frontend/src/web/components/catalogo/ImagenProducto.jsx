
import SafeImage from '@/web/components/ui/SafeImage';
import { cn } from '@/web/lib/cn';

/**
 * Componente envoltorio de compatibilidad que delega en SafeImage
 * para proveer optimización automática con next/image y fallback con DressPlaceholder.
 */
export default function ImagenProducto({ src, alt, className = '', fit = 'cover' }) {
    return (
        <SafeImage
            src={src}
            alt={alt}
            fill
            fit={fit}
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className={cn('object-cover object-top', className)}
        />
    );
}
