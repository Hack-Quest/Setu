import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { RefreshCw, AlertTriangle } from 'lucide-react';
import ApiService from '../services/api';
import SetuNavbar from '../components/SetuNavbar';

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
  const markers = useRef(new Map());
  const [level, setLevel] = useState('all');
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
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(mapElRef.current);
    return () => {
      observer.disconnect();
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

  const visible = useMemo(
    () =>
      reports.filter((r) => {
        const lat = Number(r.lat ?? r.latitude ?? NaN);
        const lng = Number(r.lng ?? r.longitude ?? NaN);
        return (
          Math.abs(lat) <= 90 &&
          Math.abs(lng) <= 180 &&
          (lat !== 0 || lng !== 0) &&
          (level === 'all' || level === String(r.severity || 'low').toLowerCase())
        );
      }),
    [reports, level],
  );

  const mapped = new Set(visible);

  function showReport(report) {
    const marker = markers.current.get(report);
    if (!marker) return;
    mapRef.current.setView(marker.getLatLng(), 13, { animate: false });
    marker.openPopup();
    mapElRef.current.scrollIntoView({ block: 'nearest' });
  }

  useEffect(() => {
    if (!mapRef.current || !layerRef.current) return;
    const layer = layerRef.current;
    layer.clearLayers();

    const bounds = [];
    markers.current.clear();
    for (const r of visible) {
      const latNum = Number(r.lat ?? r.latitude);
      const lngNum = Number(r.lng ?? r.longitude);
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
      markers.current.set(r, marker);
      bounds.push([latNum, lngNum]);
    }

    if (bounds.length > 0) {
      mapRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
    }
  }, [visible]);

  return (
    <div className="inner map min-h-screen bg-paper text-carbon flex flex-col">
      <SetuNavbar activePage="map" />

      <div className="frame map-tools">
        <div>
          <h1>Reports map</h1>
          <p>Approximate areas only. Volunteer locations stay private.</p>
        </div>
        <div className="map-filters" role="group" aria-label="Filter by severity">
          {['all', ...Object.keys(SEVERITY_COLORS)].map((key) => (
            <button key={key} type="button" aria-pressed={level === key} onClick={() => setLevel(key)}>
              {key !== 'all' && <i style={{ background: SEVERITY_COLORS[key] }} />}
              {key}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={loadReports}
          disabled={isLoading}
          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-carbon text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-cobalt shrink-0 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="mx-6 mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <main className="map-layout isolate">
        <div ref={mapElRef} className="map-canvas" aria-label="Report locations" />
        <aside aria-label="Reports on map">
          <h2 aria-live="polite">{isLoading ? 'Loading reports…' : visible.length + ' on map'}</h2>
          {!isLoading && !error && !visible.length && <p>No mapped reports for this filter.</p>}
          {reports.filter(r => !mapped.has(r) && (level === 'all' || level === String(r.severity || 'low').toLowerCase())).map(r =>
            <p key={r.id}><strong>{r.location_text || 'Area unavailable'}</strong>{r.severity} · No map coordinates</p>)}
          {visible.map((r) => (
            <button key={r.id} type="button" onClick={() => showReport(r)}>
              <span>
                <i style={{ background: SEVERITY_COLORS[String(r.severity || 'low').toLowerCase()] }} />
                {r.severity || 'Low'} · {(r.status || 'open').replaceAll('_', ' ')}
              </span>
              <strong>{r.location_text || 'Area not shown'}</strong>
              {r.description && <p>{r.description}</p>}
            </button>
          ))}
        </aside>
      </main>
    </div>
  );
}
