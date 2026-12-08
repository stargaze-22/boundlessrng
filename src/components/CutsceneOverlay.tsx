import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ElementDef, formatCompact, formatExactOdds } from '../game/elements';
import { audio } from '../game/audio';
import { MiniAura } from './MiniAura';

interface CutsceneOverlayProps {
  element: ElementDef | null;
  onDismiss: () => void;
  isTest?: boolean;
}

type AnomalyPhase = 'silence' | 'fracture' | 'collapse' | 'reveal';

const PROPHECY_LINES = [
  'VERSE 0x??? // UNWRITTEN',
  'THE SCROLL REJECTS ITS OWN INK',
  'TIMELINE CHECKSUM: CORRUPTED',
  'PARADOX THRESHOLD EXCEEDED',
  'OBSIDIAN SEAL SHATTERED',
  'OUTSIDE THE CODEX OF STARS',
];

const FRACTURE_STRIPS = [
  { top: '11%', h: 3, color: '#38bdf8', dx: -68 },
  { top: '21%', h: 7, color: '#f472b6', dx: 82 },
  { top: '34%', h: 2, color: '#fef3c7', dx: -110 },
  { top: '48%', h: 6, color: '#22d3ee', dx: 74 },
  { top: '61%', h: 3, color: '#f472b6', dx: -96 },
  { top: '74%', h: 5, color: '#c084fc', dx: 92 },
  { top: '86%', h: 2, color: '#fde68a', dx: -64 },
];

const COLLAPSE_SHARDS = Array.from({ length: 18 }, (_, i) => {
  const angle = (i * 20 * Math.PI) / 180;
  const dist = 240 + (i % 3) * 85;
  return {
    id: i,
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist,
    rot: i * 37,
    size: 10 + (i % 4) * 6,
    color: i % 3 === 0 ? '#fef3c7' : i % 3 === 1 ? '#38bdf8' : '#f472b6',
    delay: (i % 6) * 0.055,
  };
});

const RUNE_GLYPHS = ['✧', '☉', '☽', '⚚', '✶', '◈', '⟐', '✦', '☥', '✵', '◇', '⟁'];

const PRISM_COLORS = ['#fb7185', '#fbbf24', '#34d399', '#38bdf8', '#a78bfa', '#f472b6'];

export function CutsceneOverlay({ element, onDismiss, isTest = false }: CutsceneOverlayProps) {
  const [phase, setPhase] = useState<AnomalyPhase>('silence');
  const [prophecyIdx, setProphecyIdx] = useState(0);
  const [invertFlash, setInvertFlash] = useState(false);

  const isAnomaly = element?.rarity === '???';
  const isPrismatic = element?.rarity === 'Prismatic';

  useEffect(() => {
    if (!element) return;
    const timers: number[] = [];

    const triggerInvert = (durationMs = 110) => {
      setInvertFlash(true);
      timers.push(window.setTimeout(() => setInvertFlash(false), durationMs));
    };

    if (element.rarity === '???') {
      setPhase('silence');
      setProphecyIdx(0);
      audio.playAnomalySymphony();

      // Phase 2: Shattered Reality & impact invert frames
      timers.push(
        window.setTimeout(() => {
          setPhase('fracture');
          triggerInvert(120);
        }, 1400)
      );
      timers.push(window.setTimeout(() => triggerInvert(85), 2050));
      timers.push(window.setTimeout(() => triggerInvert(105), 2680));

      // Cycle redacted prophecies rapidly during fracture
      for (let i = 1; i < PROPHECY_LINES.length; i++) {
        timers.push(
          window.setTimeout(() => {
            setProphecyIdx(i);
          }, 1450 + i * 270)
        );
      }

      // Phase 3: Event Horizon Collapse
      timers.push(
        window.setTimeout(() => {
          setPhase('collapse');
          triggerInvert(130);
        }, 3150)
      );

      // Phase 4: Supernova Apotheosis Reveal
      timers.push(
        window.setTimeout(() => {
          setPhase('reveal');
          triggerInvert(150);
          audio.playImpactDrop(true);
        }, 4750)
      );
      timers.push(window.setTimeout(() => triggerInvert(75), 4980));

      // Auto-dismiss after enjoying the apotheosis
      timers.push(window.setTimeout(() => onDismiss(), 11600));
    } else if (element.rarity === 'Prismatic') {
      setPhase('fracture');
      audio.playPrismaticChime();
      timers.push(
        window.setTimeout(() => {
          setPhase('reveal');
          triggerInvert(95);
          audio.playImpactDrop(true);
        }, 1500)
      );
      timers.push(window.setTimeout(() => onDismiss(), 6400));
    } else {
      setPhase('fracture');
      const buildMs = element.rarityIndex >= 12 ? 1750 : element.rarityIndex >= 10 ? 1400 : 1050;
      timers.push(
        window.setTimeout(() => {
          setPhase('reveal');
          if (element.rarityIndex >= 10) {
            triggerInvert(90);
          }
          audio.playImpactDrop(element.rarityIndex >= 11);
        }, buildMs)
      );
      timers.push(window.setTimeout(() => onDismiss(), buildMs + 4600));
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      setInvertFlash(false);
    };
  }, [element, onDismiss]);

  return (
    <AnimatePresence>
      {element && (
        <motion.div
          key={`${element.id}-${isTest ? 'test' : 'live'}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          onClick={onDismiss}
          role="dialog"
          aria-modal="true"
          aria-label={`Rare unlock: ${element.name}`}
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center cursor-pointer select-none overflow-hidden px-6 text-center ${
            isAnomaly && phase === 'fracture' ? 'animate-edit-heavy' : ''
          } ${phase === 'reveal' && (isAnomaly || element.rarityIndex >= 10) ? 'animate-edit-punch' : ''}`}
          style={{
            background: isAnomaly
              ? phase === 'silence'
                ? '#020203'
                : 'radial-gradient(circle at 50% 48%, #160c1f 0%, #050308 55%, #010102 100%)'
              : isPrismatic
              ? 'radial-gradient(circle at 50% 48%, #1e1629 0%, #0e0a07 60%, #050302 100%)'
              : 'radial-gradient(circle at 50% 48%, #1f160c 0%, #0c0805 58%, #040302 100%)',
          }}
        >
          {/* AMV / Edit-style negative invert impact frame */}
          {invertFlash && (
            <div
              aria-hidden="true"
              className="fixed inset-0 z-50 pointer-events-none"
              style={{
                background: '#fffaf0',
                mixBlendMode: 'difference',
              }}
            />
          )}

          {/* Wide cinema letterbox bars */}
          <motion.div
            aria-hidden="true"
            initial={{ y: '-100%' }}
            animate={{
              y:
                phase === 'reveal'
                  ? isAnomaly
                    ? '-35%'
                    : '-100%'
                  : '0%',
            }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="fixed top-0 inset-x-0 h-14 sm:h-20 bg-black border-b border-amber-200/15 z-30 pointer-events-none"
          />
          <motion.div
            aria-hidden="true"
            initial={{ y: '100%' }}
            animate={{
              y:
                phase === 'reveal'
                  ? isAnomaly
                    ? '35%'
                    : '100%'
                  : '0%',
            }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-0 inset-x-0 h-14 sm:h-20 bg-black border-t border-amber-200/15 z-30 pointer-events-none"
          />

          {/* Test badge when launched from Dev Test Lab */}
          {isTest && (
            <div className="fixed top-5 right-6 z-40 font-mono-num text-[11px] uppercase tracking-[0.25em] text-amber-200/75 pointer-events-none">
              TEST PREVIEW · NO ITEMS GRANTED
            </div>
          )}

          {/* ================================================================ */}
          {/* LEGENDARY 4-PHASE ??? ANOMALY SEQUENCE                          */}
          {/* ================================================================ */}
          {isAnomaly && (
            <>
              {/* Fine CRT / parchment fracture scanlines */}
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none opacity-25"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(0deg, rgba(255,248,231,0.09) 0 1px, transparent 1px 4px)',
                }}
              />

              {/* PHASE 1: SILENCE & VERTICAL INK TEAR */}
              {phase === 'silence' && (
                <div className="relative z-10 flex flex-col items-center justify-center">
                  <motion.div
                    initial={{ scaleY: 0, opacity: 0 }}
                    animate={{ scaleY: [0, 0.4, 1], opacity: [0, 1, 1] }}
                    transition={{ duration: 1.25, ease: [0.22, 1, 0.36, 1] }}
                    className="w-[3px] h-[72vh] rounded-full"
                    style={{
                      background: 'linear-gradient(180deg, transparent, #fde68a, #ffffff, #38bdf8, transparent)',
                      boxShadow: '0 0 28px #fde68a, -4px 0 18px #f472b6, 4px 0 18px #38bdf8',
                    }}
                  />
                  <motion.div
                    initial={{ opacity: 0, letterSpacing: '0.55em' }}
                    animate={{ opacity: [0, 0.9, 0.75], letterSpacing: '0.32em' }}
                    transition={{ duration: 1.1, delay: 0.25 }}
                    className="absolute font-prose italic text-base sm:text-xl text-amber-100/90 whitespace-nowrap"
                    style={{ textShadow: '0 0 24px rgba(254,243,199,0.65)' }}
                  >
                    the scroll has run out of ink…
                  </motion.div>
                </div>
              )}

              {/* PHASE 2: SHATTERED REALITY */}
              {phase === 'fracture' && (
                <>
                  {FRACTURE_STRIPS.map((strip, idx) => (
                    <motion.div
                      key={idx}
                      aria-hidden="true"
                      className="absolute inset-x-0 pointer-events-none"
                      style={{
                        top: strip.top,
                        height: `${strip.h}px`,
                        background: `linear-gradient(90deg, transparent, ${strip.color}, #ffffff, ${strip.color}, transparent)`,
                        boxShadow: `0 0 22px ${strip.color}`,
                      }}
                      initial={{ opacity: 0, x: strip.dx, scaleX: 0.15 }}
                      animate={{
                        opacity: [0, 1, 0.2, 0.95, 0],
                        x: [strip.dx, -strip.dx * 0.9, strip.dx * 0.5, 0],
                        scaleX: [0.15, 1.35, 0.6, 1.5],
                      }}
                      transition={{
                        duration: 0.65,
                        delay: idx * 0.06,
                        repeat: Infinity,
                        repeatType: 'mirror',
                        ease: 'linear',
                      }}
                    />
                  ))}

                  {/* Dual counter-rotating fractured astrolabes */}
                  <motion.svg
                    viewBox="0 0 420 420"
                    className="absolute w-[380px] h-[380px] sm:w-[620px] sm:h-[620px] pointer-events-none"
                    initial={{ scale: 0.35, rotate: -60, opacity: 0 }}
                    animate={{ scale: [0.6, 1.18, 0.94, 1.25], rotate: 180, opacity: 0.92 }}
                    transition={{ duration: 1.7, ease: [0.16, 1, 0.3, 1] }}
                    aria-hidden="true"
                  >
                    <circle cx="210" cy="210" r="184" fill="none" stroke="#38bdf8" strokeWidth="1.4" strokeDasharray="18 8 4 8" />
                    <circle cx="210" cy="210" r="154" fill="none" stroke="#f472b6" strokeWidth="1.2" strokeDasharray="6 10" />
                    <circle cx="210" cy="210" r="122" fill="none" stroke="#fef3c7" strokeWidth="1.6" />
                    <polygon points="210,24 371,303 49,303" fill="none" stroke="#fde68a" strokeWidth="1.1" strokeOpacity="0.85" />
                    <polygon points="210,396 371,117 49,117" fill="none" stroke="#38bdf8" strokeWidth="1.1" strokeOpacity="0.8" />
                    {/* Jagged triple-channel cracks */}
                    <polyline points="210,6 182,92 238,154 166,216 248,280 190,342 214,414" fill="none" stroke="#38bdf8" strokeWidth="3.2" transform="translate(-5,0)" />
                    <polyline points="210,6 182,92 238,154 166,216 248,280 190,342 214,414" fill="none" stroke="#f472b6" strokeWidth="3.2" transform="translate(5,0)" />
                    <polyline points="210,6 182,92 238,154 166,216 248,280 190,342 214,414" fill="none" stroke="#ffffff" strokeWidth="2.2" />
                    <polyline points="12,208 106,184 166,216 254,186 332,226 408,198" fill="none" stroke="#fef3c7" strokeWidth="1.8" />
                  </motion.svg>

                  <motion.div
                    key={prophecyIdx}
                    initial={{ scale: 1.28, opacity: 0, skewX: -12 }}
                    animate={{ scale: 1, opacity: 1, skewX: 0 }}
                    transition={{ duration: 0.16 }}
                    className="relative z-10 flex flex-col items-center gap-3"
                  >
                    <div className="font-mono-num text-xs sm:text-sm uppercase tracking-[0.38em] text-amber-200/80">
                      ANOMALY DETECTED · 1 IN ∞
                    </div>
                    <div
                      className="glitch-text font-display text-2xl sm:text-4xl font-bold tracking-[0.22em] text-white"
                      style={{
                        textShadow: '-4px 0 #f472b6, 4px 0 #38bdf8, 0 0 36px rgba(254,243,199,0.9)',
                      }}
                    >
                      {PROPHECY_LINES[prophecyIdx]}
                    </div>
                  </motion.div>
                </>
              )}

              {/* PHASE 3: EVENT HORIZON SINGULARITY COLLAPSE */}
              {phase === 'collapse' && (
                <div className="relative z-10 flex items-center justify-center">
                  {/* Speed lines pulling inward */}
                  <motion.div
                    initial={{ scale: 2.2, opacity: 0.1, rotate: 0 }}
                    animate={{ scale: 0.15, opacity: 1, rotate: 240 }}
                    transition={{ duration: 1.55, ease: [0.64, 0, 0.78, 0] }}
                    className="absolute w-[640px] h-[640px] rounded-full pointer-events-none"
                    style={{
                      background:
                        'repeating-conic-gradient(from 0deg, rgba(254,243,199,0.5) 0deg 2deg, transparent 2deg 15deg, rgba(56,189,248,0.45) 15deg 16.5deg, transparent 16.5deg 30deg)',
                      maskImage: 'radial-gradient(circle, transparent 18%, black 55%, transparent 72%)',
                      WebkitMaskImage: 'radial-gradient(circle, transparent 18%, black 55%, transparent 72%)',
                    }}
                  />

                  {/* Shards sucked into the core */}
                  {COLLAPSE_SHARDS.map((shard) => (
                    <motion.div
                      key={shard.id}
                      aria-hidden="true"
                      initial={{ x: shard.x, y: shard.y, rotate: shard.rot, scale: 1.2, opacity: 0.95 }}
                      animate={{ x: 0, y: 0, rotate: shard.rot + 260, scale: 0, opacity: 0 }}
                      transition={{ duration: 1.35, delay: shard.delay, ease: [0.55, 0.05, 0.85, 0.1] }}
                      className="absolute pointer-events-none"
                      style={{
                        width: shard.size,
                        height: shard.size * 0.45,
                        background: shard.color,
                        boxShadow: `0 0 14px ${shard.color}`,
                        clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
                      }}
                    />
                  ))}

                  {/* Pure black event horizon collapsing to a blinding point */}
                  <motion.div
                    initial={{ scale: 2.4, opacity: 0.7 }}
                    animate={{ scale: [2.4, 1.1, 0.08], opacity: [0.7, 1, 1] }}
                    transition={{ duration: 1.55, times: [0, 0.65, 1], ease: [0.4, 0, 0.9, 0.2] }}
                    className="w-40 h-40 rounded-full bg-black"
                    style={{
                      boxShadow:
                        '0 0 0 3px #fef3c7, 0 0 42px #fde68a, -12px 0 44px #f472b6, 12px 0 44px #38bdf8, inset 0 0 30px #000',
                    }}
                  />

                  <motion.div
                    initial={{ opacity: 0, letterSpacing: '0.6em', scale: 1.2 }}
                    animate={{ opacity: [0, 1, 0], letterSpacing: '0.05em', scale: 0.2 }}
                    transition={{ duration: 1.45, ease: 'easeIn' }}
                    className="absolute font-mono-num text-xs sm:text-sm uppercase text-amber-100 whitespace-nowrap"
                  >
                    SINGULARITY CONVERGENCE
                  </motion.div>
                </div>
              )}

              {/* PHASE 4: SUPERNOVA APOTHEOSIS REVEAL */}
              {phase === 'reveal' && (
                <>
                  {/* Expanding golden + chromatic shockwave rings */}
                  {[0, 1, 2].map((r) => (
                    <motion.div
                      key={r}
                      aria-hidden="true"
                      initial={{ scale: 0.08, opacity: 0.95 }}
                      animate={{ scale: 3.6 + r * 0.9, opacity: 0 }}
                      transition={{ duration: 1.8, delay: r * 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute w-72 h-72 rounded-full pointer-events-none"
                      style={{
                        border: `2px solid ${r === 0 ? '#fef3c7' : r === 1 ? '#38bdf8' : '#f472b6'}`,
                        boxShadow: `0 0 36px ${r === 0 ? '#fde68a' : r === 1 ? '#38bdf8' : '#f472b6'}`,
                      }}
                    />
                  ))}

                  {/* Rotating 24-ray apotheosis starburst */}
                  <motion.div
                    aria-hidden="true"
                    initial={{ scale: 0.2, opacity: 0, rotate: 0 }}
                    animate={{ scale: 1.5, opacity: 0.42, rotate: 360 }}
                    transition={{
                      scale: { duration: 0.9, ease: [0.16, 1, 0.3, 1] },
                      opacity: { duration: 0.7 },
                      rotate: { duration: 48, repeat: Infinity, ease: 'linear' },
                    }}
                    className="absolute w-[780px] h-[780px] rounded-full pointer-events-none"
                    style={{
                      background:
                        'repeating-conic-gradient(from 0deg, rgba(254,243,199,0.34) 0deg 3deg, transparent 3deg 15deg, rgba(56,189,248,0.22) 15deg 17deg, transparent 17deg 30deg)',
                      maskImage: 'radial-gradient(circle, black 8%, transparent 64%)',
                      WebkitMaskImage: 'radial-gradient(circle, black 8%, transparent 64%)',
                    }}
                  />

                  {/* Orbiting ancient rune circle */}
                  <motion.div
                    aria-hidden="true"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 36, repeat: Infinity, ease: 'linear' }}
                    className="absolute w-[340px] h-[340px] sm:w-[460px] sm:h-[460px] rounded-full border border-amber-200/20 pointer-events-none"
                  >
                    {RUNE_GLYPHS.map((glyph, i) => {
                      const angle = (i * 360) / RUNE_GLYPHS.length;
                      return (
                        <span
                          key={i}
                          className="absolute left-1/2 top-1/2 text-amber-100/65 text-sm sm:text-base"
                          style={{
                            transform: `rotate(${angle}deg) translateY(-170px) rotate(-${angle}deg)`,
                            marginLeft: '-0.45em',
                            marginTop: '-0.6em',
                            textShadow: '0 0 12px #fde68a',
                          }}
                        >
                          {glyph}
                        </span>
                      );
                    })}
                  </motion.div>

                  {/* Blinding initial flash */}
                  <motion.div
                    aria-hidden="true"
                    initial={{ opacity: 1, scale: 0.4 }}
                    animate={{ opacity: 0, scale: 3.2 }}
                    transition={{ duration: 0.95, ease: 'easeOut' }}
                    className="absolute w-96 h-96 rounded-full pointer-events-none"
                    style={{
                      background: 'radial-gradient(circle, #ffffff 0%, #fef3c7 35%, #38bdf866 60%, transparent 75%)',
                    }}
                  />

                  <motion.div
                    initial={{ opacity: 0, scale: 0.65, y: 24 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 220, damping: 18 }}
                    className="relative z-10 max-w-2xl flex flex-col items-center"
                  >
                    <motion.div
                      initial={{ scale: 0.3, rotate: -30 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: 'spring', stiffness: 210, damping: 15 }}
                      className="mb-6 glitch-card p-4 rounded-2xl border border-amber-100/50 bg-black/55"
                    >
                      <MiniAura element={element} size={156} showGlow />
                    </motion.div>

                    <div className="glitch-text font-mono-num text-xs sm:text-sm font-semibold tracking-[0.36em] uppercase text-amber-100">
                      ??? · FRAGMENT OF SPACETIME
                    </div>

                    <h2
                      className="mt-3 font-display text-4xl sm:text-6xl font-bold tracking-[0.12em] text-balance glitch-text"
                      style={{
                        color: '#fffdf7',
                        textShadow: '-4px 0 #f472b6, 4px 0 #38bdf8, 0 0 42px #fde68a, 0 0 90px rgba(255,255,255,0.75)',
                      }}
                    >
                      {element.name}
                    </h2>

                    <div className="mt-4 w-52 h-px bg-gradient-to-r from-transparent via-amber-200/80 to-transparent" />

                    <div className="mt-4 font-mono-num text-sm sm:text-base text-amber-100/95">
                      {formatExactOdds(element.odds)} · +{formatCompact(element.cps)} Ciphers/s
                    </div>

                    <p className="mt-4 font-prose italic text-lg sm:text-xl text-amber-50/90 max-w-xl mx-auto leading-relaxed">
                      “{element.lore}”
                    </p>

                    <div className="mt-9 text-xs tracking-[0.22em] uppercase text-amber-200/50">
                      Click anywhere to seal into scroll
                    </div>
                  </motion.div>
                </>
              )}
            </>
          )}

          {/* ================================================================ */}
          {/* PRISMATIC & STANDARD HIGH-TIER CUTSCENES                        */}
          {/* ================================================================ */}
          {!isAnomaly && (
            <>
              {/* Prismatic rotating kaleidoscopic rings */}
              {isPrismatic && (
                <motion.div
                  aria-hidden="true"
                  initial={{ scale: 0.25, rotate: 0, opacity: 0 }}
                  animate={{
                    scale: phase === 'reveal' ? 1.85 : 1.05,
                    rotate: phase === 'reveal' ? 240 : 120,
                    opacity: phase === 'reveal' ? 0.36 : 0.72,
                  }}
                  transition={{ duration: 1.5, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute w-[520px] h-[520px] rounded-full pointer-events-none"
                  style={{
                    background:
                      'conic-gradient(from 0deg, #fb7185, #fbbf24, #34d399, #38bdf8, #a78bfa, #f472b6, #fb7185)',
                    filter: 'blur(38px)',
                  }}
                />
              )}

              {/* Ambient radial aura */}
              <motion.div
                initial={{ scale: 0.2, opacity: 0.15 }}
                animate={
                  phase !== 'reveal'
                    ? { scale: [0.2, 0.9, 0.6, 1.2], opacity: [0.2, 0.8, 0.5, 0.95] }
                    : { scale: 2.35, opacity: 0.42 }
                }
                transition={{ duration: phase !== 'reveal' ? 1.15 : 0.95, ease: [0.16, 1, 0.3, 1] }}
                className="absolute w-[480px] h-[480px] rounded-full pointer-events-none"
                style={{
                  background: `radial-gradient(circle, ${element.glow}75 0%, ${element.primary}30 44%, transparent 72%)`,
                }}
              />

              {/* Rotating sacred scroll astrolabe */}
              <motion.svg
                viewBox="0 0 240 240"
                className="absolute w-[340px] h-[340px] sm:w-[480px] sm:h-[480px] pointer-events-none"
                initial={{ scale: 0.4, rotate: -90, opacity: 0 }}
                animate={
                  phase !== 'reveal'
                    ? { scale: [0.4, 1.05], rotate: 95, opacity: 0.72 }
                    : { scale: 1.58, rotate: 220, opacity: 0.18 }
                }
                transition={{ duration: phase !== 'reveal' ? 1.25 : 1.05, ease: [0.16, 1, 0.3, 1] }}
                aria-hidden="true"
              >
                <circle cx="120" cy="120" r="108" fill="none" stroke={isPrismatic ? '#f472b6' : element.primary} strokeWidth="0.9" strokeDasharray="6 6" />
                <circle cx="120" cy="120" r="88" fill="none" stroke={isPrismatic ? '#fde68a' : element.glow} strokeWidth="1.25" />
                <polygon points="120,18 208,170 32,170" fill="none" stroke={isPrismatic ? '#38bdf8' : element.secondary} strokeWidth="0.95" />
                <polygon points="120,222 208,70 32,70" fill="none" stroke={isPrismatic ? '#34d399' : element.primary} strokeWidth="0.95" />
              </motion.svg>

              {/* Extra spectral refraction diamonds for Prismatic */}
              {isPrismatic && phase !== 'reveal' && (
                <div className="absolute flex items-center justify-center pointer-events-none">
                  {PRISM_COLORS.map((col, idx) => (
                    <motion.div
                      key={col}
                      initial={{ scale: 0.2, rotate: idx * 30, opacity: 0 }}
                      animate={{ scale: [0.2, 1.35], rotate: idx * 30 + 90, opacity: [0, 0.85, 0] }}
                      transition={{ duration: 1.35, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute w-44 h-44 border"
                      style={{ borderColor: col, boxShadow: `0 0 18px ${col}` }}
                    />
                  ))}
                </div>
              )}

              {/* Four-point celestial cross */}
              <motion.div
                initial={{ scale: 0.1, rotate: -45, opacity: 0 }}
                animate={
                  phase !== 'reveal'
                    ? { scale: [0.1, 1.25, 0.85, 1.5], rotate: 0, opacity: 1 }
                    : { scale: 2.6, rotate: 45, opacity: 0 }
                }
                transition={{ duration: 1.05, ease: [0.16, 1, 0.3, 1] }}
                className="absolute pointer-events-none flex items-center justify-center"
              >
                <div
                  className="w-[620px] h-[2px]"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${element.glow}, transparent)`,
                    boxShadow: `0 0 32px ${element.primary}`,
                  }}
                />
                <div
                  className="absolute h-[620px] w-[2px]"
                  style={{
                    background: `linear-gradient(180deg, transparent, ${element.glow}, transparent)`,
                    boxShadow: `0 0 32px ${element.primary}`,
                  }}
                />
              </motion.div>

              {phase !== 'reveal' && (
                <motion.div
                  initial={{ opacity: 0, letterSpacing: '0.55em' }}
                  animate={{ opacity: [0, 0.95, 0.6, 1], letterSpacing: '0.32em' }}
                  transition={{ duration: 1 }}
                  className={`relative z-10 font-display text-sm sm:text-base uppercase font-semibold ${
                    isPrismatic ? 'rarity-prism-text' : ''
                  }`}
                  style={isPrismatic ? undefined : { color: element.glow }}
                >
                  {isPrismatic ? 'PRISMATIC REFRACTION' : element.rarity}
                </motion.div>
              )}

              {phase === 'reveal' && (
                <>
                  <motion.div
                    aria-hidden="true"
                    initial={{ scale: 0.15, opacity: 0.9 }}
                    animate={{ scale: 2.9, opacity: 0 }}
                    transition={{ duration: 1.15, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute w-72 h-72 rounded-full pointer-events-none"
                    style={{
                      border: `2px solid ${isPrismatic ? '#fde68a' : element.glow}`,
                      boxShadow: `0 0 32px ${element.primary}`,
                    }}
                  />
                  <div
                    className="animate-cutscene-flash absolute w-80 h-80 rounded-full pointer-events-none"
                    style={{
                      background: `radial-gradient(circle, #fffdf7dd 0%, ${element.primary}66 45%, transparent 70%)`,
                    }}
                  />
                  <motion.div
                    initial={{ opacity: 0, y: 26, scale: 0.8 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 250, damping: 20 }}
                    className="relative z-10 max-w-2xl flex flex-col items-center"
                  >
                    <motion.div
                      initial={{ scale: 0.45, rotate: -20 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: 'spring', stiffness: 230, damping: 16 }}
                      className={`mb-5 ${isPrismatic ? 'prismatic-card p-3 rounded-2xl' : ''}`}
                    >
                      <MiniAura element={element} size={142} showGlow />
                    </motion.div>

                    <div
                      className={`font-display text-sm font-semibold tracking-[0.28em] uppercase ${
                        isPrismatic ? 'rarity-prism-text' : ''
                      }`}
                      style={isPrismatic ? undefined : { color: element.primary }}
                    >
                      {element.rarity}
                    </div>
                    <h2
                      className={`mt-2.5 font-display text-4xl sm:text-6xl font-bold tracking-wider text-balance ${
                        isPrismatic ? 'rarity-prism-text' : ''
                      }`}
                      style={
                        isPrismatic
                          ? undefined
                          : {
                              color: '#fffaf0',
                              textShadow: `0 0 44px ${element.primary}, 0 0 90px ${element.secondary}`,
                            }
                      }
                    >
                      {element.name}
                    </h2>
                    <div className="mt-4 w-44 h-px bg-gradient-to-r from-transparent via-amber-200/60 to-transparent" />
                    <div className="mt-4 font-mono-num text-sm sm:text-base text-amber-100/95">
                      {formatExactOdds(element.odds)} · +{formatCompact(element.cps)} Ciphers/s
                    </div>
                    <p className="mt-3 font-prose italic text-lg text-amber-50/85 max-w-lg mx-auto leading-relaxed">
                      “{element.lore}”
                    </p>
                    <div className="mt-10 text-xs tracking-[0.2em] uppercase text-amber-200/45">
                      Click anywhere to continue
                    </div>
                  </motion.div>
                </>
              )}
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
