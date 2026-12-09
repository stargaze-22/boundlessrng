import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Moon, Sparkles, ArrowLeft } from 'lucide-react';
import { type ElementDef, formatCompact } from '../game/elements';
import { MiniAura } from './MiniAura';

interface AfkOverlayProps {
  open: boolean;
  onExit: () => void;
  displayCiphers: number;
  baseCps: number;
  afkMultiplier: number;
  sessionEarned: number;
  startedAtMs: number;
  equippedElements: ElementDef[];
  isSignedIn: boolean;
}

function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function AfkOverlay({
  open,
  onExit,
  displayCiphers,
  baseCps,
  afkMultiplier,
  sessionEarned,
  startedAtMs,
  equippedElements,
  isSignedIn,
}: AfkOverlayProps) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!open) return;
    const tick = () => setElapsedSec(Math.max(0, (Date.now() - startedAtMs) / 1000));
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [open, startedAtMs]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onExit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onExit]);

  const effectiveRate = baseCps * afkMultiplier;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="afk-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 bg-black/72 backdrop-blur-xl"
        >
          {/* Ambient softly breathing halo */}
          <motion.div
            aria-hidden="true"
            animate={{ scale: [0.94, 1.08, 0.94], opacity: [0.22, 0.4, 0.22] }}
            transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute w-[460px] h-[460px] max-w-[90vw] max-h-[90vw] rounded-full blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(var(--accent-rgb), 0.38) 0%, rgba(var(--accent2-rgb), 0.14) 55%, transparent 75%)',
            }}
          />

          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 280, damping: 28 }}
            className="relative glass-panel rounded-3xl max-w-lg w-full px-7 py-9 sm:px-10 sm:py-11 text-center flex flex-col items-center gap-6"
          >
            <div className="inline-flex items-center gap-2 text-xs font-display tracking-[0.22em] uppercase text-theme-accent">
              <Moon className="w-4 h-4" />
              <span>AFK Cipher Meditation</span>
            </div>

            {/* Live total Ciphers */}
            <div>
              <div className="text-[11px] uppercase tracking-[0.18em] text-theme-muted mb-1">
                Total Ciphers
              </div>
              <div className="font-mono-num text-4xl sm:text-5xl font-bold text-theme-bright tracking-tight">
                {formatCompact(displayCiphers)}
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 text-sm font-mono-num text-theme-accent">
                <Sparkles className="w-3.5 h-3.5" />
                <span>+{formatCompact(effectiveRate)}/s</span>
                {afkMultiplier > 1.001 && !isSignedIn && (
                  <span className="text-xs text-emerald-300 ml-1">
                    ({afkMultiplier.toFixed(2)}× AFK boost)
                  </span>
                )}
              </div>
            </div>

            {/* Session Stats */}
            <div className="w-full grid grid-cols-2 gap-3">
              <div className="glass-subtle rounded-xl px-4 py-3">
                <div className="text-[10.5px] uppercase tracking-[0.14em] text-theme-muted">
                  Earned This Session
                </div>
                <div className="mt-1 font-mono-num text-lg font-semibold text-theme-bright">
                  +{formatCompact(sessionEarned)}
                </div>
              </div>
              <div className="glass-subtle rounded-xl px-4 py-3">
                <div className="text-[10.5px] uppercase tracking-[0.14em] text-theme-muted">
                  Time Meditating
                </div>
                <div className="mt-1 font-mono-num text-lg font-semibold text-theme-ink">
                  {formatDuration(elapsedSec)}
                </div>
              </div>
            </div>

            {/* Orbiting / Active Equipped Elements */}
            {equippedElements.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
                {equippedElements.map((el) => (
                  <div key={el.id} className="flex flex-col items-center gap-1">
                    <MiniAura element={el} size={46} showGlow />
                    <span className="text-[10.5px] text-theme-muted max-w-[78px] truncate">
                      {el.name}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <p className="text-xs text-theme-muted/85 max-w-sm leading-relaxed">
              Ciphers continue generating even if you switch tabs, minimize, or close the page (up to 72 hours of offline progress).
              {!isSignedIn && ' Staying in AFK Mode gently boosts local generation up to 1.50×.'}
            </p>

            <button
              type="button"
              onClick={onExit}
              className="ethereal-btn px-6 py-2.5 rounded-xl text-xs font-display tracking-[0.14em] uppercase inline-flex items-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return to Sanctum
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
