import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Button from './Button';

/**
 * Reusable Pagination Controls Component
 * 
 * @param {Object} props
 * @param {number} props.currentPage - Current active page number (1-based)
 * @param {number} props.totalPages - Total number of pages
 * @param {Function} props.onPageChange - Handler `(page: number) => void`
 * @param {number} [props.totalItems] - Optional count of total records
 * @param {number} [props.pageSize] - Optional records per page
 * @param {string} [props.className=''] - Custom container classes
 */
const Pagination = ({
  currentPage = 1,
  totalPages = 1,
  onPageChange,
  totalItems,
  pageSize,
  className = '',
}) => {
  const pageNum = Math.max(1, Number(currentPage) || 1);
  const maxPages = Math.max(1, Number(totalPages) || 1);

  if (maxPages <= 1 && !totalItems) return null;

  const startItem = totalItems && pageSize ? (pageNum - 1) * pageSize + 1 : null;
  const endItem = totalItems && pageSize ? Math.min(pageNum * pageSize, totalItems) : null;

  return (
    <div className={`flex flex-col sm:flex-row items-center justify-between gap-3 p-4 bg-white border border-neutral-100 rounded-2xl text-xs font-semibold text-neutral-600 ${className}`}>
      {/* Items count summary */}
      <div>
        {startItem && endItem && totalItems ? (
          <span>
            Mostrando <strong className="text-neutral-800 font-bold">{startItem}</strong> - <strong className="text-neutral-800 font-bold">{endItem}</strong> de <strong className="text-neutral-800 font-bold">{totalItems}</strong> registros
          </span>
        ) : (
          <span>Página <strong className="text-neutral-800 font-bold">{pageNum}</strong> de <strong className="text-neutral-800 font-bold">{maxPages}</strong></span>
        )}
      </div>

      {/* Pagination Controls */}
      <div className="flex items-center space-x-2">
        <Button
          variant="outline"
          size="sm"
          disabled={pageNum <= 1}
          onClick={() => onPageChange && onPageChange(pageNum - 1)}
          className="px-2.5 py-1 text-xs"
        >
          <ChevronLeft size={14} className="mr-1" />
          <span>Anterior</span>
        </Button>

        <div className="flex items-center space-x-1 px-2">
          <span className="font-extrabold text-[#8C6D46] bg-[#8C6D46]/10 px-2.5 py-1 rounded-lg border border-[#8C6D46]/20">
            {pageNum}
          </span>
          <span className="text-neutral-400">/</span>
          <span className="text-neutral-500 font-bold">{maxPages}</span>
        </div>

        <Button
          variant="outline"
          size="sm"
          disabled={pageNum >= maxPages}
          onClick={() => onPageChange && onPageChange(pageNum + 1)}
          className="px-2.5 py-1 text-xs"
        >
          <span>Siguiente</span>
          <ChevronRight size={14} className="ml-1" />
        </Button>
      </div>
    </div>
  );
};

export default Pagination;
