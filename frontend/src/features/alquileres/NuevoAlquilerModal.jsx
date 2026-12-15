import React, { useState, useEffect, useCallback, useRef } from 'react';
import Modal from '../../shared/ui/Modal';
import Button from '../../shared/ui/Button';
import useBarcodeScanner from '../../hooks/useBarcodeScanner';
import { useToast } from '../../context/ToastContext';
import clientesService from '../../services/modules/clientes.service';
import alquileresService from '../../services/modules/alquileres.service';
import inventarioService from '../../services/modules/inventario.service';
import ventasService from '../../services/modules/ventas.service';
import configuracionService from '../../services/modules/configuracion.service';
import { 
  Search, 
  UserPlus, 
  Trash2, 
  Barcode, 
  AlertCircle, 
  DollarSign, 
  ShieldCheck, 
  Calendar, 
  User, 
  Shirt, 
  FileText, 
  ChevronRight, 
  ChevronLeft, 
  Check,
  X
} from 'lucide-react';

const STEPS = [
  { id: 1, title: 'Cliente', icon: User },
  { id: 2, title: 'Prendas', icon: Shirt },
  { id: 3, title: 'Condición Entrega', icon: FileText },
  { id: 4, title: 'Garantía y Pago', icon: ShieldCheck },
  { id: 5, title: 'Confirmar y Cobrar', icon: DollarSign },
];

const DIAS_MAP = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

// Helper para formatear fecha en ISO local (YYYY-MM-DDTHH:mm) sin desfase UTC
const formatToLocalISO = (date) => {
  const pad = (n) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

const matchesBarcode = (itemBarcode, searchCode) => {
  if (!itemBarcode || !searchCode) return false;
  const b1 = String(itemBarcode).trim().toLowerCase();
  const b2 = String(searchCode).trim().toLowerCase();
  if (b1 === b2) return true;
  const num1 = b1.replace(/\D/g, '').replace(/^0+/, '');
  const num2 = b2.replace(/\D/g, '').replace(/^0+/, '');
  return Boolean(num1 && num2 && num1 === num2);
};

const ClienteSearchSection = React.memo(({ onSelectCliente }) => {
  const [term, setTerm] = useState('');
  const [searching, setSearching] = useState(false);
  const [list, setList] = useState([]);
  const timerRef = useRef(null);
  const abortRef = useRef(null);
  const reqIdRef = useRef(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const handleChange = (e) => {
    const nextVal = e.target.value;
    setTerm(nextVal);

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (!nextVal.trim()) {
      if (abortRef.current) abortRef.current.abort();
      setList([]);
      setSearching(false);
      return;
    }

    timerRef.current = setTimeout(() => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const currentReqId = ++reqIdRef.current;

      setSearching(true);
      clientesService.listar({ buscar: nextVal.trim(), per_page: 5 }, { signal: controller.signal })
        .then(res => {
          if (currentReqId !== reqIdRef.current) return;
          const items = res.data?.data || res.data || [];
          setList(items);
        })
        .catch(err => {
          if (err?.name !== 'CanceledError' && err?.name !== 'AbortError' && currentReqId === reqIdRef.current) {
            console.error("Error buscando clientes:", err);
          }
        })
        .finally(() => {
          if (currentReqId === reqIdRef.current) {
            setSearching(false);
          }
        });
    }, 250);
  };

  return (
    <div className="relative">
      <Search size={16} className="absolute left-3.5 top-3 text-neutral-400" />
      <input
        type="text"
        value={term}
        onChange={handleChange}
        placeholder="Buscar por Nombre o C.I. de cliente registrado..."
        className="w-full pl-10 pr-4 py-3 border border-neutral-300 rounded-2xl text-xs font-semibold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-white shadow-sm"
      />

      {searching && (
        <div className="p-3 text-center text-neutral-400 font-bold">Buscando clientes...</div>
      )}

      {list.length > 0 && (
        <div className="absolute z-30 left-0 right-0 top-full mt-1 bg-white border border-neutral-200 rounded-2xl shadow-xl max-h-60 overflow-y-auto divide-y divide-neutral-100">
          {list.map(c => (
            <div
              key={c.id_cliente || c.id}
              onClick={() => {
                onSelectCliente(c);
                setTerm('');
                setList([]);
              }}
              className="p-3 hover:bg-neutral-100 cursor-pointer flex justify-between items-center transition-all"
            >
              <div>
                <div className="font-extrabold text-neutral-800">{c.nombre}</div>
                <div className="text-[10px] text-neutral-500 font-medium">{c.telefono || 'Sin teléfono'}</div>
              </div>
              <span className="font-mono text-xs font-bold text-primary bg-primary/10 px-2 py-1 rounded-lg">
                C.I: {c.cedula_i}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

const PrendaSearchSection = React.memo(({ 
  onAddPiezaToCart, 
  items, 
  piezaError, 
  setPiezaError,
  searchingPieza,
  setSearchingPieza
}) => {
  const [inputVal, setInputVal] = useState('');
  const [results, setResults] = useState([]);
  const [searchingResults, setSearchingResults] = useState(false);
  const timerRef = useRef(null);
  const abortRef = useRef(null);
  const reqIdRef = useRef(0);
  const inputRef = useRef(null);
  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const handleChange = (e) => {
    const nextVal = e.target.value;
    setInputVal(nextVal);
    if (piezaError) setPiezaError('');

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const cleanTerm = nextVal.trim();
    if (!cleanTerm || cleanTerm.length < 2) {
      if (abortRef.current) abortRef.current.abort();
      setResults([]);
      setSearchingResults(false);
      return;
    }

    timerRef.current = setTimeout(() => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const currentReqId = ++reqIdRef.current;

      setSearchingResults(true);
      inventarioService.piezasUnicas.listar(
        { buscar: cleanTerm, estado: 'disponible', solo_alquiler: true, per_page: 15 },
        { signal: controller.signal }
      )
        .then(res => {
          if (currentReqId !== reqIdRef.current) return;
          setResults(res.data?.data || res.data || []);
        })
        .catch(err => {
          if (err?.name !== 'CanceledError' && err?.name !== 'AbortError' && currentReqId === reqIdRef.current) {
            console.error("Error buscando prendas:", err);
          }
        })
        .finally(() => {
          if (currentReqId === reqIdRef.current) {
            setSearchingResults(false);
          }
        });
    }, 180);
  };

  const handleClear = () => {
    setInputVal('');
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (abortRef.current) abortRef.current.abort();
    setResults([]);
    setSearchingResults(false);
    if (inputRef.current) inputRef.current.focus();
  };

  const handleExecuteAdd = async (codeToSearch) => {
    const code = (codeToSearch || inputVal).trim();
    if (!code) return;

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (abortRef.current) abortRef.current.abort();

    setSearchingPieza(true);
    setPiezaError('');

    try {
      // 1. Buscar entre las prendas disponibles para alquiler
      const res = await inventarioService.piezasUnicas.listar({ buscar: code, estado: 'disponible', solo_alquiler: true, per_page: 10 });
      const piezasFound = res.data?.data || res.data || [];

      const exactPieza = piezasFound.find(p => 
        matchesBarcode(p.codigo_barra, code) ||
        matchesBarcode(p.producto?.codigo_barras, code)
      );

      // Si hay coincidencia exacta de código de barras o si solo existe 1 único resultado
      if (exactPieza || piezasFound.length === 1) {
        onAddPiezaToCart(exactPieza || piezasFound[0]);
        handleClear();
        return;
      }

      // Si hay múltiples resultados sin código exacto, no auto-insertar piezasFound[0]; mantener dropdown abierto
      if (piezasFound.length > 1) {
        setResults(piezasFound);
        setPiezaError(`Se encontraron ${piezasFound.length} prendas coincidentes. Por favor selecciona la prenda deseada.`);
        return;
      }

      // 2. Si no se encontró disponible, diagnosticar la razón exacta para informar claramente al usuario
      try {
        const allRes = await inventarioService.piezasUnicas.listar({ buscar: code, solo_alquiler: false, per_page: 5 });
        const allFound = allRes.data?.data || allRes.data || [];
        const piezaExistente = allFound.find(p => 
          matchesBarcode(p.codigo_barra, code) || 
          matchesBarcode(p.producto?.codigo_barras, code)
        ) || allFound[0];

        if (piezaExistente) {
          const nombrePrenda = piezaExistente.producto?.nombre_p || piezaExistente.producto?.nombre || 'Prenda';
          const estadoStr = (typeof piezaExistente.estado === 'object' ? piezaExistente.estado?.value : piezaExistente.estado)?.toLowerCase();
          const codigoMostrar = piezaExistente.codigo_barra || code;

          let errorMsg = '';
          if (estadoStr === 'alquilada') {
            errorMsg = `La prenda "${nombrePrenda}" (${codigoMostrar}) actualmente ya se encuentra ALQUILADA.`;
          } else if (estadoStr === 'vendida') {
            errorMsg = `La prenda "${nombrePrenda}" (${codigoMostrar}) ya fue VENDIDA.`;
          } else if (estadoStr === 'en_mantenimiento') {
            errorMsg = `La prenda "${nombrePrenda}" (${codigoMostrar}) se encuentra en MANTENIMIENTO / LAVANDERÍA.`;
          } else if (estadoStr === 'baja') {
            errorMsg = `La prenda "${nombrePrenda}" (${codigoMostrar}) fue dada de BAJA.`;
          } else if (!piezaExistente.producto?.permite_alquiler) {
            errorMsg = `La prenda "${nombrePrenda}" no está habilitada para alquiler.`;
          } else {
            errorMsg = `La prenda "${nombrePrenda}" (${codigoMostrar}) no está disponible (Estado actual: ${estadoStr?.toUpperCase() || 'NO DISPONIBLE'}).`;
          }

          setPiezaError(errorMsg);
          showToast(errorMsg, "warning");
          return;
        }
      } catch (e) {
        console.warn("No se pudo diagnosticar el estado alternativo de la pieza:", e);
      }

      setPiezaError(`No se encontró ninguna prenda registrada con el código o nombre "${code}".`);
      showToast(`Prenda no encontrada: "${code}"`, "error");
    } catch (err) {
      console.error("Error al buscar la pieza por código:", err);
      setPiezaError('Error de comunicación al buscar la prenda en inventario.');
    } finally {
      setSearchingPieza(false);
    }
  };

  const handleSelectPieza = (pieza) => {
    onAddPiezaToCart(pieza);
    handleClear();
  };

  return (
    <div className="relative">
      <div className="flex gap-2">
        <div className="relative flex-1 flex items-center">
          <Barcode size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            data-barcode-input="true"
            value={inputVal}
            onChange={handleChange}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleExecuteAdd();
              }
            }}
            placeholder="Buscar por nombre de producto o escanear código de barras..."
            className="w-full pl-10 pr-10 py-3 border border-neutral-300 rounded-2xl text-xs font-semibold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none shadow-sm bg-white"
          />
          {inputVal && (
            <button
              type="button"
              onClick={handleClear}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 p-1 rounded-md hover:bg-neutral-100 cursor-pointer"
              title="Limpiar"
            >
              <X size={14} />
            </button>
          )}
        </div>
        <Button
          type="button"
          onClick={() => handleExecuteAdd()}
          disabled={searchingPieza || !inputVal.trim()}
          className="bg-neutral-900 text-white font-extrabold px-5 rounded-2xl text-xs shrink-0"
        >
          {searchingPieza ? 'Buscando...' : 'Agregar Prenda'}
        </Button>
      </div>

      {/* Autocomplete Dropdown de sugerencias cuando el usuario escribe */}
      {searchingResults && (
        <div className="absolute z-30 left-0 right-0 top-full mt-1 bg-white border border-neutral-200 rounded-2xl shadow-xl p-3 text-center text-xs font-bold text-neutral-400">
          Buscando prendas disponibles...
        </div>
      )}

      {!searchingResults && results.length > 0 && (
        <div className="absolute z-30 left-0 right-0 top-full mt-1 bg-white border border-neutral-200 rounded-2xl shadow-xl max-h-64 overflow-y-auto divide-y divide-neutral-100">
          <div className="p-2 bg-neutral-50 text-[10px] font-bold text-neutral-500 uppercase tracking-wider">
            Prendas encontradas ({results.length})
          </div>
          {results.map(pieza => {
            const pId = pieza.id_pieza || pieza.id;
            const pNombre = pieza.producto?.nombre || pieza.producto?.nombre_p || 'Prenda';
            const pTalla = typeof pieza.talla === 'object' ? pieza.talla?.valor : (pieza.tallaRelacion?.valor || pieza.talla || 'Única');
            const pColor = typeof pieza.color === 'object' ? pieza.color?.nombre : (pieza.colorRelacion?.nombre || pieza.color || 'Varios');
            const pPrecio = parseFloat(pieza.precio_alquiler || pieza.producto?.precio_alquiler_base || 0);
            const pEstado = (typeof pieza.estado === 'object' ? pieza.estado?.value : pieza.estado)?.toLowerCase() || 'disponible';
            const isAvailable = pEstado === 'disponible';
            const isAlreadyAdded = items.some(it => it.id_pieza === pId);

            return (
              <div
                key={pId}
                onClick={() => {
                  if (isAvailable && !isAlreadyAdded) {
                    handleSelectPieza(pieza);
                  }
                }}
                className={`p-3 flex items-center justify-between transition-all ${
                  !isAvailable 
                    ? 'opacity-40 cursor-not-allowed bg-neutral-50' 
                    : isAlreadyAdded 
                      ? 'bg-amber-50/60 cursor-not-allowed' 
                      : 'hover:bg-neutral-50 cursor-pointer'
                }`}
              >
                <div className="flex-1 min-w-0 pr-2">
                  <div className="flex items-center space-x-2">
                    <span className="font-extrabold text-neutral-800 text-xs truncate">{pNombre}</span>
                    {isAlreadyAdded && (
                      <span className="text-[9px] bg-amber-200 text-amber-900 font-bold px-1.5 py-0.5 rounded">En contrato</span>
                    )}
                  </div>
                  <div className="flex items-center space-x-3 text-[10px] text-neutral-500 mt-0.5">
                    <span>Talla: <strong>{pTalla}</strong></span>
                    <span>Color: <strong>{pColor}</strong></span>
                    <span className="font-mono text-neutral-400 font-medium">#{pieza.codigo_barra}</span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-bold text-primary text-xs">Bs. {pPrecio.toFixed(2)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});

const NuevoAlquilerModal = ({ isOpen, onClose, onSuccess }) => {
  const [currentStep, setCurrentStep] = useState(1);
  const { showToast } = useToast();

  // Items in rental cart
  const [items, setItems] = useState([]);
  const [searchingPieza, setSearchingPieza] = useState(false);
  const [piezaError, setPiezaError] = useState('');

  // Cliente selection state
  const [selectedCliente, setSelectedCliente] = useState(null);
  const [showNewClienteForm, setShowNewClienteForm] = useState(false);

  // New Cliente Inline Form
  const [newClienteData, setNewClienteData] = useState({
    nombre: '',
    cedula_i: '',
    telefono: '',
    direccion: '',
  });
  const [creatingCliente, setCreatingCliente] = useState(false);
  const [clienteFormError, setClienteFormError] = useState('');

  // Guarantee state
  const [garantiaTipo, setGarantiaTipo] = useState('efectivo');
  const [garantiaMonto, setGarantiaMonto] = useState('');
  const [garantiaDetalle, setGarantiaDetalle] = useState('');

  const [metodosPago, setMetodosPago] = useState([]);
  const [selectedMetodoP, setSelectedMetodoP] = useState('');
  const [montoQrMixto, setMontoQrMixto] = useState('');
  const [montoEfectivoMixto, setMontoEfectivoMixto] = useState('');
  const [idMetodoQrMixto, setIdMetodoQrMixto] = useState('');

  // Parámetros oficiales de la tienda física (cargados dinámicamente)
  const [storeSchedule, setStoreSchedule] = useState({
    hora_apertura: '09:00',
    hora_cierre: '20:00',
    dias_atencion: 'lunes,martes,miercoles,jueves,viernes,sabado',
    horario_atencion: 'Lunes a Sábado de 09:00 a 20:00',
  });
  const storeScheduleRef = useRef(storeSchedule);
  useEffect(() => {
    storeScheduleRef.current = storeSchedule;
  }, [storeSchedule]);

  // Duración rápida del alquiler: null = fecha manual, 24 = 24 horas, 48 = 48 horas
  const [duracionRapida, setDuracionRapida] = useState(24);

  // Calcula la fecha de devolución sumando exactamente las 24h o 48h (a la misma hora que se alquila)
  const calcularFechaDesdeHoras = useCallback((horas, currentSchedule) => {
    const d = new Date();
    d.setTime(d.getTime() + (horas * 60 * 60 * 1000));

    const schedule = currentSchedule || storeScheduleRef.current;
    const diasValidos = (schedule?.dias_atencion || 'lunes,martes,miercoles,jueves,viernes,sabado')
      .split(',').map(x => x.trim().toLowerCase());

    let intentos = 0;
    while (intentos < 7 && !diasValidos.includes(DIAS_MAP[d.getDay()])) {
      d.setDate(d.getDate() + 1);
      intentos++;
    }

    return formatToLocalISO(d);
  }, []);

  const [fechaDevolucion, setFechaDevolucion] = useState(() => {
    return calcularFechaDesdeHoras(24);
  });
  const [montoRecibido, setMontoRecibido] = useState('');
  
  // Submit status
  const [submitting, setSubmitting] = useState(false);
  const [generalError, setGeneralError] = useState('');

  // Load payment methods and store schedule on mount
  useEffect(() => {
    if (isOpen) {
      ventasService.metodosPago.listar()
        .then(res => {
          const list = res.data?.data || res.data || [];
          setMetodosPago(list);
          if (list.length > 0) {
            setSelectedMetodoP(list[0].id_metodo_p || list[0].id);
          }
        })
        .catch(err => console.error("Error cargando métodos de pago:", err));

      configuracionService.configuraciones.listar()
        .then(res => {
          const list = res.data?.data || res.data || [];
          const mapped = {};
          list.forEach(item => {
            mapped[item.clave] = item.valor || '';
          });
          const newSchedule = {
            hora_apertura: mapped.hora_apertura || '09:00',
            hora_cierre: mapped.hora_cierre || '20:00',
            dias_atencion: mapped.dias_atencion || 'lunes,martes,miercoles,jueves,viernes,sabado',
            horario_atencion: mapped.horario_atencion || 'Lunes a Sábado de 09:00 a 20:00',
          };
          setStoreSchedule(newSchedule);
          setFechaDevolucion(calcularFechaDesdeHoras(24, newSchedule));
        })
        .catch(err => console.error("Error cargando horario de tienda:", err));
    }
  }, [isOpen, calcularFechaDesdeHoras]);



  // Add piece directly to cart from an object
  const handleAddPiezaToCart = (pieza) => {
    const idPieza = pieza.id_pieza || pieza.id;
    if (!idPieza) {
      setPiezaError('Error: La prenda seleccionada no posee datos válidos.');
      return;
    }

    const estadoNormalized = (typeof pieza.estado === 'object' ? pieza.estado?.value : pieza.estado)?.toLowerCase();
    if (estadoNormalized && estadoNormalized !== 'disponible') {
      setPiezaError(`La prenda con código "${pieza.codigo_barra}" no está disponible (Estado actual: ${estadoNormalized.toUpperCase()}).`);
      return;
    }

    if (items.some(item => item.id_pieza === idPieza)) {
      const nombrePrenda = pieza.producto?.nombre || pieza.producto?.nombre_p || 'Prenda';
      setPiezaError(`La prenda "${nombrePrenda}" (${pieza.codigo_barra}) ya está agregada al contrato.`);
      return;
    }

    const precioAlquiler = parseFloat(pieza.precio_alquiler || pieza.producto?.precio_alquiler_base || 0);
    const nombrePrenda = pieza.producto?.nombre || pieza.producto?.nombre_p || pieza.nombre || `Prenda (${pieza.codigo_barra})`;
    const tallaVal = typeof pieza.talla === 'object' ? pieza.talla?.valor : (pieza.tallaRelacion?.valor || pieza.talla || 'Única');
    const colorVal = typeof pieza.color === 'object' ? pieza.color?.nombre : (pieza.colorRelacion?.nombre || pieza.color || 'Varios');

    const newItem = {
      id_pieza: idPieza,
      codigo_barra: pieza.codigo_barra,
      nombre: nombrePrenda,
      talla: tallaVal,
      color: colorVal,
      precio_alquiler: precioAlquiler,
      condicion_entrega: 'Excelente estado, limpia, sin manchas',
    };

    setItems(prev => [...prev, newItem]);
    setPiezaError('');
  };

  // Add piece to cart by code/name with detailed status diagnosis
  const handleAddPiezaByCode = async (codigoToSearch) => {
    const code = (codigoToSearch || '').trim();
    if (!code) return;

    setSearchingPieza(true);
    setPiezaError('');

    try {
      // 1. Buscar entre las prendas disponibles para alquiler
      const res = await inventarioService.piezasUnicas.listar({ buscar: code, estado: 'disponible', solo_alquiler: true, per_page: 10 });
      const piezasFound = res.data?.data || res.data || [];
      
      const exactPieza = piezasFound.find(p => 
        matchesBarcode(p.codigo_barra, code) ||
        matchesBarcode(p.producto?.codigo_barras, code)
      );

      // Si hay coincidencia exacta de código de barras o si solo existe 1 único resultado
      if (exactPieza || piezasFound.length === 1) {
        handleAddPiezaToCart(exactPieza || piezasFound[0]);
        return;
      }

      // Si hay múltiples resultados sin código exacto, no auto-insertar piezasFound[0]
      if (piezasFound.length > 1) {
        const msg = `Se encontraron ${piezasFound.length} prendas coincidentes con "${code}". Por favor use el buscador manual o escanee el código específico de la pieza.`;
        setPiezaError(msg);
        showToast(msg, "warning");
        return;
      }

      // 2. Si no se encontró disponible, diagnosticar la razón exacta para informar claramente al usuario
      try {
        const allRes = await inventarioService.piezasUnicas.listar({ buscar: code, solo_alquiler: false, per_page: 5 });
        const allFound = allRes.data?.data || allRes.data || [];
        const piezaExistente = allFound.find(p => 
          matchesBarcode(p.codigo_barra, code) || 
          matchesBarcode(p.producto?.codigo_barras, code)
        ) || allFound[0];

        if (piezaExistente) {
          const nombrePrenda = piezaExistente.producto?.nombre_p || piezaExistente.producto?.nombre || 'Prenda';
          const estadoStr = (typeof piezaExistente.estado === 'object' ? piezaExistente.estado?.value : piezaExistente.estado)?.toLowerCase();
          const codigoMostrar = piezaExistente.codigo_barra || code;

          let errorMsg = '';
          if (estadoStr === 'alquilada') {
            errorMsg = `La prenda "${nombrePrenda}" (${codigoMostrar}) actualmente ya se encuentra ALQUILADA.`;
          } else if (estadoStr === 'vendida') {
            errorMsg = `La prenda "${nombrePrenda}" (${codigoMostrar}) ya fue VENDIDA.`;
          } else if (estadoStr === 'en_mantenimiento') {
            errorMsg = `La prenda "${nombrePrenda}" (${codigoMostrar}) se encuentra en MANTENIMIENTO / LAVANDERÍA.`;
          } else if (estadoStr === 'baja') {
            errorMsg = `La prenda "${nombrePrenda}" (${codigoMostrar}) fue dada de BAJA.`;
          } else if (!piezaExistente.producto?.permite_alquiler) {
            errorMsg = `La prenda "${nombrePrenda}" no está habilitada para alquiler.`;
          } else {
            errorMsg = `La prenda "${nombrePrenda}" (${codigoMostrar}) no está disponible (Estado actual: ${estadoStr?.toUpperCase() || 'NO DISPONIBLE'}).`;
          }

          setPiezaError(errorMsg);
          showToast(errorMsg, "warning");
          return;
        }

        // 3. Si no es pieza única, verificar si es un producto general de stock
        const prodRes = await inventarioService.productos.buscarPorCodigo(code).catch(() => null);
        const prod = prodRes?.data?.data ?? prodRes?.data;
        if (prod) {
          if (prod.tipo_manejo === 'stock') {
            const errorMsg = `El producto "${prod.nombre}" es de inventario de venta por stock, no es una prenda única para alquiler.`;
            setPiezaError(errorMsg);
            showToast(errorMsg, "warning");
            return;
          }
          if (!prod.permite_alquiler) {
            const errorMsg = `El producto "${prod.nombre}" no está habilitado para alquiler.`;
            setPiezaError(errorMsg);
            showToast(errorMsg, "warning");
            return;
          }
        }
      } catch (diagErr) {
        console.error("Error diagnosticando prenda:", diagErr);
      }

      // Si no existe ninguna coincidencia en el catálogo
      const errorMsg = `No se encontró ninguna prenda registrada para "${code}". Verifique el nombre o código de barras.`;
      setPiezaError(errorMsg);
      showToast(errorMsg, "error");
    } catch (err) {
      console.error("Error buscando prenda:", err);
      const backendMsg = err.response?.data?.message || `Error al consultar la prenda "${code}".`;
      setPiezaError(backendMsg);
      showToast(backendMsg, "error");
    } finally {
      setSearchingPieza(false);
    }
  };

  // Hardware barcode scanner hook integration (active during modal)
  useBarcodeScanner({
    enabled: isOpen,
    onScan: (scannedCode) => {
      handleAddPiezaByCode(scannedCode);
    }
  });

  const handleRemoveItem = (idPieza) => {
    setItems(prev => prev.filter(item => item.id_pieza !== idPieza));
  };

  const handleUpdateCondicionEntrega = (idPieza, value) => {
    setItems(prev => prev.map(item => {
      if (item.id_pieza === idPieza) {
        return { ...item, condicion_entrega: value };
      }
      return item;
    }));
  };

  // Handle inline creation of new client
  const handleCreateCliente = async (e) => {
    e.preventDefault();
    if (!newClienteData.nombre.trim() || !newClienteData.cedula_i.trim()) {
      setClienteFormError('Nombre y documento (C.I.) son obligatorios.');
      return;
    }

    setCreatingCliente(true);
    setClienteFormError('');

    try {
      const res = await clientesService.crear(newClienteData);
      const clienteCreado = res.data?.data || res.data;
      
      setSelectedCliente(clienteCreado);
      setShowNewClienteForm(false);
      setNewClienteData({ nombre: '', cedula_i: '', telefono: '', direccion: '' });
    } catch (err) {
      console.error("Error creando cliente:", err);
      // Si el cliente ya existe por CI, intentar recuperarlo y seleccionarlo automáticamente
      const isUniqueError = err.response?.status === 422 && 
        (JSON.stringify(err.response?.data || '').includes('cédula') || 
         JSON.stringify(err.response?.data || '').includes('cedula_i'));

      if (isUniqueError && newClienteData.cedula_i) {
        try {
          const searchRes = await clientesService.listar({ buscar: newClienteData.cedula_i.trim(), per_page: 1 });
          const found = (searchRes.data?.data || searchRes.data || [])[0];
          if (found) {
            setSelectedCliente(found);
            setShowNewClienteForm(false);
            setNewClienteData({ nombre: '', cedula_i: '', telefono: '', direccion: '' });
            return;
          }
        } catch (_) {}
      }

      const backendMsg = err.response?.data?.errors?.cedula_i?.[0] || 
        err.response?.data?.errors?.telefono?.[0] || 
        err.response?.data?.errors?.nombre?.[0] || 
        err.response?.data?.message || 
        'Error al registrar el cliente.';
      setClienteFormError(backendMsg);
    } finally {
      setCreatingCliente(false);
    }
  };

  // Calculations
  const totalAlquiler = items.reduce((sum, item) => sum + (parseFloat(item.precio_alquiler) || 0), 0);
  const montoGarantiaNum = garantiaTipo === 'efectivo' ? (parseFloat(garantiaMonto) || 0) : (parseFloat(garantiaMonto) || 0);
  const totalAPagar = totalAlquiler + (garantiaTipo === 'efectivo' ? montoGarantiaNum : 0);

  const esPagoMixto = selectedMetodoP === 'mixto';
  const metodoEfectivoObj = metodosPago.find(m => (m.nombre || '').toLowerCase().includes('efectivo'));
  const metodosDigitales = metodosPago.filter(m => !(m.nombre || '').toLowerCase().includes('efectivo'));
  const metodoQrObj = metodosDigitales.find(m => String(m.id_metodo_p || m.id) === String(idMetodoQrMixto))
    || metodosDigitales.find(m => {
      const n = (m.nombre || '').toLowerCase();
      return n.includes('qr') || n.includes('transfer');
    })
    || metodosDigitales[0];

  const qrMixtoNum = Math.max(0, parseFloat(montoQrMixto) || 0);
  const efecMixtoNum = Math.max(0, parseFloat(montoEfectivoMixto) || 0);

  const montoRecibidoNum = parseFloat(montoRecibido) || 0;
  const baseCambio = esPagoMixto ? efecMixtoNum : totalAPagar;
  const cambio = Math.max(0, montoRecibidoNum - baseCambio);

  // Wizard Step Validation
  const canGoNext = () => {
    if (currentStep === 1) {
      return !!selectedCliente;
    }
    if (currentStep === 2) {
      return items.length > 0;
    }
    if (currentStep === 3) {
      return items.every(item => item.condicion_entrega.trim().length > 0);
    }
    if (currentStep === 4) {
      if (garantiaTipo !== 'efectivo' && !garantiaDetalle.trim()) {
        return false;
      }
      return !!fechaDevolucion && !!selectedMetodoP;
    }
    return true;
  };

  const handleNextStep = () => {
    setGeneralError('');
    if (!canGoNext()) {
      if (currentStep === 1) setGeneralError('Debe seleccionar o crear un cliente antes de continuar.');
      else if (currentStep === 2) setGeneralError('Debe agregar al menos una prenda al alquiler.');
      else if (currentStep === 3) setGeneralError('Debe especificar la condición de entrega para todas las prendas.');
      else if (currentStep === 4) setGeneralError('Complete la información de garantía, fecha estimada y método de pago.');
      return;
    }
    setCurrentStep(prev => Math.min(5, prev + 1));
  };

  const handlePrevStep = () => {
    setGeneralError('');
    setCurrentStep(prev => Math.max(1, prev - 1));
  };

  // Submit complete rental contract
  const handleSubmitRental = async () => {
    setGeneralError('');

    if (!selectedCliente || items.length === 0 || !fechaDevolucion || !selectedMetodoP) {
      setGeneralError('Por favor verifique que todos los datos requeridos estén completos.');
      return;
    }

    if (garantiaTipo !== 'efectivo' && !garantiaDetalle.trim()) {
      setGeneralError('Debe detallar lo que deja en garantía.');
      return;
    }

    if (esPagoMixto) {
      if (!metodoEfectivoObj || !metodoQrObj) {
        setGeneralError('No hay métodos de pago Efectivo y QR/Digital configurados para pago mixto.');
        return;
      }
      if (qrMixtoNum <= 0 || efecMixtoNum <= 0) {
        setGeneralError('En pago mixto debés ingresar montos mayores a 0 para QR y Efectivo.');
        return;
      }
      if (Math.round((qrMixtoNum + efecMixtoNum) * 100) !== Math.round(totalAPagar * 100)) {
        setGeneralError(`La suma de QR (Bs ${qrMixtoNum.toFixed(2)}) y Efectivo (Bs ${efecMixtoNum.toFixed(2)}) debe ser igual al total a cobrar (Bs ${totalAPagar.toFixed(2)}).`);
        return;
      }
      if (garantiaTipo === 'efectivo' && montoGarantiaNum > 0 && Math.round(efecMixtoNum * 100) < Math.round(montoGarantiaNum * 100)) {
        setGeneralError(`Con garantía en efectivo (Bs ${montoGarantiaNum.toFixed(2)}), el monto en efectivo del pago mixto debe ser al menos Bs ${montoGarantiaNum.toFixed(2)}.`);
        return;
      }
      if (montoRecibido && montoRecibidoNum < efecMixtoNum) {
        setGeneralError(`El efectivo recibido (Bs ${montoRecibidoNum.toFixed(2)}) no puede ser menor al monto en efectivo (Bs ${efecMixtoNum.toFixed(2)}).`);
        return;
      }
    } else if (montoRecibido && montoRecibidoNum < totalAPagar) {
      setGeneralError(`El monto recibido (Bs ${montoRecibidoNum.toFixed(2)}) no puede ser menor al total a pagar (Bs ${totalAPagar.toFixed(2)}).`);
      return;
    }

    setSubmitting(true);

    const esEfectivo = !esPagoMixto && metodosPago.find(m => (m.id_metodo_p || m.id) === parseInt(selectedMetodoP))?.nombre?.toLowerCase()?.includes('efectivo');

    const payload = {
      id_cliente: selectedCliente.id_cliente || selectedCliente.id,
      fecha_devolucion_estimada: fechaDevolucion,
      garantia: {
        tipo: garantiaTipo,
        monto: garantiaTipo === 'efectivo' ? parseFloat(garantiaMonto) || 0 : (parseFloat(garantiaMonto) || 0),
        detalle: garantiaDetalle.trim() || null,
      },
      detalles: items.map(item => ({
        id_pieza: item.id_pieza,
        condicion_entrega: item.condicion_entrega,
      })),
    };

    if (esPagoMixto) {
      payload.pagos = [
        { id_metodo_p: parseInt(metodoEfectivoObj.id_metodo_p || metodoEfectivoObj.id), monto: Number(efecMixtoNum.toFixed(2)) },
        { id_metodo_p: parseInt(metodoQrObj.id_metodo_p || metodoQrObj.id), monto: Number(qrMixtoNum.toFixed(2)) },
      ];
      if (montoRecibido !== '') {
        payload.monto_recibido = parseFloat(montoRecibido);
        payload.cambio = parseFloat((cambio || 0).toFixed(2));
      } else {
        payload.monto_recibido = Number(efecMixtoNum.toFixed(2));
        payload.cambio = 0.0;
      }
    } else {
      payload.id_metodo_p = parseInt(selectedMetodoP);
      if (esEfectivo) {
        if (montoRecibido !== '') {
          payload.monto_recibido = parseFloat(montoRecibido);
          payload.cambio = parseFloat((cambio || 0).toFixed(2));
        } else {
          payload.monto_recibido = parseFloat(totalAPagar.toFixed(2));
          payload.cambio = 0.0;
        }
      }
    }

    try {
      const res = await alquileresService.crear(payload);
      const nuevoAlquiler = res.data?.data || res.data;
      showToast('Alquiler registrado exitosamente', 'success');
      if (onSuccess) onSuccess(nuevoAlquiler);
      handleReset();
      onClose();
    } catch (err) {
      console.error("Error registrando alquiler:", err);
      setGeneralError(err.response?.data?.message || 'Ocurrió un error al procesar el contrato de alquiler.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setCurrentStep(1);
    setItems([]);
    setPiezaError('');
    setSelectedCliente(null);
    setShowNewClienteForm(false);
    setMontoQrMixto('');
    setMontoEfectivoMixto('');
    setIdMetodoQrMixto('');
    setGarantiaTipo('efectivo');
    setGarantiaMonto('');
    setGarantiaDetalle('');
    setGeneralError('');
    setMontoRecibido('');
    setDuracionRapida(24);
    setFechaDevolucion(calcularFechaDesdeHoras(24));
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => { handleReset(); onClose(); }}
      title="Registrar Contrato de Alquiler"
      size="3xl"
    >
      <div className="space-y-6 font-sans text-xs select-none">

        {/* ─── WIZARD STEPPER HEADER ────────────────────────────────────────── */}
        <div className="bg-neutral-50 p-3.5 rounded-2xl border border-neutral-200">
          <div className="flex items-center justify-between">
            {STEPS.map((step) => {
              const isActive = currentStep === step.id;
              const isCompleted = currentStep > step.id;

              return (
                <div 
                  key={step.id} 
                  onClick={() => isCompleted && setCurrentStep(step.id)}
                  className={`flex items-center space-x-2 px-3 py-2 rounded-xl transition-all ${
                    isActive 
                      ? 'bg-primary text-white font-extrabold shadow-md shadow-primary/20 scale-[1.02]' 
                      : isCompleted
                        ? 'text-emerald-700 font-bold bg-emerald-50 cursor-pointer'
                        : 'text-neutral-400 font-medium'
                  }`}
                >
                  <div className={`w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-black ${
                    isActive 
                      ? 'bg-white text-primary' 
                      : isCompleted 
                        ? 'bg-emerald-600 text-white' 
                        : 'bg-neutral-200 text-neutral-600'
                  }`}>
                    {isCompleted ? <Check size={12} strokeWidth={3} /> : step.id}
                  </div>
                  <span className="hidden md:inline text-[11px]">{step.title}</span>
                </div>
              );
            })}
          </div>
        </div>

        {generalError && (
          <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-700 font-bold flex items-center space-x-2 animate-shake">
            <AlertCircle size={16} className="shrink-0 text-red-500" />
            <span>{generalError}</span>
          </div>
        )}

        {/* ─── STEP 1: CLIENTE ────────────────────────────────────────────── */}
        {currentStep === 1 && (
          <div className="space-y-4 animate-fade-in">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-extrabold text-neutral-800 text-sm flex items-center space-x-2">
                  <User size={18} className="text-primary" />
                  <span>Paso 1: Selección o Registro del Cliente</span>
                </h3>
                <p className="text-[11px] text-neutral-500 font-medium mt-0.5">Busque un cliente existente por nombre o C.I., o registre uno nuevo inmediatamente.</p>
              </div>

              {!showNewClienteForm && (
                <Button
                  type="button"
                  onClick={() => setShowNewClienteForm(true)}
                  className="bg-primary hover:bg-primary-dark text-white font-bold text-xs py-1.5 px-3 rounded-xl flex items-center space-x-1 cursor-pointer"
                >
                  <UserPlus size={14} />
                  <span>+ Crear Nuevo Cliente</span>
                </Button>
              )}
            </div>

            {showNewClienteForm ? (
              <form onSubmit={handleCreateCliente} className="bg-white p-5 rounded-2xl border-2 border-primary/20 space-y-4 shadow-sm">
                <div className="flex justify-between items-center border-b pb-2">
                  <h4 className="font-extrabold text-neutral-800 text-xs">Registro Express de Nuevo Cliente</h4>
                  <button 
                    type="button" 
                    onClick={() => setShowNewClienteForm(false)}
                    className="text-neutral-400 hover:text-neutral-600 text-xs font-bold"
                  >
                    Cancelar
                  </button>
                </div>

                {clienteFormError && (
                  <p className="text-red-500 font-bold text-xs p-2 bg-red-50 rounded-lg">{clienteFormError}</p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 mb-1">Nombre Completo *</label>
                    <input
                      type="text"
                      required
                      value={newClienteData.nombre}
                      onChange={(e) => setNewClienteData({ ...newClienteData, nombre: e.target.value })}
                      placeholder="Ej. Alejandra Gómez"
                      className="w-full p-2.5 border rounded-xl text-xs font-semibold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-neutral-700 mb-1">C.I. / Documento de Identidad *</label>
                    <input
                      type="text"
                      required
                      value={newClienteData.cedula_i}
                      onChange={(e) => setNewClienteData({ ...newClienteData, cedula_i: e.target.value })}
                      placeholder="Ej. 8765432 Cba"
                      className="w-full p-2.5 border rounded-xl text-xs font-semibold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-neutral-700 mb-1">Teléfono / Celular</label>
                    <input
                      type="text"
                      value={newClienteData.telefono}
                      onChange={(e) => setNewClienteData({ ...newClienteData, telefono: e.target.value })}
                      placeholder="Ej. 76543210"
                      className="w-full p-2.5 border rounded-xl text-xs font-semibold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-neutral-700 mb-1">Dirección de Domicilio</label>
                    <input
                      type="text"
                      value={newClienteData.direccion}
                      onChange={(e) => setNewClienteData({ ...newClienteData, direccion: e.target.value })}
                      placeholder="Ej. Av. América #123, Z/Norte"
                      className="w-full p-2.5 border rounded-xl text-xs font-semibold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <Button 
                    type="submit" 
                    disabled={creatingCliente}
                    className="bg-primary text-white font-extrabold py-2 px-5 text-xs rounded-xl"
                  >
                    {creatingCliente ? 'Guardando...' : 'Guardar y Seleccionar Cliente'}
                  </Button>
                </div>
              </form>
            ) : (
              <div className="space-y-3">
                {selectedCliente ? (
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between">
                    <div>
                      <div className="font-extrabold text-neutral-900 text-sm">{selectedCliente.nombre}</div>
                      <div className="text-xs text-neutral-600 font-semibold mt-0.5">
                        C.I: <strong>{selectedCliente.cedula_i || 'Sin C.I.'}</strong> | Teléfono: <strong>{selectedCliente.telefono || 'N/A'}</strong>
                      </div>
                      {selectedCliente.direccion && <div className="text-[11px] text-neutral-500 mt-0.5">Dirección: {selectedCliente.direccion}</div>}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => { setSelectedCliente(null); }}
                      className="border-emerald-300 text-emerald-800 hover:bg-emerald-100 font-bold"
                    >
                      Cambiar Cliente
                    </Button>
                  </div>
                ) : (
                  <ClienteSearchSection onSelectCliente={(c) => setSelectedCliente(c)} />
                )}
              </div>
            )}
          </div>
        )}

        {/* ─── STEP 2: PRENDAS ────────────────────────────────────────────── */}
        {currentStep === 2 && (
          <div className="space-y-4 animate-fade-in">
            <div className="border-b pb-3">
              <h3 className="font-extrabold text-neutral-800 text-sm flex items-center space-x-2">
                <Shirt size={18} className="text-primary" />
                <span>Paso 2: Agregar Prendas a Alquilar</span>
              </h3>
              <p className="text-[11px] text-neutral-500 font-medium mt-0.5">
                Escriba el nombre del producto, el código de barras o escanee la etiqueta física con el lector de código de barras.
              </p>
            </div>

            <PrendaSearchSection
              onAddPiezaToCart={handleAddPiezaToCart}
              items={items}
              piezaError={piezaError}
              setPiezaError={setPiezaError}
              searchingPieza={searchingPieza}
              setSearchingPieza={setSearchingPieza}
            />

            {piezaError && (
              <p className="text-red-600 font-bold text-xs p-3 bg-red-50 rounded-xl border border-red-200 flex items-center space-x-1.5">
                <AlertCircle size={15} className="shrink-0 text-red-500" />
                <span>{piezaError}</span>
              </p>
            )}

            {items.length > 0 ? (
              <div className="border border-neutral-200 rounded-2xl overflow-hidden shadow-sm">
                <table className="w-full text-left">
                  <thead className="bg-neutral-100 text-neutral-600 font-bold text-[11px] uppercase border-b">
                    <tr>
                      <th className="p-3">Prenda / Código de Barras</th>
                      <th className="p-3">Talla / Color</th>
                      <th className="p-3 text-right">Precio Alquiler</th>
                      <th className="p-3 text-center">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 text-neutral-800">
                    {items.map(item => (
                      <tr key={item.id_pieza} className="hover:bg-neutral-50">
                        <td className="p-3">
                          <div className="font-extrabold text-neutral-900">{item.nombre}</div>
                          <div className="text-[10px] font-mono text-neutral-500 font-bold flex items-center gap-1 mt-0.5">
                            <Barcode size={12} className="text-neutral-400" />
                            <span>Código: {item.codigo_barra}</span>
                          </div>
                        </td>
                        <td className="p-3 font-semibold text-neutral-600">
                          {item.talla} • {item.color}
                        </td>
                        <td className="p-3 text-right font-extrabold text-neutral-900 text-sm">
                          Bs {item.precio_alquiler.toFixed(2)}
                        </td>
                        <td className="p-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id_pieza)}
                            className="text-red-500 hover:text-red-700 p-1.5 rounded-lg hover:bg-red-50 cursor-pointer"
                            title="Quitar prenda"
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-8 border-2 border-dashed border-neutral-200 rounded-2xl text-center text-neutral-400 font-semibold text-xs space-y-1">
                <Barcode size={24} className="mx-auto text-neutral-300" />
                <p>No hay prendas agregadas al contrato.</p>
                <p className="text-[11px] text-neutral-400">Escriba el nombre o escanee el código de barras para comenzar.</p>
              </div>
            )}
          </div>
        )}

        {/* ─── STEP 3: CONDICIÓN DE ENTREGA (TEXTAREA INDIVIDUAL POR PRENDA) ─── */}
        {currentStep === 3 && (
          <div className="space-y-4 animate-fade-in">
            <div className="border-b pb-3">
              <h3 className="font-extrabold text-neutral-800 text-sm flex items-center space-x-2">
                <FileText size={18} className="text-primary" />
                <span>Paso 3: Inspección y Condición de Entrega por Prenda</span>
              </h3>
              <p className="text-[11px] text-neutral-500 font-medium mt-0.5">
                Describa detalladamente el estado físico de cada prenda al salir de la tienda para proteger legalmente al cliente y a la tienda contra falsos cobros de daños.
              </p>
            </div>

            <div className="space-y-4">
              {items.map((item, index) => (
                <div key={item.id_pieza} className="bg-white p-4 rounded-2xl border border-neutral-200 shadow-sm space-y-2.5">
                  <div className="flex items-center justify-between border-b pb-2">
                    <div>
                      <span className="text-[10px] font-bold text-primary uppercase">Prenda {index + 1} de {items.length}</span>
                      <h4 className="font-extrabold text-neutral-900 text-xs">{item.nombre}</h4>
                      <p className="text-[10px] text-neutral-500 font-semibold">
                        Código: <span className="font-mono">{item.codigo_barra}</span> | Talla: {item.talla} | Color: {item.color}
                      </p>
                    </div>
                    <span className="font-extrabold text-neutral-800">Bs {item.precio_alquiler.toFixed(2)}</span>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-neutral-700 mb-1">
                      Estado de la prenda al momento de entregar *
                    </label>
                    <textarea
                      rows={3}
                      value={item.condicion_entrega}
                      onChange={(e) => handleUpdateCondicionEntrega(item.id_pieza, e.target.value)}
                      placeholder="Ej: Mancha leve de 1cm en dobladillo posterior preexistente, cierre funciona correctamente, botones completos."
                      className="w-full p-3 border border-neutral-300 rounded-xl text-xs font-medium focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ─── STEP 4: GARANTÍA, PLAZOS Y PAGO ────────────────────────────── */}
        {currentStep === 4 && (
          <div className="space-y-5 animate-fade-in">
            <div className="border-b pb-3">
              <h3 className="font-extrabold text-neutral-800 text-sm flex items-center space-x-2">
                <ShieldCheck size={18} className="text-primary" />
                <span>Paso 4: Garantía, Plazos de Devolución y Método de Pago</span>
              </h3>
              <p className="text-[11px] text-neutral-500 font-medium mt-0.5">Especifique el depósito/garantía entregado por el cliente y el método de pago del arriendo.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              
              {/* Sección Garantía Libre */}
              <div className="bg-neutral-50 p-4 rounded-2xl border border-neutral-200 space-y-3">
                <h4 className="font-extrabold text-neutral-800 text-xs flex items-center space-x-1.5">
                  <ShieldCheck size={15} className="text-primary" />
                  <span>Garantía del Alquiler</span>
                </h4>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">Tipo de Garantía *</label>
                  <select
                    value={garantiaTipo}
                    onChange={(e) => setGarantiaTipo(e.target.value)}
                    className="w-full p-2.5 border border-neutral-300 rounded-xl font-bold text-xs bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                  >
                    <option value="efectivo">Efectivo (Depósito Monetario)</option>
                    <option value="prenda_identidad">Documento de Identidad (Carnet / Licencia)</option>
                    <option value="otro">Otro Objeto / Prenda de Valor</option>
                  </select>
                </div>

                {garantiaTipo === 'efectivo' && (
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 mb-1">Monto de Depósito en Efectivo (Bs.) *</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={garantiaMonto}
                      onChange={(e) => setGarantiaMonto(e.target.value)}
                      placeholder="0.00"
                      className="w-full p-2.5 border border-neutral-300 rounded-xl font-bold text-xs bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    />
                    <p className="text-[10px] text-neutral-400 mt-1">Ingrese el monto real en dinero que el cliente deja en prenda.</p>
                  </div>
                )}

                {/* Textarea de Garantía Libre (Requerimiento UX #2) */}
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Detalle de lo que deja en garantía {garantiaTipo !== 'efectivo' && '*'}
                  </label>
                  <textarea
                    rows={3}
                    value={garantiaDetalle}
                    onChange={(e) => setGarantiaDetalle(e.target.value)}
                    placeholder="Ej: Cédula de identidad N° 14277023, más un reloj plateado marca Casio."
                    className="w-full p-3 border border-neutral-300 rounded-xl text-xs font-medium focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-white"
                  />
                  <p className="text-[10px] text-neutral-400 mt-1">Escriba libremente los objetos/documentos entregados en custodia por el cliente.</p>
                </div>
              </div>

              {/* Plazos y Pago */}
              <div className="bg-neutral-50 p-4 rounded-2xl border border-neutral-200 space-y-4">
                <h4 className="font-extrabold text-neutral-800 text-xs flex items-center space-x-1.5">
                  <Calendar size={15} className="text-primary" />
                  <span>Plazo de Devolución y Forma de Pago</span>
                </h4>

                {/* ── Selector rápido de duración ── */}
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-2">
                    Duración del Alquiler *
                  </label>

                  {/* Botones de acceso rápido de duración */}
                  <div className="grid grid-cols-3 gap-2 mb-3">
                    {/* 24 horas */}
                    <button
                      type="button"
                      onClick={() => {
                        setDuracionRapida(24);
                        setFechaDevolucion(calcularFechaDesdeHoras(24));
                      }}
                      className={`flex flex-col items-center py-2.5 px-2 rounded-xl border-2 transition-all cursor-pointer ${
                        duracionRapida === 24
                          ? 'border-primary bg-primary text-white shadow-md shadow-primary/25'
                          : 'border-neutral-200 bg-white text-neutral-700 hover:border-primary/40 hover:bg-primary/5'
                      }`}
                    >
                      <span className="text-base font-black leading-none">24</span>
                      <span className="text-[10px] font-bold mt-0.5">horas</span>
                      <span className={`text-[9px] font-semibold mt-0.5 ${
                        duracionRapida === 24 ? 'text-white/80' : 'text-emerald-600'
                      }`}>Estándar</span>
                    </button>

                    {/* 48 horas */}
                    <button
                      type="button"
                      onClick={() => {
                        setDuracionRapida(48);
                        setFechaDevolucion(calcularFechaDesdeHoras(48));
                      }}
                      className={`flex flex-col items-center py-2.5 px-2 rounded-xl border-2 transition-all cursor-pointer ${
                        duracionRapida === 48
                          ? 'border-orange-500 bg-orange-500 text-white shadow-md shadow-orange-500/25'
                          : 'border-neutral-200 bg-white text-neutral-700 hover:border-orange-400/50 hover:bg-orange-50'
                      }`}
                    >
                      <span className="text-base font-black leading-none">48</span>
                      <span className="text-[10px] font-bold mt-0.5">horas</span>
                      <span className={`text-[9px] font-semibold mt-0.5 ${
                        duracionRapida === 48 ? 'text-white/80' : 'text-orange-600'
                      }`}>Vive lejos</span>
                    </button>

                    {/* Fecha manual */}
                    <button
                      type="button"
                      onClick={() => setDuracionRapida(null)}
                      className={`flex flex-col items-center py-2.5 px-2 rounded-xl border-2 transition-all cursor-pointer ${
                        duracionRapida === null
                          ? 'border-neutral-700 bg-neutral-800 text-white shadow-md'
                          : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 hover:bg-neutral-50'
                      }`}
                    >
                      <Calendar size={15} className={duracionRapida === null ? 'text-white' : 'text-neutral-500'} />
                      <span className="text-[10px] font-bold mt-0.5">Fecha</span>
                      <span className={`text-[9px] font-semibold mt-0.5 ${
                        duracionRapida === null ? 'text-white/80' : 'text-neutral-400'
                      }`}>Manual</span>
                    </button>
                  </div>

                  {/* Campo de fecha/hora — editable */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[10px] font-bold text-neutral-600">
                        {duracionRapida
                          ? `Fecha y hora de devolución (${duracionRapida} hs a la misma hora):`
                          : 'Seleccione fecha y hora exacta de devolución *'}
                      </label>
                      {duracionRapida !== null && (
                        <button
                          type="button"
                          onClick={() => setDuracionRapida(null)}
                          className="text-[10px] font-bold text-primary hover:underline cursor-pointer"
                        >
                          Editar hora exacta
                        </button>
                      )}
                    </div>
                    <input
                      type="datetime-local"
                      required
                      value={fechaDevolucion}
                      onChange={(e) => {
                        setFechaDevolucion(e.target.value);
                      }}
                      className="w-full p-2.5 border rounded-xl font-bold text-xs bg-white border-neutral-300 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    />
                    {duracionRapida === 48 && (
                      <p className="text-[10px] text-orange-600 font-semibold mt-1.5 flex items-center space-x-1">
                        <AlertCircle size={11} />
                        <span>Justificado: cliente con residencia alejada. La multa inicia al expirar este plazo.</span>
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">Método de Pago del Alquiler *</label>
                  <select
                    value={selectedMetodoP}
                    onChange={(e) => setSelectedMetodoP(e.target.value)}
                    className="w-full p-2.5 border border-neutral-300 rounded-xl font-bold text-xs bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                  >
                    {metodosPago.map(m => (
                      <option key={m.id_metodo_p || m.id} value={m.id_metodo_p || m.id}>
                        {m.nombre}
                      </option>
                    ))}
                    {metodoEfectivoObj && metodosDigitales.length > 0 && (
                      <option value="mixto">Mixto (Efectivo + QR / Transferencia)</option>
                    )}
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ─── STEP 5: CONFIRMACIÓN Y COBRO ───────────────────────────────── */}
        {currentStep === 5 && (
          <div className="space-y-5 animate-fade-in">
            <div className="border-b pb-3">
              <h3 className="font-extrabold text-neutral-800 text-sm flex items-center space-x-2">
                <DollarSign size={18} className="text-primary" />
                <span>Paso 5: Resumen Final y Cobro en Caja</span>
              </h3>
              <p className="text-[11px] text-neutral-500 font-medium mt-0.5">Revise la información completa del contrato antes de registrar el cobro final.</p>
            </div>

            {/* Resumen Completo */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-neutral-50 p-3.5 rounded-2xl border border-neutral-200 space-y-2">
                <span className="text-[10px] font-bold text-neutral-400 uppercase">Cliente</span>
                <div className="font-extrabold text-neutral-800 text-xs">{selectedCliente?.nombre}</div>
                <div className="text-xs text-neutral-600">C.I: {selectedCliente?.cedula_i || 'N/A'} | Tel: {selectedCliente?.telefono || 'N/A'}</div>
              </div>

              <div className="bg-neutral-50 p-3.5 rounded-2xl border border-neutral-200 space-y-2">
                <span className="text-[10px] font-bold text-neutral-400 uppercase">Garantía Guardada</span>
                <div className="font-extrabold text-neutral-800 text-xs uppercase">{garantiaTipo} ({garantiaTipo === 'efectivo' ? `Bs ${montoGarantiaNum.toFixed(2)}` : 'Documento/Objeto'})</div>
                <div className="text-xs text-neutral-600 truncate">{garantiaDetalle || 'Sin detalle de texto'}</div>
              </div>

              {/* Plazo de devolución */}
              <div className={`col-span-full p-3.5 rounded-2xl border space-y-1 ${
                duracionRapida === 48
                  ? 'bg-orange-50 border-orange-200'
                  : 'bg-neutral-50 border-neutral-200'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-neutral-400 uppercase">Plazo de Devolución</span>
                  {duracionRapida ? (
                    <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                      duracionRapida === 24
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-orange-100 text-orange-700'
                    }`}>
                      {duracionRapida === 24 ? '24 hs — Estándar' : '48 hs — Vive lejos'}
                    </span>
                  ) : (
                    <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-neutral-200 text-neutral-600">Fecha manual</span>
                  )}
                </div>
                <div className="font-extrabold text-neutral-800 text-xs">
                  {fechaDevolucion
                    ? new Date(fechaDevolucion).toLocaleString('es-BO', { dateStyle: 'full', timeStyle: 'short' })
                    : '—'}
                </div>
                <p className="text-[10px] text-neutral-500 font-semibold">
                  La multa aplica desde el momento del registro del contrato.
                </p>
              </div>

            </div>

            {/* Resumen Financiero */}
            <div className="bg-neutral-900 text-white p-5 rounded-2xl space-y-4 shadow-lg">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center border-b border-neutral-800 pb-4">
                <div>
                  <span className="block text-[10px] uppercase font-bold text-neutral-400">Total Alquiler</span>
                  <span className="text-base font-black text-white">Bs {totalAlquiler.toFixed(2)}</span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-neutral-400">Garantía ({garantiaTipo})</span>
                  <span className="text-base font-black text-yellow-400">
                    {garantiaTipo === 'efectivo' ? `Bs ${montoGarantiaNum.toFixed(2)}` : 'Prenda/Doc'}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-neutral-400">Total a Cobrar</span>
                  <span className="text-lg font-black text-emerald-400">Bs {totalAPagar.toFixed(2)}</span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-neutral-400">Cambio</span>
                  <span className="text-lg font-black text-emerald-400">Bs {cambio.toFixed(2)}</span>
                </div>
              </div>

              {esPagoMixto && (
                <div className="bg-neutral-800/80 border border-neutral-700 rounded-xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black text-emerald-400 uppercase tracking-wider">
                      Desglose Pago Mixto (Total: Bs {totalAPagar.toFixed(2)})
                    </span>
                    {metodosDigitales.length > 1 && (
                      <select
                        value={idMetodoQrMixto || (metodoQrObj?.id_metodo_p || metodoQrObj?.id || '')}
                        onChange={(e) => setIdMetodoQrMixto(e.target.value)}
                        className="text-xs font-bold bg-neutral-900 border border-neutral-700 text-white rounded-lg px-2 py-1"
                      >
                        {metodosDigitales.map(md => (
                          <option key={md.id_metodo_p || md.id} value={md.id_metodo_p || md.id}>
                            {md.nombre}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-neutral-300 mb-1">
                        Monto {metodoQrObj?.nombre || 'QR / Transferencia'} (Bs)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="0.00"
                        value={montoQrMixto}
                        onChange={(e) => {
                          const val = e.target.value;
                          setMontoQrMixto(val);
                          const num = parseFloat(val);
                          if (!isNaN(num) && num >= 0 && num <= totalAPagar) {
                            setMontoEfectivoMixto((totalAPagar - num).toFixed(2));
                          }
                        }}
                        className="w-full p-2.5 rounded-xl font-bold text-xs bg-neutral-900 border border-neutral-700 text-white focus:ring-2 focus:ring-primary/40 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-neutral-300 mb-1">
                        Monto Efectivo (Bs)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="0.00"
                        value={montoEfectivoMixto}
                        onChange={(e) => {
                          const val = e.target.value;
                          setMontoEfectivoMixto(val);
                          const num = parseFloat(val);
                          if (!isNaN(num) && num >= 0 && num <= totalAPagar) {
                            setMontoQrMixto((totalAPagar - num).toFixed(2));
                          }
                        }}
                        className="w-full p-2.5 rounded-xl font-bold text-xs bg-neutral-900 border border-neutral-700 text-white focus:ring-2 focus:ring-primary/40 outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-3 pt-1">
                <div className="flex-1">
                  <label className="block text-xs font-bold text-neutral-300 mb-1">
                    {esPagoMixto ? 'Efectivo Entregado en Caja (Bs. - Opcional para cambio)' : 'Monto Recibido en Caja (Bs.)'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder={esPagoMixto ? `Mínimo Bs ${efecMixtoNum.toFixed(2)}` : `Mínimo Bs ${totalAPagar.toFixed(2)}`}
                    value={montoRecibido}
                    onChange={(e) => setMontoRecibido(e.target.value)}
                    className="w-full p-2.5 rounded-xl font-bold text-xs bg-neutral-800 border border-neutral-700 text-white focus:ring-2 focus:ring-primary/40 outline-none"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ─── FOOTER NAV BUTTONS (ATRÁS / SIGUIENTE / REGISTRAR) ───────────── */}
        <div className="flex items-center justify-between pt-4 border-t border-neutral-200">
          <Button
            type="button"
            variant="outline"
            onClick={currentStep === 1 ? onClose : handlePrevStep}
            className="border-neutral-300 text-neutral-700 hover:bg-neutral-100 text-xs font-bold py-2 px-4 rounded-xl flex items-center space-x-1"
          >
            <ChevronLeft size={16} />
            <span>{currentStep === 1 ? 'Cancelar' : 'Paso Anterior'}</span>
          </Button>

          <span className="text-xs font-bold text-neutral-400">
            Paso {currentStep} de 5
          </span>

          {currentStep < 5 ? (
            <Button
              type="button"
              onClick={handleNextStep}
              className="bg-neutral-900 hover:bg-black text-white font-extrabold py-2 px-5 rounded-xl text-xs flex items-center space-x-1 cursor-pointer"
            >
              <span>Siguiente Paso</span>
              <ChevronRight size={16} />
            </Button>
          ) : (
            <Button
              type="button"
              onClick={handleSubmitRental}
              disabled={submitting}
              className="bg-primary hover:bg-primary-dark text-white font-extrabold py-2.5 px-6 rounded-xl text-xs flex items-center space-x-1.5 shadow-md shadow-primary/20 cursor-pointer"
            >
              <Check size={16} strokeWidth={3} />
              <span>{submitting ? 'Procesando...' : 'Confirmar y Registrar Alquiler'}</span>
            </Button>
          )}
        </div>

      </div>
    </Modal>
  );
};

export default NuevoAlquilerModal;
