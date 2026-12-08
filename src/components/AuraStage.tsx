import { useEffect, useRef } from 'react';
import type { ElementDef } from '../game/elements';
import { THEMES, type ThemeId } from '../game/themes';

interface AuraStageProps {
  element: ElementDef | null;
  rolling: boolean;
  burstKey: number;
  ambientOnly?: boolean;
  frenzy?: boolean;
  theme?: ThemeId;
}

interface Star {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  r: number;
  twinkle: number;
  speed: number;
  tintIdx: number;
  isNode: boolean;
}

interface DustMote {
  x: number;
  y: number;
  vy: number;
  vx: number;
  r: number;
  phase: number;
}

interface ClickRipple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Shockwave {
  r: number;
  maxR: number;
  alpha: number;
  lineWidth: number;
  color: string;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function AuraStage({
  element,
  rolling,
  burstKey,
  ambientOnly = false,
  frenzy = false,
  theme = 'ethereal',
}: AuraStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    element,
    rolling,
    ambientOnly,
    frenzy,
    theme,
    mouseX: 0,
    mouseY: 0,
    pointerPxX: -9999,
    pointerPxY: -9999,
    pointerActive: false,
    smoothX: 0,
    smoothY: 0,
    scale: 1,
    scaleVel: 0,
    flash: 0,
    shake: 0,
    sparks: [] as Spark[],
    waves: [] as Shockwave[],
    meteors: [] as ShootingStar[],
    ripples: [] as ClickRipple[],
    lastBurstKey: -1,
  });

  stateRef.current.element = element;
  stateRef.current.rolling = rolling;
  stateRef.current.ambientOnly = ambientOnly;
  stateRef.current.frenzy = frenzy;
  stateRef.current.theme = theme;

  useEffect(() => {
    const s = stateRef.current;
    if (burstKey === s.lastBurstKey || burstKey === 0) return;
    s.lastBurstKey = burstKey;
    const el = s.element;
    if (!el || s.ambientOnly) return;

    s.scale = 0.66;
    s.scaleVel = 0.16 + el.rarityIndex * 0.016;
    s.flash = Math.min(0.65, 0.14 + el.rarityIndex * 0.042);
    s.shake = el.rarityIndex >= 4 ? Math.min(12, (el.rarityIndex - 3) * 1.15) : 0;

    const count = Math.min(180, 34 + el.rarityIndex * 12);
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
      const spd = 2.4 + Math.random() * (5.6 + el.rarityIndex * 0.95);
      s.sparks.push({
        x: 0,
        y: 0,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0,
        maxLife: 44 + Math.random() * (38 + el.rarityIndex * 4),
        size: 1.3 + Math.random() * (2.8 + el.rarityIndex * 0.15),
        color: i % 4 === 0 ? '#ffffff' : i % 3 === 0 ? el.glow : i % 2 === 0 ? el.primary : el.secondary,
      });
    }

    const waveCount = el.rarityIndex >= 8 ? 4 : el.rarityIndex >= 5 ? 3 : el.rarityIndex >= 2 ? 2 : 1;
    for (let w = 0; w < waveCount; w++) {
      s.waves.push({
        r: 18 + w * 20,
        maxR: 250 + el.rarityIndex * 32 + w * 78,
        alpha: 0.82 - w * 0.15,
        lineWidth: 2.8 - w * 0.5,
        color: w === 0 ? '#ffffff' : w % 2 === 1 ? el.primary : el.glow,
      });
    }
  }, [burstKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Multi-depth starfield where ~72 stars are interactive constellation nodes
    const stars: Star[] = Array.from({ length: 168 }, (_, i) => {
      const isNode = i < 72;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * (isNode ? 0.2 : 0.06),
        vy: (Math.random() - 0.5) * (isNode ? 0.18 : 0.05),
        z: isNode ? 0.58 + Math.random() * 0.42 : 0.18 + Math.random() * 0.55,
        r: isNode ? 1.05 + Math.random() * 1.15 : 0.4 + Math.random() * 1.05,
        twinkle: Math.random() * Math.PI * 2,
        speed: 0.009 + Math.random() * 0.025,
        tintIdx: Math.floor(Math.random() * 5),
        isNode,
      };
    });

    // Floating luminous ethereal dust motes
    const motes: DustMote[] = Array.from({ length: 34 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vy: -(0.12 + Math.random() * 0.24),
      vx: (Math.random() - 0.5) * 0.14,
      r: 1.4 + Math.random() * 2.8,
      phase: Math.random() * Math.PI * 2,
    }));

    const onMove = (e: PointerEvent) => {
      stateRef.current.mouseX = (e.clientX / width - 0.5) * 2;
      stateRef.current.mouseY = (e.clientY / height - 0.5) * 2;
      stateRef.current.pointerPxX = e.clientX;
      stateRef.current.pointerPxY = e.clientY;
      stateRef.current.pointerActive = true;
    };

    const onLeave = () => {
      stateRef.current.pointerActive = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, input, select, textarea, a, [role="dialog"]')) {
        return;
      }
      const s = stateRef.current;
      s.ripples.push({
        x: e.clientX,
        y: e.clientY,
        r: 8,
        maxR: 165,
        alpha: 0.55,
      });
      if (!reducedMotion && s.meteors.length < 4) {
        const ang = 0.28 + Math.random() * 0.35;
        const spd = 8 + Math.random() * 5;
        s.meteors.push({
          x: e.clientX,
          y: e.clientY,
          vx: Math.cos(ang) * spd * (e.clientX > width * 0.65 ? -1 : 1),
          vy: Math.sin(ang) * spd,
          life: 0,
          maxLife: 28 + Math.random() * 16,
        });
      }
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    let rafId = 0;
    let t = 0;

    const drawPolygon = (sides: number, radius: number, rot: number) => {
      ctx.beginPath();
      for (let i = 0; i <= sides; i++) {
        const a = rot + (i * Math.PI * 2) / sides;
        const px = Math.cos(a) * radius;
        const py = Math.sin(a) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    const drawAstrolabeTicks = (radius: number, rot: number, color: string, alpha: number) => {
      ctx.save();
      ctx.rotate(rot);
      ctx.strokeStyle = hexToRgba(color, alpha);
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.lineWidth = 0.8;
      ctx.stroke();

      for (let i = 0; i < 48; i++) {
        const a = (i * Math.PI * 2) / 48;
        const major = i % 6 === 0;
        const len = major ? 8 : 3.5;
        ctx.lineWidth = major ? 1.1 : 0.65;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (radius - len), Math.sin(a) * (radius - len));
        ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawLightBeams = (el: ElementDef, baseR: number, time: number) => {
      if (el.rarityIndex < 3) return;
      const beamCount = Math.min(14, 4 + el.rarityIndex);
      ctx.save();
      ctx.rotate(time * 0.08 * (el.rarityIndex % 2 === 0 ? 1 : -1));
      for (let i = 0; i < beamCount; i++) {
        const a = (i * Math.PI * 2) / beamCount;
        const len = baseR * (2.2 + Math.sin(time * 1.4 + i * 1.7) * 0.45 + el.rarityIndex * 0.09);
        const spread = 0.045 + (i % 2) * 0.025;
        const grad = ctx.createRadialGradient(0, 0, baseR * 0.15, 0, 0, len);
        grad.addColorStop(0, hexToRgba(i % 2 === 0 ? el.glow : el.primary, 0.14 + el.rarityIndex * 0.008));
        grad.addColorStop(1, 'rgba(5, 7, 14, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, len, a - spread, a + spread);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };

    const drawAura = (el: ElementDef, cx: number, cy: number, time: number, baseR: number) => {
      const s = stateRef.current;
      const spin = time * el.spinSpeed * (s.rolling ? 3.2 : 1);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(s.scale, s.scale);

      drawLightBeams(el, baseR, time);

      const bloomR = baseR * (2.9 + el.rarityIndex * 0.12);
      const bloom = ctx.createRadialGradient(0, 0, baseR * 0.04, 0, 0, bloomR);
      bloom.addColorStop(0, hexToRgba(el.glow, 0.34 + Math.min(0.28, el.rarityIndex * 0.02)));
      bloom.addColorStop(0.32, hexToRgba(el.primary, 0.16));
      bloom.addColorStop(0.68, hexToRgba(el.secondary, 0.06));
      bloom.addColorStop(1, 'rgba(5, 7, 14, 0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(0, 0, bloomR, 0, Math.PI * 2);
      ctx.fill();

      drawAstrolabeTicks(baseR * 1.52, -spin * 0.18, el.primary, 0.24);

      for (let i = s.waves.length - 1; i >= 0; i--) {
        const w = s.waves[i];
        w.r += (w.maxR - w.r) * 0.085 + 2.4;
        w.alpha *= 0.935;
        if (w.alpha < 0.01 || w.r >= w.maxR) {
          s.waves.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = hexToRgba(w.color, w.alpha);
        ctx.lineWidth = w.lineWidth;
        ctx.beginPath();
        ctx.arc(0, 0, w.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      const style = el.aura;
      ctx.lineCap = 'round';

      if (style === 'orbit' || style === 'ripple') {
        for (let i = 0; i < el.rings + 1; i++) {
          const r = baseR * (0.78 + i * 0.26);
          const pulse = style === 'ripple' ? Math.sin(time * 2 - i * 0.9) * 6 : 0;
          ctx.strokeStyle = hexToRgba(i % 2 === 0 ? el.primary : el.secondary, 0.42 - i * 0.06);
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(0, 0, r + pulse, 0, Math.PI * 2);
          ctx.stroke();

          const dotAngle = spin * (i % 2 === 0 ? 1 : -0.8) + i * 2.1;
          ctx.fillStyle = el.glow;
          ctx.beginPath();
          ctx.arc(Math.cos(dotAngle) * (r + pulse), Math.sin(dotAngle) * (r + pulse), 2.7, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (style === 'prism' || style === 'lattice') {
        const sides = style === 'prism' ? 6 : 4;
        for (let i = 0; i < 3; i++) {
          const r = baseR * (0.9 + i * 0.25);
          ctx.strokeStyle = hexToRgba(i === 0 ? el.glow : el.primary, 0.5 - i * 0.1);
          ctx.lineWidth = 1.3;
          drawPolygon(sides, r, spin * (i % 2 === 0 ? 0.6 : -0.45) + (i * Math.PI) / sides);
          ctx.stroke();
        }
      } else if (style === 'vortex') {
        const arms = 5;
        for (let a = 0; a < arms; a++) {
          ctx.beginPath();
          for (let step = 0; step < 36; step++) {
            const frac = step / 35;
            const ang = spin * 1.1 + (a * Math.PI * 2) / arms + frac * 2.8;
            const r = baseR * (0.34 + frac * 1.25);
            const px = Math.cos(ang) * r;
            const py = Math.sin(ang) * r;
            if (step === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = hexToRgba(a % 2 === 0 ? el.primary : el.secondary, 0.44);
          ctx.lineWidth = 1.65;
          ctx.stroke();
        }
      } else if (style === 'halo' || style === 'crown') {
        ctx.save();
        ctx.rotate(spin * 0.55);
        ctx.strokeStyle = hexToRgba(el.primary, 0.58);
        ctx.lineWidth = 1.6;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, baseR * 1.18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        const rays = style === 'crown' ? 16 : 10;
        for (let i = 0; i < rays; i++) {
          const a = (i * Math.PI * 2) / rays;
          const len = baseR * (i % 2 === 0 ? 1.62 : 1.34);
          ctx.strokeStyle = hexToRgba(i % 2 === 0 ? el.glow : el.secondary, 0.55);
          ctx.lineWidth = i % 2 === 0 ? 1.9 : 1;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * baseR * 0.86, Math.sin(a) * baseR * 0.86);
          ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
          ctx.stroke();
        }
        ctx.restore();
      } else if (style === 'nebula' || style === 'eclipse') {
        for (let i = 0; i < 4; i++) {
          ctx.save();
          ctx.rotate(spin * 0.35 + (i * Math.PI) / 4);
          ctx.scale(1, 0.42 + (i % 2) * 0.18);
          ctx.strokeStyle = hexToRgba(i % 2 === 0 ? el.primary : el.secondary, 0.52);
          ctx.lineWidth = 1.7;
          ctx.beginPath();
          ctx.arc(0, 0, baseR * (1.2 + i * 0.14), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        if (style === 'eclipse') {
          ctx.strokeStyle = hexToRgba(el.glow, 0.84);
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.arc(0, 0, baseR * 0.78, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (style === 'seraph' || style === 'astralWeb') {
        const petals = style === 'seraph' ? 6 : 8;
        ctx.save();
        ctx.rotate(spin * 0.32);
        for (let i = 0; i < petals; i++) {
          ctx.save();
          ctx.rotate((i * Math.PI * 2) / petals);
          ctx.strokeStyle = hexToRgba(i % 2 === 0 ? el.glow : el.primary, 0.52);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(0, -baseR * 0.5);
          ctx.quadraticCurveTo(baseR * 0.68, -baseR * 1.18, 0, -baseR * 1.74);
          ctx.quadraticCurveTo(-baseR * 0.68, -baseR * 1.18, 0, -baseR * 0.5);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
        drawPolygon(petals, baseR * 1.28, -spin * 0.25);
        ctx.strokeStyle = hexToRgba(el.secondary, 0.38);
        ctx.lineWidth = 1.1;
        ctx.stroke();
      } else if (style === 'prismatic') {
        const rays = 12;
        ctx.save();
        ctx.rotate(spin * 0.42);
        for (let i = 0; i < rays; i++) {
          const ang = (i * Math.PI * 2) / rays;
          const h = (time * 85 + i * 30) % 360;
          ctx.strokeStyle = `hsla(${h}, 96%, 72%, 0.68)`;
          ctx.lineWidth = i % 2 === 0 ? 2.1 : 1.2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * baseR * 0.62, Math.sin(ang) * baseR * 0.62);
          ctx.lineTo(
            Math.cos(ang) * baseR * (i % 2 === 0 ? 1.82 : 1.38),
            Math.sin(ang) * baseR * (i % 2 === 0 ? 1.82 : 1.38)
          );
          ctx.stroke();
        }
        ctx.restore();
        for (let p = 0; p < 3; p++) {
          const h = (time * 90 + p * 120) % 360;
          ctx.strokeStyle = `hsla(${h}, 98%, 76%, ${0.65 - p * 0.14})`;
          ctx.lineWidth = 1.65;
          drawPolygon(6, baseR * (0.94 + p * 0.28), spin * (p % 2 === 0 ? 0.55 : -0.45) + p * 0.35);
          ctx.stroke();
        }
      } else {
        for (let i = 0; i < 4; i++) {
          const r = baseR * (0.98 + i * 0.24);
          const dir = i % 2 === 0 ? 1 : -1;
          ctx.strokeStyle = hexToRgba(i === 0 ? el.glow : i % 2 === 0 ? el.primary : el.secondary, 0.62 - i * 0.08);
          ctx.lineWidth = 1.6;
          drawPolygon(style === 'fractal' ? 5 : 8, r, spin * 0.45 * dir + i * 0.4);
          ctx.stroke();
        }
        for (let k = 0; k < 3; k++) {
          ctx.save();
          ctx.rotate(-spin * 0.5 + (k * Math.PI) / 3);
          ctx.scale(1, 0.3);
          ctx.strokeStyle = hexToRgba(k === 0 ? '#ffffff' : el.primary, 0.68);
          ctx.lineWidth = 1.9;
          ctx.beginPath();
          ctx.arc(0, 0, baseR * 1.74, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        const flareLen = baseR * (style === 'singularity' ? 2.75 : 2.25);
        for (let d = 0; d < 2; d++) {
          ctx.save();
          ctx.rotate((d * Math.PI) / 2 + (style === 'fractal' ? spin * 0.2 : 0));
          const grad = ctx.createLinearGradient(-flareLen, 0, flareLen, 0);
          grad.addColorStop(0, 'rgba(255,255,255,0)');
          grad.addColorStop(0.5, hexToRgba(el.glow, 0.78));
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(0, 0, flareLen, 2.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      const pCount = Math.min(58, Math.floor(el.particles * 0.65));
      for (let i = 0; i < pCount; i++) {
        const orbitR = baseR * (0.72 + ((i * 37) % 100) / 82);
        const speedFactor = (i % 2 === 0 ? 1 : -1) * (0.28 + ((i * 19) % 10) * 0.05);
        const ang = spin * speedFactor + i * 1.618;
        const px = Math.cos(ang) * orbitR;
        const py = Math.sin(ang) * orbitR;
        const alpha = 0.28 + 0.58 * Math.sin(time * 2.4 + i);
        ctx.fillStyle = hexToRgba(i % 3 === 0 ? '#ffffff' : el.glow, Math.max(0.08, alpha));
        ctx.beginPath();
        ctx.arc(px, py, 1.1 + (i % 3) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = s.sparks.length - 1; i >= 0; i--) {
        const sp = s.sparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vx *= 0.955;
        sp.vy *= 0.955;
        sp.life += 1;
        if (sp.life >= sp.maxLife) {
          s.sparks.splice(i, 1);
          continue;
        }
        const a = 1 - sp.life / sp.maxLife;
        ctx.fillStyle = hexToRgba(sp.color, a * 0.95);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * a, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    const nodeScreenX = new Float32Array(72);
    const nodeScreenY = new Float32Array(72);

    const render = () => {
      const s = stateRef.current;
      const cfg = THEMES[s.theme] || THEMES.ethereal;
      t += reducedMotion ? 0.002 : 0.016;

      s.smoothX += (s.mouseX - s.smoothX) * 0.05;
      s.smoothY += (s.mouseY - s.smoothY) * 0.05;

      const targetScale = s.rolling ? 0.94 + Math.sin(t * 10) * 0.02 : 1;
      const force = (targetScale - s.scale) * 0.15;
      s.scaleVel = (s.scaleVel + force) * 0.76;
      s.scale += s.scaleVel;
      s.flash *= 0.9;
      s.shake *= 0.84;

      const shakeX = s.shake > 0.2 ? (Math.random() - 0.5) * s.shake : 0;
      const shakeY = s.shake > 0.2 ? (Math.random() - 0.5) * s.shake : 0;

      ctx.save();
      ctx.translate(shakeX, shakeY);

      // Theme-driven luminous radial sky backdrop
      const bg = ctx.createRadialGradient(
        width * 0.5,
        height * 0.28,
        30,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.9
      );
      bg.addColorStop(0, cfg.bgInner);
      bg.addColorStop(0.5, cfg.bgMid);
      bg.addColorStop(1, cfg.bgOuter);
      ctx.fillStyle = bg;
      ctx.fillRect(-16, -16, width + 32, height + 32);

      // Volumetric aurora clouds (turns full prismatic rainbow during Hourly Frenzy)
      if (s.frenzy) {
        const h1 = (t * 48) % 360;
        const h2 = (h1 + 120) % 360;
        const h3 = (h1 + 240) % 360;

        const r1 = ctx.createRadialGradient(
          width * 0.2 + Math.sin(t * 0.35) * 90,
          height * 0.26 + Math.cos(t * 0.28) * 55,
          20,
          width * 0.2,
          height * 0.26,
          Math.max(width, height) * 0.56
        );
        r1.addColorStop(0, `hsla(${h1}, 95%, 58%, 0.24)`);
        r1.addColorStop(1, 'rgba(5, 7, 14, 0)');
        ctx.fillStyle = r1;
        ctx.fillRect(0, 0, width, height);

        const r2 = ctx.createRadialGradient(
          width * 0.8 + Math.cos(t * 0.3) * 90,
          height * 0.36 + Math.sin(t * 0.34) * 60,
          20,
          width * 0.8,
          height * 0.36,
          Math.max(width, height) * 0.58
        );
        r2.addColorStop(0, `hsla(${h2}, 95%, 58%, 0.22)`);
        r2.addColorStop(1, 'rgba(5, 7, 14, 0)');
        ctx.fillStyle = r2;
        ctx.fillRect(0, 0, width, height);

        const r3 = ctx.createRadialGradient(
          width * 0.5 + Math.sin(t * 0.24) * 110,
          height * 0.82 + Math.cos(t * 0.26) * 45,
          20,
          width * 0.5,
          height * 0.82,
          Math.max(width, height) * 0.52
        );
        r3.addColorStop(0, `hsla(${h3}, 95%, 60%, 0.2)`);
        r3.addColorStop(1, 'rgba(5, 7, 14, 0)');
        ctx.fillStyle = r3;
        ctx.fillRect(0, 0, width, height);
      } else {
        const neb1 = ctx.createRadialGradient(
          width * 0.22 + Math.sin(t * 0.16) * 65,
          height * 0.22 + Math.cos(t * 0.12) * 40,
          10,
          width * 0.22,
          height * 0.22,
          Math.max(width, height) * 0.48
        );
        neb1.addColorStop(0, cfg.aurora1);
        neb1.addColorStop(1, 'rgba(4, 6, 16, 0)');
        ctx.fillStyle = neb1;
        ctx.fillRect(0, 0, width, height);

        const neb2 = ctx.createRadialGradient(
          width * 0.78 + Math.cos(t * 0.14) * 65,
          height * 0.62 + Math.sin(t * 0.13) * 45,
          10,
          width * 0.78,
          height * 0.62,
          Math.max(width, height) * 0.5
        );
        neb2.addColorStop(0, s.element ? hexToRgba(s.element.secondary, 0.11) : cfg.aurora2);
        neb2.addColorStop(1, 'rgba(4, 6, 16, 0)');
        ctx.fillStyle = neb2;
        ctx.fillRect(0, 0, width, height);

        const neb3 = ctx.createRadialGradient(
          width * 0.5 + Math.sin(t * 0.11) * 80,
          height * 0.88,
          10,
          width * 0.5,
          height * 0.88,
          Math.max(width, height) * 0.42
        );
        neb3.addColorStop(0, cfg.aurora3);
        neb3.addColorStop(1, 'rgba(4, 6, 16, 0)');
        ctx.fillStyle = neb3;
        ctx.fillRect(0, 0, width, height);
      }

      // Soft cursor starlight halo
      if (s.pointerActive && !reducedMotion) {
        const halo = ctx.createRadialGradient(
          s.pointerPxX,
          s.pointerPxY,
          2,
          s.pointerPxX,
          s.pointerPxY,
          170
        );
        halo.addColorStop(0, cfg.cursorHalo);
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(s.pointerPxX, s.pointerPxY, 170, 0, Math.PI * 2);
        ctx.fill();
      }

      // Update star positions & draw interactive constellation graph
      const linkDist = width < 640 ? 96 : 128;
      const linkDistSq = linkDist * linkDist;
      const cursorDist = 175;
      const cursorDistSq = cursorDist * cursorDist;

      let nodeCount = 0;
      for (let i = 0; i < stars.length; i++) {
        const st = stars[i];
        st.twinkle += st.speed;
        if (!reducedMotion) {
          st.x = (st.x + st.vx + width) % width;
          st.y = (st.y + st.vy + height) % height;
        }
        let px = ((st.x - s.smoothX * 22 * st.z) % width + width) % width;
        let py = ((st.y - s.smoothY * 16 * st.z) % height + height) % height;

        // Subtle magnetic pull toward cursor for interactive constellation nodes
        let nearCursorBoost = 0;
        if (st.isNode && s.pointerActive) {
          const dx = s.pointerPxX - px;
          const dy = s.pointerPxY - py;
          const dSq = dx * dx + dy * dy;
          if (dSq < cursorDistSq && dSq > 1) {
            const frac = 1 - Math.sqrt(dSq) / cursorDist;
            nearCursorBoost = frac;
            if (!reducedMotion) {
              px += dx * frac * 0.085;
              py += dy * frac * 0.085;
            }
          }
        }

        if (st.isNode) {
          nodeScreenX[nodeCount] = px;
          nodeScreenY[nodeCount] = py;
          nodeCount++;
        }

        const baseAlpha = 0.2 + 0.55 * (0.5 + 0.5 * Math.sin(st.twinkle));
        const alpha = Math.min(1, baseAlpha * st.z + nearCursorBoost * 0.55);
        const tint = cfg.starTints[st.tintIdx % cfg.starTints.length];
        const radius = st.r + nearCursorBoost * 1.15;

        if (st.isNode && (radius > 1.7 || nearCursorBoost > 0.25)) {
          ctx.fillStyle = `rgba(${tint}, ${alpha * 0.22})`;
          ctx.beginPath();
          ctx.arc(px, py, radius * 3.1, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = `rgba(${tint}, ${alpha})`;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw delicate neighbor constellation lines
      ctx.lineWidth = 0.7;
      for (let i = 0; i < nodeCount; i++) {
        const ax = nodeScreenX[i];
        const ay = nodeScreenY[i];
        for (let j = i + 1; j < nodeCount; j++) {
          const dx = ax - nodeScreenX[j];
          if (dx > linkDist || dx < -linkDist) continue;
          const dy = ay - nodeScreenY[j];
          if (dy > linkDist || dy < -linkDist) continue;
          const dSq = dx * dx + dy * dy;
          if (dSq < linkDistSq) {
            const a = (1 - Math.sqrt(dSq) / linkDist) * 0.22;
            ctx.strokeStyle = `rgba(${cfg.lineRgb}, ${a})`;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(nodeScreenX[j], nodeScreenY[j]);
            ctx.stroke();
          }
        }
        // Bright interactive constellation threads to pointer
        if (s.pointerActive) {
          const cdx = ax - s.pointerPxX;
          const cdy = ay - s.pointerPxY;
          const cdSq = cdx * cdx + cdy * cdy;
          if (cdSq < cursorDistSq) {
            const ca = (1 - Math.sqrt(cdSq) / cursorDist) * 0.52;
            ctx.strokeStyle = `rgba(${cfg.cursorLineRgb}, ${ca})`;
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(s.pointerPxX, s.pointerPxY);
            ctx.stroke();
            ctx.lineWidth = 0.7;
          }
        }
      }

      // Pointer diamond spark
      if (s.pointerActive) {
        ctx.fillStyle = `rgba(${cfg.cursorLineRgb}, 0.72)`;
        ctx.beginPath();
        ctx.arc(s.pointerPxX, s.pointerPxY, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Drifting ethereal luminous dust motes
      if (!reducedMotion) {
        for (const m of motes) {
          m.x = (m.x + m.vx + Math.sin(t * 0.6 + m.phase) * 0.12 + width) % width;
          m.y = (m.y + m.vy + height) % height;
          const ma = 0.08 + 0.14 * (0.5 + 0.5 * Math.sin(t * 1.4 + m.phase));
          ctx.fillStyle = `rgba(${cfg.cursorLineRgb}, ${ma})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Interactive click starlight ripples
      for (let i = s.ripples.length - 1; i >= 0; i--) {
        const rp = s.ripples[i];
        rp.r += (rp.maxR - rp.r) * 0.085 + 1.8;
        rp.alpha *= 0.94;
        if (rp.alpha < 0.01 || rp.r >= rp.maxR) {
          s.ripples.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = `rgba(${cfg.rippleRgb}, ${rp.alpha})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Serene shooting stars
      if (!reducedMotion && Math.random() < 0.008 && s.meteors.length < 2) {
        s.meteors.push({
          x: Math.random() * width * 0.85,
          y: Math.random() * height * 0.35,
          vx: 7 + Math.random() * 6,
          vy: 3 + Math.random() * 3.5,
          life: 0,
          maxLife: 34 + Math.random() * 20,
        });
      }
      for (let i = s.meteors.length - 1; i >= 0; i--) {
        const m = s.meteors[i];
        m.x += m.vx;
        m.y += m.vy;
        m.life++;
        if (m.life >= m.maxLife) {
          s.meteors.splice(i, 1);
          continue;
        }
        const a = Math.sin((m.life / m.maxLife) * Math.PI) * 0.55;
        const grad = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * 8.5, m.y - m.vy * 8.5);
        grad.addColorStop(0, `rgba(${cfg.cursorLineRgb}, ${a})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x - m.vx * 8.5, m.y - m.vy * 8.5);
        ctx.stroke();
      }

      if (!s.ambientOnly) {
        const cx = width * 0.5 + s.smoothX * 10;
        const cy = Math.min(height * 0.32, 268) + s.smoothY * 6;
        const baseR = Math.min(width, height) < 640 ? 68 : 96;

        if (s.element) {
          drawAura(s.element, cx, cy, t, baseR);
        } else {
          ctx.save();
          ctx.translate(cx, cy);
          drawAstrolabeTicks(baseR * 1.18, t * 0.14, cfg.astrolabePrimary, 0.28);
          drawAstrolabeTicks(baseR * 0.78, -t * 0.2, cfg.astrolabeSecondary, 0.18);
          ctx.restore();
        }
      } else if (s.element) {
        const glow = ctx.createRadialGradient(width * 0.5, 0, 20, width * 0.5, 0, Math.max(width, height) * 0.55);
        glow.addColorStop(0, hexToRgba(s.element.primary, 0.095));
        glow.addColorStop(1, 'rgba(5, 7, 14, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, height);
      }

      if (s.flash > 0.01 && s.element) {
        ctx.fillStyle = hexToRgba(s.element.glow, s.flash * 0.32);
        ctx.fillRect(0, 0, width, height);
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none select-none"
    />
  );
}
