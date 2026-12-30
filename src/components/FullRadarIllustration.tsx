import { useMemo } from 'react';

interface IndustryNode {
  id: string;
  label: string;
  angleDeg: number; // 0 = right (3 o'clock), clockwise matching SVG coords
  delaySec: number;
}

const SWEEP_DURATION_SEC = 5.5;

// Synchronize flare timing to when a clockwise sweep starting at 12 o'clock (-90deg / 270deg) crosses each node
function getSweepDelay(svgAngleDeg: number): number {
  const fromTopDeg = (svgAngleDeg + 90 + 360) % 360;
  return (fromTopDeg / 360) * SWEEP_DURATION_SEC;
}

const INDUSTRY_NODES: IndustryNode[] = [
  { id: 'energy', label: 'Renewable Energy', angleDeg: -135, delaySec: getSweepDelay(-135) },
  { id: 'chip', label: 'AI & Semiconductors', angleDeg: -45, delaySec: getSweepDelay(-45) },
  { id: 'robotics', label: 'Robotics', angleDeg: 0, delaySec: getSweepDelay(0) },
  { id: 'biotech', label: 'Biotechnology', angleDeg: 45, delaySec: getSweepDelay(45) },
  { id: 'aerospace', label: 'Aerospace', angleDeg: 135, delaySec: getSweepDelay(135) },
  { id: 'agriculture', label: 'Agriculture', angleDeg: 180, delaySec: getSweepDelay(180) },
];

const CX = 300;
const CY = 300;
const OUTER_RING_R = 232;

function renderNodeIcon(id: string) {
  switch (id) {
    case 'energy':
      return (
        <g stroke="#1e3a5f" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* Mast */}
          <path d="M-2.5 24 L-1 0 L1 0 L2.5 24" fill="#f8fafc" />
          <line x1="-10" y1="24" x2="10" y2="24" />
          {/* Spinning turbine blades */}
          <g className="animate-radar-turbine" style={{ transformOrigin: '0px -4px' }}>
            <circle cx="0" cy="-4" r="2.6" fill="#1d4ed8" stroke="#1e3a5f" strokeWidth="1.2" />
            <path d="M0 -6.5 C-2 -14 -1.8 -22 0 -25 C1.8 -22 2 -14 0 -6.5 Z" fill="#ffffff" />
            <path
              d="M2.2 -2.7 C9 1.3 16 5.2 18.2 8.2 C14.5 8 7.5 4.2 1.8 -1.2 Z"
              fill="#ffffff"
            />
            <path
              d="M-2.2 -2.7 C-9 1.3 -16 5.2 -18.2 8.2 C-14.5 8 -7.5 4.2 -1.8 -1.2 Z"
              fill="#ffffff"
            />
          </g>
        </g>
      );

    case 'chip':
      return (
        <g stroke="#1e3a5f" strokeWidth="1.35" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* Isometric processor */}
          <polygon points="0,-13 17,-4 0,5 -17,-4" fill="#ffffff" />
          <polygon points="-17,-4 0,5 0,10 -17,1" fill="#e2e8f0" />
          <polygon points="17,-4 0,5 0,10 17,1" fill="#cbd5e1" />
          <polygon points="0,-9 9,-4 0,1 -9,-4" stroke="#1d4ed8" strokeWidth="1.2" fill="#eff6ff" />
          {/* Radiating pins */}
          <path d="M-9 -9 L-15 -14 M-4 -11 L-9 -17 M4 -11 L9 -17 M9 -9 L15 -14" />
          <path d="M-12 3 L-20 8 M-6 7 L-13 14 M6 7 L13 14 M12 3 L20 8" />
          <circle cx="-16" cy="-15" r="1.4" fill="#1d4ed8" stroke="none" className="animate-pulse" />
          <circle cx="16" cy="-15" r="1.4" fill="#1d4ed8" stroke="none" className="animate-pulse" />
          <circle cx="-21" cy="9" r="1.4" fill="#1d4ed8" stroke="none" className="animate-pulse" />
          <circle cx="21" cy="9" r="1.4" fill="#1d4ed8" stroke="none" className="animate-pulse" />
        </g>
      );

    case 'robotics':
      return (
        <g stroke="#1e3a5f" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* Base */}
          <ellipse cx="0" cy="18" rx="14" ry="4" fill="#e2e8f0" />
          <rect x="-8" y="10" width="16" height="8" rx="2" fill="#ffffff" />
          {/* Articulated arm */}
          <g className="animate-radar-arc-sway" style={{ transformOrigin: '0px 10px' }}>
            <path d="M-4 10 L-10 -4 L-3 -7 L3 10 Z" fill="#ffffff" />
            <circle cx="-6" cy="-6" r="3.4" fill="#eff6ff" stroke="#1d4ed8" />
            <path d="M-4 -8 L12 -16 L15 -11 L-1 -3 Z" fill="#ffffff" />
            <circle cx="13" cy="-13" r="2.8" fill="#eff6ff" stroke="#1d4ed8" />
            {/* Gripper */}
            <path d="M15 -11 L20 -5 M18 -4 L16 1 M22 -4 L22 1" />
          </g>
        </g>
      );

    case 'biotech':
      return (
        <g stroke="#1e3a5f" strokeWidth="1.45" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* DNA Double Helix */}
          <path d="M-9 -20 C9 -11 -9 -2 9 7 C-9 16 9 20 9 20" stroke="#1d4ed8" strokeWidth="1.8" />
          <path d="M9 -20 C-9 -11 9 -2 -9 7 C9 16 -9 20 -9 20" stroke="#1e3a5f" strokeWidth="1.6" />
          <line x1="-6" y1="-15" x2="6" y2="-15" stroke="#64748b" />
          <line x1="-4" y1="-10" x2="4" y2="-10" stroke="#64748b" />
          <line x1="-7" y1="-3" x2="7" y2="-3" stroke="#64748b" />
          <line x1="-5" y1="3" x2="5" y2="3" stroke="#64748b" />
          <line x1="-7" y1="9" x2="7" y2="9" stroke="#64748b" />
          <line x1="-5" y1="15" x2="5" y2="15" stroke="#64748b" />
          <circle cx="0" cy="-3" r="2" fill="#1d4ed8" stroke="none" className="animate-pulse" />
        </g>
      );

    case 'aerospace':
      return (
        <g stroke="#1e3a5f" strokeWidth="1.35" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* Globe */}
          <circle cx="0" cy="0" r="15" fill="#f8fafc" stroke="#94a3b8" strokeDasharray="3 3" />
          <ellipse cx="0" cy="0" rx="15" ry="6" stroke="#cbd5e1" strokeWidth="1" />
          {/* Satellite body */}
          <g transform="rotate(-32)">
            <rect x="-4" y="-6" width="8" height="12" rx="1" fill="#ffffff" />
            <rect x="-20" y="-4.5" width="13" height="9" fill="#eff6ff" stroke="#1d4ed8" />
            <rect x="7" y="-4.5" width="13" height="9" fill="#eff6ff" stroke="#1d4ed8" />
            <line x1="-13.5" y1="-4.5" x2="-13.5" y2="4.5" stroke="#93c5fd" strokeWidth="1" />
            <line x1="13.5" y1="-4.5" x2="13.5" y2="4.5" stroke="#93c5fd" strokeWidth="1" />
            <line x1="-20" y1="0" x2="-7" y2="0" stroke="#93c5fd" strokeWidth="1" />
            <line x1="7" y1="0" x2="20" y2="0" stroke="#93c5fd" strokeWidth="1" />
            <line x1="0" y1="6" x2="0" y2="11" />
            <circle cx="0" cy="12" r="1.4" fill="#1d4ed8" stroke="none" />
          </g>
          {/* Orbiting ping */}
          <g className="animate-radar-satellite" style={{ transformOrigin: '0px 0px' }}>
            <circle cx="23" cy="0" r="2.2" fill="#1d4ed8" stroke="#ffffff" strokeWidth="1" />
          </g>
        </g>
      );

    case 'agriculture':
    default:
      return (
        <g stroke="#1e3a5f" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <line x1="0" y1="21" x2="0" y2="-19" />
          {/* Center top leaf */}
          <path d="M0 -6 C-6 -10 -6 -17 0 -22 C6 -17 6 -10 0 -6 Z" fill="#eff6ff" />
          {/* Left leaves */}
          <path d="M0 4 C-10 4 -17 -2 -18 -9 C-10 -9 -3 -4 0 4 Z" fill="#ffffff" />
          <path d="M0 15 C-10 15 -16 9 -18 3 C-10 3 -4 8 0 15 Z" fill="#ffffff" />
          {/* Right leaves */}
          <path d="M0 4 C10 4 17 -2 18 -9 C10 -9 3 -4 0 4 Z" fill="#ffffff" />
          <path d="M0 15 C10 15 16 9 18 3 C10 3 4 8 0 15 Z" fill="#ffffff" />
          <line x1="-10" y1="-3" x2="-3" y2="1" stroke="#64748b" strokeWidth="0.9" />
          <line x1="10" y1="-3" x2="3" y2="1" stroke="#64748b" strokeWidth="0.9" />
          <line x1="-10" y1="8" x2="-3" y2="12" stroke="#64748b" strokeWidth="0.9" />
          <line x1="10" y1="8" x2="3" y2="12" stroke="#64748b" strokeWidth="0.9" />
        </g>
      );
  }
}

/**
 * Full-bleed, edge-to-edge animated editorial drafting radar matching the concentric blueprint visual.
 * Uses pure SVG + CSS keyframes so every ring, degree tick, beam, pulse, and industry icon animates cleanly with zero cropping.
 */
export function FullRadarIllustration() {
  const innerTicks = useMemo(() => Array.from({ length: 36 }, (_, i) => i * 10), []);
  const outerRingBlips = useMemo(
    () => [
      { id: 'b1', angleDeg: -22, r: 112, delay: getSweepDelay(-22) },
      { id: 'b2', angleDeg: 158, r: 118, delay: getSweepDelay(158) },
      { id: 'b3', angleDeg: -108, r: 146, delay: getSweepDelay(-108) },
      { id: 'b4', angleDeg: 68, r: 148, delay: getSweepDelay(68) },
      { id: 'b5', angleDeg: 22, r: 176, delay: getSweepDelay(22) },
      { id: 'b6', angleDeg: -158, r: 172, delay: getSweepDelay(-158) },
    ],
    []
  );

  return (
    <div
      className="relative w-full h-full min-h-[340px] sm:min-h-[420px] rounded-xl border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-blue-50/40 overflow-hidden flex items-center justify-center p-4 sm:p-6"
      role="img"
      aria-label="Animated editorial radar connecting renewable energy, semiconductors, robotics, biotechnology, aerospace, and agriculture research feeds"
    >
      {/* Faint technical paper grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(148, 163, 184, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.14) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />

      {/* Square radar container scaled cleanly so all 6 icons always stay fully visible */}
      <div className="relative w-full max-w-[500px] aspect-square flex items-center justify-center">
        {/* Full-diameter rotating conic radar sweep */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full animate-radar-sweep"
          style={{
            width: `${((OUTER_RING_R - 14) / 300) * 100}%`,
            height: `${((OUTER_RING_R - 14) / 300) * 100}%`,
            background:
              'conic-gradient(from 0deg, rgba(67, 56, 202, 0) 0deg, rgba(67, 56, 202, 0.01) 250deg, rgba(79, 70, 229, 0.14) 338deg, rgba(59, 130, 246, 0.34) 358.5deg, rgba(67, 56, 202, 0.65) 360deg)',
          }}
        />

        {/* Dual expanding full-radius sonar pulse rings */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full border border-blue-600/35 animate-radar-ping"
          style={{
            width: `${(OUTER_RING_R / 300) * 100}%`,
            height: `${(OUTER_RING_R / 300) * 100}%`,
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full border border-indigo-500/25 animate-radar-ping-delayed"
          style={{
            width: `${(OUTER_RING_R / 300) * 100}%`,
            height: `${(OUTER_RING_R / 300) * 100}%`,
          }}
        />

        {/* Crisp blueprint SVG layer */}
        <svg
          viewBox="0 0 600 600"
          className="relative z-10 w-full h-full select-none overflow-visible"
        >
          {/* Outer orbit ring */}
          <circle
            cx={CX}
            cy={CY}
            r={OUTER_RING_R}
            fill="none"
            stroke="#475569"
            strokeWidth="1"
            strokeOpacity="0.55"
          />

          {/* Concentric precision rings */}
          {[196, 174, 152, 130, 108, 86, 56, 36].map((r, idx) => (
            <circle
              key={r}
              cx={CX}
              cy={CY}
              r={r}
              fill="none"
              stroke={idx % 2 === 0 ? '#1e3a8a' : '#334155'}
              strokeOpacity={idx === 6 ? 0.8 : idx % 2 === 0 ? 0.55 : 0.45}
              strokeWidth={idx === 6 || idx === 0 ? 1.25 : 0.9}
            />
          ))}

          {/* Cardinal & diagonal crosshairs */}
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const inner = deg % 90 === 0 ? 36 : 56;
            const outer = OUTER_RING_R;
            return (
              <line
                key={deg}
                x1={CX + Math.cos(rad) * inner}
                y1={CY + Math.sin(rad) * inner}
                x2={CX + Math.cos(rad) * outer}
                y2={CY + Math.sin(rad) * outer}
                stroke="#334155"
                strokeWidth="0.9"
                strokeOpacity="0.52"
              />
            );
          })}

          {/* Slowly counter-rotating inner compass tick dial */}
          <g
            className="animate-radar-counter-spin"
            style={{ transformOrigin: `${CX}px ${CY}px` }}
          >
            {innerTicks.map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const isMajor = deg % 30 === 0;
              const r1 = 36;
              const r2 = isMajor ? 45 : 41;
              return (
                <line
                  key={deg}
                  x1={CX + Math.cos(rad) * r1}
                  y1={CY + Math.sin(rad) * r1}
                  x2={CX + Math.cos(rad) * r2}
                  y2={CY + Math.sin(rad) * r2}
                  stroke="#334155"
                  strokeWidth={isMajor ? 1.1 : 0.8}
                  strokeOpacity="0.7"
                />
              );
            })}
          </g>

          {/* Animated degree sweep arc indicator */}
          <g
            className="animate-radar-arc-sway"
            style={{ transformOrigin: `${CX}px ${CY}px` }}
          >
            <path
              d="M 300 140 A 160 160 0 0 1 460 300"
              fill="none"
              stroke="#1e3a8a"
              strokeWidth="1"
              strokeOpacity="0.65"
            />
            <path d="M 306 135 L 299 140 L 306 145" fill="none" stroke="#1e3a8a" strokeWidth="1.2" />
            <path d="M 455 294 L 460 301 L 465 294" fill="none" stroke="#1e3a8a" strokeWidth="1.2" />
          </g>

          {/* Extended signal tracking rays reaching outer ring (like screenshot) */}
          <g className="animate-radar-slow-spin" style={{ transformOrigin: `${CX}px ${CY}px` }}>
            {/* Upper-right tracking ray */}
            <line
              x1={CX + Math.cos((-22 * Math.PI) / 180) * 86}
              y1={CY + Math.sin((-22 * Math.PI) / 180) * 86}
              x2={CX + Math.cos((-22 * Math.PI) / 180) * OUTER_RING_R}
              y2={CY + Math.sin((-22 * Math.PI) / 180) * OUTER_RING_R}
              stroke="#1e3a8a"
              strokeWidth="1.2"
              className="animate-radar-signal"
            />
            <circle
              cx={CX + Math.cos((-22 * Math.PI) / 180) * OUTER_RING_R}
              cy={CY + Math.sin((-22 * Math.PI) / 180) * OUTER_RING_R}
              r="7"
              fill="#f8fafc"
              stroke="#1e3a8a"
              strokeWidth="1.2"
            />

            {/* Lower-left tracking ray */}
            <line
              x1={CX + Math.cos((158 * Math.PI) / 180) * 86}
              y1={CY + Math.sin((158 * Math.PI) / 180) * 86}
              x2={CX + Math.cos((158 * Math.PI) / 180) * OUTER_RING_R}
              y2={CY + Math.sin((158 * Math.PI) / 180) * OUTER_RING_R}
              stroke="#1e3a8a"
              strokeWidth="1.2"
              className="animate-radar-signal"
            />
            <circle
              cx={CX + Math.cos((158 * Math.PI) / 180) * OUTER_RING_R}
              cy={CY + Math.sin((158 * Math.PI) / 180) * OUTER_RING_R}
              r="7"
              fill="#f8fafc"
              stroke="#1e3a8a"
              strokeWidth="1.2"
            />
          </g>

          {/* Compass degree labels */}
          <g className="font-mono" fontSize="9.5" fill="#475569" textAnchor="middle">
            <text x={CX + 12} y={CY - 190}>90°</text>
            <text x={CX + 12} y={CY + 196}>90°</text>
            <text x={CX + 186} y={CY - 6}>0°</text>
            <text x={CX - 186} y={CY - 6}>90°</text>
            <text x={CX + 132} y={CY - 116}>45°</text>
            <text x={CX - 132} y={CY - 116}>45°</text>
            <text x={CX + 132} y={CY + 126}>45°</text>
            <text x={CX - 132} y={CY + 126}>45°</text>
          </g>

          {/* Synchronized signal blips on concentric rings */}
          {outerRingBlips.map((b) => {
            const rad = (b.angleDeg * Math.PI) / 180;
            const bx = CX + Math.cos(rad) * b.r;
            const by = CY + Math.sin(rad) * b.r;
            return (
              <g key={b.id}>
                <circle
                  cx={bx}
                  cy={by}
                  r="6"
                  fill="#4f46e5"
                  stroke="#1d4ed8"
                  strokeWidth="1.2"
                  className="animate-radar-node-flare"
                  style={{
                    transformOrigin: `${bx}px ${by}px`,
                    animationDelay: `${b.delay.toFixed(2)}s`,
                  }}
                />
                <circle cx={bx} cy={by} r="2.6" fill="#1e3a8a" />
              </g>
            );
          })}

          {/* Rotating sharp leading sweep line */}
          <g className="animate-radar-sweep" style={{ transformOrigin: `${CX}px ${CY}px` }}>
            <line
              x1={CX}
              y1={CY}
              x2={CX}
              y2={CY - OUTER_RING_R + 14}
              stroke="#4338ca"
              strokeWidth="1.75"
              strokeOpacity="0.82"
              strokeLinecap="round"
            />
          </g>

          {/* Center pulsing radar beacon */}
          <circle
            cx={CX}
            cy={CY}
            r="14"
            fill="#6366f1"
            className="animate-radar-center-halo"
            style={{ transformOrigin: `${CX}px ${CY}px` }}
          />
          <circle cx={CX} cy={CY} r="5.5" fill="#4f46e5" stroke="#ffffff" strokeWidth="1.5" />

          {/* 6 Surrounding Industry Nodes (fully visible inside viewBox 0..600) */}
          {INDUSTRY_NODES.map((node) => {
            const rad = (node.angleDeg * Math.PI) / 180;
            const nx = CX + Math.cos(rad) * OUTER_RING_R;
            const ny = CY + Math.sin(rad) * OUTER_RING_R;
            return (
              <g key={node.id} transform={`translate(${nx}, ${ny})`}>
                <title>{node.label}</title>
                {/* Crisp white circular badge frame */}
                <circle
                  cx="0"
                  cy="0"
                  r="38"
                  fill="#f8fafc"
                  stroke="#334155"
                  strokeWidth="1"
                  strokeOpacity="0.7"
                />
                {/* Synchronized sweep highlight ring */}
                <circle
                  cx="0"
                  cy="0"
                  r="41"
                  fill="#2563eb"
                  stroke="#1d4ed8"
                  strokeWidth="1.8"
                  className="animate-radar-node-flare"
                  style={{
                    transformOrigin: '0px 0px',
                    animationDelay: `${node.delaySec.toFixed(2)}s`,
                  }}
                />
                {/* Custom animated industry emblem inside isolated local viewBox */}
                <svg
                  x="-34"
                  y="-34"
                  width="68"
                  height="68"
                  viewBox="-34 -34 68 68"
                  overflow="visible"
                >
                  {renderNodeIcon(node.id)}
                </svg>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
