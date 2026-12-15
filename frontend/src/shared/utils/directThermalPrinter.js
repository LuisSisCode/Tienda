import http from '../../services/http/client';
import { printBarcodeLabel } from './printThermal';

/**
 * Normaliza y limpia strings para evitar caracteres incompatibles con impresoras térmicas
 */
const sanitizeTsplText = (text) => {
  if (!text) return '';
  return String(text)
    .replace(/"/g, "'")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .trim();
};

/**
 * Genera código de comandos TSPL vectoriales para etiquetas de 50mm x 25mm con gap de 2mm
 */
export const generateTsplLabelCommands = (items = []) => {
  const labelList = Array.isArray(items) ? items : [items];
  if (labelList.length === 0) return '';

  let tspl = '';

  labelList.forEach((item) => {
    const prod = item.producto || item;
    const variante = item.variante || null;
    const pieza = item.pieza || null;

    // 1. Extraer nombre y marca
    const nombre = sanitizeTsplText(
      prod?.nombre || prod?.nombre_p || variante?.producto?.nombre || 'PRENDA'
    ).substring(0, 20);

    const marca = sanitizeTsplText(
      prod?.marca?.nombre || prod?.marca || variante?.producto?.marca?.nombre || 'GIANNA'
    ).substring(0, 10);

    // 2. Extraer Talla y Color
    const talla = sanitizeTsplText(
      pieza?.talla || variante?.talla || prod?.talla || prod?.talla_nombre || ''
    );
    const color = sanitizeTsplText(
      pieza?.color || variante?.color_nombre || variante?.color?.nombre || prod?.color || ''
    );

    const partes = [];
    if (talla) partes.push(`T:${talla}`);
    if (color) partes.push(`C:${color}`);
    const detalleTallaColor = (partes.length > 0 ? partes.join(' ') : 'Estándar').substring(0, 18);

    // 3. Extraer Código de Barras
    const barcode = sanitizeTsplText(
      pieza?.codigo_barra || pieza?.codigo || variante?.codigo_barra || variante?.codigo || prod?.codigo_barras || prod?.codigo_barra || prod?.sku || 'P000000000001'
    ).toUpperCase();

    // Comandos TSPL de calibración exacta para etiqueta 50mm x 25mm (sin precios)
    tspl += `SIZE 50 mm, 25 mm\r\n`;
    tspl += `GAP 2 mm, 0 mm\r\n`;
    tspl += `DIRECTION 1\r\n`;
    tspl += `REFERENCE 0,0\r\n`;
    tspl += `CLS\r\n`;
    // Fila 1: Nombre a la izquierda, Marca a la derecha
    tspl += `TEXT 12,10,"0",0,1,1,"${nombre}"\r\n`;
    tspl += `TEXT 280,10,"0",0,1,1,"${marca}"\r\n`;
    // Fila 2: Talla y Color (sin precios)
    tspl += `TEXT 12,30,"0",0,1,1,"${detalleTallaColor}"\r\n`;
    // Fila 3: Código de Barras Code 128 (alto: 38 dots, legible abajo)
    tspl += `BARCODE 20,54,"128",38,1,0,2,2,"${barcode}"\r\n`;
    tspl += `PRINT 1,1\r\n`;
  });

  return tspl;
};
/**
 * Impresión de etiquetas para impresora térmica DP30S / Windows Driver (50mm x 25mm)
 * 
 * Envía el layout vectorial calibrado al driver de la impresora para que imprima
 * el código de barras gráfico, fuentes y precios exactamente en la etiqueta adhesiva de 50mm x 25mm.
 */
export const printLabelsDirect = async ({
  items = [],
  printerName = null,
  fallbackElementId = null,
  elementId = null,
  onStart = null,
  onComplete = null,
}) => {
  if (onStart) onStart();

  const targetId = elementId || fallbackElementId || 'batch-product-labels-container';
  const assignedName = printerName || localStorage.getItem('assigned_label_printer') || 'DP30S Label Printer';

  return printBarcodeLabel(targetId, {
    printerName: assignedName,
    onComplete: (res) => {
      if (onComplete) onComplete(res || { success: true });
    }
  });
};
