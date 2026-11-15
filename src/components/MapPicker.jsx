import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { CONFIG } from '../data.js';
import { api } from '../lib/api.js';
import { useLang } from '../lib/i18n.jsx';
import Icon from './Icon.jsx';

const TBILISI = [41.7151, 44.8271];
const GEORGIA = [42.15, 43.5];

const inGeorgia = (lat, lng) => {
  const [s, w, n, e] = CONFIG.map.bounds;
  return lat >= s && lat <= n && lng >= w && lng <= e;
};

/**
 * Delivery pin, the way delivery apps do it: the pin stays in the middle and the customer moves the map under it
 * (easy on a phone — no precise tapping). "Use my location" jumps there. Optional; the typed address still counts.
 * onChange({lat, lng} | null); onAddress({address, city}) once the street for the pin is known.
 */
export default function MapPicker({ value, onChange, onAddress, area = 'tbilisi', error }) {
  const { t, lang } = useLang();
  const box = useRef(null);
  const mapRef = useRef(null);
  const gesture = useRef(false); // true once the customer moved the map themselves
  const lookup = useRef(0);
  const [status, setStatus] = useState(value ? 'set' : 'idle'); // idle | set | locating | denied | outside
  const [label, setLabel] = useState('');
  const handlers = useRef({});
  handlers.current = { onChange, onAddress, lang };

  const pick = (lat, lng) => {
    if (!inGeorgia(lat, lng)) { setStatus('outside'); return; }
    const point = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
    setStatus('set');
    handlers.current.onChange(point);
    // the street name for the pin (debounced: the map fires many moves while dragging)
    const id = ++lookup.current;
    setTimeout(() => {
      if (id !== lookup.current) return;
      api.reverseGeocode(point.lat, point.lng, handlers.current.lang).then(r => {
        if (id !== lookup.current) return;
        setLabel(r.address || '');
        if (r.address || r.city) handlers.current.onAddress?.(r);
      }).catch(() => {});
    }, 450);
  };

  useEffect(() => {
    const [s, w, n, e] = CONFIG.map.bounds;
    const start = value ? [value.lat, value.lng] : area === 'regions' ? GEORGIA : TBILISI;
    const map = L.map(box.current, {
      center: start, zoom: value ? 17 : area === 'regions' ? 7 : 12, minZoom: 7, maxZoom: 19,
      maxBounds: [[s - 0.3, w - 0.3], [n + 0.3, e + 0.3]], maxBoundsViscosity: 0.8, zoomSnap: 0.5
    });
    map.attributionControl.setPrefix(false);
    L.tileLayer(CONFIG.map.tiles, { attribution: CONFIG.map.attribution, maxZoom: 19 }).addTo(map);
    // only the customer's own moves set the pin — not our setView calls, resizes or the zoom buttons
    const el = box.current;
    const mark = ev => { if (!ev.target.closest?.('.leaflet-control')) gesture.current = true; };
    const events = ['pointerdown', 'touchstart', 'wheel', 'keydown'];
    events.forEach(ev => el.addEventListener(ev, mark, { passive: true }));
    map.on('moveend', () => {
      if (!gesture.current) return;
      const c = map.getCenter();
      pick(c.lat, c.lng);
    });
    mapRef.current = map;
    // the map may be laid out after a lazy load / layout shift: let Leaflet re-measure
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(box.current);
    return () => { events.forEach(ev => el.removeEventListener(ev, mark)); ro.disconnect(); map.remove(); mapRef.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // switching Tbilisi ↔ regions before a pin is chosen: show the right area
  useEffect(() => {
    const map = mapRef.current;
    if (!map || value) return;
    gesture.current = false;
    map.setView(area === 'regions' ? GEORGIA : TBILISI, area === 'regions' ? 7 : 12);
  }, [area]); // eslint-disable-line react-hooks/exhaustive-deps

  const locate = () => {
    if (!navigator.geolocation) { setStatus('denied'); return; }
    setStatus('locating');
    navigator.geolocation.getCurrentPosition(pos => {
      const { latitude: lat, longitude: lng } = pos.coords;
      if (!inGeorgia(lat, lng)) { setStatus('outside'); return; }
      gesture.current = false;
      mapRef.current?.setView([lat, lng], 17);
      pick(lat, lng);
    }, () => setStatus('denied'), { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  };

  const clear = () => {
    lookup.current++;
    setStatus('idle');
    setLabel('');
    onChange(null);
  };

  const message = {
    idle: t('map_hint'), locating: t('map_locating'), denied: t('map_denied'), outside: t('map_outside'),
    set: `${t('map_pinned')}${label ? ` — ${label}` : ''}`
  }[status];

  return (
    <div className={`map-picker ${value ? 'is-set' : ''}`}>
      <div className="map-frame">
        <div className="map-box" ref={box} role="application" aria-label={t('map_label')} />
        <svg className="map-pin" viewBox="0 0 32 44" aria-hidden="true">
          <path d="M16 43s14-15.2 14-26A14 14 0 0 0 2 17c0 10.8 14 26 14 26Z" />
          <circle cx="16" cy="17" r="5.5" />
        </svg>
        <span className="map-pin-shadow" aria-hidden="true" />
        <button type="button" className="map-locate" onClick={locate} disabled={status === 'locating'}>
          <Icon name="locate" /> {t('map_locate')}
        </button>
      </div>
      <div className="map-foot">
        <p className={`map-status ${status}`} role="status">{status === 'set' && <Icon name="check" />}{message}</p>
        {value && <button type="button" className="link-btn" onClick={clear}>{t('map_clear')}</button>}
      </div>
      {error && <p className="field-error">{t('map_invalid')}</p>}
    </div>
  );
}
