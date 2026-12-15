import React from 'react';

export const KpiSkeleton = () => (
  <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-2xs space-y-3 animate-pulse">
    <div className="flex items-center justify-between">
      <div className="w-10 h-10 rounded-2xl bg-neutral-200" />
      <div className="w-16 h-5 rounded-full bg-neutral-200" />
    </div>
    <div className="space-y-1">
      <div className="w-24 h-3 rounded bg-neutral-200" />
      <div className="w-36 h-7 rounded bg-neutral-300" />
    </div>
  </div>
);

export const ChartSkeleton = () => (
  <div className="p-5 rounded-2xl bg-white border border-neutral-200/80 shadow-2xs space-y-4 animate-pulse">
    <div className="flex justify-between items-center">
      <div className="w-48 h-5 rounded bg-neutral-200" />
      <div className="w-20 h-4 rounded bg-neutral-200" />
    </div>
    <div className="h-44 bg-neutral-100 rounded-xl flex items-end justify-between p-4 gap-2">
      {[40, 65, 30, 85, 50, 90, 70, 45, 60, 75, 95, 80].map((h, i) => (
        <div key={i} className="w-full bg-neutral-200 rounded-t-md" style={{ height: `${h}%` }} />
      ))}
    </div>
  </div>
);

export const TableSkeleton = ({ rows = 5 }) => (
  <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-2xs space-y-3 animate-pulse">
    <div className="flex justify-between items-center border-b border-neutral-100 pb-3">
      <div className="w-36 h-4 rounded bg-neutral-200" />
      <div className="w-28 h-8 rounded-xl bg-neutral-200" />
    </div>
    <div className="space-y-2 pt-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center justify-between py-2.5 border-b border-neutral-100 gap-4">
          <div className="w-1/4 h-4 rounded bg-neutral-200" />
          <div className="w-1/6 h-4 rounded bg-neutral-200" />
          <div className="w-1/6 h-4 rounded bg-neutral-200" />
          <div className="w-1/6 h-4 rounded bg-neutral-200" />
        </div>
      ))}
    </div>
  </div>
);
