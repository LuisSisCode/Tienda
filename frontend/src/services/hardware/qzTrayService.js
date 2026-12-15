// Suprimir advertencia de Rolldown/Vite para la biblioteca opcional LNA de QZ Tray
if (typeof window !== 'undefined' && !window.lna) {
  window.lna = {
    detectLna: (address, webSocketPromise) => webSocketPromise(address)
  };
}

import qz from 'qz-tray';
import api from '../http/api';

/**
 * Servicio Centralizado de Conexión e Impresión Directa con QZ Tray
 * Calibrado para Impresora Térmica DeTong DP30S (Rollo 50mm x 25mm con GAP).
 * 
 * Incluye:
 * 1. Firma criptográfica RSA-SHA512 + Certificado X.509 para "Zero-Click Printing"
 *    (Elimina el diálogo molesto "Action Required / Untrusted website").
 * 2. Segmentación de etiquetas en documentos HTML individuales en printData:
 *    Cada etiqueta física se envía como un registro independiente de 50mm x 25mm,
 *    garantizando que el motor de la impresora avance exactamente un sticker por etiqueta.
 */

// Certificado Digital X.509 de American Gianna POS (registrado en allowed.dat de QZ Tray)
const QZ_CERTIFICATE_PEM = `-----BEGIN CERTIFICATE-----
MIIDSTCCAjGgAwIBAgIUZWymxPJD2QqCvXE7maw3+9w/h30wDQYJKoZIhvcNAQEL
BQAwNDEUMBIGA1UEAwwLR2lhbm5hIE1vZGExHDAaBgNVBAoME0FtZXJpY2FuIEdp
YW5uYSBQT1MwHhcNMjYxMTE1MjE0NjQ2WhcNMzYxMTEyMjE0NjQ2WjA0MRQwEgYD
VQQDDAtHaWFubmEgTW9kYTEcMBoGA1UECgwTQW1lcmljYW4gR2lhbm5hIFBPUzCC
ASIwDQYJKoZIhvcNAQEBBQADggEPADCCAQoCggEBAMWBe6YoMhwnh+jKvdUesQ3C
Ub/X3NGvBMZJ43HSIBIvFMrS64Nwur4FzT3wbIhr8KiwtYR+ex2EWx7JYyf4I4wd
vGR5yfIEGgjEZc7RohHrpXI2XRCOGOC/pQqVrAjfqVEWX/zb6bAVL0HGihNc/3pv
0Npkq1n7IUmcWZEY8SJJRQEruxgGoyzhp+lf1r0Uy7T1uP2QKM02V4P+P7eRxEiA
xZ1ithO6+3OomU5Iw1PF5x0v10ZJniyz7qW8RwwBt5semXlxNzzBIthxEe4A1Zju
I0Jzsr2slK6Hs9H9Q/Eda2s2/S6dNwO3F242nbCtKyvOhlNbImsY2eHG5dAAJ88C
AwEAAaNTMFEwHQYDVR0OBBYEFIV/RrRGrK+fSCVxobs3rz5fd6RNMB8GA1UdIwQY
MBaAFIV/RrRGrK+fSCVxobs3rz5fd6RNMA8GA1UdEwEB/wQFMAMBAf8wDQYJKoZI
hvcNAQELBQADggEBAB28PTCFhRYcP9Pkw+9zp8USvG/ikqDrBaRiIQPd/zmfa7s+
iKyhkym0R7oyiP52/tAj11hqe0kugoDdNhlpeBT4Xp1k9bjQCu9/L0IYn+WHYEv4
uJZhDJuSxPOf/W0IvkiJ27IfDek1rRYgQM+rvwxKk5Ee0rmB3M4MzZFjb1LFe7uK
zNc+R90oIvZBTccYm3A/0EtwJa/3oS5txmvNgWdVJjBOTrUTiMvCCp0VW0fDl0AY
UFVYDgel1AhBe0ZCqMyuHTpujWvat6mibnVcYctHGXc2bSPLosNJXmbkEimp2+tO
KSNTqx9GKeJpbX1DyGU3ljJiY5XysSDVQ6feOxI=
-----END CERTIFICATE-----`;

// Clave privada PKCS#8 para firma instantánea en el navegador (WebCrypto)
const QZ_PRIVATE_KEY_B64 = `MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQDFgXumKDIcJ4foyr3VHrENwlG/19zRrwTGSeNx0iASLxTK0uuDcLq+Bc098GyIa/CosLWEfnsdhFseyWMn+COMHbxkecnyBBoIxGXO0aIR66VyNl0Qjhjgv6UKlawI36lRFl/82+mwFS9BxooTXP96b9DaZKtZ+yFJnFmRGPEiSUUBK7sYBqMs4afpX9a9FMu09bj9kCjNNleD/j+3kcRIgMWdYrYTuvtzqJlOSMNTxecdL9dGSZ4ss+6lvEcMAbebHpl5cTc8wSLYcRHuANWY7iNCc7K9rJSuh7PR/UPxHWtrNv0unTcDtxduNp2wrSsrzoZTWyJrGNnhxuXQACfPAgMBAAECggEAXUVkRNgHrhcXDl8sXeiUGZjSbWQ+IoHiIdhEAn0Gaz/ztEL+OMD0V4e64MzZHGXJLYjh9/OZJZvbQkM9weLjuqhSTyrarSG1v70sDQsf3BGqPLEiqw5H/l9SzBhZuYkSVzpXUzzxc5fVjNz7WOCav9HtUi2nZCN+GVquS6D5Q0R8Rl3j/oHHwutwVNokttEmAWBtA/cWCjg+GzoK/+St0pJ3fdmeXDxTMzWEiTsHCid8rJZ+Ovm6emEjOIn9oqH+G4XXtQI9LOlONehESL5Id7mRlF2ppNDpFH6KnYdYRtQguNVvhDJrqEtmSfnsyvBboov89ypSNvdkEf50foFllQKBgQD5CVnQNZtsyzEOEMlDwjcp2e/e8rQbFJi6s73zkYaV5IXWiigeWkkX+E0UV/nWapxXV1TTnvODGw8kQ4tPR76vbKLmhHxnfJZHYKLIsWL4lVId0YFNVAxGPwCTqrchYnO+EnGTkVudtw1maur9wv8gAiIL2uRw/SEaQKJULyilywKBgQDLB0QGSOahPW4N6fzRbi4vpFYNr8oCWoD/pF+gz/5OBeF7WXpn5kmZNRF7okkVX6fzwBbAuYnIVgpE5FFADgOTKfrRe/TfPfPu6rB8fLZWSpVF9sDoTkWSle1tVaYPx4nn3kOjMgyiG1wg6DqqdIEz9oNkwJsLGVQQESbUyyOljQKBgQDsd2GNn2lOm32f4naJXV/t4F+w7fnwgNUo6sUiAvutVolzFkpTz9z54q6l84dqfl6nXGhSbOrCga4V/ADKrdA1WE0x33kU9qrnaa4ILM9SRM7tO2Kwn27sQKR2krJDA+3s/CxWN76regZCSqGJhV+k8AGOCjHBy8lj2R2KHCFXkwKBgC8SqS/32RlLX+fz930rWaQMKzOTLXgsObqMBuwHLYQzktsBnQLX/vp5tmr+7oj5G7zFLcFTg2GiqVDdywTZ+vQ1CIVngxf7ikI7wd2rIK+TLVcCZim2dCUPg/QUpqMD9bJ/8xi0cv9m7o5mqat5xbchkcdbbNc+8SGkiGdQDhzFAoGBAOe689Bw3htj/PplCNw0K5nEOd8iC0+TwdzB4ZEWzZZTxKiPTfIaMAhWJCL57SxJfh8wO1h7zrbZTpHf2AnR9n60O0ouMb5EDu7CnV17sd4fExsSCOClUqTDXLBcaEOs+qxYHsVhrp++Gbpv56LakZgTdUTll7pi+9ZlHhq4sx5X`;

let isConnected = false;
let isSessionAuthenticated = false;
let cryptoKeyCached = null;

/**
 * Convierte Base64 a ArrayBuffer para WebCrypto
 */
const base64ToArrayBuffer = (base64) => {
  const binaryString = window.atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
};

/**
 * Importa y cachea la clave privada RSA en WebCrypto
 */
const getCryptoKey = async () => {
  if (cryptoKeyCached) return cryptoKeyCached;
  try {
    const keyData = base64ToArrayBuffer(QZ_PRIVATE_KEY_B64);
    cryptoKeyCached = await window.crypto.subtle.importKey(
      'pkcs8',
      keyData,
      {
        name: 'RSASSA-PKCS1-v1_5',
        hash: 'SHA-512',
      },
      false,
      ['sign']
    );
    return cryptoKeyCached;
  } catch (err) {
    console.warn('No se pudo inicializar WebCrypto para firma local de QZ Tray:', err);
    return null;
  }
};

/**
 * Firma digitalmente los mensajes enviados a QZ Tray
 */
const firmarMensajeLocal = async (toSign) => {
  const key = await getCryptoKey();
  if (key && window.crypto?.subtle) {
    const data = new TextEncoder().encode(toSign);
    const signatureBuffer = await window.crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, data);
    const bytes = new Uint8Array(signatureBuffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary);
  }

  // Fallback: Si WebCrypto falla, firmar vía API backend de Laravel
  const response = await api.hardware.firmarQz(toSign);
  return typeof response === 'string' ? response.trim() : response.data.trim();
};

/**
 * Configurar seguridad criptográfica de QZ Tray (Certificado + Firma)
 * Esto suprime el diálogo de confirmación "Untrusted website"
 */
qz.security.setCertificatePromise((resolve) => {
  resolve(QZ_CERTIFICATE_PEM);
});

qz.security.setSignatureAlgorithm('SHA512');

qz.security.setSignaturePromise((toSign) => {
  return (resolve, reject) => {
    firmarMensajeLocal(toSign)
      .then(resolve)
      .catch((err) => {
        console.warn('Fallo firma digital QZ Tray, enviando sin firma:', err);
        reject(err);
      });
  };
});

/**
 * Desconecta la sesión WebSocket actual con QZ Tray
 */
export const desconectarQZ = async () => {
  try {
    if (qz.websocket.isActive()) {
      await qz.websocket.disconnect();
    }
  } catch (_) {}
  isConnected = false;
  isSessionAuthenticated = false;
};

/**
 * Conecta con el cliente local QZ Tray asegurando el handshake con certificado
 */
export const conectarQZ = async (forzarReconexion = false) => {
  if (qz.websocket.isActive() && !forzarReconexion) {
    isConnected = true;
    isSessionAuthenticated = true;
    return true;
  }

  if (qz.websocket.isActive() && forzarReconexion) {
    try {
      await qz.websocket.disconnect();
    } catch (_) {}
  }

  try {
    const connectPromise = qz.websocket.connect({ retries: 2, delay: 1 });
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('QZ_CONNECT_TIMEOUT')), 25000)
    );

    await Promise.race([connectPromise, timeoutPromise]);
    isConnected = true;
    isSessionAuthenticated = true;
    return true;
  } catch (err) {
    isConnected = false;
    isSessionAuthenticated = false;
    console.warn('QZ Tray no detectado en localhost:8182 o tiempo agotado:', err);
    return false;
  }
};

/**
 * Verifica si QZ Tray está activo
 */
export const isQZActivo = () => {
  return qz.websocket.isActive();
};

/**
 * Obtiene la lista de todas las impresoras instaladas en Windows reconocidas por QZ Tray
 */
export const obtenerImpresorasQZ = async () => {
  const conectado = await conectarQZ();
  if (!conectado) return [];

  try {
    const printers = await qz.printers.find();
    return Array.isArray(printers) ? printers : [printers];
  } catch (err) {
    console.error('Error al listar impresoras con QZ Tray:', err);
    return [];
  }
};

/**
 * Envuelve el marcado HTML de una etiqueta en un documento HTML standalone de 50mm x 25mm.
 */
const envolverDocHtmlIndividual = (labelOuterHtml) => {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Etiqueta GIANNA 50x25</title>
  <style>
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
      height: 25mm !important;
      overflow: hidden !important;
      background: #ffffff !important;
      color: #000000 !important;
      font-family: Arial, Helvetica, sans-serif !important;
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
      font-family: Arial, Helvetica, sans-serif !important;
    }
    .barcode-label-50x25 svg {
      display: block !important;
      width: 100% !important;
      max-width: 44mm !important;
      max-height: 12mm !important;
      margin: 0 auto !important;
    }
  </style>
</head>
<body>
  ${labelOuterHtml}
</body>
</html>`;
};

/**
 * Genera una lista de documentos HTML independientes, uno por cada etiqueta física (50mm x 25mm).
 * Esto garantiza que QZ Tray y el driver de la impresora alimenten
 * exactamente 1 etiqueta física por cada elemento del array (respetando el gap del rollo).
 */
export const generarListaHtmlEtiquetas = (containerElementId = 'batch-product-labels-container') => {
  if (typeof document === 'undefined') return [];
  const container = document.getElementById(containerElementId);
  if (!container) return [];

  const labelElements = container.querySelectorAll('.barcode-label-50x25');
  if (!labelElements || labelElements.length === 0) {
    if (container.innerHTML.trim()) {
      return [envolverDocHtmlIndividual(container.innerHTML)];
    }
    return [];
  }

  const list = [];
  labelElements.forEach((el) => {
    list.push(envolverDocHtmlIndividual(el.outerHTML));
  });

  return list;
};

/**
 * Helper para generar el documento HTML completo continuo (para preview o iframe)
 */
export const generarHtmlEtiquetas = (containerElementId = 'batch-product-labels-container') => {
  if (typeof document === 'undefined') return '';
  const container = document.getElementById(containerElementId);
  if (!container || !container.innerHTML.trim()) return '';

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Etiquetas GIANNA 50x25</title>
  <style>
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
      font-family: Arial, Helvetica, sans-serif !important;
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
      max-width: 44mm !important;
      max-height: 12mm !important;
      margin: 0 auto !important;
    }
  </style>
</head>
<body>
  ${container.innerHTML}
</body>
</html>`;
};

/**
 * Imprime etiquetas usando renderizado Pixel/HTML a través de QZ Tray.
 * Compatible con drivers gráficos GDI de Windows (como "DP30S Label Printer").
 * Recibe un array de páginas HTML independientes para enviar cada etiqueta como
 * un registro de impresión discreto, respetando el avance de papel y el GAP.
 */
/**
 * Resuelve dinámicamente qué impresora usar según el formato de papel y rol:
 * - 'label': Rollo de etiquetas adhesivas 50mm x 25mm (códigos de barra)
 * - 'ticket': Rollo térmico continuo de 80mm (recibos, ventas, alquiler, caja)
 * 
 * Si la dueña cambia o compra otra impresora (Epson, Xprinter, Bixolon, etc.),
 * el sistema la detecta automáticamente por su formato de papel o por la selección guardada.
 */
export const resolverImpresora = async (jobType = 'ticket') => {
  const isLabel = jobType === 'label';
  const storageKey = isLabel ? 'assigned_label_printer' : 'assigned_ticket_printer';
  let target = localStorage.getItem(storageKey);

  // 1. Obtener lista de impresoras físicas reales reconocidas por QZ Tray en Windows
  const disponibles = await obtenerImpresorasQZ();

  if (!disponibles || disponibles.length === 0) {
    return target || (isLabel ? 'DP30S Label Printer' : 'RONGTA 80mm Series Printer');
  }

  // 2. Si hay una guardada y todavía existe en Windows, usarla directamente
  if (target && disponibles.some(p => p.toLowerCase() === target.toLowerCase())) {
    return disponibles.find(p => p.toLowerCase() === target.toLowerCase());
  }

  // 3. Auto-detección inteligente según formato de papel / tipo de hardware:
  if (isLabel) {
    // Buscar cualquier impresora de etiquetas adhesivas (50x25mm / barcode)
    const labelMatch = disponibles.find(p => {
      const n = p.toLowerCase();
      return n.includes('label') || n.includes('etiqueta') || n.includes('dp30') || n.includes('dp23') ||
             n.includes('barcode') || n.includes('zebra') || n.includes('niimbot') || n.includes('tsc') ||
             n.includes('hprt') || n.includes('gprinter');
    });
    if (labelMatch) {
      localStorage.setItem(storageKey, labelMatch);
      return labelMatch;
    }
  } else {
    // Buscar cualquier impresora térmica de tickets de 80mm (o 58mm)
    const ticketMatch = disponibles.find(p => {
      const n = p.toLowerCase();
      return n.includes('80') || n.includes('receipt') || n.includes('ticket') || n.includes('pos') ||
             n.includes('rongta') || n.includes('epson') || n.includes('tm-t') || n.includes('rp3') ||
             n.includes('thermal') || n.includes('bixolon') || n.includes('sam4s') || n.includes('star');
    });
    if (ticketMatch) {
      localStorage.setItem(storageKey, ticketMatch);
      return ticketMatch;
    }
  }

  // 4. Si no coincide ninguna por palabra clave, usar la primera disponible adecuada
  return isLabel ? (disponibles.find(p => !p.includes('80')) || disponibles[0]) : (disponibles.find(p => p.includes('80')) || disponibles[0]);
};

/**
 * Envuelve el marcado HTML de una boleta/ticket en un documento HTML de 80mm continuo
 * con tipografía de alto contraste térmico (negrita sólida #000000) y márgenes cero
 * para evitar desperdicio de papel al inicio y al final del ticket.
 */
const envolverTicketHtml80mm = (ticketInnerHtml) => {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Comprobante GIANNA 80mm</title>
  <style>
    @page {
      size: 80mm auto !important;
      margin: 0mm !important;
    }
    @media print {
      @page {
        size: 80mm auto !important;
        margin: 0mm !important;
      }
    }
    * {
      box-sizing: border-box !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      text-rendering: geometricPrecision !important;
      color: #000000 !important;
    }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      width: 72mm !important;
      max-width: 72mm !important;
      background: #ffffff !important;
      color: #000000 !important;
      font-family: Arial, Helvetica, -apple-system, sans-serif !important;
      font-weight: 700 !important;
      -webkit-font-smoothing: antialiased !important;
    }
    /* Anular paddings y márgenes externos en el contenedor raíz para eliminar espacio superior/inferior */
    body > div {
      padding-top: 0 !important;
      padding-bottom: 0 !important;
      margin-top: 0 !important;
      margin-bottom: 0 !important;
    }
    .gianna-ticket-root {
      width: 100% !important;
      max-width: 72mm !important;
      padding: 0 1mm 0 1mm !important;
      margin: 0 auto !important;
      background: #ffffff !important;
      color: #000000 !important;
    }
    .gianna-ticket-root * {
      color: #000000 !important;
    }
    .gianna-ticket-root h1 {
      margin-top: 0 !important;
      padding-top: 0 !important;
      font-family: Arial, Helvetica, sans-serif !important;
      font-weight: 900 !important;
    }
    .gianna-ticket-root .thanks {
      margin-top: 3px !important;
      margin-bottom: 0 !important;
      padding-bottom: 3mm !important;
    }
    .gianna-ticket-root .url {
      font-family: Arial, Helvetica, sans-serif !important;
      font-size: 15px !important;
      font-weight: 900 !important;
      letter-spacing: 1px !important;
      margin-top: 2px !important;
      margin-bottom: 0 !important;
      padding-bottom: 0 !important;
    }
    /* Forzar contraste máximo en encabezados, totales y etiquetas clave */
    h1, h2, h3, .grand, th, strong, b {
      font-family: Arial, Helvetica, sans-serif !important;
      font-weight: 900 !important;
      color: #000000 !important;
    }
    span, div, td, p {
      color: #000000 !important;
      font-weight: 700 !important;
    }
    svg {
      display: inline-block !important;
      image-rendering: pixelated !important;
    }
  </style>
</head>
<body>
  ${ticketInnerHtml}
</body>
</html>`;
};

/**
 * Imprime boleta / ticket térmico en rollo de 80mm continuo (Ventas, Alquileres, Caja)
 * usando QZ Tray sin cuadros de diálogo web, optimizado para nitidez térmica y márgenes compactos.
 */
export const imprimirTicketQZ = async (elementOrId, printerName = null) => {
  const conectado = await conectarQZ();
  if (!conectado) {
    throw new Error('QZ_NOT_CONNECTED');
  }

  const targetPrinter = printerName || await resolverImpresora('ticket');

  let htmlContent = '';
  if (typeof elementOrId === 'string') {
    const el = document.getElementById(elementOrId);
    htmlContent = el ? (el.innerHTML || el.outerHTML) : elementOrId;
  } else if (elementOrId?.innerHTML) {
    htmlContent = elementOrId.innerHTML;
  } else if (typeof elementOrId === 'object') {
    htmlContent = String(elementOrId);
  }

  if (!htmlContent || !htmlContent.trim()) {
    throw new Error('TICKET_CONTENT_EMPTY');
  }

  const fullDoc = envolverTicketHtml80mm(htmlContent);

  const config = qz.configs.create(targetPrinter, {
    scaleContent: false,
    rasterize: false,
    margins: 0,
  });

  const printData = [
    {
      type: 'pixel',
      format: 'html',
      flavor: 'plain',
      data: fullDoc,
    },
  ];

  const printPromise = qz.print(config, printData);
  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('QZ_PRINT_TIMEOUT')), 15000)
  );

  await Promise.race([printPromise, timeoutPromise]);
  return { success: true, printer: targetPrinter };
};

export const imprimirEtiquetasPixelQZ = async (htmlPages, printerName = null) => {
  const conectado = await conectarQZ();
  if (!conectado) {
    throw new Error('QZ_NOT_CONNECTED');
  }

  const targetPrinter = printerName || await resolverImpresora('label');

  const config = qz.configs.create(targetPrinter, {
    size: { width: 50, height: 25 },
    units: 'mm',
    margins: 0,
  });

  const pages = Array.isArray(htmlPages) ? htmlPages : [htmlPages];
  const printData = pages.map((html) => ({
    type: 'pixel',
    format: 'html',
    flavor: 'plain',
    data: html,
  }));

  const printPromise = qz.print(config, printData);
  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('QZ_PRINT_TIMEOUT')), 15000)
  );

  await Promise.race([printPromise, timeoutPromise]);
  return { success: true, count: pages.length, printer: targetPrinter };
};

/**
 * Imprime etiquetas masivas térmicas en formato Pixel (50mm x 25mm) usando QZ Tray
 * 
 * @param {Array} items - Lista de prendas con sus variantes/códigos
 * @param {string} printerName - Nombre exacto de la impresora de etiquetas en Windows
 * @param {Array|string} htmlContent - Contenido HTML o lista de páginas HTML individuales
 */
export const imprimirEtiquetasQZ = async (items = [], printerName = null, htmlContent = null) => {
  // 1. Si tenemos contenido HTML (o existe en el DOM), usar el modo Pixel compatible con DP30
  let pages = htmlContent;
  if (!pages && typeof document !== 'undefined') {
    pages = generarListaHtmlEtiquetas('batch-product-labels-container');
  }

  const hasPages = Array.isArray(pages) ? pages.length > 0 : (typeof pages === 'string' && pages.trim().length > 100);
  if (hasPages) {
    try {
      return await imprimirEtiquetasPixelQZ(pages, printerName);
    } catch (pixelErr) {
      console.warn('Fallo impresión Pixel en QZ Tray, probando modo alternativo TSPL:', pixelErr);
    }
  }

  // 2. Modo alternativo: Comando crudo TSPL para impresoras con driver genérico/texto
  const conectado = await conectarQZ();
  if (!conectado) {
    throw new Error('QZ_NOT_CONNECTED');
  }

  let targetPrinter = printerName || localStorage.getItem('assigned_label_printer');
  if (!targetPrinter) {
    try {
      targetPrinter = await qz.printers.getDefault();
    } catch (_) {
      targetPrinter = 'DP30S Label Printer';
    }
  }

  const tsplData = generateBatchTspl(items);

  const config = qz.configs.create(targetPrinter, {
    encoding: 'UTF-8',
    size: { width: 50, height: 25 },
    units: 'mm',
  });

  const printData = [
    {
      type: 'raw',
      format: 'command',
      flavor: 'plain',
      data: tsplData,
    },
  ];

  await qz.print(config, printData);
  return { success: true, count: items.length, printer: targetPrinter };
};

/**
 * Helper para generar el código TSPL de la tirada completa de etiquetas
 */
const generateBatchTspl = (items = []) => {
  const chunks = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const prod = item.producto || item;
    const variante = item.variante || null;
    const pieza = item.pieza || null;

    const nombre = (prod?.nombre || prod?.nombre_p || 'PRENDA')
      .replace(/"/g, "'")
      .substring(0, 22)
      .toUpperCase();

    const marca = (prod?.marca?.nombre || prod?.marca || 'GIANNA')
      .replace(/"/g, "'")
      .substring(0, 10)
      .toUpperCase();

    const talla = (pieza?.talla || variante?.talla || prod?.talla || '').trim();
    const color = (pieza?.color || variante?.color_nombre || variante?.color?.nombre || prod?.color || '').trim();

    const partes = [];
    if (talla) partes.push(`T:${talla}`);
    if (color) partes.push(`C:${color}`);
    const detalleTallaColor = (partes.length > 0 ? partes.join(' ') : 'Estándar').substring(0, 18);

    const barcode = (
      pieza?.codigo_barra ||
      pieza?.codigo ||
      variante?.codigo_barra ||
      variante?.codigo ||
      prod?.codigo_barras ||
      prod?.codigo_barra ||
      'P000000000001'
    ).toUpperCase();

    // Comandos TSPL calibrados exactamente a rollo de 50mm x 25mm con gap de 2mm
    chunks.push(
      `SIZE 50 mm, 25 mm\r\n` +
      `GAP 2 mm, 0 mm\r\n` +
      `DIRECTION 1\r\n` +
      `REFERENCE 0,0\r\n` +
      `CLS\r\n` +
      `TEXT 12,12,"0",0,1,1,"${nombre}"\r\n` +
      `TEXT 285,12,"0",0,1,1,"${marca}"\r\n` +
      `TEXT 12,32,"0",0,1,1,"${detalleTallaColor}"\r\n` +
      `BARCODE 22,54,"128",38,1,0,2,2,"${barcode}"\r\n` +
      `PRINT 1,1\r\n`
    );
  }

  return chunks.join('');
};

export default {
  conectarQZ,
  desconectarQZ,
  isQZActivo,
  obtenerImpresorasQZ,
  imprimirEtiquetasQZ,
  imprimirEtiquetasPixelQZ,
  generarHtmlEtiquetas,
  generarListaHtmlEtiquetas,
};
