import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Silenciar logs en la consola del navegador en producción (seguridad y rendimiento)
if (import.meta.env.PROD) {
  console.log = () => {};
  console.info = () => {};
  console.debug = () => {};
  console.warn = () => {};
}

// Desactivar incremento/decremento accidental de valores al hacer scroll con el mouse o touchpad en inputs numéricos
document.addEventListener('wheel', (e) => {
  if (
    (document.activeElement?.tagName === 'INPUT' && document.activeElement?.type === 'number') ||
    (e.target instanceof HTMLInputElement && e.target.type === 'number')
  ) {
    document.activeElement?.blur?.();
  }
}, { passive: true });

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
