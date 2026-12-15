export default function GrillaEsqueleto({ cantidad = 8 }) {
    return (
        <div
            className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            aria-hidden="true"
        >
            {Array.from({ length: cantidad }).map((_, indice) => (
                <div key={indice} className="overflow-hidden rounded-2xl bg-white shadow-sm">
                    <div className="aspect-3/4 animate-pulse bg-gray-200" />
                    <div className="space-y-3 p-5">
                        <div className="h-2.5 w-1/3 animate-pulse rounded bg-gray-200" />
                        <div className="h-4 w-4/5 animate-pulse rounded bg-gray-200" />
                        <div className="flex items-center justify-between pt-3">
                            <div className="h-5 w-16 animate-pulse rounded bg-gray-200" />
                            <div className="h-8 w-28 animate-pulse rounded-full bg-gray-200" />
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
}