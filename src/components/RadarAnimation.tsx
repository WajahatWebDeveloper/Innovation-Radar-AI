import { useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { type InnovationArticle } from '../types.ts';

interface RadarBadgeProps {
  scanning?: boolean;
  size?: number;
}

/**
 * Compact circular radar sweep emblem for sidebar, header, loading state, and inline progress.
 */
export function RadarBadge({ scanning = false, size = 24 }: RadarBadgeProps) {
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex items-center justify-center rounded-full shrink-0 overflow-hidden border border-blue-200 bg-blue-50/70"
      style={{ width: size, height: size }}
    >
      {/* Inner ring */}
      <span className="absolute inset-[22%] rounded-full border border-blue-200/80" />
      {/* Crosshairs */}
      <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-blue-200/60" />
      <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-blue-200/60" />
      {/* Rotating conic sweep */}
      <span
        className={`absolute inset-0 rounded-full ${
          scanning ? 'animate-radar-sweep-fast' : 'animate-radar-sweep'
        }`}
        style={{
          background:
            'conic-gradient(from 0deg, rgba(29, 78, 216, 0) 0deg, rgba(29, 78, 216, 0.04) 240deg, rgba(29, 78, 216, 0.42) 352deg, rgba(29, 78, 216, 0.85) 360deg)',
        }}
      />
      {/* Expanding pulse */}
      <span
        className={`absolute inset-0 rounded-full border border-blue-500/50 ${
          scanning ? 'animate-radar-ping-fast' : 'animate-radar-ping'
        }`}
      />
      {/* Center core dot */}
      <span
        className={`relative rounded-full ${scanning ? 'bg-blue-700' : 'bg-blue-600'}`}
        style={{ width: Math.max(4, Math.round(size * 0.2)), height: Math.max(4, Math.round(size * 0.2)) }}
      />
    </span>
  );
}

interface RadarBlip {
  id: string;
  label: string;
  industry: string;
  sourceName: string;
  url?: string;
  xPercent: number;
  yPercent: number;
  isTop: boolean;
  delayMs: number;
}

function hashToUnit(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

interface InnovationRadarScopeProps {
  articles: InnovationArticle[];
  topIds?: Set<string>;
  scanning?: boolean;
  activeSourcesCount: number;
}

/**
 * Interactive editorial radar scope that plots real fetched innovation articles as live blips.
 * Never fabricates articles — when no fetch exists yet, displays only the clean sweeping scope.
 */
export function InnovationRadarScope({
  articles,
  topIds,
  scanning = false,
  activeSourcesCount,
}: InnovationRadarScopeProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const blips = useMemo<RadarBlip[]>(() => {
    const sample = articles.slice(0, 14);
    return sample.map((art, index) => {
      const isTop = topIds ? topIds.has(art.id) : index < 5;
      // Distribute evenly around the compass with gentle deterministic radius offset
      const angle = ((index * 137.508 + hashToUnit(art.industry) * 28) * Math.PI) / 180;
      const radiusBase = isTop ? 0.16 + hashToUnit(art.id) * 0.14 : 0.3 + hashToUnit(art.id) * 0.14;
      const xPercent = 50 + Math.cos(angle) * radiusBase * 100;
      const yPercent = 50 + Math.sin(angle) * radiusBase * 100;
      return {
        id: art.id,
        label: art.title,
        industry: art.industry,
        sourceName: art.sourceName,
        url: art.url,
        xPercent,
        yPercent,
        isTop,
        delayMs: (index % 6) * 320,
      };
    });
  }, [articles, topIds]);

  const activeBlip = useMemo(() => {
    if (!blips.length) return null;
    return blips.find((b) => b.id === selectedId) || blips[0];
  }, [blips, selectedId]);

  const ticks = useMemo(() => Array.from({ length: 24 }, (_, i) => i * 15), []);

  return (
    <div className="flex flex-col sm:flex-row lg:flex-col items-center gap-4">
      <div
        className="relative w-44 h-44 sm:w-48 sm:h-48 rounded-full border border-slate-300 bg-white overflow-hidden shrink-0 shadow-[inset_0_0_28px_rgba(29,78,216,0.06)]"
        role="img"
        aria-label={
          scanning
            ? `Scanning ${activeSourcesCount} public RSS feeds`
            : `Innovation radar showing ${blips.length} detected research signals`
        }
      >
        {/* Subtle blueprint radial tint */}
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background:
              'radial-gradient(circle at center, rgba(29,78,216,0.09) 0%, rgba(248,250,252,0.4) 55%, rgba(241,245,249,0.7) 100%)',
          }}
        />

        {/* Degree perimeter ticks */}
        {ticks.map((deg) => (
          <span
            key={deg}
            aria-hidden="true"
            className="absolute inset-0 flex justify-center pointer-events-none"
            style={{ transform: `rotate(${deg}deg)` }}
          >
            <span
              className={`block bg-slate-300 ${
                deg % 90 === 0 ? 'w-[1.5px] h-2.5 bg-slate-400' : 'w-px h-1.5'
              }`}
            />
          </span>
        ))}

        {/* Concentric range rings */}
        <div className="absolute inset-[16%] rounded-full border border-slate-200 pointer-events-none" />
        <div className="absolute inset-[32%] rounded-full border border-slate-200 pointer-events-none" />
        <div className="absolute inset-[46%] rounded-full border border-blue-200/80 pointer-events-none" />

        {/* Crosshairs */}
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-slate-200/90 pointer-events-none" />
        <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-slate-200/90 pointer-events-none" />

        {/* Diagonal guide hairlines */}
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 rotate-45 bg-slate-200/45 pointer-events-none" />
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 -rotate-45 bg-slate-200/45 pointer-events-none" />

        {/* Expanding sonar pulse rings */}
        <div
          className={`absolute inset-0 rounded-full border border-blue-600/35 pointer-events-none ${
            scanning ? 'animate-radar-ping-fast' : 'animate-radar-ping'
          }`}
        />
        {!scanning && (
          <div className="absolute inset-0 rounded-full border border-blue-500/25 pointer-events-none animate-radar-ping-delayed" />
        )}

        {/* Rotating radar sweep beam */}
        <div
          className={`absolute inset-0 rounded-full pointer-events-none ${
            scanning ? 'animate-radar-sweep-fast' : 'animate-radar-sweep'
          }`}
          style={{
            background:
              'conic-gradient(from 0deg, rgba(29, 78, 216, 0) 0deg, rgba(29, 78, 216, 0.02) 255deg, rgba(29, 78, 216, 0.22) 348deg, rgba(29, 78, 216, 0.65) 360deg)',
          }}
        />

        {/* Real detected article blips */}
        {blips.map((blip) => {
          const isSelected = activeBlip?.id === blip.id;
          return (
            <button
              key={blip.id}
              type="button"
              onMouseEnter={() => setSelectedId(blip.id)}
              onFocus={() => setSelectedId(blip.id)}
              onClick={() => setSelectedId(blip.id)}
              title={`${blip.industry}: ${blip.label}`}
              aria-label={`${blip.industry} — ${blip.label}`}
              className={`absolute rounded-full transition-transform focus:outline-none focus:ring-2 focus:ring-blue-700 focus:ring-offset-1 ${
                blip.isTop
                  ? 'w-2.5 h-2.5 bg-blue-700 shadow-[0_0_0_3px_rgba(29,78,216,0.22)] animate-radar-blip'
                  : 'w-2 h-2 bg-slate-500 hover:bg-blue-600'
              } ${isSelected ? 'z-20 scale-125 ring-2 ring-blue-300' : 'z-10'}`}
              style={{
                left: `${blip.xPercent}%`,
                top: `${blip.yPercent}%`,
                transform: 'translate(-50%, -50%)',
                animationDelay: `${blip.delayMs}ms`,
              }}
            />
          );
        })}

        {/* Center beacon */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-slate-900 ring-4 ring-white pointer-events-none z-10" />
      </div>

      {/* Live readout caption */}
      <div className="w-full min-w-0 text-center sm:text-left lg:text-center space-y-1 max-w-[230px]">
        {scanning ? (
          <>
            <div className="text-[11px] font-mono uppercase tracking-wider text-blue-700 font-medium">
              Scanning live feeds...
            </div>
            <p className="text-xs text-slate-600">
              Checking {activeSourcesCount} active RSS source{activeSourcesCount === 1 ? '' : 's'}
            </p>
          </>
        ) : activeBlip ? (
          <>
            <div className="text-[11px] font-mono text-blue-700 font-medium truncate">
              {activeBlip.industry}
            </div>
            <div className="text-xs font-medium text-slate-800 line-clamp-2 leading-snug">
              {activeBlip.url ? (
                <a
                  href={activeBlip.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-700 inline-flex items-start gap-1 justify-center sm:justify-start lg:justify-center"
                >
                  <span>{activeBlip.label}</span>
                  <ExternalLink className="w-3 h-3 shrink-0 mt-0.5 text-slate-400" />
                </a>
              ) : (
                activeBlip.label
              )}
            </div>
          </>
        ) : (
          <>
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
              Radar Standby
            </div>
            <p className="text-xs text-slate-500">
              {activeSourcesCount} source{activeSourcesCount === 1 ? '' : 's'} armed
            </p>
          </>
        )}
      </div>
    </div>
  );
}
