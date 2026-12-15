# Checklist de frontend (React/JS; adaptable a Vue, Angular, etc.)

Contenido: 1. Build y configuración · 2. Seguridad · 3. Llamadas a la API · 4. Estado y componentes · 5. Formularios y datos · 6. Rendimiento · 7. UX y casos límite · 8. Accesibilidad y compatibilidad · 9. Pruebas · 10. Dependencias

## 1. Build y configuración
- `npm run build` termina sin errores; revisar warnings (imports no usados, dependencias de hooks, variables no definidas).
- **URL de la API**: ninguna `http://localhost`, IP local o puerto de desarrollo escrita en el código. Debe venir de variables de entorno del build (`VITE_*`, `REACT_APP_*`) y apuntar al dominio de producción con **HTTPS**.
- Las variables de entorno del frontend se incrustan en el bundle y son **públicas**: nunca poner claves secretas, tokens privados o contraseñas.
- Verificar que las variables correctas existen en el entorno donde se hace el build (CI o servidor), no solo en tu `.env` local.
- Rutas del router en producción: si es SPA con `BrowserRouter`, el servidor (Nginx/Apache) debe redirigir todo a `index.html`; si la app vive en un subdirectorio, revisar `base`/`homepage`.
- Sin `source maps` públicos si exponen código que no quieres revelar.
- Probar la **build de producción** (`npm run preview` o servirla), no solo el servidor de desarrollo: hay errores que solo aparecen ahí.

## 2. Seguridad
- **XSS**: buscar `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`; si son inevitables, sanitizar (DOMPurify). Nunca insertar HTML proveniente de usuarios sin sanear.
- **Tokens de sesión**: preferir cookies `HttpOnly`/`SameSite`; si se usa `localStorage`, ser consciente del riesgo ante XSS y no guardar más de lo necesario.
- **Control de acceso solo en el cliente no es seguridad**: ocultar un botón o ruta por rol es UX; la autorización real debe estar en el backend. Verificar que el backend también lo exige.
- Sin datos sensibles en `console.log`, en la URL (query string) ni en `localStorage` innecesariamente.
- Enlaces externos con `rel="noopener noreferrer"` cuando abren pestaña nueva.
- Contenido de terceros (scripts de analítica, CDNs): ¿necesarios? ¿con versión fija?
- Manejo de sesión expirada: ante `401` redirigir a login y limpiar estado.

## 3. Llamadas a la API
- Endpoints, métodos, nombres de campos y formas de respuesta **coinciden con lo que el backend entrega hoy en producción** (o con lo que se desplegará junto).
- Cada llamada maneja: cargando, éxito, error de red, `401/403`, `404`, `422` (mostrar errores por campo) y `500`.
- Sin `catch` vacíos; el usuario ve un mensaje comprensible.
- Cancelar o ignorar respuestas obsoletas al desmontar componentes o cambiar filtros (race conditions).
- Evitar peticiones duplicadas (doble clic en "Guardar" → deshabilitar botón mientras envía).
- Paginación: no pedir listados enormes de una vez.
- Timeouts razonables y reintentos solo en operaciones idempotentes.

## 4. Estado y componentes
- Hooks: reglas de hooks respetadas, arreglos de dependencias correctos en `useEffect`/`useMemo`/`useCallback`; limpieza de listeners, timers y suscripciones.
- Claves (`key`) estables y únicas en listas, no el índice si la lista cambia.
- No mutar estado directamente.
- Acceso a propiedades de datos que pueden ser `null/undefined` (`data.cliente.nombre`) → usar `?.` o estados de carga: es la causa #1 de "pantalla en blanco" en producción.
- **Error boundary** en las zonas críticas para que un fallo no deje toda la app en blanco.
- Código muerto, comentarios de debug, `debugger`, `console.log`, datos de prueba hardcodeados (usuarios, montos, textos "test", "asdf").

## 5. Formularios y datos
- Validación en cliente **y** manejo de errores del servidor.
- Números/dinero: no usar `float` para cálculos monetarios acumulados; formatear con `Intl.NumberFormat` y la moneda correcta.
- Fechas: zona horaria y formato correctos (el servidor suele devolver UTC).
- Campos obligatorios, límites de longitud, inputs vacíos, valores negativos.
- Confirmaciones en acciones destructivas (eliminar, anular, cerrar caja).
- Estados después de guardar: ¿se refresca la lista/caché? ¿se limpia el formulario?

## 6. Rendimiento
- Tamaño del bundle: revisar si creció mucho (`vite build` muestra tamaños); *code splitting* / `lazy` para rutas pesadas.
- Imágenes optimizadas y con tamaños razonables.
- Re-renders innecesarios en listas largas; virtualización si hay miles de filas.
- Búsquedas con *debounce*.
- Librerías enormes importadas completas (lodash, moment, iconos) → importar solo lo necesario.

## 7. UX y casos límite
- Probar: lista vacía, un solo elemento, miles de elementos, textos muy largos, sin conexión, API lenta, sesión vencida.
- Estados de carga y vacíos visibles (no pantalla en blanco).
- Responsive: revisar móvil/tablet en las pantallas modificadas.
- Mensajes y textos finales correctos (sin "lorem ipsum", sin texto de desarrollo).
- Favicon, título de la pestaña, metadatos correctos.

## 8. Accesibilidad y compatibilidad
- Etiquetas en inputs, `alt` en imágenes, foco visible, navegación por teclado en modales y formularios.
- Contraste de color suficiente.
- Navegadores objetivo (Chrome, Safari/iOS, Firefox, Edge): evitar APIs sin soporte o confirmar *polyfills*.

## 9. Pruebas
- `npm run lint` y, si existen, `npm test`: ejecutar todo, no solo lo nuevo.
- Recorrido manual del flujo principal de cada pantalla modificada con la **build de producción** apuntando a un backend de staging/real de prueba.
- Probar con distintos roles de usuario.
- Revisar la consola del navegador: cero errores rojos y sin warnings relevantes.
- Pestaña Network: sin peticiones fallidas (404, CORS, mixed content) ni a `localhost`.

## 10. Dependencias
- `package-lock.json`/`yarn.lock` actualizado y versionado.
- `npm audit --omit=dev` sin críticas.
- Dependencias nuevas justificadas, mantenidas, y en `dependencies` (no `devDependencies`) si se usan en runtime.
- Sin librerías duplicadas o versiones mayores cambiadas sin querer.
