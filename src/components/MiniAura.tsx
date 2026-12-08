import type { CSSProperties } from 'react';
import type { ElementDef } from '../game/elements';

interface MiniAuraProps {
  element: Pick<ElementDef, 'id' | 'symbol' | 'primary' | 'secondary' | 'glow' | 'rarityIndex' | 'aura'>;
  size?: number;
  locked?: boolean;
  showGlow?: boolean;
  animated?: boolean;
}

// Fast deterministic integer hash so every single element #1..#1250 has a distinct combination
function hashId(id: number): number {
  let x = (id * 2654435761) >>> 0;
  x = ((x ^ (x >>> 16)) * 0x45d9f3b) >>> 0;
  x = ((x ^ (x >>> 16)) * 0x45d9f3b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function regularPoly(cx: number, cy: number, r: number, sides: number, rotDeg = -90): string {
  const pts: string[] = [];
  for (let i = 0; i < sides; i++) {
    const a = ((rotDeg + (360 * i) / sides) * Math.PI) / 180;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return pts.join(' ');
}

function starPoly(cx: number, cy: number, outerR: number, innerR: number, points: number, rotDeg = -90): string {
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = ((rotDeg + (180 * i) / points) * Math.PI) / 180;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return pts.join(' ');
}

export function MiniAura({ element, size = 44, locked = false, showGlow = false, animated = true }: MiniAuraProps) {
  if (locked) {
    return (
      <div
        className="relative flex items-center justify-center shrink-0 rounded-full border border-amber-200/15 bg-amber-950/20"
        style={{ width: size, height: size }}
      >
        <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="rgba(223,192,124,0.28)" strokeWidth="1" strokeDasharray="3 3" />
          <path d="M9.5 9.5a2.5 2.5 0 0 1 5 0c0 1.7-2.5 2-2.5 3.8M12 16.5v.5" fill="none" stroke="rgba(223,192,124,0.48)" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  const h = hashId(element.id);
  const frameType = h % 12;                  // 12 outer frames
  const motifType = (h >>> 4) % 18;          // 18 unique core icons
  const accentType = (h >>> 9) % 10;         // 10 inner/orbital accents
  const rotStep = ((h >>> 13) % 6) * 15;     // 6 subtle rotation offsets
  const variant = (h >>> 17) % 3;            // 3 detail variations
  const gradId = `ig-${element.id}-${size}`;
  const isVoid = element.aura === 'singularity';
  const isPrismatic = element.aura === 'prismatic';
  const isHigh = element.rarityIndex >= 6;
  const p = element.primary;
  const s = element.secondary;
  const g = element.glow || '#fff8e7';

  // Faster, livelier orbital physics on rarer tiers
  const frameDur = `${Math.max(4.5, 22 - element.rarityIndex * 1.15).toFixed(1)}s`;
  const accentDur = `${Math.max(3.2, 16 - element.rarityIndex * 0.85).toFixed(1)}s`;
  const coreDur = `${Math.max(1.4, 3.8 - element.rarityIndex * 0.14).toFixed(2)}s`;
  const shouldSpin = animated && (size >= 40 || isHigh || isPrismatic || isVoid);

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 select-none ${
        animated && size >= 64 ? 'icon-float-wrap' : ''
      } ${animated && isPrismatic ? 'icon-prism-wrap' : ''}`}
      style={{
        width: size,
        height: size,
        filter: isVoid
          ? `drop-shadow(-2px 0 ${Math.max(6, size * 0.14)}px #ff2a85aa) drop-shadow(2px 0 ${Math.max(6, size * 0.14)}px #00f0ffaa)`
          : showGlow || isPrismatic
          ? `drop-shadow(0 0 ${Math.max(8, size * 0.2)}px ${p}99)`
          : undefined,
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        aria-hidden="true"
        className="overflow-visible"
      >
        <defs>
          <radialGradient id={gradId} cx="36%" cy="30%" r="70%">
            {isVoid ? (
              <>
                <stop offset="0%" stopColor="#040308" />
                <stop offset="65%" stopColor="#12091d" />
                <stop offset="90%" stopColor="#fef3c7" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.35" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#fffaf0" stopOpacity="0.62" />
                <stop offset="42%" stopColor={p} stopOpacity="0.36" />
                <stop offset="82%" stopColor={s} stopOpacity="0.18" />
                <stop offset="100%" stopColor={s} stopOpacity="0.02" />
              </>
            )}
          </radialGradient>
          <linearGradient id={`${gradId}-l`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fffdf7" stopOpacity="0.96" />
            <stop offset="48%" stopColor={g} />
            <stop offset="100%" stopColor={p} />
          </linearGradient>
        </defs>

        {/* Subtle luminous backdrop with optional breathing */}
        <circle
          cx="32"
          cy="32"
          r="24"
          fill={`url(#${gradId})`}
          className={shouldSpin ? 'icon-core-breathe' : undefined}
          style={shouldSpin ? ({ '--core-dur': coreDur } as CSSProperties) : undefined}
        />

        {/* Extra gilded celestial halo ring on Legendary+ icons */}
        {isHigh && (
          <circle
            cx="32"
            cy="32"
            r="28.5"
            fill="none"
            stroke={isVoid ? '#fef3c7' : g}
            strokeWidth="0.75"
            strokeOpacity="0.52"
            strokeDasharray={isVoid ? '6 3 1 3' : '2 4'}
            className={shouldSpin ? 'icon-frame-ccw' : undefined}
            style={shouldSpin ? ({ '--icon-dur': accentDur } as CSSProperties) : undefined}
          />
        )}

        {/* === 12 DISTINCT OUTER FRAMES (slowly rotating!) === */}
        <g
          className={shouldSpin ? (frameType % 2 === 0 ? 'icon-frame-cw' : 'icon-frame-ccw') : undefined}
          style={shouldSpin ? ({ '--icon-dur': frameDur } as CSSProperties) : undefined}
        >
        {frameType === 0 && (
          <circle cx="32" cy="32" r="24" fill="none" stroke={p} strokeWidth="1.4" strokeOpacity="0.82" />
        )}
        {frameType === 1 && (
          <g fill="none" strokeOpacity="0.78">
            <circle cx="32" cy="32" r="25.5" stroke={s} strokeWidth="1" />
            <circle cx="32" cy="32" r="21.5" stroke={p} strokeWidth="1.35" strokeDasharray="8 4" />
          </g>
        )}
        {frameType === 2 && (
          <polygon points={regularPoly(32, 32, 25.5, 6, -90 + rotStep)} fill="none" stroke={p} strokeWidth="1.4" strokeOpacity="0.85" />
        )}
        {frameType === 3 && (
          <g fill="none">
            <polygon points={regularPoly(32, 32, 26, 4, -90)} stroke={p} strokeWidth="1.35" strokeOpacity="0.85" />
            <circle cx="32" cy="32" r="20" stroke={s} strokeWidth="0.9" strokeOpacity="0.55" />
          </g>
        )}
        {frameType === 4 && (
          <polygon points={regularPoly(32, 32, 25.5, 8, -67.5)} fill="none" stroke={p} strokeWidth="1.35" strokeOpacity="0.82" />
        )}
        {frameType === 5 && (
          <g fill="none">
            <circle cx="32" cy="32" r="25" stroke={p} strokeWidth="1.2" strokeDasharray="3 3" strokeOpacity="0.85" />
            <circle cx="32" cy="32" r="21" stroke={g} strokeWidth="0.8" strokeOpacity="0.5" />
          </g>
        )}
        {frameType === 6 && (
          <g fill="none" stroke={p} strokeOpacity="0.78">
            <path d="M 11 20 A 24 24 0 1 0 53 20" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M 17 12 A 22 22 0 0 1 47 12" strokeWidth="1" strokeDasharray="4 3" stroke={s} />
          </g>
        )}
        {frameType === 7 && (
          <polygon points={starPoly(32, 32, 27.5, 22.5, 12, rotStep)} fill="none" stroke={p} strokeWidth="1.15" strokeOpacity="0.78" />
        )}
        {frameType === 8 && (
          <g fill="none" strokeOpacity="0.78">
            <ellipse cx="32" cy="32" rx="26.5" ry="16" stroke={p} strokeWidth="1.2" transform={`rotate(${rotStep} 32 32)`} />
            <ellipse cx="32" cy="32" rx="26.5" ry="16" stroke={s} strokeWidth="1.1" transform={`rotate(${rotStep + 60} 32 32)`} />
          </g>
        )}
        {frameType === 9 && (
          <g fill="none" stroke={p} strokeWidth="1.35" strokeOpacity="0.84">
            <circle cx="32" cy="32" r="24" />
            <line x1="32" y1="3" x2="32" y2="11" />
            <line x1="32" y1="53" x2="32" y2="61" />
            <line x1="3" y1="32" x2="11" y2="32" />
            <line x1="53" y1="32" x2="61" y2="32" />
          </g>
        )}
        {frameType === 10 && (
          <g fill="none">
            <polygon points={regularPoly(32, 32, 25, 3, -90)} stroke={p} strokeWidth="1.25" strokeOpacity="0.78" />
            <polygon points={regularPoly(32, 32, 25, 3, 90)} stroke={s} strokeWidth="1.1" strokeOpacity="0.6" />
          </g>
        )}
        {frameType === 11 && (
          <g fill="none">
            <circle cx="32" cy="32" r="24.5" stroke={g} strokeWidth="1.8" strokeOpacity="0.85" />
            <ellipse cx="32" cy="32" rx="29" ry="8.5" stroke={p} strokeWidth="1.25" transform={`rotate(${-24 + rotStep * 0.4} 32 32)`} />
          </g>
        )}
        </g>

        {/* === 18 UNIQUE CORE MOTIFS (breathing pulse) === */}
        <g
          className={shouldSpin ? 'icon-core-breathe' : undefined}
          style={shouldSpin ? ({ '--core-dur': coreDur } as CSSProperties) : undefined}
        >
        <g transform={motifType === 13 || motifType === 15 ? undefined : `rotate(${(variant - 1) * 12} 32 32)`}>
          {motifType === 0 && (
            /* Faceted Crystal Shard */
            <g>
              <polygon points="32,12 43,27 32,52 21,27" fill={`url(#${gradId}-l)`} fillOpacity="0.32" stroke={g} strokeWidth="1.5" strokeLinejoin="round" />
              <polyline points="21,27 32,32 43,27" fill="none" stroke="#fff" strokeWidth="1" strokeOpacity="0.75" />
              <line x1="32" y1="12" x2="32" y2="52" stroke="#fff" strokeWidth="0.9" strokeOpacity="0.6" />
            </g>
          )}
          {motifType === 1 && (
            /* 4-Point Celestial Star */
            <polygon points={starPoly(32, 32, 18, 5, 4, -90)} fill={`url(#${gradId}-l)`} stroke="#fff" strokeWidth="0.8" strokeOpacity="0.8" />
          )}
          {motifType === 2 && (
            /* 6-Point Nova */
            <polygon points={starPoly(32, 32, 17, 6.5, 6, -90)} fill={`url(#${gradId}-l)`} fillOpacity="0.82" stroke={g} strokeWidth="1" />
          )}
          {motifType === 3 && (
            /* 8-Point Compass Rose */
            <g>
              <polygon points={starPoly(32, 32, 18.5, 4.5, 4, -90)} fill={`url(#${gradId}-l)`} />
              <polygon points={starPoly(32, 32, 13.5, 3.8, 4, -45)} fill={s} fillOpacity="0.85" stroke={g} strokeWidth="0.7" />
            </g>
          )}
          {motifType === 4 && (
            /* Alchemical Fire/Aether Triad */
            <g fill="none" stroke={g} strokeWidth="1.6" strokeLinejoin="round">
              <polygon points="32,14 47,43 17,43" fill={p} fillOpacity="0.22" />
              <line x1="21" y1="33" x2="43" y2="33" stroke="#fff" strokeWidth="1.2" />
            </g>
          )}
          {motifType === 5 && (
            /* Inverted Water Prism */
            <g fill="none" stroke={g} strokeWidth="1.6" strokeLinejoin="round">
              <polygon points="17,21 47,21 32,49" fill={p} fillOpacity="0.22" />
              <circle cx="32" cy="30" r="3.2" fill="#fff" stroke="none" />
            </g>
          )}
          {motifType === 6 && (
            /* Cosmic Eye */
            <g>
              <path d="M 14 32 Q 32 16 50 32 Q 32 48 14 32 Z" fill={p} fillOpacity="0.22" stroke={g} strokeWidth="1.5" />
              <circle cx="32" cy="32" r="6" fill={s} stroke="#fff" strokeWidth="1.2" />
              <circle cx="32" cy="32" r="2.2" fill="#05070e" />
            </g>
          )}
          {motifType === 7 && (
            /* Chrono Hourglass */
            <g fill="none" stroke={g} strokeWidth="1.5" strokeLinejoin="round">
              <polygon points="21,16 43,16 32,32" fill={p} fillOpacity="0.32" />
              <polygon points="21,48 43,48 32,32" fill={s} fillOpacity="0.32" />
              <line x1="18" y1="16" x2="46" y2="16" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
              <line x1="18" y1="48" x2="46" y2="48" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
            </g>
          )}
          {motifType === 8 && (
            /* Lunar Crescent */
            <g>
              <path d="M 38 16 A 16 16 0 1 0 38 48 A 12 12 0 1 1 38 16 Z" fill={`url(#${gradId}-l)`} />
              <circle cx="42" cy="28" r="2.2" fill="#fff" />
            </g>
          )}
          {motifType === 9 && (
            /* Solar Burst */
            <g>
              <circle cx="32" cy="32" r="7.5" fill={`url(#${gradId}-l)`} />
              {[0,45,90,135,180,225,270,315].map(deg => {
                const rad = (deg * Math.PI) / 180;
                return (
                  <line
                    key={deg}
                    x1={(32 + Math.cos(rad) * 10.5).toFixed(1)}
                    y1={(32 + Math.sin(rad) * 10.5).toFixed(1)}
                    x2={(32 + Math.cos(rad) * 18.5).toFixed(1)}
                    y2={(32 + Math.sin(rad) * 18.5).toFixed(1)}
                    stroke={deg % 90 === 0 ? '#fff' : g}
                    strokeWidth={deg % 90 === 0 ? '1.8' : '1.2'}
                    strokeLinecap="round"
                  />
                );
              })}
            </g>
          )}
          {motifType === 10 && (
            /* Ethereal Lotus Petals */
            <g fill={p} fillOpacity="0.28" stroke={g} strokeWidth="1.25">
              {[0, 60, 120, 180, 240, 300].map(deg => (
                <path key={deg} d="M 32 32 Q 39 20 32 14 Q 25 20 32 32 Z" transform={`rotate(${deg} 32 32)`} />
              ))}
              <circle cx="32" cy="32" r="3" fill="#fff" stroke="none" />
            </g>
          )}
          {motifType === 11 && (
            /* Atomic Resonance Orbits */
            <g fill="none" stroke={g} strokeWidth="1.25">
              <ellipse cx="32" cy="32" rx="17" ry="6.5" transform="rotate(30 32 32)" />
              <ellipse cx="32" cy="32" rx="17" ry="6.5" transform="rotate(90 32 32)" />
              <ellipse cx="32" cy="32" rx="17" ry="6.5" transform="rotate(150 32 32)" />
              <circle cx="32" cy="32" r="3.4" fill="#fff" stroke="none" />
            </g>
          )}
          {motifType === 12 && (
            /* Cube / Isometric Hex Core */
            <g fill="none" stroke={g} strokeWidth="1.35" strokeLinejoin="round">
              <polygon points={regularPoly(32, 32, 16, 6, -90)} fill={p} fillOpacity="0.22" />
              <line x1="32" y1="16" x2="32" y2="32" />
              <line x1="18.1" y1="40" x2="32" y2="32" />
              <line x1="45.9" y1="40" x2="32" y2="32" />
              <circle cx="32" cy="32" r="2.2" fill="#fff" stroke="none" />
            </g>
          )}
          {motifType === 13 && (
            /* Sovereign Crown */
            <g fill={`url(#${gradId}-l)`} fillOpacity="0.38" stroke={g} strokeWidth="1.5" strokeLinejoin="round">
              <polygon points="16,42 19,24 27,33 32,19 37,33 45,24 48,42" />
              <line x1="16" y1="45.5" x2="48" y2="45.5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
            </g>
          )}
          {motifType === 14 && (
            /* Infinity Lemniscate */
            <path
              d="M 32 32 C 25 22, 14 22, 14 32 C 14 42, 25 42, 32 32 C 39 22, 50 22, 50 32 C 50 42, 39 42, 32 32 Z"
              fill="none"
              stroke={`url(#${gradId}-l)`}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          )}
          {motifType === 15 && (
            /* Sacred Chalice / Flame */
            <g fill="none" stroke={g} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M 21 19 H 43 C 43 30 37 35 32 35 C 27 35 21 30 21 19 Z" fill={p} fillOpacity="0.28" />
              <line x1="32" y1="35" x2="32" y2="46" />
              <line x1="24" y1="46" x2="40" y2="46" stroke="#fff" />
              <circle cx="32" cy="14" r="2" fill="#fff" stroke="none" />
            </g>
          )}
          {motifType === 16 && (
            /* Storm Bolt Shard */
            <polygon points="36,13 21,34 31,34 28,51 43,29 33,29" fill={`url(#${gradId}-l)`} stroke="#fff" strokeWidth="0.9" strokeLinejoin="round" />
          )}
          {motifType === 17 && (
            /* Singularity Eclipse Disk */
            <g>
              <circle cx="32" cy="32" r="10" fill="#05070e" stroke={g} strokeWidth="2.2" />
              <path d="M 12 34 Q 32 24 52 30" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M 14 31 Q 32 41 50 33" fill="none" stroke={p} strokeWidth="1.3" strokeLinecap="round" />
            </g>
          )}
        </g>
        </g>

        {/* === 10 DISTINCT INNER / ORBITAL ACCENTS (counter-rotating) === */}
        <g
          className={shouldSpin ? (frameType % 2 === 0 ? 'icon-frame-ccw' : 'icon-frame-cw') : undefined}
          style={shouldSpin ? ({ '--icon-dur': accentDur } as CSSProperties) : undefined}
        >
        {accentType === 0 && <circle cx="32" cy="8" r="2.2" fill="#fff" />}
        {accentType === 1 && (
          <g fill={g}>
            <circle cx="32" cy="7.5" r="1.9" />
            <circle cx="32" cy="56.5" r="1.9" />
          </g>
        )}
        {accentType === 2 && (
          <g fill="#fff">
            <circle cx="12" cy="20" r="1.7" />
            <circle cx="52" cy="20" r="1.7" />
            <circle cx="32" cy="55" r="1.7" />
          </g>
        )}
        {accentType === 3 && (
          <polygon points={regularPoly(32, 32, 29, 4, -90)} fill="none" stroke={g} strokeWidth="0.7" strokeOpacity="0.45" />
        )}
        {accentType === 4 && (
          <g stroke={g} strokeWidth="0.9" strokeOpacity="0.55">
            <line x1="11" y1="11" x2="16" y2="16" />
            <line x1="53" y1="11" x2="48" y2="16" />
            <line x1="11" y1="53" x2="16" y2="48" />
            <line x1="53" y1="53" x2="48" y2="48" />
          </g>
        )}
        {accentType === 5 && (
          <circle cx="32" cy="32" r="28" fill="none" stroke={s} strokeWidth="0.8" strokeDasharray="2 5" strokeOpacity="0.65" />
        )}
        {accentType === 6 && (
          <g fill={g}>
            <polygon points="32,3 34,7 32,11 30,7" />
            <polygon points="32,53 34,57 32,61 30,57" />
          </g>
        )}
        {accentType === 7 && (
          <g fill="#fff" fillOpacity="0.85">
            <circle cx="9" cy="32" r="1.6" />
            <circle cx="55" cy="32" r="1.6" />
          </g>
        )}
        {accentType === 8 && (
          <g stroke="#fff" strokeWidth="0.9" strokeOpacity="0.65">
            <line x1="32" y1="1" x2="32" y2="63" strokeDasharray="4 54" />
            <line x1="1" y1="32" x2="63" y2="32" strokeDasharray="4 54" />
          </g>
        )}
        {accentType === 9 && element.rarityIndex >= 3 && (
          <polygon points={starPoly(32, 32, 29.5, 25.5, 8, -90)} fill="none" stroke={p} strokeWidth="0.75" strokeOpacity="0.45" />
        )}
        </g>
      </svg>
    </div>
  );
}
