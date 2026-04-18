import { useState, useEffect, useRef, useCallback } from 'react';
import './Heatmap.css';
import CustomDrawer from './CustomDrawer';
import API_BASE_URL from '../utils/api';

// ── Same marker logic as mobile Map.jsx ──────────────────────────────────────
function getMarkerStyle(count) {
  if (count >= 5) return { color: '#B71C1C', label: 'Critical', radius: 150, opacity: 0.4 };
  if (count >= 3) return { color: '#D32F2F', label: 'High',     radius: 120, opacity: 0.35 };
  if (count === 2) return { color: '#FF9800', label: 'Medium',  radius: 90,  opacity: 0.3 };
  return            { color: '#FFC107', label: 'Low',           radius: 60,  opacity: 0.25 };
}

const LEGEND = [
  { color: '#FFC107', label: 'Low',      desc: '1 report'    },
  { color: '#FF9800', label: 'Medium',   desc: '2 reports'   },
  { color: '#D32F2F', label: 'High',     desc: '3–4 reports' },
  { color: '#B71C1C', label: 'Critical', desc: '5+ reports'  },
];

// ── Load Leaflet CSS + JS from CDN once ───────────────────────────────────────
function loadLeaflet() {
  return new Promise((resolve, reject) => {
    // Already loaded
    if (window.L) { resolve(window.L); return; }

    // CSS
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id   = 'leaflet-css';
      link.rel  = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    // JS — only add once
    if (!document.getElementById('leaflet-js')) {
      const script = document.createElement('script');
      script.id  = 'leaflet-js';
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.onload = () => resolve(window.L);
      script.onerror = () => reject(new Error('Failed to load Leaflet'));
      document.head.appendChild(script);
    } else {
      // Script tag exists but may still be loading — poll
      const poll = setInterval(() => {
        if (window.L) { clearInterval(poll); resolve(window.L); }
      }, 50);
    }
  });
}

// ── Reverse geocode via Nominatim (free, no key) ─────────────────────────────
const geocodeCache = {};
async function reverseGeocode(lat, lon) {
  const key = `${lat.toFixed(5)},${lon.toFixed(5)}`;
  if (geocodeCache[key]) return geocodeCache[key];
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&addressdetails=1`,
      { headers: { 'Accept-Language': 'en', 'User-Agent': 'NOISEWATCH-Admin/1.0' } }
    );
    const data = await res.json();
    const a = data.address || {};
    const street = [
      a.road || a.pedestrian || a.footway || a.path || '',
      a.house_number || '',
    ].filter(Boolean).join(' ');
    const area = [
      a.suburb || a.neighbourhood || a.village || a.town || '',
      a.city || a.municipality || '',
      a.state || '',
    ].filter(Boolean).join(', ');
    const result = { street: street || 'Unknown street', area, display: data.display_name || '' };
    geocodeCache[key] = result;
    return result;
  } catch {
    return { street: 'Address unavailable', area: '', display: '' };
  }
}

// ── Draw all markers onto the map ─────────────────────────────────────────────
function drawMarkers(L, layer, reports) {
  layer.clearLayers();

  reports.forEach((item) => {
    if (!item.coordinates || item.coordinates.length !== 2) return;
    const [lon, lat] = item.coordinates;
    if (
      typeof lat !== 'number' || typeof lon !== 'number' ||
      isNaN(lat) || isNaN(lon) ||
      lat < -90 || lat > 90 || lon < -180 || lon > 180
    ) return;

    const count = item.count || 1;
    const style = getMarkerStyle(count);

    // Heatmap circle (same as mobile Circle component)
    L.circle([lat, lon], {
      radius:      style.radius,
      color:       style.color,
      fillColor:   style.color,
      fillOpacity: style.opacity,
      weight:      2,
    }).addTo(layer);

    // Custom pin (same as mobile markerCircle + markerTriangle)
    const icon = L.divIcon({
      className: '',
      html: `<div class="hm-pin">
               <div class="hm-pin-circle" style="background:${style.color}">
                 <span>${count}</span>
               </div>
               <div class="hm-pin-tip" style="border-top-color:${style.color}"></div>
             </div>`,
      iconSize:    [32, 42],
      iconAnchor:  [16, 42],
      popupAnchor: [0, -44],
    });

    const nl = item.noiseLevels || {};
    const chips = [
      nl.critical ? `<span class="hm-chip critical">🔴 Critical: ${nl.critical}</span>` : '',
      nl.red       ? `<span class="hm-chip red">🚨 High: ${nl.red}</span>`               : '',
      nl.yellow    ? `<span class="hm-chip yellow">⚠️ Medium: ${nl.yellow}</span>`       : '',
      nl.green     ? `<span class="hm-chip green">🟢 Low: ${nl.green}</span>`            : '',
    ].join('');

    const buildPopupHtml = (street, area) => `
      <div class="hm-popup">
        <div class="hm-popup-location">
          <span class="hm-popup-location-icon">📍</span>
          <div>
            <div class="hm-popup-street">${street}</div>
            ${area ? `<div class="hm-popup-area">${area}</div>` : ''}
          </div>
        </div>
        <div class="hm-popup-divider"></div>
        <div class="hm-popup-title">${style.label} Noise Level</div>
        <div class="hm-popup-count">${count} Report${count > 1 ? 's' : ''}</div>
        <div class="hm-popup-body">
          This location has received <strong>${count}</strong>
          noise complaint${count > 1 ? 's' : ''}.
        </div>
        ${chips ? `<div class="hm-popup-levels">${chips}</div>` : ''}
      </div>`;

    const marker = L.marker([lat, lon], { icon })
      .bindPopup(buildPopupHtml('<span class="hm-popup-loading">📡 Fetching address...</span>', ''), { maxWidth: 260 })
      .addTo(layer);

    // Reverse geocode on popup open, update content when ready
    marker.on('popupopen', () => {
      reverseGeocode(lat, lon).then(({ street, area }) => {
        if (marker.isPopupOpen()) marker.setPopupContent(buildPopupHtml(street, area));
      });
    });
  });
}

// ── Component ─────────────────────────────────────────────────────────────────
const Heatmap = () => {
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [reports, setReports]             = useState([]);
  const [loading, setLoading]             = useState(true);
  const [mapReady, setMapReady]           = useState(false);   // Leaflet + map initialised
  const [error, setError]                 = useState(null);
  const [lastUpdated, setLastUpdated]     = useState(null);
  const [stats, setStats]                 = useState({ total: 0, critical: 0, high: 0, medium: 0, low: 0 });

  const mapDivRef     = useRef(null);   // <div> DOM node
  const leafletMapRef = useRef(null);   // L.Map instance
  const markersRef    = useRef(null);   // L.LayerGroup

  // ── Fetch map data ──────────────────────────────────────────────────────────
  const fetchMapData = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/reports/map-data`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setReports(data);
      setLastUpdated(new Date());
      setError(null);

      let critical = 0, high = 0, medium = 0, low = 0;
      data.forEach(item => {
        const c = item.count || 1;
        if (c >= 5) critical++;
        else if (c >= 3) high++;
        else if (c === 2) medium++;
        else low++;
      });
      setStats({ total: data.length, critical, high, medium, low });
    } catch (err) {
      console.error('Map data error:', err);
      setError('Could not load noise reports. Please check your connection.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMapData();
    const interval = setInterval(fetchMapData, 30000);
    return () => clearInterval(interval);
  }, [fetchMapData]);

  // ── Init Leaflet map (runs once after DOM is ready) ─────────────────────────
  useEffect(() => {
    let cancelled = false;

    loadLeaflet()
      .then((L) => {
        if (cancelled || !mapDivRef.current || leafletMapRef.current) return;

        const map = L.map(mapDivRef.current, {
          center: [14.5995, 120.9842],
          zoom: 12,
          zoomControl: true,
        });

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 19,
        }).addTo(map);

        markersRef.current    = L.layerGroup().addTo(map);
        leafletMapRef.current = map;
        setMapReady(true);   // ← triggers marker drawing
      })
      .catch((err) => {
        console.error('Leaflet load error:', err);
        setError('Could not load the map library. Check your internet connection.');
      });

    return () => {
      cancelled = true;
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
        markersRef.current    = null;
      }
    };
  }, []);

  // ── Redraw markers whenever reports OR map readiness changes ─────────────────
  useEffect(() => {
    if (!mapReady || !leafletMapRef.current || !markersRef.current || !window.L) return;
    drawMarkers(window.L, markersRef.current, reports);
  }, [mapReady, reports]);

  // ── Invalidate map size after drawer transition (300ms) ─────────────────────
  useEffect(() => {
    const timer = setTimeout(() => {
      if (leafletMapRef.current) leafletMapRef.current.invalidateSize();
    }, 320);
    return () => clearTimeout(timer);
  }, [drawerVisible]);
  const handleRecenter = () => {
    if (!leafletMapRef.current) return;
    navigator.geolocation?.getCurrentPosition(
      (pos) => leafletMapRef.current.setView([pos.coords.latitude, pos.coords.longitude], 14),
      ()    => leafletMapRef.current.setView([14.5995, 120.9842], 12)
    );
  };

  return (
    <div className="hm-root">
      <div
        className={`hm-drawer-overlay${drawerVisible ? ' visible' : ''}`}
        onClick={() => setDrawerVisible(false)}
      />
      <CustomDrawer isOpen={drawerVisible} onClose={() => setDrawerVisible(false)} />

      <div className={`hm-main${drawerVisible ? ' drawer-open' : ' drawer-closed'}`}>
        {/* Header */}
        <div className="hm-header">
          <button className="hm-menu-btn" onClick={() => setDrawerVisible(true)}>☰</button>
          <div style={{ flex: 1 }}>
            <h1 className="hm-title">Noise Heatmap</h1>
            <p className="hm-subtitle">
              {lastUpdated
                ? `Last updated ${lastUpdated.toLocaleTimeString()} · ${reports.length} location${reports.length !== 1 ? 's' : ''}`
                : 'Loading map data...'}
            </p>
          </div>
          <button className="hm-refresh-btn" onClick={fetchMapData} title="Refresh">
            <span className="material-icons">refresh</span>
          </button>
        </div>

        {/* Stats bar */}
        <div className="hm-stats">
          {[
            { label: 'Locations', value: stats.total,    color: '#8B4513' },
            { label: 'Critical',  value: stats.critical, color: '#B71C1C' },
            { label: 'High',      value: stats.high,     color: '#D32F2F' },
            { label: 'Medium',    value: stats.medium,   color: '#FF9800' },
            { label: 'Low',       value: stats.low,      color: '#FFC107' },
          ].map((s, i) => (
            <div key={i} className="hm-stat-card" style={{ borderTopColor: s.color }}>
              <span className="hm-stat-value" style={{ color: s.color }}>{s.value}</span>
              <span className="hm-stat-label">{s.label}</span>
            </div>
          ))}
        </div>

        {/* Error */}
        {error && (
          <div className="hm-error">
            <span className="material-icons">error_outline</span>
            {error}
            <button className="hm-retry-btn" onClick={fetchMapData}>Retry</button>
          </div>
        )}

        {/* Map */}
        <div className="hm-map-wrap">
          {(loading || !mapReady) && (
            <div className="hm-map-loading">
              <div className="hm-spinner" />
              <span>{!mapReady ? 'Initialising map...' : 'Loading report data...'}</span>
            </div>
          )}

          <div ref={mapDivRef} className="hm-map" />

          {/* Legend */}
          <div className="hm-legend">
            <div className="hm-legend-title">Noise Levels</div>
            {LEGEND.map((l) => (
              <div key={l.label} className="hm-legend-item">
                <span className="hm-legend-dot" style={{ background: l.color }} />
                <span className="hm-legend-label">{l.label}</span>
                <span className="hm-legend-desc">({l.desc})</span>
              </div>
            ))}
          </div>

          {/* FABs */}
          <div className="hm-fabs">
            <button className="hm-fab" onClick={handleRecenter} title="My location">
              <span className="material-icons">my_location</span>
            </button>
            <button className="hm-fab" onClick={fetchMapData} title="Refresh data">
              <span className="material-icons">refresh</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Heatmap;
