import React from 'react';

const Table = ({
  headers = [],
  children,
  className = '',
  ...props
}) => {
  return (
    <div className={`w-full overflow-x-auto ${className}`} {...props}>
      <table className="w-full text-left border-collapse text-sm">
        <thead>
          <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-400 uppercase tracking-wider">
            {headers.map((header, idx) => (
              <th key={idx} className="py-4 px-6 font-semibold">{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {children}
        </tbody>
      </table>
    </div>
  );
};

export default Table;
