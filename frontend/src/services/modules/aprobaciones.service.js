// Servicio simulado de solicitudes de aprobación para "American Gianna"
// Almacena las solicitudes en localStorage y ejecuta las llamadas a la API real cuando la Dueña aprueba.

const LOCAL_STORAGE_KEY = 'american_gianna_solicitudes_aprobacion';

const getSolicitudes = () => {
  try {
    const data = localStorage.getItem(LOCAL_STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch (err) {
    console.error("Error reading approvals from localStorage", err);
    return [];
  }
};

const saveSolicitudes = (list) => {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
  } catch (err) {
    console.error("Error saving approvals to localStorage", err);
  }
};



const aprobacionesService = {
  listar: () => {
    return Promise.resolve({ data: getSolicitudes() });
  },

  crear: (tipo, solicitante, motivo, montoOriginal, montoSolicitado, datosAdicionales, estado = 'pendiente') => {
    const list = getSolicitudes();
    const newRequest = {
      id: list.length > 0 ? Math.max(...list.map(r => r.id)) + 1 : 1,
      tipo,
      solicitante,
      fecha: new Date().toISOString(),
      estado,
      motivo,
      monto_original: Number(montoOriginal || 0),
      monto_solicitado: Number(montoSolicitado || 0),
      datos_adicionales: datosAdicionales,
      fecha_resolucion: estado !== 'pendiente' ? new Date().toISOString() : null
    };
    list.unshift(newRequest);
    saveSolicitudes(list);
    return Promise.resolve({ success: true, data: newRequest });
  },

  aprobar: async (id, apiCall) => {
    const list = getSolicitudes();
    const reqIndex = list.findIndex(r => r.id === id);
    if (reqIndex === -1) {
      return Promise.reject(new Error("Solicitud no encontrada"));
    }

    try {
      // Execute the real API call (under the Dueña's session)
      if (typeof apiCall === 'function') {
        await apiCall();
      }

      list[reqIndex].estado = 'aprobada';
      list[reqIndex].fecha_resolucion = new Date().toISOString();
      saveSolicitudes(list);
      return Promise.resolve({ success: true, data: list[reqIndex] });
    } catch (err) {
      console.error("Error executing API action for approval", err);
      const msg = err.response?.data?.message || err.message || "Error al ejecutar acción de aprobación.";
      return Promise.reject(new Error(msg));
    }
  },

  rechazar: (id) => {
    const list = getSolicitudes();
    const reqIndex = list.findIndex(r => r.id === id);
    if (reqIndex === -1) {
      return Promise.reject(new Error("Solicitud no encontrada"));
    }

    list[reqIndex].estado = 'rechazada';
    list[reqIndex].fecha_resolucion = new Date().toISOString();
    saveSolicitudes(list);
    return Promise.resolve({ success: true, data: list[reqIndex] });
  }
};

export default aprobacionesService;
