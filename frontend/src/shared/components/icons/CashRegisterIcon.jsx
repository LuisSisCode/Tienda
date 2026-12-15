import React from 'react';

const CashRegisterIcon = ({ size = 20, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    {/* Pantalla superior */}
    <rect x="8" y="2" width="8" height="4" rx="1" />
    {/* Soporte */}
    <path d="M12 6v2" />
    {/* Cuerpo de la caja registradora */}
    <rect x="4" y="8" width="16" height="12" rx="2" />
    {/* Botones / Teclado */}
    <circle cx="8" cy="11" r="0.7" fill="currentColor" />
    <circle cx="12" cy="11" r="0.7" fill="currentColor" />
    <circle cx="16" cy="11" r="0.7" fill="currentColor" />
    <circle cx="8" cy="14" r="0.7" fill="currentColor" />
    <circle cx="12" cy="14" r="0.7" fill="currentColor" />
    <circle cx="16" cy="14" r="0.7" fill="currentColor" />
    {/* Ranura / Gaveta */}
    <path d="M7 17.5h10" />
  </svg>
);

export default CashRegisterIcon;
