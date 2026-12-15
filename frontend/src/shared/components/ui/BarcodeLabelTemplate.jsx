import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

/**
 * Helper para extraer texto limpio de valores que pueden ser strings u objetos
 */
const formatAttrValue = (val) => {
  if (!val) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'object') {
    return (val.nombre || val.valor || val.name || val.codigo || '').trim();
  }
  return String(val).trim();
};

/**
 * BarcodeLabelTemplate
 *
 * Renderiza la etiqueta física adhesiva optimizada para rollo térmico de 50mm x 25mm.
 * Layout Jerárquico:
 * - Columna Izquierda: Nombre del Producto arriba, Talla y Color abajo.
 * - Columna Derecha: Marca arriba, Precio de Venta en medio, Precio Alquiler abajo.
 * - Zona Inferior: Código de barras Code128 con número en negrita centrado.
 * - Offset calibrado de 4.8mm a la izquierda para centrado perfecto en impresoras portátiles (DP30S).
 */
const BarcodeLabelTemplate = ({ producto, variante = null, pieza = null }) => {
  const svgRef = useRef(null);

  // 1. Resolver Código de Barras (prioridad: pieza > variante > producto)
  const rawBarcode = 
    formatAttrValue(pieza?.codigo_barra) || 
    formatAttrValue(pieza?.codigo) || 
    formatAttrValue(variante?.codigo_barra) || 
    formatAttrValue(variante?.codigo) || 
    formatAttrValue(producto?.codigo_barras) || 
    formatAttrValue(producto?.codigo_barra) || 
    formatAttrValue(producto?.sku) || 
    '';

  const defaultBarcode = (producto?.id || producto?.id_producto)
    ? `P${String(producto.id || producto.id_producto).padStart(12, '0')}`
    : 'P000000000001';

  const barcodeValue = rawBarcode && rawBarcode.trim()
    ? rawBarcode.trim().toUpperCase()
    : defaultBarcode;

  // 2. Resolver Nombre y Marca
  const nombre = 
    producto?.nombre || 
    producto?.nombre_p || 
    variante?.producto?.nombre || 
    variante?.producto?.nombre_p || 
    pieza?.producto?.nombre || 
    pieza?.producto?.nombre_p || 
    'Producto';

  const marca = 
    formatAttrValue(producto?.marca?.nombre) || 
    formatAttrValue(producto?.marca) || 
    formatAttrValue(variante?.producto?.marca?.nombre) || 
    formatAttrValue(pieza?.producto?.marca?.nombre) || 
    'GIANNA';

  // 3. Resolver Talla y Color con desanidado seguro de objetos
  const rawTalla = 
    formatAttrValue(pieza?.talla) || 
    formatAttrValue(pieza?.tallaRelacion) || 
    formatAttrValue(variante?.talla) || 
    formatAttrValue(variante?.tallaRelacion) || 
    formatAttrValue(producto?.talla) || 
    formatAttrValue(producto?.talla_nombre) || 
    '';

  const rawColor = 
    formatAttrValue(pieza?.color) || 
    formatAttrValue(pieza?.colorRelacion) || 
    formatAttrValue(variante?.color) || 
    formatAttrValue(variante?.colorRelacion) || 
    formatAttrValue(producto?.color) || 
    formatAttrValue(producto?.color_nombre) || 
    '';

  const partes = [];
  if (rawTalla) partes.push(`T: ${rawTalla}`);
  if (rawColor) partes.push(`C: ${rawColor}`);
  const detalleTallaColor = partes.length > 0 ? partes.join(' · ') : 'Estándar';

  useEffect(() => {
    if (svgRef.current && barcodeValue) {
      try {
        JsBarcode(svgRef.current, barcodeValue, {
          format: 'CODE128',
          width: 1.35,
          height: 30,
          displayValue: true,
          fontSize: 10.5,
          margin: 0,
          marginTop: 1,
          marginBottom: 0,
          textMargin: 1,
          font: 'monospace',
          fontOptions: 'bold',
          background: '#ffffff',
          lineColor: '#000000',
          textAlign: 'center',
        });
      } catch (err) {
        console.warn('Error generando código de barras 50x25mm:', barcodeValue, err);
      }
    }
  }, [barcodeValue]);

  if (!producto && !variante && !pieza) return null;

  return (
    <div 
      className="barcode-label-50x25"
      style={{
        width: '50mm',
        height: '25mm',
        maxWidth: '50mm',
        maxHeight: '25mm',
        boxSizing: 'border-box',
        background: '#ffffff',
        color: '#000000',
        padding: '1mm 2mm 0.5mm 2mm',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-start',
        overflow: 'hidden',
        fontFamily: 'Arial, Helvetica, sans-serif',
        lineHeight: 1,
        pageBreakAfter: 'always',
        breakAfter: 'page',
      }}
    >

      {/* ── FILA 1: NOMBRE DEL PRODUCTO (ancho completo, legible y grande) ── */}
      <div style={{
        width: '100%',
        overflow: 'hidden',
      }}>
        <span style={{
          fontSize: '11px',
          fontWeight: '900',
          textTransform: 'uppercase',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          color: '#000000',
          display: 'block',
          width: '100%',
          lineHeight: '13px',
          letterSpacing: '-0.2px',
        }}>
          {nombre}
        </span>
      </div>

      {/* ── FILA 2: [Talla / Color] izq │ [Marca] der ── */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        width: '100%',
        marginTop: '1px',
        lineHeight: '11px',
      }}>
        {/* Izquierda: Talla y Color en negrita */}
        <span style={{
          fontSize: '9.5px',
          fontWeight: '800',
          color: '#000000',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          maxWidth: '32mm',
        }}>
          {detalleTallaColor}
        </span>

        {/* Derecha: Marca del producto */}
        {marca && (
          <span style={{
            fontSize: '9.5px',
            fontWeight: '900',
            color: '#000000',
            whiteSpace: 'nowrap',
            textAlign: 'right',
            textTransform: 'uppercase',
            flexShrink: 0,
            marginLeft: '4px',
          }}>
            {marca}
          </span>
        )}
      </div>

      {/* ── SEPARADOR FINO ── */}
      <div style={{
        width: '100%',
        borderTop: '0.8px solid #000000',
        margin: '1px 0',
        flexShrink: 0,
      }} />

      {/* ── CÓDIGO DE BARRAS CODE128 VECTORIAL QUE OCUPA EL RESTO DEL ALTO ── */}
      <div style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        padding: '0',
        minHeight: 0,
      }}>
        <svg 
          ref={svgRef} 
          style={{
            width: '100%',
            maxWidth: '46mm',
            maxHeight: '14mm',
            display: 'block',
            margin: '0 auto',
          }}
        />
      </div>

    </div>
  );
};

export default BarcodeLabelTemplate;
