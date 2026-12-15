import React, { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import api from '../../../services/http/api';
import { getCachedTiendaConfig, setCachedTiendaConfig } from './ticketConfigCache';

/**
 * TicketTemplate
 *
 * Renderiza el diseño compacto de boleta/ticket térmico nativo para 80mm:
 * - Playfair Display: Encabezado de marca (34px) y mensaje de agradecimiento.
 * - Inter: Metadatos con ':', dirección en una sola línea, variantes integradas en el nombre.
 * - JetBrains Mono: Números tabulares, cantidades, precios unitarios, total neto y código de barras.
 * - Bordes punteados de alta resolución (2px dotted #111) y negro sólido (#111111).
 * - Carga dinámica desde la base de datos sin valores fijos.
 *
 * @param {string} tipo         - 'venta' o 'alquiler'
 * @param {Object} transaccion  - Datos de la transacción
 */
const TicketTemplate = ({ tipo = 'venta', transaccion }) => {
  const barcodeSvgRef = useRef(null);
  const [dbConfig, setDbConfig] = useState(() => getCachedTiendaConfig());

  // Carga reactiva de configuración de la tienda si aún no está en cache
  useEffect(() => {
    if (!getCachedTiendaConfig()) {
      api.configuracion.configuraciones.listar()
        .then((res) => {
          const list = res.data?.data || res.data || [];
          const mapped = {};
          if (Array.isArray(list)) {
            list.forEach((item) => {
              if (item.clave) mapped[item.clave] = item.valor;
            });
          }
          setCachedTiendaConfig(mapped);
          setDbConfig(mapped);
        })
        .catch((err) => {
          console.warn("No se pudo cargar la configuración de tienda para el ticket:", err);
        });
    }
  }, []);

  // Código de barras del comprobante: Letra identificadora + 12 dígitos numéricos (13 caracteres, ej. A000000000462 / V000000000462)
  const isVenta = tipo === 'venta';
  const rawId = transaccion
    ? parseInt(transaccion.numero_boleta || transaccion.id_venta || transaccion.id_alquiler || transaccion.id || 1, 10)
    : 0;
  const typeLetter = isVenta ? 'V' : 'A';
  const ticketBarcode = transaccion ? `${typeLetter}${String(rawId).padStart(12, '0')}` : '';

  // Altura reducida del código de barras (30px) — Hook siempre antes de cualquier return temprano
  useEffect(() => {
    if (!transaccion || !barcodeSvgRef.current || !ticketBarcode) return;
    try {
      JsBarcode(barcodeSvgRef.current, ticketBarcode, {
        format: 'CODE128',
        width: 1.35,
        height: 30,
        displayValue: false, // Renderizado debajo con JetBrains Mono
        margin: 0,
        background: 'transparent',
        lineColor: '#000000',
      });
    } catch (err) {
      console.warn('Error generando código de barras de ticket:', ticketBarcode, err);
    }
  }, [transaccion, ticketBarcode]);

  if (!transaccion) return null;

  const isAlquiler = tipo === 'alquiler';

  // Helper formateo fecha con AM / PM limpio (ej. 26/08/2026     01:53 PM)
  const formatFecha = (isoStr) => {
    if (!isoStr) return '—';
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return isoStr;
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      let hours = d.getHours();
      const minutes = String(d.getMinutes()).padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12;
      hours = hours ? hours : 12;
      const formattedHours = String(hours).padStart(2, '0');
      return `${day}/${month}/${year}\u00A0\u00A0\u00A0\u00A0\u00A0${formattedHours}:${minutes} ${ampm}`;
    } catch {
      return isoStr;
    }
  };

  const fmt = (n) => `Bs. ${Number(n ?? 0).toFixed(2)}`;
  const fmtNum = (n) => Number(n ?? 0).toFixed(2);

  // Cálculos para Alquiler
  const totalAlquilerVal = parseFloat(transaccion.total_alquiler || transaccion.total || 0);
  const garantiaMonto = transaccion.garantia && parseFloat(transaccion.garantia.monto) > 0 
    ? parseFloat(transaccion.garantia.monto) 
    : 0.0;
  const multaRetrasoVal = parseFloat(transaccion.multa_retraso || 0);
  const multaDanioVal = parseFloat(transaccion.multa_danio || 0);
  const totalAPagarAlquiler = totalAlquilerVal + garantiaMonto + multaRetrasoVal + multaDanioVal;

  const pagoVal = parseFloat(transaccion.monto_recibido || 0);
  const cambioVal = isVenta 
    ? parseFloat(transaccion.cambio || 0)
    : Math.max(0.0, pagoVal - totalAPagarAlquiler);

  // Cliente
  let clienteNombre = 'Consumidor Final';
  if (!isVenta) {
    const clienteObj = transaccion.cliente;
    if (clienteObj && typeof clienteObj === 'object') {
      clienteNombre = clienteObj.nombre || 'Cliente General';
    } else {
      clienteNombre = transaccion.cliente || 'Cliente General';
    }
  } else if (typeof transaccion.cliente_nombre === 'string' && transaccion.cliente_nombre.trim() !== '') {
    clienteNombre = transaccion.cliente_nombre.trim();
  } else if (transaccion.cliente) {
    if (typeof transaccion.cliente === 'object') {
      clienteNombre = transaccion.cliente.nombre || 'Consumidor Final';
    } else if (typeof transaccion.cliente === 'string' && transaccion.cliente.trim() !== '') {
      clienteNombre = transaccion.cliente;
    }
  }

  // Detalles de la transacción
  const detalles = transaccion.detalles ?? [];

  // Configuración dinámica de la tienda (dbConfig toma prioridad sobre snapshots antiguos)
  const rawConfig = { ...(transaccion.config_tienda || {}), ...(dbConfig || {}) };
  const webTexto = String(rawConfig.web || rawConfig.sitio_web || '').trim();
  const rawRubro = rawConfig.rubro || rawConfig.rubro_tienda || '';
  const storeConfig = {
    nombre: rawConfig.nombre || rawConfig.nombre_tienda || 'GIANNA MODA',
    rubro: (rawRubro === 'FASHION STORE' || rawRubro.toLowerCase().includes('fashion')) ? '' : rawRubro,
    direccion: rawConfig.direccion || '',
    ciudad: rawConfig.ciudad || '',
    nit: rawConfig.nit || null,
    telefono: rawConfig.telefono || rawConfig.celular || '',
    web: webTexto,
  };

  const nitTexto = storeConfig.nit && String(storeConfig.nit).trim() !== ''
    ? (String(storeConfig.nit).toUpperCase().startsWith('NIT') ? storeConfig.nit : `NIT: ${storeConfig.nit}`)
    : null;

  // Teléfono formateado explícitamente con CEL: si existe en la BD
  const celTexto = storeConfig.telefono && String(storeConfig.telefono).trim() !== ''
    ? (String(storeConfig.telefono).toUpperCase().startsWith('CEL:') || String(storeConfig.telefono).toUpperCase().startsWith('TEL:')
        ? String(storeConfig.telefono).replace(/^TEL:/i, 'CEL:')
        : `CEL: ${storeConfig.telefono}`)
    : null;

  // Dirección y ciudad unificadas en una sola fila
  const direccionUnificada = [storeConfig.direccion, storeConfig.ciudad]
    .filter(Boolean)
    .join(storeConfig.direccion && storeConfig.ciudad && !storeConfig.direccion.endsWith('/') && !storeConfig.direccion.endsWith(',') ? ' - ' : ' ');

  return (
    <div 
      className="gianna-ticket-root"
      style={{
        width: '100%',
        maxWidth: '100%',
        boxSizing: 'border-box',
        background: '#ffffff',
        color: '#000000',
        padding: '0 1px 0 1px',
        fontFamily: "Arial, Helvetica, -apple-system, sans-serif",
        fontSize: '12.5px',
        lineHeight: '1.25',
        margin: '0 auto',
      }}
    >
      {/* ─── 1. ENCABEZADO DE MARCA (LOGO GIANNA + MODA ABAJO) ─── */}
      <div style={{ textAlign: 'center', marginBottom: '4px', paddingTop: '0', marginTop: '0' }}>
        <h1 
          style={{ 
            fontFamily: "Arial, Helvetica, sans-serif", 
            fontWeight: '900', 
            fontSize: '34px', 
            letterSpacing: '3px', 
            margin: '0', 
            padding: '0',
            color: '#000000',
            lineHeight: '1.0'
          }}
        >
          GIANNA
        </h1>
        <div 
          style={{ 
            fontFamily: "Arial, Helvetica, sans-serif", 
            fontSize: '12px', 
            letterSpacing: '6px', 
            fontWeight: '900', 
            color: '#000000', 
            marginTop: '1px', 
            textTransform: 'uppercase',
            lineHeight: '1.1'
          }}
        >
          MODA
        </div>
        {storeConfig.rubro && storeConfig.rubro.toUpperCase() !== 'MODA' && (
          <div 
            style={{ 
              fontFamily: "Arial, Helvetica, sans-serif", 
              fontSize: '10.5px', 
              letterSpacing: '2px', 
              fontWeight: '800', 
              color: '#000000', 
              marginTop: '1px', 
              textTransform: 'uppercase'
            }}
          >
            {storeConfig.rubro}
          </div>
        )}
        {direccionUnificada && (
          <div 
            style={{ 
              fontFamily: "Arial, Helvetica, sans-serif",
              fontSize: '11px', 
              fontWeight: '800', 
              color: '#000000', 
              marginTop: '2px', 
              lineHeight: '1.2' 
            }}
          >
            {direccionUnificada}
          </div>
        )}
        {(celTexto || nitTexto) && (
          <div 
            style={{ 
              fontFamily: "Arial, Helvetica, sans-serif",
              fontSize: '11px', 
              fontWeight: '800', 
              letterSpacing: '0.5px', 
              marginTop: '1px',
              color: '#000000'
            }}
          >
            {celTexto}
            {celTexto && nitTexto ? ' · ' : ''}
            {nitTexto || ''}
          </div>
        )}
      </div>

      {/* Línea divisoria sólida */}
      <hr style={{ border: 'none', borderTop: '2px solid #000000', margin: '3px 0' }} />

      {/* ─── 2. DATOS DEL COMPROBANTE ─── */}
      <div 
        style={{ 
          fontFamily: "Arial, Helvetica, sans-serif", 
          textAlign: 'center', 
          fontWeight: '900', 
          letterSpacing: '1.5px', 
          fontSize: '13.5px', 
          marginBottom: '3px',
          color: '#000000',
          textTransform: 'uppercase'
        }}
      >
        {isVenta ? 'BOLETA DE VENTA' : 'BOLETA DE ALQUILER'}
      </div>

      <div style={{ marginBottom: '4px', fontFamily: "Arial, Helvetica, sans-serif", fontSize: '11.5px', lineHeight: '1.3', textAlign: 'left' }}>
        <div style={{ marginBottom: '2px' }}>
          <span style={{ color: '#000000', fontWeight: '900' }}>N°: </span>
          <span style={{ fontFamily: "Consolas, 'Courier New', monospace", fontWeight: '900', color: '#000000' }}>
            {ticketBarcode}
          </span>
        </div>
        <div style={{ marginBottom: '2px' }}>
          <span style={{ color: '#000000', fontWeight: '900' }}>FECHA: </span>
          <span style={{ fontWeight: '800', color: '#000000' }}>
            {formatFecha(transaccion.fecha_hora || transaccion.fecha_alquiler)}
          </span>
        </div>
        <div style={{ marginBottom: '2px' }}>
          <span style={{ color: '#000000', fontWeight: '900' }}>CLIENTE: </span>
          <span style={{ fontWeight: '800', color: '#000000' }}>
            {clienteNombre}
          </span>
        </div>
        <div>
          <span style={{ color: '#000000', fontWeight: '900' }}>ATENDIDO POR: </span>
          <span style={{ fontWeight: '800', color: '#000000' }}>
            {transaccion.usuario?.nombre || transaccion.vendedor || 'Admin Gianna'}
          </span>
        </div>
      </div>
      {isAlquiler && (
        <div 
          style={{ 
            border: '2px solid #000000', 
            padding: '3px 4px', 
            textAlign: 'center', 
            margin: '3px 0', 
            fontSize: '10px',
            borderRadius: '2px'
          }}
        >
          <div style={{ fontWeight: '900', textTransform: 'uppercase', color: '#000000' }}>
            FECHA Y HORA LÍMITE DE DEVOLUCIÓN:
          </div>
          <div style={{ fontFamily: "Consolas, monospace", fontWeight: '900', fontSize: '11.5px', margin: '1px 0', color: '#000000' }}>
            {formatFecha(transaccion.fecha_devolucion_estimada)}
          </div>
        </div>
      )}

      {/* Línea divisoria punteada antes de productos */}
      <hr style={{ border: 'none', borderTop: '1.5px dashed #000000', margin: '3px 0' }} />

      {/* ─── 3. TABLA DE PRODUCTOS / ÍTEMS ─── */}
      <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '2px' }}>
        <thead>
          <tr>
            <th 
              style={{ 
                fontFamily: "Arial, Helvetica, sans-serif", 
                fontSize: '10px', 
                letterSpacing: '0.5px', 
                fontWeight: '900', 
                textTransform: 'uppercase', 
                textAlign: 'left', 
                paddingBottom: '2px', 
                paddingTop: '1px',
                borderBottom: '1.5px dashed #000000', 
                color: '#000000',
                width: '42%'
              }}
            >
              Producto
            </th>
            <th 
              style={{ 
                fontFamily: "Arial, Helvetica, sans-serif", 
                fontSize: '10px', 
                letterSpacing: '0.5px', 
                fontWeight: '900', 
                textTransform: 'uppercase', 
                textAlign: 'center', 
                paddingBottom: '2px', 
                paddingTop: '1px',
                borderBottom: '1.5px dashed #000000', 
                color: '#000000',
                width: '8%'
              }}
            >
              Cant
            </th>
            <th 
              style={{ 
                fontFamily: "Arial, Helvetica, sans-serif", 
                fontSize: '10px', 
                letterSpacing: '0.5px', 
                fontWeight: '900', 
                textTransform: 'uppercase', 
                textAlign: 'right', 
                paddingBottom: '2px', 
                paddingTop: '1px',
                borderBottom: '1.5px dashed #000000', 
                color: '#000000',
                width: '25%'
              }}
            >
              P.Unit
            </th>
            <th 
              style={{ 
                fontFamily: "Arial, Helvetica, sans-serif", 
                fontSize: '10px', 
                letterSpacing: '0.5px', 
                fontWeight: '900', 
                textTransform: 'uppercase', 
                textAlign: 'right', 
                paddingBottom: '2px', 
                paddingTop: '1px',
                borderBottom: '1.5px dashed #000000', 
                color: '#000000',
                width: '25%'
              }}
            >
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {isVenta ? (
            detalles
              .map((det) => {
                const cantOriginal = Number(det.cantidad || 1);
                const cantDev = Number(det.cantidad_devuelta || 0);
                const cantEfectiva = Math.max(0, cantOriginal - cantDev);
                return { ...det, cantEfectiva };
              })
              .filter((det) => det.cantEfectiva > 0)
              .map((det, index) => {
                let nombreProd = 'Producto';
                let varianteTexto = null;

                const getTalla = (obj) => typeof obj?.talla === 'object' ? (obj.talla?.valor || obj.talla?.nombre) : obj?.talla;
                const getColor = (obj) => typeof obj?.color === 'object' ? (obj.color?.nombre || obj.color?.valor) : obj?.color;

                if (det.variante) {
                  nombreProd = det.variante.producto?.nombre || det.variante.producto?.nombre_p || det.nombre || 'Producto';
                  const t = getTalla(det.variante) || 'Única';
                  const c = getColor(det.variante) || 'Estándar';
                  varianteTexto = `(${t}/${c})`;
                } else if (det.pieza) {
                  nombreProd = det.pieza.producto?.nombre || det.pieza.producto?.nombre_p || det.nombre || 'Pieza';
                  const t = getTalla(det.pieza) || 'Única';
                  const c = getColor(det.pieza) || 'Estándar';
                  varianteTexto = `(${t}/${c})`;
                } else if (det.nombre) {
                  nombreProd = det.nombre;
                }

                const pUnit = Number(det.precio_unitario || 0);
                const subtotalNeto = det.cantEfectiva * pUnit;

                return (
                  <tr 
                    key={index}
                    className="item-row" 
                    style={{ 
                      verticalAlign: 'top'
                    }}
                  >
                    <td 
                      style={{ 
                        fontFamily: "'JetBrains Mono', monospace", 
                        fontSize: '11px', 
                        fontWeight: '700', 
                        color: '#000000', 
                        padding: '2.5px 0 1.5px',
                        wordBreak: 'break-word',
                        lineHeight: '1.2'
                      }}
                    >
                      <span>{nombreProd}</span>
                      {varianteTexto && (
                        <span 
                          style={{ 
                            fontFamily: "'Inter', sans-serif", 
                            fontSize: '10px', 
                            fontWeight: '800', 
                            color: '#000000', 
                            marginLeft: '3px',
                            display: 'inline-block'
                          }}
                        >
                          {varianteTexto}
                        </span>
                      )}
                    </td>
                    <td 
                      style={{ 
                        fontFamily: "'JetBrains Mono', monospace", 
                        fontSize: '11px', 
                        fontWeight: '700', 
                        color: '#000000', 
                        padding: '2.5px 0 1.5px', 
                        textAlign: 'center' 
                      }}
                    >
                      {det.cantEfectiva}
                    </td>
                    <td 
                      style={{ 
                        fontFamily: "'JetBrains Mono', monospace", 
                        fontSize: '11px', 
                        fontWeight: '700', 
                        color: '#000000', 
                        padding: '2.5px 0 1.5px', 
                        textAlign: 'right' 
                      }}
                    >
                      {fmtNum(pUnit)}
                    </td>
                    <td 
                      style={{ 
                        fontFamily: "'JetBrains Mono', monospace", 
                        fontSize: '11px', 
                        fontWeight: '700', 
                        color: '#000000', 
                        padding: '2.5px 0 1.5px', 
                        textAlign: 'right' 
                      }}
                    >
                      {fmtNum(subtotalNeto)}
                    </td>
                  </tr>
                );
              })
          ) : (
            detalles.map((det, index) => {
              const nombreProd = det.nombre || 
                (det.pieza?.producto?.nombre || det.pieza?.producto?.nombre_p || 'Prenda');
              const t = det.pieza?.talla || det.talla || 'Única';
              const c = det.pieza?.color || det.color || 'Estándar';
              const varianteTexto = `(${t}/${c})`;
              const pUnit = Number(det.precio_alquiler || 0);

              return (
                <tr 
                  key={index}
                  className="item-row" 
                  style={{ 
                    verticalAlign: 'top'
                  }}
                >
                  <td 
                    style={{ 
                      fontFamily: "'JetBrains Mono', monospace", 
                      fontSize: '11px', 
                      fontWeight: '700', 
                      color: '#000000', 
                      padding: '2.5px 0 1.5px',
                      wordBreak: 'break-word',
                      lineHeight: '1.2'
                    }}
                  >
                    <span>{nombreProd}</span>
                    {varianteTexto && (
                      <span 
                        style={{ 
                          fontFamily: "'Inter', sans-serif", 
                          fontSize: '10px', 
                          fontWeight: '800', 
                          color: '#000000', 
                          marginLeft: '3px',
                          display: 'inline-block'
                        }}
                      >
                        {varianteTexto}
                      </span>
                    )}
                  </td>
                  <td 
                    style={{ 
                      fontFamily: "'JetBrains Mono', monospace", 
                      fontSize: '11px', 
                      fontWeight: '700', 
                      color: '#000000', 
                      padding: '2.5px 0 1.5px', 
                      textAlign: 'center' 
                    }}
                  >
                    1
                  </td>
                  <td 
                    style={{ 
                      fontFamily: "'JetBrains Mono', monospace", 
                      fontSize: '11px', 
                      fontWeight: '700', 
                      color: '#000000', 
                      padding: '2.5px 0 1.5px', 
                      textAlign: 'right' 
                    }}
                  >
                    {fmtNum(pUnit)}
                  </td>
                  <td 
                    style={{ 
                      fontFamily: "'JetBrains Mono', monospace", 
                      fontSize: '11px', 
                      fontWeight: '700', 
                      color: '#000000', 
                      padding: '2.5px 0 1.5px', 
                      textAlign: 'right' 
                    }}
                  >
                    {fmtNum(pUnit)}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>

      {/* ─── 4. RESUMEN DE TOTALES (LÍNEAS RECTAS) ─── */}
      <div className="totals" style={{ marginTop: '4px' }}>
        {isVenta ? (
          <>
            {(() => {
              const totalDevueltoVal = parseFloat(
                transaccion.total_devuelto ??
                (transaccion.detalles?.reduce((acc, d) => acc + (parseFloat(d.monto_devuelto) || 0), 0)) ??
                0.0
              );
              const totalInicialVal = parseFloat(transaccion.total || 0);
              const totalNetoVal = transaccion.total_neto !== undefined
                ? parseFloat(transaccion.total_neto)
                : Math.max(0.0, totalInicialVal - totalDevueltoVal);

              const pagoEfectivo = pagoVal > 0 ? (totalDevueltoVal > 0 ? totalNetoVal : pagoVal) : 0;
              const cambioEfectivo = pagoVal > 0 ? (totalDevueltoVal > 0 ? 0 : cambioVal) : 0;

              return (
                <>
                  <div 
                    className="row grand"
                    style={{ 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      fontFamily: "Arial, Helvetica, sans-serif", 
                      fontSize: '14px', 
                      fontWeight: '900', 
                      padding: '3px 0', 
                      borderTop: '2px solid #000000', 
                      borderBottom: '2px solid #000000', 
                      margin: '3px 0', 
                      color: '#000000' 
                    }}
                  >
                    <span>TOTAL NETO</span>
                    <span style={{ fontFamily: "Consolas, 'Courier New', monospace" }}>{fmt(totalNetoVal)}</span>
                  </div>

                  <div 
                    className="row"
                    style={{ 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      fontFamily: "Arial, Helvetica, sans-serif", 
                      fontSize: '11px', 
                      fontWeight: '800', 
                      padding: '1.5px 0', 
                      color: '#000000' 
                    }}
                  >
                    <span>PAGO</span>
                    <span style={{ textTransform: 'capitalize' }}>
                      {Array.isArray(transaccion.pagos) && transaccion.pagos.length > 1
                        ? 'Mixto'
                        : (typeof transaccion.metodo_pago === 'object' ? (transaccion.metodo_pago?.nombre || 'Efectivo') : (transaccion.metodo_pago || 'Efectivo'))}
                    </span>
                  </div>

                  {Array.isArray(transaccion.pagos) && transaccion.pagos.length > 1 && transaccion.pagos.map((p, idx) => (
                    <div
                      key={idx}
                      className="row"
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontFamily: "Arial, Helvetica, sans-serif",
                        fontSize: '10.5px',
                        fontWeight: '700',
                        padding: '1px 0 1px 6px',
                        color: '#000000'
                      }}
                    >
                      <span>· {p.metodo || 'Método'}</span>
                      <span style={{ fontFamily: "Consolas, 'Courier New', monospace" }}>{fmt(p.monto)}</span>
                    </div>
                  ))}

                  {pagoVal > 0 && (!(Array.isArray(transaccion.pagos) && transaccion.pagos.length > 1) || cambioEfectivo > 0) && (
                    <>
                      <div 
                        className="row"
                        style={{ 
                          display: 'flex', 
                          justifyContent: 'space-between', 
                          fontFamily: "Arial, Helvetica, sans-serif", 
                          fontSize: '11px', 
                          fontWeight: '800', 
                          padding: '1.5px 0', 
                          color: '#000000' 
                        }}
                      >
                        <span>EFECTIVO RECIBIDO</span>
                        <span style={{ fontFamily: "Consolas, 'Courier New', monospace" }}>{fmt(pagoEfectivo)}</span>
                      </div>
                      <div 
                        className="row"
                        style={{ 
                          display: 'flex', 
                          justifyContent: 'space-between', 
                          fontFamily: "Arial, Helvetica, sans-serif", 
                          fontSize: '11px', 
                          fontWeight: '800', 
                          padding: '1.5px 0', 
                          color: '#000000' 
                        }}
                      >
                        <span>CAMBIO / VUELTO</span>
                        <span style={{ fontFamily: "Consolas, 'Courier New', monospace" }}>{fmt(cambioEfectivo)}</span>
                      </div>
                    </>
                  )}
                </>
              );
            })()}
          </>
        ) : (
          <>
            <div 
              className="row"
              style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                fontFamily: "'JetBrains Mono', monospace", 
                fontSize: '11px', 
                fontWeight: '700', 
                padding: '1.5px 0', 
                color: '#000000' 
              }}
            >
              <span>TOTAL ALQUILER</span>
              <span>{fmt(totalAlquilerVal)}</span>
            </div>
            {garantiaMonto > 0 && (
              <div 
                className="row"
                style={{ 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  fontFamily: "'JetBrains Mono', monospace", 
                  fontSize: '11px', 
                  fontWeight: '700', 
                  padding: '1.5px 0', 
                  color: '#000000' 
                }}
              >
                <span>GARANTÍA EN DEPÓSITO</span>
                <span>{fmt(garantiaMonto)}</span>
              </div>
            )}
            {multaRetrasoVal > 0 && (
              <div 
                className="row"
                style={{ 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  fontFamily: "'JetBrains Mono', monospace", 
                  fontSize: '11px', 
                  fontWeight: '700', 
                  padding: '1.5px 0', 
                  color: '#000000' 
                }}
              >
                <span>MULTA POR RETRASO</span>
                <span>{fmt(multaRetrasoVal)}</span>
              </div>
            )}
            {multaDanioVal > 0 && (
              <div 
                className="row"
                style={{ 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  fontFamily: "'JetBrains Mono', monospace", 
                  fontSize: '11px', 
                  fontWeight: '700', 
                  padding: '1.5px 0', 
                  color: '#000000' 
                }}
              >
                <span>MULTA POR DAÑO</span>
                <span>{fmt(multaDanioVal)}</span>
              </div>
            )}
            <div 
              className="row grand"
              style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                fontFamily: "'JetBrains Mono', monospace", 
                fontSize: '14px', 
                fontWeight: '800', 
                padding: '4px 0', 
                borderTop: '1.5px solid #000000', 
                borderBottom: '1.5px solid #000000', 
                margin: '4px 0', 
                color: '#000000' 
              }}
            >
              <span>TOTAL A PAGAR</span>
              <span>{fmt(totalAPagarAlquiler)}</span>
            </div>

            <div 
              className="row"
              style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                fontFamily: "'JetBrains Mono', monospace", 
                fontSize: '11px', 
                fontWeight: '700', 
                padding: '1.5px 0', 
                color: '#000000' 
              }}
            >
              <span>PAGO</span>
              <span style={{ textTransform: 'capitalize' }}>
                {Array.isArray(transaccion.pagos) && transaccion.pagos.length > 1
                  ? 'Mixto'
                  : (typeof transaccion.metodo_pago === 'object' ? (transaccion.metodo_pago?.nombre || 'Efectivo') : (transaccion.metodo_pago || 'Efectivo'))}
              </span>
            </div>

            {Array.isArray(transaccion.pagos) && transaccion.pagos.length > 1 && transaccion.pagos.map((p, idx) => (
              <div
                key={idx}
                className="row"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: '10.5px',
                  fontWeight: '700',
                  padding: '1px 0 1px 6px',
                  color: '#000000'
                }}
              >
                <span>· {p.metodo || 'Método'}</span>
                <span>{fmt(p.monto)}</span>
              </div>
            ))}

            {pagoVal > 0 && (!(Array.isArray(transaccion.pagos) && transaccion.pagos.length > 1) || cambioVal > 0) && (
              <>
                <div 
                  className="row"
                  style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    fontFamily: "'JetBrains Mono', monospace", 
                    fontSize: '11px', 
                    fontWeight: '700', 
                    padding: '1.5px 0', 
                    color: '#000000' 
                  }}
                >
                  <span>MONTO RECIBIDO</span>
                  <span>{fmt(pagoVal)}</span>
                </div>
                <div 
                  className="row"
                  style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    fontFamily: "'JetBrains Mono', monospace", 
                    fontSize: '11px', 
                    fontWeight: '700', 
                    padding: '1.5px 0', 
                    color: '#000000' 
                  }}
                >
                  <span>CAMBIO / VUELTO</span>
                  <span>{fmt(cambioVal)}</span>
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* ─── 5. CÓDIGO DE BARRAS DEL COMPROBANTE ─── */}
      <div className="barcode" style={{ textAlign: 'center', margin: '3px 0 1px' }}>
        <svg 
          ref={barcodeSvgRef} 
          style={{ 
            height: '28px', 
            maxWidth: '100%', 
            display: 'inline-block' 
          }} 
        />
        <div 
          className="code-text"
          style={{ 
            fontFamily: "Consolas, 'Courier New', monospace", 
            fontSize: '11px', 
            letterSpacing: '1.5px', 
            fontWeight: '800', 
            marginTop: '1px',
            color: '#000000'
          }}
        >
          {ticketBarcode}
        </div>
      </div>

      {/* ─── 6. PIE DE PÁGINA Y AGRADECIMIENTO ─── */}
      <div className="thanks" style={{ textAlign: 'center', marginTop: '4px', marginBottom: '0', paddingBottom: '3mm' }}>
        <div 
          className="msg"
          style={{ 
            fontFamily: "Arial, Helvetica, sans-serif", 
            fontWeight: '900', 
            fontSize: '13.5px', 
            color: '#000000',
            letterSpacing: '0.5px',
            lineHeight: '1.2'
          }}
        >
          ¡Gracias por su preferencia!
        </div>
        {(() => {
          const rawUrl = storeConfig.web || 'americangianna.com';
          const displayUrl = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;
          return (
            <div 
              className="url"
              style={{ 
                fontFamily: "Arial, Helvetica, sans-serif", 
                fontSize: '15px', 
                color: '#000000', 
                fontWeight: '900', 
                letterSpacing: '1px', 
                marginTop: '3px',
                marginBottom: '0',
                paddingBottom: '0',
                lineHeight: '1.2'
              }}
            >
              {displayUrl}
            </div>
          );
        })()}
      </div>
    </div>
  );
};

export default TicketTemplate;


