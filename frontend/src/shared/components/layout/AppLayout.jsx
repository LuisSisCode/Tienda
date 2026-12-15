import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import NetworkStatusBanner from './NetworkStatusBanner';

const AppLayout = () => {
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-neutral-50 font-sans">
      {/* Sidebar (Desktop and Mobile Drawer) */}
      <Sidebar isMobileOpen={isMobileOpen} setIsMobileOpen={setIsMobileOpen} />

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        {/* Banner preventivo de red (Online / Offline) */}
        <NetworkStatusBanner />
        
        {/* Subtle Decorative Pink background blobs to match design layout */}
        <div className="absolute top-1/4 right-0 w-80 h-80 rounded-full bg-pink-100/30 blur-3xl pointer-events-none -z-10" />
        <div className="absolute bottom-10 left-10 w-96 h-96 rounded-full bg-pink-50/40 blur-3xl pointer-events-none -z-10" />

        {/* Top Navbar */}
        <Topbar onMenuClick={() => setIsMobileOpen(true)} />

        {/* Scrollable Main Content View */}
        <main className="flex-1 overflow-y-auto px-3 sm:px-4 pt-4 pb-6">
          <div className="max-w-7xl mx-auto w-full space-y-3">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
