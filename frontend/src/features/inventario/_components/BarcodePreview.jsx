import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

/**
 * BarcodePreview Component
 * Renders a live Code128 barcode preview using jsbarcode on an SVG element.
 */
const BarcodePreview = ({ value, width = 1.5, height = 40, fontSize = 12, className = '' }) => {
  const svgRef = useRef(null);

  useEffect(() => {
    if (svgRef.current && value && value.trim()) {
      try {
        JsBarcode(svgRef.current, value.trim(), {
          format: 'CODE128',
          width: width,
          height: height,
          displayValue: true,
          fontSize: fontSize,
          margin: 4,
          font: 'monospace',
          background: '#ffffff',
          lineColor: '#111827',
        });
      } catch (err) {
        console.warn('Barcode generation failed for value:', value, err);
      }
    }
  }, [value, width, height, fontSize]);

  if (!value || !value.trim()) {
    return (
      <div className={`p-3 text-center bg-neutral-50 rounded-xl border border-dashed border-neutral-200 text-neutral-400 font-mono text-[10px] ${className}`}>
        Ingrese o genere un código para ver la vista previa del código de barras
      </div>
    );
  }

  return (
    <div className={`flex justify-center bg-white p-2 rounded-xl border border-neutral-200 shadow-xs overflow-hidden ${className}`}>
      <svg ref={svgRef} className="max-w-full h-auto"></svg>
    </div>
  );
};

export default BarcodePreview;
