import { vi } from 'vitest';
import React from 'react';

// ─── Mock: react-router-dom ──────────────────────────────────────────────────
vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  MemoryRouter: ({ children }) => React.createElement(React.Fragment, null, children),
}));

// ─── Mock: AuthContext ───────────────────────────────────────────────────────
// Por defecto: usuario administrador. Sobreescribir por test con vi.mocked si hace falta.
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      nombre: 'Test Admin',
      roles: ['administrador'],
    },
  }),
}));

// ─── Mock: servicios API ─────────────────────────────────────────────────────
// Cada test puede configurar el comportamiento exacto con mockResolvedValue.
vi.mock('../../services/http/api', () => ({
  default: {
    reportes: {
      getDashboard:    vi.fn(),
      getTendencias:   vi.fn(),
      getProductosV2:  vi.fn(),
    },
    ventas: {
      ventas: {
        listar: vi.fn(),
      },
    },
    alquileres: {
      listar: vi.fn(),
    },
  },
}));

// ─── Mock: UI compartida (sin estilos, solo renderiza children) ──────────────
vi.mock('../../shared/ui/Card', () => ({
  default: ({ children }) => React.createElement('div', { 'data-testid': 'card' }, children),
}));
vi.mock('../../shared/ui/Button', () => ({
  default: ({ children, onClick, disabled }) =>
    React.createElement('button', { onClick, disabled }, children),
}));
vi.mock('../../shared/ui/Badge', () => ({
  default: ({ children }) => React.createElement('span', null, children),
}));

// ─── Mock: lucide-react (íconos) ─────────────────────────────────────────────
vi.mock('lucide-react', () => {
  const Icon = ({ 'data-testid': tid }) =>
    React.createElement('svg', { 'data-testid': tid });
  return {
    ShoppingCart: Icon, CalendarRange: Icon, Banknote: Icon,
    ShieldAlert: Icon, PlusCircle: Icon, ArrowUpRight: Icon,
    Sparkles: Icon, TrendingUp: Icon, RefreshCw: Icon,
  };
});
