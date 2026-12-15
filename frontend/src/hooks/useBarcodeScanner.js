import { useEffect, useRef } from 'react';

/**
 * Native HTML Input/Textarea Value Setter Helper for React Controlled Components.
 * 
 * ARQUITECTURA Y DEUDA TÉCNICA (DEPENDENCIA INTERNA DE REACT):
 * ----------------------------------------------------------------------------------
 * 1. ¿Por qué es necesario?
 *    En componentes controlados de React (inputs con `value` y `onChange`), la asignación
 *    directa `element.value = x` en el DOM es IGNORADA por el Virtual DOM de React.
 *    React mantiene un seguimiento interno de los cambios mediante la propiedad no documentada
 *    `element._valueTracker`. Si el DOM se altera sin pasar por el setter nativo de HTMLInputElement,
 *    React no se entera del cambio y en el siguiente re-render (setState) sobrescribirá el DOM
 *    con el estado desactualizado o corrupto del useState.
 * 
 * 2. Advertencia de Compatibilidad para Futuras Versiones de React:
 *    Esta implementación depende de `Object.getOwnPropertyDescriptor(prototype, 'value').set`
 *    y la emisión de eventos sintéticos `input` y `change`. Aunque es el estándar de facto usado por
 *    librerías como Testing Library y React Hook Form, `_valueTracker` es una API INTERNA NO PÚBLICA
 *    de React. Debe verificarse la compatibilidad de `useBarcodeScanner` cuando el proyecto
 *    actualice la versión mayor de React (ej. React 19 -> React 20).
 * ----------------------------------------------------------------------------------
 * 
 * @param {HTMLInputElement | HTMLTextAreaElement} element 
 * @param {string} valueToRestore 
 */
export const restoreReactInputValue = (element, valueToRestore) => {
  if (!element || valueToRestore === null || valueToRestore === undefined) return;

  try {
    const prototype = element.tagName === 'TEXTAREA' 
      ? window.HTMLTextAreaElement.prototype 
      : window.HTMLInputElement.prototype;

    const nativeValueSetter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;

    if (nativeValueSetter) {
      nativeValueSetter.call(element, valueToRestore);
    } else {
      element.value = valueToRestore;
    }

    // Disparar eventos sintéticos 'input' y 'change' para notificar a _valueTracker de React
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));

    // Aplicar animación visual intencional de pulso (.input-scan-restored) para evitar parpadeos bruscos
    element.classList.add('input-scan-restored');
    setTimeout(() => {
      element.classList.remove('input-scan-restored');
    }, 400);
  } catch (err) {
    console.warn("Restauración de estado de input controlado React falló:", err);
    element.value = valueToRestore;
  }
};

/**
 * useBarcodeScanner Hook
 * Global & capture-phase listener for hardware barcode scanners (HID keyboard emulation).
 * 
 * Features:
 * 1. Requires a threshold of 3 consecutive ultra-fast keystrokes (< 45ms avg) before locking scanner mode.
 * 2. Prevents corruption of non-barcode React controlled fields (price, quantity, name, etc.).
 * 3. Restores original React controlled input state using Native Value Setter + Synthetic Events (not direct DOM mutation).
 * 4. Applies smooth transition pulse animation (.input-scan-restored) upon interception.
 * 5. Supports `onScanInterceptedInField` callback for custom field restoration.
 * 
 * @param {Object} options
 * @param {Function} options.onScan - Callback (scannedCode, contextInfo)
 * @param {Function} [options.onScanInterceptedInField] - Callback (activeElement, originalValue)
 * @param {boolean} [options.enabled=true] - Enable/disable listener
 * @param {number} [options.maxIntervalMs=45] - Max average interval in ms between keystrokes
 * @param {number} [options.minFastKeysThreshold=3] - Min consecutive fast keys required to lock scanner mode
 * @param {number} [options.minCodeLength=3] - Min length of barcode string
 */
export const useBarcodeScanner = ({
  onScan,
  onScanInterceptedInField,
  enabled = true,
  maxIntervalMs = 45,
  minFastKeysThreshold = 2,
  minCodeLength = 3,
}) => {
  const bufferRef = useRef('');
  const timestampsRef = useRef([]);
  const initialFocusValRef = useRef(null);
  const initialFocusElemRef = useRef(null);
  const isScanningRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e) => {
      // Guard: ignore events without a valid key (synthetic / virtual keyboard events)
      if (typeof e.key !== 'string' || e.key === '') return;

      // Ignore modifier keys alone
      if (['Control', 'Shift', 'Alt', 'Meta', 'CapsLock', 'Tab', 'Escape'].includes(e.key)) {
        return;
      }

      const now = performance.now();
      const timestamps = timestampsRef.current;
      const lastTime = timestamps.length > 0 ? timestamps[timestamps.length - 1] : 0;
      const interval = lastTime > 0 ? (now - lastTime) : 999;

      const activeElem = document.activeElement;
      const isInputOrTextarea = activeElem && (
        activeElem.tagName === 'INPUT' || 
        activeElem.tagName === 'TEXTAREA' || 
        activeElem.isContentEditable
      );

      const isBarcodeField = isInputOrTextarea && (
        activeElem.name === 'codigo_barras' || 
        activeElem.id === 'codigo_barras' || 
        activeElem.getAttribute('data-barcode-input') === 'true' ||
        activeElem.placeholder?.toLowerCase().includes('código') ||
        activeElem.classList.contains('barcode-input-field')
      );

      // If idle time > 150ms, reset sequence tracking
      if (interval > 150) {
        bufferRef.current = '';
        timestampsRef.current = [now];
        isScanningRef.current = false;
        initialFocusElemRef.current = isInputOrTextarea ? activeElem : null;
        initialFocusValRef.current = isInputOrTextarea ? activeElem.value : null;

        if (e.key !== 'Enter' && e.key.length === 1) {
          bufferRef.current = e.key;
        }
        return;
      }

      // Fast keystroke sequence arrival
      timestampsRef.current.push(now);

      const times = timestampsRef.current;
      let totalInterval = 0;
      for (let i = 1; i < times.length; i++) {
        totalInterval += (times[i] - times[i - 1]);
      }
      const avgInterval = totalInterval / (times.length - 1);

      // Require consecutive fast keys (< 45ms) before setting scanner mode
      if (times.length >= minFastKeysThreshold && avgInterval <= maxIntervalMs) {
        isScanningRef.current = true;

        // Prevent key insertion into any editable field during rapid hardware barcode scanning
        if (isInputOrTextarea) {
          e.preventDefault();
        }
      }

      if (e.key === 'Enter') {
        if (isScanningRef.current && bufferRef.current.length >= minCodeLength) {
          e.preventDefault();
          e.stopPropagation();

          const scannedCode = bufferRef.current.trim();
          const targetElem = initialFocusElemRef.current;
          const origValue = initialFocusValRef.current;

          // If characters leaked into a non-barcode field before threshold was met, restore original state.
          // If in a barcode field, ensure the DOM input explicitly shows the exact scanned code (prevents PP00... on repeat scans).
          if (targetElem) {
            if (!isBarcodeField && origValue !== null && targetElem.value !== origValue) {
              restoreReactInputValue(targetElem, origValue);
              if (onScanInterceptedInField) {
                onScanInterceptedInField(targetElem, origValue);
              }
            } else if (isBarcodeField) {
              restoreReactInputValue(targetElem, scannedCode);
            }
          }

          if (onScan) {
            onScan(scannedCode, {
              activeElement: activeElem,
              isBarcodeField,
              isInputOrTextarea,
            });
          }
        }

        // Reset buffer state
        bufferRef.current = '';
        timestampsRef.current = [];
        isScanningRef.current = false;
        initialFocusValRef.current = null;
        initialFocusElemRef.current = null;
        return;
      }

      // Accumulate printable characters
      if (e.key.length === 1) {
        bufferRef.current += e.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [enabled, maxIntervalMs, minFastKeysThreshold, minCodeLength, onScan, onScanInterceptedInField]);
};

export default useBarcodeScanner;
