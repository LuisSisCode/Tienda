import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Barcode, Search, X, Loader2 } from 'lucide-react';

/**
 * BarcodeScannerInput Component
 * Dedicated barcode scanner & search input.
 * Differentiates fast automatic scanner input (< 45ms per key ending with Enter) from manual typing.
 * For manual typing: waits for the user to finish typing the complete word (500ms debounce) or triggers instantly on Enter / Search click.
 * 
 * @param {Object} props
 * @param {Function} props.onBarcodeScan - Handler when automatic barcode scanner triggers Enter
 * @param {Function} props.onManualSearch - Handler when user types manually (debounced) or presses Enter manually
 * @param {boolean} [props.autoFocus=true] - Auto focus on mount
 * @param {boolean} [props.isSearching=false] - Shows loading indicator when a search query is active
 * @param {string} [props.placeholder] - Input placeholder
 * @param {string} [props.initialValue=''] - Initial value if provided
 * @param {number} [props.debounceMs=500] - Debounce delay for manual typing in ms
 */
const BarcodeScannerInput = ({
  value: controlledValue,
  onBarcodeScan,
  onManualSearch,
  autoFocus = true,
  isSearching = false,
  placeholder = "Escanear código de barras o buscar por nombre de producto...",
  initialValue = '',
  debounceMs = 200,
}) => {
  const isControlled = controlledValue !== undefined;
  const [localText, setLocalText] = useState(isControlled ? (controlledValue ?? '') : (initialValue ?? ''));

  const inputRef = useRef(null);
  const keyTimestamps = useRef([]);
  const debounceTimer = useRef(null);
  const lastExecutedSearch = useRef(localText);
  const lastParentValRef = useRef(controlledValue ?? '');

  // Sincronizar cambios externos desde el padre (ej. cuando se limpia externamente el carrito o escaneo de hardware)
  useEffect(() => {
    if (isControlled) {
      const parentVal = controlledValue ?? '';
      const isExternalChange = parentVal !== lastParentValRef.current;
      lastParentValRef.current = parentVal;

      const isFocused = inputRef.current && document.activeElement === inputRef.current;

      // Solo sincronizar si:
      // a) Es un reset a vacío explícito (parentVal === '')
      // b) El input no tiene el foco activo (el usuario no está escribiendo o borrando activamente)
      // c) El padre cambió el valor externamente (ej. escaneo de código o selección externa)
      if (parentVal === '' || !isFocused || (isExternalChange && parentVal !== lastExecutedSearch.current)) {
        if (debounceTimer.current) {
          clearTimeout(debounceTimer.current);
          debounceTimer.current = null;
        }
        setLocalText(parentVal);
        lastExecutedSearch.current = parentVal;
      }
    }
  }, [controlledValue, isControlled]);

  useEffect(() => {
    if (!isControlled && initialValue !== undefined) {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
        debounceTimer.current = null;
      }
      setLocalText(initialValue);
      lastExecutedSearch.current = initialValue;
    }
  }, [initialValue, isControlled]);

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [autoFocus]);

  const executeManualSearch = useCallback((searchTerm) => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
      debounceTimer.current = null;
    }
    const cleanTerm = (searchTerm || '').trim();
    if (lastExecutedSearch.current !== cleanTerm) {
      lastExecutedSearch.current = cleanTerm;
      if (onManualSearch) {
        onManualSearch(cleanTerm);
      }
    }
  }, [onManualSearch]);

  const handleKeyDown = (e) => {
    const now = performance.now();
    keyTimestamps.current.push(now);

    if (keyTimestamps.current.length > 50) {
      keyTimestamps.current.shift();
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      const code = localText.trim();
      if (!code) {
        executeManualSearch('');
        return;
      }

      const timestamps = keyTimestamps.current;
      // Detección estricta de escáner físico de código de barras:
      // 1. Ráfaga ultra rápida (< 55ms promedio entre caracteres de hardware)
      // 2. O formato estricto de código de barras numérico / estándar interno (ej. P000000001, A000000000462, 775123456789)
      const isScannerSpeed = timestamps.length >= 4 && (
        (timestamps[timestamps.length - 1] - timestamps[0]) / (timestamps.length - 1) < 55
      );
      const isStrictBarcodeFormat = /^\d{8,14}$/.test(code) ||
        /^[PAV]\d{7,12}$/i.test(code) ||
        /^(PIEZA|PROD|ITEM|ART|BARCODE)[-_]\d+$/i.test(code);

      const isHardwareScan = isScannerSpeed || isStrictBarcodeFormat;

      keyTimestamps.current = [];
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
        debounceTimer.current = null;
      }

      if (isHardwareScan && onBarcodeScan) {
        if (inputRef.current) {
          inputRef.current.value = code;
        }
        onBarcodeScan(code);
        setLocalText(code);
        lastExecutedSearch.current = code;
      } else {
        // Escritura manual por teclado de palabras en español ("camisa", "pantalon", etc.): disparar búsqueda manual inmediata
        executeManualSearch(code);
      }
    }
  };

  const handleChange = (e) => {
    const newVal = e.target.value;
    // Actualización inmediata del DOM (0ms de retraso al escribir o borrar)
    setLocalText(newVal);

    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
      debounceTimer.current = null;
    }

    // Si el usuario borra todo el campo, limpiar con debounce ágil (100ms) para no saturar durante Backspace sostenido
    if (!newVal.trim()) {
      keyTimestamps.current = [];
      debounceTimer.current = setTimeout(() => {
        executeManualSearch('');
      }, 100);
      return;
    }

    // Para escritura manual: debounce suave y ágil (200ms)
    debounceTimer.current = setTimeout(() => {
      executeManualSearch(newVal);
    }, debounceMs);
  };

  const handleClear = () => {
    setLocalText('');
    keyTimestamps.current = [];
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
      debounceTimer.current = null;
    }
    executeManualSearch('');
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  return (
    <div className="relative w-full flex items-center">
      <div className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center space-x-1 text-neutral-400 pointer-events-none">
        {isSearching ? (
          <Loader2 size={16} className="text-[#E31E24] animate-spin" />
        ) : (
          <Barcode size={16} className="text-[#E31E24]" />
        )}
      </div>

      <input
        ref={inputRef}
        type="text"
        data-barcode-input="true"
        id="codigo_barras_search"
        value={localText}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onFocus={(e) => e.target.select()}
        placeholder={placeholder}
        className="w-full pl-9 pr-16 py-3 bg-white border border-neutral-200 rounded-xl text-base font-mono font-bold text-neutral-800 placeholder:font-sans placeholder:font-normal focus:outline-none focus:border-[#E31E24] shadow-xs transition-all touch-manipulation"
      />

      <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center space-x-1">
        {localText && (
          <button
            type="button"
            onClick={handleClear}
            className="text-neutral-400 hover:text-neutral-600 transition-all cursor-pointer p-1 rounded-md hover:bg-neutral-100"
            title="Limpiar búsqueda"
          >
            <X size={14} />
          </button>
        )}
        <button
          type="button"
          onClick={() => executeManualSearch(localText)}
          className="text-neutral-400 hover:text-[#E31E24] transition-all cursor-pointer p-1 rounded-md hover:bg-red-50"
          title="Buscar ahora (Enter)"
        >
          <Search size={15} />
        </button>
      </div>
    </div>
  );
};

export default BarcodeScannerInput;
