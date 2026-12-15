import { Link } from 'react-router-dom';
import { cn } from '@/web/lib/cn';

const VARIANTES = {
  primario:
    'bg-brand text-white shadow-lg shadow-brand/25 hover:bg-brand-dark',
  contorno:
    'border border-brand text-brand bg-transparent hover:bg-brand hover:text-white',
  esmerilado:
    'bg-white/80 backdrop-blur-md border border-cobre/40 text-charcoal hover:bg-white hover:border-cobre',
  oscuro: 'bg-charcoal text-white hover:bg-charcoal-deep',
  whatsapp:
    'bg-whatsapp text-white shadow-lg shadow-whatsapp/25 hover:bg-whatsapp-dark',
  fantasma: 'text-charcoal hover:text-brand',
};

const TAMANOS = {
  sm: 'text-[11px] px-4 py-2 gap-1.5',
  md: 'text-sm px-6 py-3 gap-2',
  lg: 'text-sm px-9 py-4 gap-2',
};

/**
 * Botón polimórfico: se renderiza como <Link>, <a> o <button>
 * según reciba href interno, href externo, o solo onClick.
 */
export default function Boton({
  children,
  href,
  variante = 'primario',
  tamano = 'md',
  className,
  externo = false,
  ...rest
}) {
  const clases = cn(
    'inline-flex items-center justify-center rounded-full font-bold uppercase tracking-wider',
    'transition-all duration-200 cursor-pointer',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2',
    'disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-brand',
    VARIANTES[variante] ?? VARIANTES.primario,
    TAMANOS[tamano] ?? TAMANOS.md,
    className
  );

  const esExterno = externo || (typeof href === 'string' && /^https?:\/\//.test(href));

  if (href && esExterno) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={clases}
        {...rest}
      >
        {children}
      </a>
    );
  }

  if (href) {
    return (
      <Link
      to={href} className={clases} {...rest}>
        {children}
      </Link>
    );
  }

  return (
    <button type="button" className={clases} {...rest}>
      {children}
    </button>
  );
}

