import { useConfiguracion } from '@/web/components/providers/ConfiguracionProvider';

function InstagramIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function FacebookIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  );
}

function TikTokIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5 2.59 2.59 0 1 1 .77-5.06V9.69a5.68 5.68 0 1 0 4.9 5.63V9.01a7.35 7.35 0 0 0 4.29 1.38V7.3a4.28 4.28 0 0 1-3.22-1.48Z" />
    </svg>
  );
}

function YoutubeIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
    </svg>
  );
}

/**
 * @param {'xl'|'full'} forma  Rectangular redondeado (footer) o círculo (contacto).
 */
export default function RedesSociales({ forma = 'xl', className = '' }) {
  const config = useConfiguracion();

  const redes = [
    {
      nombre: 'Instagram',
      href: config.instagram,
      Icono: InstagramIcon,
      clase: 'bg-linear-to-tr from-amber-500 via-pink-600 to-purple-600',
    },
    {
      nombre: 'Facebook',
      href: config.facebook,
      Icono: FacebookIcon,
      clase: 'bg-[#1877F2]',
    },
    {
      nombre: 'TikTok',
      href: config.tiktok,
      Icono: TikTokIcon,
      clase: 'bg-black ring-1 ring-white/15',
    },
    {
      nombre: 'YouTube',
      href: config.youtube,
      Icono: YoutubeIcon,
      clase: 'bg-[#FF0000]',
    },
  ].filter((red) => Boolean(red.href));

  if (redes.length === 0) return null;

  const radio = forma === 'full' ? 'rounded-full' : 'rounded-xl';

  return (
    <div className={`flex gap-3 ${className}`}>
      {redes.map(({ nombre, href, Icono, clase }) => (
        <a
          key={nombre}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={nombre}
          title={nombre}
          className={`flex h-11 w-11 min-h-11 min-w-11 items-center justify-center text-white transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none ${radio} ${clase}`}
        >
          <Icono size={18} aria-hidden="true" />
        </a>
      ))}
    </div>
  );
}
