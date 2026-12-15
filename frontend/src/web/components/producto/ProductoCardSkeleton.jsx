import { cn } from '@/web/lib/cn';

/** Esqueleto con las mismas proporciones que ProductoCard, para evitar saltos de layout. */
export default function ProductoCardSkeleton({ className }) {
    return (
        <div
            aria-hidden="true"
            className={cn(
                'flex flex-col overflow-hidden rounded-2xl border border-cobre/15 bg-surface shadow-sm',
                className
            )}
        >
            <div className="aspect-3/4 w-full animate-pulse bg-surface-alt" />

            <div className="flex flex-col gap-3 p-5">
                <div className="h-2.5 w-20 animate-pulse rounded bg-surface-alt" />
                <div className="h-4 w-full animate-pulse rounded bg-surface-alt" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-surface-alt" />

                <div className="mt-3 flex items-center justify-between">
                    <div className="h-5 w-20 animate-pulse rounded bg-surface-alt" />
                    <div className="h-8 w-24 animate-pulse rounded-full bg-surface-alt" />
                </div>
            </div>
        </div>
    );
}
