import React from 'react';
import { Link } from 'react-router-dom';

export default function DemoBanner() {
  return (
    <div
      role="note"
      className="w-full bg-red-50 text-red-900 border-b border-red-200 px-4 py-2 text-center text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-center gap-x-3 gap-y-1"
    >
      <span>Demo only. In an emergency, call 112.</span>
      <Link to="/privacy" className="text-red-800 underline hover:text-red-950 font-bold whitespace-nowrap">
        Privacy Policy
      </Link>
    </div>
  );
}
