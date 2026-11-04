/**
 * SmartComplaintHandler - Campus Digital Twin
 * Role: Full-bleed, live 2.5D map of the IIIT Naya Raipur campus. Extruded buildings, road network,
 *       live ticket overlay per building, search, layer toggles, fly-to camera, and a building inspector
 *       that hands the chosen floor/room to the "New request" flow.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Layers, LocateFixed, Minus, Plus, Search, X, AlertTriangle, ArrowRight, Building2,
} from 'lucide-react';
import {
  IIITNR_CAMPUS_PERIMETER_POINTS,
  EXACT_BUILDING_POLYGONS,
  CAMPUS_ROAD_POLYLINES,
  CAMPUS_FOOTPATH_POLYLINES,
  LABEL_POSITIONS,
} from '../../data/campusTwin/campusGeometry';
import { buildCampusSearchIndex, queryCampusSearchIndex } from '../../data/campusTwin/campusSearchEngine';
import {
  IIITNR_MAP_UPDATED_EVENT,
  getCampusBuildings,
  getFloorsForBuilding,
  getRoomsForBuilding,
} from '../../data/iiitnrCampusData';
import { fetchComplaints } from '../../api/complaints';
import { useAuth } from '../../context/AuthContext';

const WORLD = { w: 1080, h: 800 };
const FOCUS_BOX = { x0: 190, y0: 20, x1: 940, y1: 770 };
const MIN_K = 0.5;
const MAX_K = 7;

const CATEGORY_LABEL = {
  ACADEMIC: 'Academic',
  HOSTEL: 'Hostel',
  AMENITY: 'Amenity',
  INFRASTRUCTURE: 'Infrastructure',
};

const PRIORITY_RANK = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
const PRIORITY_COLOR = { 4: '#f43f5e', 3: '#fb923c', 2: '#fbbf24', 1: '#34d399' };

const CLOSED = ['RESOLVED', 'CLOSED'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function polygonBBox(points) {
  const nums = points.trim().split(/[\s,]+/).map(Number);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i + 1 < nums.length; i += 2) {
    x0 = Math.min(x0, nums[i]); x1 = Math.max(x1, nums[i]);
    y0 = Math.min(y0, nums[i + 1]); y1 = Math.max(y1, nums[i + 1]);
  }
  return { x0, y0, x1, y1 };
}

function useElementSize(ref) {
  const [size, setSize] = useState({ w: 800, h: 600 });
  useEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setSize({ w: width, h: height });
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

export default function CampusTwinMap() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const hostRef = useRef(null);
  const svgRef = useRef(null);
  const size = useElementSize(hostRef);

  const [buildings, setBuildings] = useState(() => getCampusBuildings());
  const [tickets, setTickets] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [hoverId, setHoverId] = useState(null);
  const [floor, setFloor] = useState(null);
  const [room, setRoom] = useState('');
  const [category, setCategory] = useState('ALL');
  const [layers, setLayers] = useState({ live: true, labels: true, roads: true });
  const [layersOpen, setLayersOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [camera, setCamera] = useState({ x: 540, y: 400, k: 1 });
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const animRef = useRef(0);
  const dragRef = useRef({ pointers: new Map(), moved: 0, last: null, pinch: 0 });

  useEffect(() => {
    const sync = () => setBuildings(getCampusBuildings());
    window.addEventListener(IIITNR_MAP_UPDATED_EVENT, sync);
    return () => window.removeEventListener(IIITNR_MAP_UPDATED_EVENT, sync);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchComplaints({ limit: 200 })
      .then((rows) => { if (!cancelled && Array.isArray(rows)) setTickets(rows); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  /* ---------- derived data ---------- */
  const shapes = useMemo(() => {
    return buildings
      .map((b) => {
        const g = EXACT_BUILDING_POLYGONS[b.id];
        if (!g) return null;
        const wings = (g.wings || []).filter((w) => w.points);
        if (!wings.length) return null;
        const floorsCount = Array.isArray(b.floors) ? b.floors.length : 2;
        return {
          b,
          g,
          wings,
          cx: g.cx,
          cy: g.cy,
          color: b.color || g.color || '#6366f1',
          height: clamp(floorsCount * 2.6, 4, 12),
          badge: g.badge || b.badge || '',
        };
      })
      .filter(Boolean)
      .sort((a, c) => a.cy - c.cy);
  }, [buildings]);

  const stats = useMemo(() => {
    const map = {};
    shapes.forEach(({ b }) => {
      const keys = [b.name, b.shortName, b.short_name, b.id].filter(Boolean).map((s) => String(s).toLowerCase());
      const rel = tickets.filter((t) => {
        const loc = (t.location || '').toLowerCase();
        return keys.some((k) => loc.includes(k));
      });
      const open = rel.filter((t) => !CLOSED.includes(t.status));
      const top = open.reduce((m, t) => Math.max(m, PRIORITY_RANK[t.priority] || 1), 0);
      map[b.id] = { open, resolved: rel.length - open.length, top, critical: open.filter((t) => t.priority === 'CRITICAL').length };
    });
    return map;
  }, [shapes, tickets]);

  const searchIndex = useMemo(() => {
    try { return buildCampusSearchIndex(buildings); } catch { return []; }
  }, [buildings]);
  const results = useMemo(() => queryCampusSearchIndex(query, searchIndex, 7), [query, searchIndex]);

  const selected = shapes.find((s) => s.b.id === selectedId) || null;
  const floors = useMemo(() => (selected ? getFloorsForBuilding(selected.b.id, buildings) : []), [selected, buildings]);
  const rooms = useMemo(
    () => (selected && floor ? getRoomsForBuilding(selected.b.id, floor, null, buildings) : []),
    [selected, floor, buildings]
  );

  /* ---------- camera ---------- */
  const fitCamera = useCallback(() => {
    const cw = size.w; const ch = size.h;
    const k = Math.min(cw / (FOCUS_BOX.x1 - FOCUS_BOX.x0), ch / (FOCUS_BOX.y1 - FOCUS_BOX.y0));
    return { x: (FOCUS_BOX.x0 + FOCUS_BOX.x1) / 2, y: (FOCUS_BOX.y0 + FOCUS_BOX.y1) / 2, k };
  }, [size.w, size.h]);

  const flyTo = useCallback((target, ms = 650) => {
    cancelAnimationFrame(animRef.current);
    const from = cameraRef.current;
    const start = performance.now();
    const step = (now) => {
      const t = clamp((now - start) / ms, 0, 1);
      const e = ease(t);
      setCamera({
        x: from.x + (target.x - from.x) * e,
        y: from.y + (target.y - from.y) * e,
        k: from.k * Math.pow(target.k / from.k, e),
      });
      if (t < 1) animRef.current = requestAnimationFrame(step);
    };
    animRef.current = requestAnimationFrame(step);
  }, []);

  const didFit = useRef(false);
  useEffect(() => {
    if (!didFit.current && size.w > 10) {
      setCamera(fitCamera());
      didFit.current = true;
    }
  }, [size.w, fitCamera]);

  const zoomAt = useCallback((factor, sx, sy) => {
    cancelAnimationFrame(animRef.current);
    const cam = cameraRef.current;
    const rect = svgRef.current.getBoundingClientRect();
    const px = (sx ?? rect.width / 2) - rect.width / 2;
    const py = (sy ?? rect.height / 2) - rect.height / 2;
    const k = clamp(cam.k * factor, MIN_K * fitCamera().k, MAX_K * fitCamera().k);
    const wx = cam.x + px / cam.k;
    const wy = cam.y + py / cam.k;
    setCamera({ x: wx - px / k, y: wy - py / k, k });
  }, [fitCamera]);

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const onPointerDown = (e) => {
    cancelAnimationFrame(animRef.current);
    const d = dragRef.current;
    d.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    d.moved = 0;
    d.last = { x: e.clientX, y: e.clientY };
    if (d.pointers.size === 2) {
      const [a, b] = [...d.pointers.values()];
      d.pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d.pointers.has(e.pointerId)) return;
    d.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (d.pointers.size === 2) {
      const [a, b] = [...d.pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (d.pinch) {
        const rect = svgRef.current.getBoundingClientRect();
        zoomAt(dist / d.pinch, (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top);
      }
      d.pinch = dist;
      d.moved = 99;
      return;
    }
    const dx = e.clientX - d.last.x;
    const dy = e.clientY - d.last.y;
    d.moved += Math.abs(dx) + Math.abs(dy);
    d.last = { x: e.clientX, y: e.clientY };
    if (d.moved > 4) {
      if (!svgRef.current.hasPointerCapture(e.pointerId)) svgRef.current.setPointerCapture(e.pointerId);
      const cam = cameraRef.current;
      setCamera({ ...cam, x: cam.x - dx / cam.k, y: cam.y - dy / cam.k });
    }
  };
  const onPointerUp = (e) => {
    const d = dragRef.current;
    d.pointers.delete(e.pointerId);
    d.pinch = 0;
  };

  /* ---------- selection ---------- */
  const selectBuilding = useCallback((id, opts = {}) => {
    const s = shapes.find((x) => x.b.id === id);
    if (!s) return;
    setSelectedId(id);
    const fl = getFloorsForBuilding(id, buildings);
    setFloor(opts.floorId || fl[0]?.id || null);
    setRoom(opts.room || '');
    const box = Object.values(s.wings).reduce(
      (acc, w) => {
        const bb = polygonBBox(w.points);
        return { x0: Math.min(acc.x0, bb.x0), y0: Math.min(acc.y0, bb.y0), x1: Math.max(acc.x1, bb.x1), y1: Math.max(acc.y1, bb.y1) };
      },
      { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
    );
    const span = Math.max(box.x1 - box.x0, box.y1 - box.y0, 40);
    const wide = size.w > 900;
    const usableW = wide ? size.w - 400 : size.w;
    const usableH = wide ? size.h : size.h * 0.5;
    const k = clamp(Math.min(usableW, usableH) / (span * 2.6), fitCamera().k * 1.6, fitCamera().k * 5);
    flyTo({
      x: (box.x0 + box.x1) / 2 + (wide ? 200 / k : 0),
      y: (box.y0 + box.y1) / 2 + (wide ? 0 : (size.h * 0.22) / k),
      k,
    });
  }, [shapes, buildings, size.w, size.h, fitCamera, flyTo]);

  const clearSelection = () => {
    setSelectedId(null);
    flyTo(fitCamera());
  };

  const reportHere = () => {
    if (!selected) return;
    const params = new URLSearchParams({ building: selected.b.name });
    if (room) params.set('room', room);
    else if (floor) params.set('room', `${selected.b.shortName || selected.b.name} Floor ${floor}`);
    navigate(`/submit?${params.toString()}`);
  };

  /* ---------- render helpers ---------- */
  const k = camera.k;
  const vbW = size.w / k;
  const vbH = size.h / k;
  const viewBox = `${camera.x - vbW / 2} ${camera.y - vbH / 2} ${vbW} ${vbH}`;
  const px = (n) => n / k;
  const visible = (s) => category === 'ALL' || s.b.category === category;
  const base = fitCamera().k;
  const zoomLevel = k / base;

  const role = currentUser?.role;
  const staff = role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'TECHNICIAN';
  const totalOpen = Object.values(stats).reduce((n, s) => n + s.open.length, 0);
  const totalCritical = Object.values(stats).reduce((n, s) => n + s.critical, 0);

  return (
    <div className="relative flex h-[calc(100vh-4rem)] min-h-[480px] w-full flex-col overflow-hidden bg-[#0b0d10] text-zinc-100 lg:h-screen">
      {/* Canvas */}
      <div ref={hostRef} className="absolute inset-0">
        <svg
          ref={svgRef}
          viewBox={viewBox}
          className="h-full w-full touch-none select-none cursor-grab active:cursor-grabbing"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDoubleClick={(e) => {
            const rect = svgRef.current.getBoundingClientRect();
            zoomAt(1.8, e.clientX - rect.left, e.clientY - rect.top);
          }}
          role="application"
          aria-label="Interactive campus digital twin map"
        >
          <defs>
            <pattern id="twin-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M40 0H0V40" fill="none" stroke="rgba(255,255,255,0.035)" strokeWidth="0.6" />
            </pattern>
            <filter id="twin-glow" x="-40%" y="-40%" width="180%" height="180%">
              <feDropShadow dx="0" dy="0" stdDeviation="3" floodColor="#8a93e8" floodOpacity="0.9" />
            </filter>
            {shapes.flatMap((s) =>
              s.wings.map((w, i) => <polygon key={`${s.b.id}-${i}`} id={`wing-${s.b.id}-${i}`} points={w.points} />)
            )}
          </defs>

          <rect x="-2000" y="-2000" width="5000" height="5000" fill="#0b0d10" />
          <rect x="-2000" y="-2000" width="5000" height="5000" fill="url(#twin-grid)" />

          <polygon points={IIITNR_CAMPUS_PERIMETER_POINTS} fill="#10141a" stroke="rgba(138,147,232,0.45)" strokeWidth={px(1.2)} strokeDasharray={`${px(7)} ${px(5)}`} />

          {layers.roads && (
            <g strokeLinecap="round" strokeLinejoin="round" fill="none">
              {CAMPUS_ROAD_POLYLINES.map((r) => (
                <polyline key={`rc-${r.name}`} points={r.points} stroke="#1c2027" strokeWidth={r.width + 3} />
              ))}
              {CAMPUS_ROAD_POLYLINES.map((r) => (
                <polyline key={`ri-${r.name}`} points={r.points} stroke="#2b3039" strokeWidth={r.width} />
              ))}
              {CAMPUS_FOOTPATH_POLYLINES.map((f) => (
                <polyline key={f.name} points={f.points} stroke="rgba(180,190,210,0.22)" strokeWidth={Math.max(f.width / 2.2, 1.2)} strokeDasharray="3 3" />
              ))}
            </g>
          )}

          {/* Buildings: shadow, extrusion, roof */}
          {shapes.map((s) => {
            const on = visible(s);
            const isSel = s.b.id === selectedId;
            const isHover = s.b.id === hoverId;
            const lift = isSel ? 3 : isHover ? 1.5 : 0;
            const st = stats[s.b.id];
            const heat = layers.live && st && st.top ? PRIORITY_COLOR[st.top] : null;
            const layersN = Math.round(s.height);
            return (
              <g
                key={s.b.id}
                opacity={on ? 1 : 0.18}
                style={{ transition: 'opacity .25s', cursor: on ? 'pointer' : 'default' }}
                onPointerEnter={() => on && setHoverId(s.b.id)}
                onPointerLeave={() => setHoverId((h) => (h === s.b.id ? null : h))}
                onClick={() => {
                  if (!on || dragRef.current.moved > 4) return;
                  selectBuilding(s.b.id);
                }}
              >
                {s.wings.map((w, i) => (
                  <use key={`sh-${i}`} href={`#wing-${s.b.id}-${i}`} transform={`translate(${s.height * 0.7} ${s.height * 0.5})`} fill="rgba(0,0,0,0.5)" />
                ))}
                {Array.from({ length: layersN }, (_, n) => n + 1).map((n) =>
                  s.wings.map((w, i) => (
                    <use
                      key={`ex-${n}-${i}`}
                      href={`#wing-${s.b.id}-${i}`}
                      transform={`translate(0 ${-(n * (s.height / layersN) + lift)})`}
                      fill={`color-mix(in srgb, ${s.color} ${28 + (n / layersN) * 22}%, #0b0d10)`}
                    />
                  ))
                )}
                {s.wings.map((w, i) => (
                  <use
                    key={`rf-${i}`}
                    href={`#wing-${s.b.id}-${i}`}
                    transform={`translate(0 ${-(s.height + lift)})`}
                    fill={`color-mix(in srgb, ${s.color} 78%, #ffffff)`}
                    stroke={isSel ? '#ffffff' : 'rgba(255,255,255,0.35)'}
                    strokeWidth={isSel ? px(2) : px(0.8)}
                    filter={isSel ? 'url(#twin-glow)' : undefined}
                  />
                ))}
                {heat && s.wings.map((w, i) => (
                  <use key={`ht-${i}`} href={`#wing-${s.b.id}-${i}`} transform={`translate(0 ${-(s.height + lift)})`} fill={heat} opacity="0.42" pointerEvents="none" />
                ))}
              </g>
            );
          })}

          {/* Live markers */}
          {layers.live && shapes.map((s) => {
            const st = stats[s.b.id];
            if (!st || !st.open.length || !visible(s)) return null;
            const col = PRIORITY_COLOR[st.top];
            const y = s.cy - s.height - 6;
            return (
              <g key={`mk-${s.b.id}`} transform={`translate(${s.cx} ${y})`} pointerEvents="none">
                <circle r={px(13)} fill={col} opacity="0.22">
                  <animate attributeName="r" values={`${px(10)};${px(22)};${px(10)}`} dur="2.4s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.35;0;0.35" dur="2.4s" repeatCount="indefinite" />
                </circle>
                <circle r={px(8.5)} fill={col} stroke="#0b0d10" strokeWidth={px(1.5)} />
                <text textAnchor="middle" dy={px(3.4)} fontSize={px(10)} fontWeight="700" fill="#0b0d10">{st.open.length}</text>
              </g>
            );
          })}

          {/* Labels */}
          {layers.labels && shapes.map((s) => {
            if (!visible(s)) return null;
            const showFull = zoomLevel > 1.5 || s.b.id === selectedId || s.b.id === hoverId;
            const text = showFull ? (s.b.shortName || s.b.name) : s.badge;
            if (!text) return null;
            const fs = px(showFull ? 11 : 9.5);
            const w = text.length * fs * 0.58 + px(12);
            const lp = LABEL_POSITIONS[s.b.id];
            const x = lp ? lp.x : s.cx;
            const y = (lp ? lp.y : s.cy) - s.height - px(10);
            return (
              <g key={`lb-${s.b.id}`} transform={`translate(${x} ${y})`} pointerEvents="none">
                <rect x={-w / 2} y={-fs * 0.95} width={w} height={fs * 1.7} rx={px(4)} fill="rgba(11,13,16,0.82)" stroke="rgba(255,255,255,0.14)" strokeWidth={px(0.7)} />
                <text textAnchor="middle" dy={fs * 0.26} fontSize={fs} fontWeight="600" fill="#e6e8ef" style={{ fontFamily: 'Inter, sans-serif' }}>{text}</text>
              </g>
            );
          })}

          {/* Entrances at deep zoom */}
          {zoomLevel > 3 && shapes.map((s) =>
            (s.g.entrances || []).map((en) => (
              <circle key={`${s.b.id}-${en.name}`} cx={en.x} cy={en.y} r={px(3)} fill="#34d399" stroke="#0b0d10" strokeWidth={px(1)} pointerEvents="none" />
            ))
          )}
        </svg>
      </div>

      {/* Top bar: search + categories */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-2 p-3 sm:p-4 lg:flex-row lg:items-start">
        <div className="pointer-events-auto relative w-full lg:w-80">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search buildings, labs, rooms"
            className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#111113]/95 pl-9 pr-8 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#5e6ad2]"
          />
          {query && (
            <button onClick={() => setQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white cursor-pointer" aria-label="Clear search">
              <X size={14} />
            </button>
          )}
          {results.length > 0 && (
            <ul className="absolute left-0 right-0 top-12 overflow-hidden rounded-lg border border-white/[0.09] bg-[#111113] shadow-xl">
              {results.map((r, i) => (
                <li key={`${r.buildingId}-${r.roomName}-${i}`}>
                  <button
                    className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-white/[0.05] cursor-pointer"
                    onClick={() => {
                      setQuery('');
                      selectBuilding(r.buildingId, { floorId: r.floorId, room: r.roomName });
                    }}
                  >
                    <Building2 size={14} className="mt-0.5 shrink-0 text-zinc-500" />
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-medium text-zinc-100">{r.title}</span>
                      <span className="block truncate text-[11px] text-zinc-500">{r.subtitle}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="pointer-events-auto flex flex-wrap gap-1.5">
          {[['ALL', 'All'], ['ACADEMIC', 'Academic'], ['HOSTEL', 'Hostels'], ['AMENITY', 'Amenities'], ['INFRASTRUCTURE', 'Infrastructure']].map(([key, label]) => (
            <button
              key={key}
              onClick={() => setCategory(key)}
              className={`h-8 rounded-md border px-3 text-xs font-medium cursor-pointer transition-colors ${
                category === key ? 'border-[#5e6ad2] bg-[#5e6ad2]/20 text-white' : 'border-white/[0.09] bg-[#111113]/95 text-zinc-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="pointer-events-auto hidden items-center gap-4 rounded-lg border border-white/[0.09] bg-[#111113]/95 px-3 py-2 text-xs lg:ml-auto lg:flex">
          <span className="flex items-center gap-1.5 text-zinc-400"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Live</span>
          <span className="text-zinc-300"><b className="tabular-nums text-white">{totalOpen}</b> open</span>
          <span className={totalCritical ? 'text-rose-300' : 'text-zinc-500'}><b className="tabular-nums">{totalCritical}</b> critical</span>
        </div>
      </div>

      {/* Zoom + layers */}
      <div className="pointer-events-none absolute bottom-4 left-3 z-10 flex flex-col gap-2 sm:left-4">
        {layersOpen && (
          <div className="pointer-events-auto w-44 rounded-lg border border-white/[0.09] bg-[#111113]/95 p-2 text-xs shadow-xl">
            {[['live', 'Live issues'], ['labels', 'Labels'], ['roads', 'Roads and paths']].map(([key, label]) => (
              <label key={key} className="flex cursor-pointer items-center justify-between rounded px-2 py-1.5 hover:bg-white/[0.05]">
                <span className="text-zinc-300">{label}</span>
                <input type="checkbox" checked={layers[key]} onChange={() => setLayers((l) => ({ ...l, [key]: !l[key] }))} className="accent-[#5e6ad2]" />
              </label>
            ))}
          </div>
        )}
        <div className="pointer-events-auto flex flex-col overflow-hidden rounded-lg border border-white/[0.09] bg-[#111113]/95">
          {[
            [Plus, 'Zoom in', () => zoomAt(1.5)],
            [Minus, 'Zoom out', () => zoomAt(1 / 1.5)],
            [LocateFixed, 'Fit campus', () => { setSelectedId(null); flyTo(fitCamera()); }],
            [Layers, 'Layers', () => setLayersOpen((v) => !v)],
          ].map(([Icon, label, fn]) => (
            <button key={label} onClick={fn} aria-label={label} title={label} className="flex h-9 w-9 items-center justify-center border-b border-white/[0.06] text-zinc-300 last:border-0 hover:bg-white/[0.06] hover:text-white cursor-pointer">
              <Icon size={15} />
            </button>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="pointer-events-none absolute bottom-4 right-3 z-10 hidden items-center gap-3 rounded-lg border border-white/[0.09] bg-[#111113]/95 px-3 py-2 text-[11px] text-zinc-400 sm:right-4 md:flex" style={{ right: selected && size.w > 900 ? 396 : undefined }}>
        {[['Critical', '#f43f5e'], ['High', '#fb923c'], ['Medium', '#fbbf24'], ['Low', '#34d399']].map(([l, c]) => (
          <span key={l} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: c }} />{l}</span>
        ))}
      </div>

      {/* Inspector */}
      {selected && (
        <aside className="absolute inset-x-0 bottom-0 z-20 max-h-[52%] overflow-y-auto rounded-t-xl border border-white/[0.09] bg-[#111113] lg:inset-y-0 lg:left-auto lg:right-0 lg:max-h-none lg:w-[380px] lg:rounded-none lg:border-y-0 lg:border-r-0">
          <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] p-5">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <span className="h-2 w-2 rounded-sm" style={{ background: selected.color }} />
                {CATEGORY_LABEL[selected.b.category] || selected.b.category}
              </div>
              <h2 className="mt-1 text-lg font-semibold leading-tight tracking-tight">{selected.b.name}</h2>
              {selected.b.description && <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">{selected.b.description}</p>}
            </div>
            <button onClick={clearSelection} aria-label="Close" className="rounded-md p-1.5 text-zinc-500 hover:bg-white/[0.06] hover:text-white cursor-pointer">
              <X size={16} />
            </button>
          </div>

          <div className="grid grid-cols-3 divide-x divide-white/[0.07] border-b border-white/[0.07]">
            {[
              ['Open', stats[selected.b.id]?.open.length || 0, ''],
              ['Critical', stats[selected.b.id]?.critical || 0, stats[selected.b.id]?.critical ? 'text-rose-300' : ''],
              ['Resolved', stats[selected.b.id]?.resolved || 0, ''],
            ].map(([l, v, tone]) => (
              <div key={l} className="px-5 py-3">
                <div className="text-[11px] uppercase tracking-wider text-zinc-500">{l}</div>
                <div className={`mt-0.5 text-xl font-semibold tabular-nums ${tone}`}>{v}</div>
              </div>
            ))}
          </div>

          {floors.length > 0 && (
            <div className="border-b border-white/[0.07] p-5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Floor</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {floors.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => { setFloor(f.id); setRoom(''); }}
                    className={`h-8 min-w-8 rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
                      floor === f.id ? 'border-[#5e6ad2] bg-[#5e6ad2]/20 text-white' : 'border-white/[0.09] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {f.id}
                  </button>
                ))}
              </div>
              {rooms.length > 0 && (
                <>
                  <div className="mt-4 text-[11px] font-medium uppercase tracking-wider text-zinc-500">Rooms and facilities · {rooms.length}</div>
                  <div className="mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                    {rooms.map((r) => (
                      <button
                        key={r}
                        onClick={() => setRoom(room === r ? '' : r)}
                        className={`rounded-md border px-2 py-1 text-xs cursor-pointer ${
                          room === r ? 'border-[#5e6ad2] bg-[#5e6ad2]/20 text-white' : 'border-white/[0.09] text-zinc-400 hover:text-white'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {stats[selected.b.id]?.open.length > 0 && (
            <div className="border-b border-white/[0.07] p-5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <AlertTriangle size={12} /> {staff ? 'Open tickets here' : 'Your open requests here'}
              </div>
              <ul className="mt-2 space-y-1">
                {stats[selected.b.id].open.slice(0, 6).map((t) => (
                  <li key={t.id || t.tracking_code}>
                    <Link to={`/track?code=${t.tracking_code}`} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-white/[0.05]">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: PRIORITY_COLOR[PRIORITY_RANK[t.priority] || 1] }} />
                      <span className="min-w-0 flex-1 truncate text-[13px] text-zinc-200">{t.title}</span>
                      <span className="font-mono text-[11px] text-zinc-600">{t.tracking_code?.slice(-6)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="p-5">
            <button
              onClick={reportHere}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#5e6ad2] text-sm font-semibold text-white hover:bg-[#6e79e0] cursor-pointer"
            >
              Report an issue here <ArrowRight size={14} />
            </button>
            {room && <p className="mt-2 text-center text-xs text-zinc-500">Location: {room}</p>}
          </div>
        </aside>
      )}
    </div>
  );
}
