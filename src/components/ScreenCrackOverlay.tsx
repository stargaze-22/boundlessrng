import { useEffect, useMemo } from 'react';

interface ScreenCrackOverlayProps {
  originX: number;
  originY: number;
  onFinished: () => void;
}

interface CrackBranch {
  d: string;
  width: number;
  delay: number;
  color: 'white' | 'cyan' | 'magenta';
}

function buildFractures(ox: number, oy: number): CrackBranch[] {
  const branches: CrackBranch[] = [];
  const mainRays = 13;

  for (let i = 0; i < mainRays; i++) {
    const baseAngle = (i * Math.PI * 2) / mainRays + (((i * 37) % 10) - 5) * 0.05;
    let x = ox;
    let y = oy;
    let d = `M ${x.toFixed(1)} ${y.toFixed(1)}`;
    const segs = 7;

    for (let s = 1; s <= segs; s++) {
      const step = 95 + ((i * 23 + s * 41) % 115);
      const jitter = ((((i * 19 + s * 53) % 100) / 100) - 0.5) * 0.48;
      const ang = baseAngle + jitter;
      x += Math.cos(ang) * step;
      y += Math.sin(ang) * step;
      d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;

      // Fork a jagged sub-crack partway along
      if (s === 2 || s === 4 || (s === 3 && i % 2 === 0)) {
        const subDir = (i + s) % 2 === 0 ? 1 : -1;
        let sx = x;
        let sy = y;
        let sd = `M ${sx.toFixed(1)} ${sy.toFixed(1)}`;
        for (let k = 1; k <= 3; k++) {
          const sa = ang + subDir * (0.45 + k * 0.16) + ((((k * 29 + i) % 10) - 5) * 0.06);
          const sl = 65 + ((i * 17 + k * 37) % 90);
          sx += Math.cos(sa) * sl;
          sy += Math.sin(sa) * sl;
          sd += ` L ${sx.toFixed(1)} ${sy.toFixed(1)}`;
        }
        branches.push({
          d: sd,
          width: 1.25 + (s === 2 ? 0.6 : 0),
          delay: 65 + s * 42 + (i % 3) * 18,
          color: (i + s) % 3 === 0 ? 'cyan' : (i + s) % 3 === 1 ? 'magenta' : 'white',
        });
      }
    }

    branches.push({
      d,
      width: i % 3 === 0 ? 3.2 : 2.1,
      delay: (i % 4) * 28,
      color: 'white',
    });
  }

  // Concentric spiderweb fracture rings near the impact point
  [54, 118, 210].forEach((radius, rIdx) => {
    let rd = '';
    const pts = 14;
    for (let p = 0; p <= pts; p++) {
      const a = (p * Math.PI * 2) / pts;
      const rad = radius + (((p * 31 + rIdx * 17) % 26) - 13);
      const px = ox + Math.cos(a) * rad;
      const py = oy + Math.sin(a) * rad;
      rd += p === 0 ? `M ${px.toFixed(1)} ${py.toFixed(1)}` : ` L ${px.toFixed(1)} ${py.toFixed(1)}`;
    }
    branches.push({
      d: rd,
      width: rIdx === 0 ? 1.8 : 1.1,
      delay: 90 + rIdx * 85,
      color: rIdx === 1 ? 'cyan' : rIdx === 2 ? 'magenta' : 'white',
    });
  });

  return branches;
}

export function ScreenCrackOverlay({ originX, originY, onFinished }: ScreenCrackOverlayProps) {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;

  const branches = useMemo(() => buildFractures(originX, originY), [originX, originY]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onFinished();
    }, 930);
    return () => window.clearTimeout(timer);
  }, [onFinished]);

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-[110] pointer-events-auto overflow-hidden crack-container-shake"
      style={{
        background: `radial-gradient(circle at ${originX}px ${originY}px, rgba(255,255,255,0.22) 0%, rgba(12,18,38,0.52) 45%, rgba(2,3,8,0.84) 100%)`,
        backdropFilter: 'contrast(1.3) saturate(1.35)',
      }}
    >
      {/* Brief chromatic glass fracture SVG */}
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${vw} ${vh}`}
        preserveAspectRatio="none"
        className="absolute inset-0"
      >
        <defs>
          <filter id="crack-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Offset RGB aberration shadow lines */}
        <g transform="translate(-3, 0)" opacity="0.72">
          {branches.slice(0, 16).map((b, idx) => (
            <path
              key={`m-${idx}`}
              d={b.d}
              fill="none"
              stroke="#ff2a85"
              strokeWidth={b.width * 0.9}
              className="crack-line"
              style={{ animationDelay: `${b.delay}ms` }}
            />
          ))}
        </g>
        <g transform="translate(3, 0)" opacity="0.72">
          {branches.slice(0, 16).map((b, idx) => (
            <path
              key={`c-${idx}`}
              d={b.d}
              fill="none"
              stroke="#00f0ff"
              strokeWidth={b.width * 0.9}
              className="crack-line"
              style={{ animationDelay: `${b.delay + 12}ms` }}
            />
          ))}
        </g>

        {/* Crisp luminous glass fracture lines */}
        <g filter="url(#crack-glow)">
          {branches.map((b, idx) => (
            <path
              key={`w-${idx}`}
              d={b.d}
              fill="none"
              stroke={b.color === 'cyan' ? '#a5f3fc' : b.color === 'magenta' ? '#fbcfe8' : '#ffffff'}
              strokeWidth={b.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="crack-line"
              style={{ animationDelay: `${b.delay}ms` }}
            />
          ))}
        </g>

        {/* Impact point star core */}
        <circle cx={originX} cy={originY} r="14" fill="#ffffff" opacity="0.92" filter="url(#crack-glow)" />
      </svg>

      {/* Final shatter whiteout feeding straight into the ??? cutscene */}
      <div className="absolute inset-0 bg-white crack-whiteout pointer-events-none" />
    </div>
  );
}
