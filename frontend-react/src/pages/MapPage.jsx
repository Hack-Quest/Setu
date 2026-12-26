import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ArrowLeft, RefreshCw, AlertTriangle } from 'lucide-react';
import ApiService from '../services/api';
import SetuLogo from '../components/SetuLogo';

const SEVERITY_COLORS = {
  critical: '#dc2626',
  'very high': '#ea580c',
  high: '#d97706',
  medium: '#0d9488',
  low: '#2563eb',
};

export default function MapPage() {
  const mapElRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const [reports, setReports] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current).setView([20.5937, 78.9629], 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  const loadReports = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await ApiService.getNeeds();
      if (res.ok && Array.isArray(res.data)) {
        setReports(res.data);
      } else {
        setError(res.error || 'Could not load reports for the map.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  useEffect(() => {
    if (!mapRef.current || !layerRef.current) return;
    const layer = layerRef.current;
    layer.clearLayers();

    const bounds = [];
    for (const r of reports) {
      const lat = r.lat ?? r.latitude;
      const lng = r.lng ?? r.longitude;
      if (lat == null || lng == null || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) continue;
      const latNum = Number(lat);
      const lngNum = Number(lng);
      if (latNum === 0 && lngNum === 0) continue;

      const sev = String(r.severity || 'low').toLowerCase();
      const color = SEVERITY_COLORS[sev] || '#2563eb';
      const marker = L.circleMarker([latNum, lngNum], {
        radius: sev === 'critical' ? 10 : 8,
        color,
        fillColor: color,
        fillOpacity: 0.7,
        weight: 2,
      });

      const container = document.createElement('div');
      container.style.maxWidth = '240px';
      const title = document.createElement('strong');
      title.textContent = `${(r.severity || 'low').toUpperCase()} — ${r.location_text || 'Area not shown'}`;
      container.appendChild(title);

      const meta = document.createElement('div');
      meta.style.fontSize = '12px';
      meta.style.color = '#475569';
      meta.style.margin = '4px 0';
      const trustPart = r.trust_score != null ? ` · Trust: ${r.trust_score}` : '';
      meta.textContent = `Status: ${r.status || 'open'}${trustPart}`;
      container.appendChild(meta);

      if (r.description) {
        const desc = document.createElement('div');
        desc.style.fontSize = '12px';
        desc.textContent = r.description;
        container.appendChild(desc);
      }

      marker.bindPopup(container);
      marker.addTo(layer);
      bounds.push([latNum, lngNum]);
    }

    if (bounds.length > 0) {
      mapRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
    }
  }, [reports]);

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#17324F] flex flex-col">
      <header className="bg-white border-b border-[#E1E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <Link to="/" aria-label="SETU Home" className="shrink-0">
              <SetuLogo variant="light" iconSize={34} />
            </Link>
            <span className="hidden sm:inline-block px-2.5 py-0.5 bg-teal-50 text-[#16877F] text-xs font-bold uppercase tracking-wider rounded border border-teal-200 whitespace-nowrap">
              Reports Map
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={loadReports}
              disabled={isLoading}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#16877F] shrink-0 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <Link to="/dashboard" className="text-xs font-bold text-[#526277] hover:text-[#17324F] hidden sm:inline whitespace-nowrap">
              Coordinator Feed
            </Link>
            <Link to="/" className="text-xs font-bold text-[#16877F] hover:underline inline-flex items-center gap-1 whitespace-nowrap">
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Home</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="bg-white border-b border-[#E1E8F0] px-4 sm:px-6 py-2 text-xs text-[#526277] flex flex-wrap items-center justify-between gap-2">
        <span>Showing public reports only (approximate areas, no volunteer locations).</span>
        <div className="flex items-center gap-3 font-semibold">
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-600" /> Critical</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-600" /> High</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-teal-600" /> Medium</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Low</span>
        </div>
      </div>

      {error && (
        <div className="mx-6 mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <main className="flex-1 relative">
        <div ref={mapElRef} className="w-full h-[calc(100vh-145px)] min-h-[460px]" />
      </main>
    </div>
  );
}
