import React from 'react';
import Spinner from './Spinner';

/**
 * Reusable Data Table Component
 * 
 * @param {Object} props
 * @param {Array<string | { key?: string, label: React.ReactNode, align?: 'left'|'center'|'right', className?: string }>} props.headers - Header configuration
 * @param {boolean} [props.loading=false] - Show loading state overlay/spinner
 * @param {boolean} [props.isEmpty=false] - Show empty state if no rows exist
 * @param {React.ReactNode} [props.emptyState] - Custom empty state component
 * @param {React.ReactNode} props.children - Table body rows (tbody content)
 * @param {string} [props.className=''] - Custom container styles
 */
const DataTable = ({
  headers = [],
  loading = false,
  isEmpty = false,
  emptyState = null,
  children,
  className = '',
  ...props
}) => {
  return (
    <div className={`relative w-full overflow-x-auto border border-neutral-100 rounded-2xl shadow-sm bg-white ${className}`} {...props}>
      {loading && (
        <div className="absolute inset-0 bg-white/70 backdrop-blur-[2px] flex items-center justify-center z-20">
          <Spinner size="md" color="text-[#E31E24]" />
        </div>
      )}

      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr className="bg-neutral-50/90 border-b border-neutral-200 text-neutral-400 font-extrabold uppercase tracking-wider text-[10px]">
            {headers.map((header, idx) => {
              if (typeof header === 'string') {
                return (
                  <th key={idx} className="py-3.5 px-3">
                    {header}
                  </th>
                );
              }
              const { label, align = 'left', className: headerClass = '' } = header;
              const alignClass = align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left';
              return (
                <th key={header.key || idx} className={`py-3.5 px-3 ${alignClass} ${headerClass}`}>
                  {label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {isEmpty ? (
            <tr>
              <td colSpan={headers.length || 1} className="py-12 text-center text-neutral-400 font-semibold bg-neutral-50/30">
                {emptyState || "No hay registros disponibles para mostrar."}
              </td>
            </tr>
          ) : (
            children
          )}
        </tbody>
      </table>
    </div>
  );
};

export default DataTable;
