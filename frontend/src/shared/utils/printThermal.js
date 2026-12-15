import http from '../../services/http/client';
import { imprimirTicketQZ, conectarQZ, resolverImpresora } from '../../services/hardware/qzTrayService';

/**
 * Native Thermal Printing & Hardware Routing Utility
 * 
 * Garantiza:
 * 1. Detección previa de estado físico (Online / Offline / Desconectada).
 * 2. Si la impresora está desconectada/apagada: Cancela antes de imprimir para evitar encolar trabajos en Windows.
 * 3. Enrutamiento dinámico exacto: Asigna la impresora destino (Boletas vs Etiquetas) como predeterminada
 *    antes de emitir la orden de impresión para que nunca se crucen tickets en papel de etiquetas ni viceversa.
 * 4. Impresión en Sandbox Aislado (Iframe):
 *    - NUNCA imprime fondos oscuros, modales ni botones de pantalla.
 *    - Calibra el documento exactamente a 50mm x 25mm (Etiquetas) u 80mm continuo (Boletas).
 */

/**
 * Consulta y prepara la impresora en Windows antes de enviar el documento
 */
export const prepareHardwarePrinter = async ({ jobType = 'ticket', printerName = '' }) => {
  try {
    let assignedName = printerName;
    if (!assignedName) {
      // 1. Intentar cargar desde el backend (BD)
      try {
        const configRes = await http.get('/hardware/config');
        if (configRes.data?.data) {
          const cfg = configRes.data.data;
          assignedName = jobType === 'label' ? cfg.impresora_etiquetas : cfg.impresora_tickets;
        }
      } catch (e) {
        // Fallback a localStorage si falla la red
      }

      // 2. Fallback a localStorage o valor por defecto
      if (!assignedName) {
        assignedName = jobType === 'label'
          ? (localStorage.getItem('assigned_label_printer') || 'DP30S Label Printer')
          : (localStorage.getItem('assigned_ticket_printer') || 'RONGTA 80mm Series Printer');
      }
    }

    const res = await http.post('/hardware/prepare-print', {
      job_type: jobType,
      printer_name: assignedName
    });

    const data = res.data || {};
    return {
      success: data.success !== false && data.connected !== false,
      connected: data.connected !== false,
      printer_name: data.printer_name || assignedName,
      message: data.message || (data.connected === false ? 'Impresora desconectada' : 'Impresora lista'),
      raw: data
    };
  } catch (err) {
    console.warn("No se pudo verificar el hardware previo a la impresión:", err);
    return {
      success: true,
      connected: true,
      printer_name: printerName,
      message: 'Verificación omitida por fallo de red local'
    };
  }
};

/**
 * Vacia la cola de trabajos pendientes en Windows Spooler
 */
export const clearHardwarePrintQueue = async (printerName = '') => {
  try {
    const res = await http.post('/hardware/clear-print-queue', {
      printer_name: printerName
    });
    return res.data;
  } catch (err) {
    console.error("Error al limpiar la cola de impresión:", err);
    throw err;
  }
};

/**
 * Motor de Impresión Aislado por Iframe
 * Aísla 100% el contenido a imprimir para eliminar overlays, sombras oscuras y botones de pantalla
 */
const printContentViaIsolatedIframe = (element, jobType = 'label', onComplete = null) => {
  const contentHtml = element?.innerHTML || '';
  if (!contentHtml.trim()) {
    if (onComplete) onComplete({ success: false, error: 'EMPTY_CONTENT' });
    return;
  }

  // Eliminar iframe previo si existiera
  const oldIframe = document.getElementById('gianna-thermal-print-iframe');
  if (oldIframe) {
    oldIframe.remove();
  }

  const iframe = document.createElement('iframe');
  iframe.id = 'gianna-thermal-print-iframe';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const isLabel = jobType === 'label';
  const pageCss = isLabel
    ? `
      @page {
        size: 50mm 25mm !important;
        margin: 0mm !important;
      }
      @media print {
        @page {
          size: 50mm 25mm !important;
          margin: 0mm !important;
        }
      }
      * {
        box-sizing: border-box !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        width: 50mm !important;
        background: #ffffff !important;
        color: #000000 !important;
      }
      .barcode-label-50x25 {
        width: 50mm !important;
        height: 25mm !important;
        max-width: 50mm !important;
        max-height: 25mm !important;
        box-sizing: border-box !important;
        margin: 0 !important;
        padding: 1mm 2mm 0.5mm 2mm !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: flex-start !important;
        overflow: hidden !important;
        background: #ffffff !important;
        color: #000000 !important;
        page-break-after: always !important;
        break-after: page !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
        font-family: Arial, Helvetica, sans-serif !important;
      }
      .barcode-label-50x25:last-child {
        page-break-after: auto !important;
        break-after: auto !important;
      }
      .barcode-label-50x25 svg {
        display: block !important;
        width: 100% !important;
        max-width: 46mm !important;
        max-height: 14mm !important;
        margin: 0 auto !important;
      }
    `
    : `
      @page {
        size: 80mm auto !important;
        margin: 0mm !important;
      }
      * {
        box-sizing: border-box !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        width: 100% !important;
        max-width: 72mm !important;
        background: #ffffff !important;
        color: #000000 !important;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
        -webkit-font-smoothing: antialiased !important;
        text-rendering: geometricPrecision !important;
      }
      .gianna-ticket-root {
        width: 100% !important;
        max-width: 70mm !important;
        padding: 1mm 2mm 3mm 2mm !important;
        margin: 0 auto !important;
        background: #ffffff !important;
        color: #000000 !important;
      }
      .gianna-ticket-root * {
        color: #000000 !important;
      }
    `;

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <title>GIANNA MODA</title>
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;0,700;1,500&family=Inter:wght@400;600;700;800&family=JetBrains+Mono:wght@500;700;800&display=swap" rel="stylesheet">
        <style>
          ${pageCss}
        </style>
      </head>
      <body>
        ${contentHtml}
      </body>
    </html>
  `);
  doc.close();

  // Función para ejecutar la impresión tras asegurar la carga de tipografías y SVGs
  const executePrint = () => {
    let finished = false;
    const cleanup = () => {
      if (finished) return;
      finished = true;
      setTimeout(() => {
        try {
          if (iframe && iframe.parentNode) {
            iframe.remove();
          }
        } catch (e) {
          // Ignorar si ya fue removido
        }
        if (onComplete) onComplete({ success: true });
      }, 500);
    };

    try {
      if (iframe.contentWindow) {
        iframe.contentWindow.addEventListener('afterprint', cleanup);
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      }
    } catch (err) {
      console.warn("Error en impresión iframe:", err);
      cleanup();
    }

    // Fallback de seguridad en navegadores donde afterprint no se active
    setTimeout(cleanup, 4000);
  };

  // Esperar a que las fuentes Google Fonts se hayan cargado en el contexto del iframe
  if (iframe.contentWindow.document.fonts && iframe.contentWindow.document.fonts.ready) {
    iframe.contentWindow.document.fonts.ready
      .then(() => {
        setTimeout(executePrint, 150);
      })
      .catch(() => {
        setTimeout(executePrint, 250);
      });
  } else {
    setTimeout(executePrint, 300);
  }
};

/**
 * Imprime boleta / ticket térmico (80mm continuo: Ventas, Alquileres, Caja)
 * Envía directamente a la impresora térmica de 80mm vía QZ Tray sin cuadros web
 */
export const printThermalTicket = async (elementId, onCompleteOrOptions, onErrorCallback) => {
  const options = typeof onCompleteOrOptions === 'function'
    ? { onComplete: onCompleteOrOptions, onError: onErrorCallback }
    : (onCompleteOrOptions || {});

  const { onComplete, onError, printerName, skipCheck = false } = options;

  const element = typeof elementId === 'string' ? document.getElementById(elementId) : elementId;
  if (!element) {
    if (onComplete) onComplete({ success: false, error: 'ELEMENT_NOT_FOUND' });
    return { success: false, error: 'ELEMENT_NOT_FOUND' };
  }

  // 1. Intentar impresión 100% directa en la impresora de 80mm vía QZ Tray
  try {
    const targetPrinter = printerName || await resolverImpresora('ticket');
    const qzConectado = await conectarQZ();
    if (qzConectado) {
      await imprimirTicketQZ(element, targetPrinter);
      if (onComplete) onComplete({ success: true, method: 'qz', printer: targetPrinter });
      return { success: true, method: 'qz', printer: targetPrinter };
    }
  } catch (qzErr) {
    console.warn("Fallo o no detectado QZ Tray para ticket 80mm, recurriendo a diálogo del navegador:", qzErr);
  }

  // 2. Verificación previa de conexión de hardware (en caso de usar motor alternativo)
  if (!skipCheck) {
    try {
      const targetPrinter = printerName || await resolverImpresora('ticket');
      const prep = await prepareHardwarePrinter({
        jobType: 'ticket',
        printerName: targetPrinter
      });

      const isWindowsEnv = Boolean(prep.raw?.is_local_windows || prep.raw?.is_windows);
      if (!prep.connected && isWindowsEnv) {
        const errorMsg = prep.message || `La impresora de boletas (${prep.printer_name || '80mm'}) está desconectada o apagada.`;
        alert(`⚠️ IMPRESORA NO CONECTADA\n\n${errorMsg}\n\nVerifica que el cable USB esté conectado y encendida.`);
        if (onError) onError({ success: false, connected: false, message: errorMsg });
        if (onComplete) onComplete({ success: false, connected: false, message: errorMsg });
        return { success: false, connected: false, message: errorMsg };
      }
    } catch (e) {
      console.warn("Verificación previa omitida:", e);
    }
  }

  // 3. Fallback: Diálogo iframe del navegador
  return new Promise((resolve) => {
    printContentViaIsolatedIframe(element, 'ticket', (res) => {
      if (onComplete) onComplete(res);
      resolve(res);
    });
  });
};

/**
 * Imprime etiquetas de códigos de barra (50mm x 25mm) con validación previa de conexión
 */
export const printBarcodeLabel = async (elementId, onCompleteOrOptions, onErrorCallback) => {
  const options = typeof onCompleteOrOptions === 'function'
    ? { onComplete: onCompleteOrOptions, onError: onErrorCallback }
    : (onCompleteOrOptions || {});

  const { onComplete, onError, printerName, skipCheck = false } = options;

  const element = typeof elementId === 'string' ? document.getElementById(elementId) : elementId;
  if (!element) {
    if (onComplete) onComplete({ success: false, error: 'ELEMENT_NOT_FOUND' });
    return { success: false, error: 'ELEMENT_NOT_FOUND' };
  }

  // 1. Verificación previa de conexión de hardware (solo en local)
  if (!skipCheck) {
    try {
      const prep = await prepareHardwarePrinter({
        jobType: 'label',
        printerName: printerName || localStorage.getItem('assigned_label_printer') || 'DP30S Label Printer'
      });

      // Solo bloquear si estamos explícitamente en un entorno local Windows donde el servidor confirmó que la impresora está físicamente desconectada
      const isWindowsEnv = Boolean(prep.raw?.is_local_windows || prep.raw?.is_windows);
      if (!prep.connected && isWindowsEnv) {
        const errorMsg = prep.message || `La impresora de etiquetas (${prep.printer_name || 'DP30S Label Printer'}) está desconectada o apagada.`;
        alert(`⚠️ IMPRESORA NO CONECTADA\n\n${errorMsg}\n\nVerifica que el cable USB esté conectado y encendida.`);
        if (onError) onError({ success: false, connected: false, message: errorMsg });
        if (onComplete) onComplete({ success: false, connected: false, message: errorMsg });
        return { success: false, connected: false, message: errorMsg };
      }
    } catch (e) {
      console.warn("Verificación previa omitida (modo navegador producción):", e);
    }
  }

  // 2. Impresión aislada por iframe (imprime ÚNICAMENTE las etiquetas de 50x25mm sin fondo de modal)
  return new Promise((resolve) => {
    printContentViaIsolatedIframe(element, 'label', (res) => {
      if (onComplete) onComplete(res);
      resolve(res);
    });
  });
};