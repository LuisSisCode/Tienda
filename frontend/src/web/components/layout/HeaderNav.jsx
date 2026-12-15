import { Link } from 'react-router-dom';
import { NAV_PRINCIPAL } from '@/web/config/navigation';
import { cn } from '@/web/lib/cn';

/**
 * Determina si un enlace del nav corresponde a la ruta actual.
 */
export function esRutaActiva(href, pathname) {
    if (!href || href === '#') return false;
    if (href === '/') return pathname === '/';
    if (href.startsWith('/#')) return pathname === '/';
    return pathname.startsWith(href);
}

export default function HeaderNav({ pathname, className }) {
    const manejarClick = (e, href) => {
        if (href.includes('#')) {
            const hash = href.split('#')[1];
            if (pathname === '/') {
                e.preventDefault();
                const elemento = document.getElementById(hash);
                if (elemento) {
                    elemento.scrollIntoView({ behavior: 'smooth' });
                    window.history.pushState(null, '', href);
                }
            }
        }
    };

    return (
        <nav
            aria-label="Navegación principal"
            className={cn('flex items-center gap-8', className)}
        >
            {NAV_PRINCIPAL.map(({ nombre, href }) => {
                const activo = esRutaActiva(href, pathname);

                return (
                    <Link
                        key={nombre}
                        to={href}
                        onClick={(e) => manejarClick(e, href)}
                        aria-current={activo ? 'page' : undefined}
                        className={cn(
                            'group relative py-1 text-[15px] transition-colors',
                            activo
                                ? 'font-semibold text-brand'
                                : 'font-medium text-charcoal hover:text-brand'
                        )}
                    >
                        {nombre}

                        {/* Subrayado animado desde el centro */}
                        <span
                            aria-hidden="true"
                            className={cn(
                                'absolute -bottom-0.5 left-0 h-[2px] w-full origin-center rounded-full bg-brand',
                                'transition-transform duration-300',
                                activo ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                            )}
                        />
                    </Link>
                );
            })}
        </nav>
    );
}

