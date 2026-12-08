import { useEffect, useRef, useState } from 'react';
import {
  ElementDef,
  PUBLIC_ELEMENTS,
  PUBLIC_RARITIES,
  formatOdds,
  getElementsByRarity,
} from '../game/elements';
import { audio } from '../game/audio';
import { corruptName } from '../game/themes';
import { MiniAura } from './MiniAura';

interface SpinReelProps {
  winner: ElementDef | null;
  fakeoutDecoy?: ElementDef | null;
  fakeoutActive?: boolean;
  spinId: number;
  frenzy?: boolean;
  onSpinComplete: () => void;
  onInspect: (el: ElementDef) => void;
}

const TOTAL_SLOTS = 46;
const WIN_INDEX = 38;
const CARD_W = 136;
const CARD_GAP = 10;
const STEP = CARD_W + CARD_GAP;

// Bait NEVER includes '???' — capped strictly at Godlike (PUBLIC_RARITIES, index <= 12)
function pickRareBait(minRarityIdx = 7): ElementDef {
  const highTiers = PUBLIC_RARITIES.filter((r) => r.index >= minRarityIdx);
  const weights = highTiers.map((r) => 1 + (r.index - minRarityIdx) * 0.45);
  const sum = weights.reduce((a, b) => a + b, 0);
  let u = Math.random() * sum;
  let chosenTier = highTiers[highTiers.length - 1];
  for (let i = 0; i < highTiers.length; i++) {
    u -= weights[i];
    if (u <= 0) {
      chosenTier = highTiers[i];
      break;
    }
  }
  const pool = getElementsByRarity(chosenTier.name);
  return pool[Math.floor(Math.random() * pool.length)];
}

function buildRiggedStrip(winner: ElementDef): { strip: ElementDef[]; nearMiss: ElementDef | null; biasDir: number } {
  const strip: ElementDef[] = [];
  for (let i = 0; i < TOTAL_SLOTS; i++) {
    if (i === WIN_INDEX) {
      strip.push(winner);
      continue;
    }
    // Sprinkle exciting mid/high public rarity cards (never ???) throughout the tape
    const r = Math.random();
    if (r < 0.14) {
      strip.push(pickRareBait(9));
    } else if (r < 0.34) {
      strip.push(pickRareBait(5));
    } else {
      strip.push(PUBLIC_ELEMENTS[Math.floor(Math.random() * PUBLIC_ELEMENTS.length)]);
    }
  }

  // Intentional near-miss placement right beside the winning card (capped at Godlike, never ???)
  let nearMiss: ElementDef | null = null;
  let biasDir = 0;
  if (winner.rarityIndex < 12) {
    const teaseLeft = Math.random() < 0.56;
    const bait = pickRareBait(winner.rarityIndex >= 8 ? 12 : 9);
    if (teaseLeft) {
      strip[WIN_INDEX - 1] = bait;
      biasDir = -1;
    } else {
      strip[WIN_INDEX + 1] = bait;
      biasDir = 1;
    }
    strip[teaseLeft ? WIN_INDEX + 1 : WIN_INDEX - 1] = pickRareBait(6);
    strip[WIN_INDEX - 3] = pickRareBait(10);
    nearMiss = bait;
  }

  return { strip, nearMiss, biasDir };
}

export function SpinReel({
  winner,
  fakeoutDecoy = null,
  fakeoutActive = false,
  spinId,
  frenzy = false,
  onSpinComplete,
  onInspect,
}: SpinReelProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [strip, setStrip] = useState<ElementDef[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [settled, setSettled] = useState(false);
  const [nearMissLabel, setNearMissLabel] = useState<ElementDef | null>(null);
  const [activeIdx, setActiveIdx] = useState<number>(WIN_INDEX);

  const rafRef = useRef<number>(0);
  const completeRef = useRef(onSpinComplete);
  completeRef.current = onSpinComplete;
  const finishNowRef = useRef<(() => void) | null>(null);

  // Initialize an idle showcase strip before the first roll (never includes ???)
  useEffect(() => {
    if (strip.length === 0) {
      const idle: ElementDef[] = [];
      for (let i = 0; i < 15; i++) {
        idle.push(i % 4 === 0 ? pickRareBait(9) : PUBLIC_ELEMENTS[Math.floor(Math.random() * PUBLIC_ELEMENTS.length)]);
      }
      setStrip(idle);
      requestAnimationFrame(() => {
        const vp = viewportRef.current;
        const tr = trackRef.current;
        if (vp && tr) {
          const offset = 7 * STEP + CARD_W / 2 - vp.clientWidth / 2;
          tr.style.transform = `translate3d(${-offset}px, 0, 0)`;
        }
      });
    }
  }, [strip.length]);

  useEffect(() => {
    if (!winner || spinId === 0) return;
    cancelAnimationFrame(rafRef.current);

    const { strip: nextStrip, nearMiss, biasDir } = buildRiggedStrip(winner);
    setStrip(nextStrip);
    setSpinning(true);
    setSettled(false);
    setNearMissLabel(null);

    const duration = 3350;
    const startX = 2 * STEP;

    // Nail-biting sub-card edge offset: barely past the near-miss card or barely short of it
    const edgeOffset =
      biasDir !== 0
        ? biasDir * (CARD_W * 0.37 + Math.random() * (CARD_W * 0.08))
        : (Math.random() - 0.5) * (CARD_W * 0.44);

    const getCenterX = (vpWidth: number, extra = 0) =>
      WIN_INDEX * STEP + CARD_W / 2 - vpWidth / 2 + extra;

    let lastTickSlot = -1;
    let playedNearMiss = false;
    let finished = false;

    const finalize = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(rafRef.current);
      const vp = viewportRef.current;
      const tr = trackRef.current;
      if (vp && tr) {
        tr.style.transition = 'transform 340ms cubic-bezier(0.16, 1, 0.3, 1)';
        tr.style.transform = `translate3d(${-getCenterX(vp.clientWidth, 0)}px, 0, 0)`;
      }
      setActiveIdx(WIN_INDEX);
      setSpinning(false);
      setSettled(true);
      if (winner.rarity === '???' && !fakeoutDecoy) {
        audio.playGlitchAnomaly();
      }
      if (nearMiss) {
        setNearMissLabel(nearMiss);
      }
      completeRef.current();
    };

    finishNowRef.current = finalize;

    const startTime = performance.now();

    const tick = (now: number) => {
      const vp = viewportRef.current;
      const tr = trackRef.current;
      if (!vp || !tr) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      tr.style.transition = 'none';
      const rawT = Math.min(1, (now - startTime) / duration);
      // Dramatic velocity-ramp ease for crisp edit-like snap at the end
      const eased = 1 - Math.pow(1 - rawT, 4.7);

      const targetX = getCenterX(vp.clientWidth, edgeOffset);
      const curX = startX + (targetX - startX) * eased;
      tr.style.transform = `translate3d(${-curX}px, 0, 0)`;

      const centerWorld = curX + vp.clientWidth / 2;
      const slotIdx = Math.max(0, Math.min(nextStrip.length - 1, Math.floor(centerWorld / STEP)));
      if (slotIdx !== lastTickSlot) {
        lastTickSlot = slotIdx;
        setActiveIdx(slotIdx);
        const under = nextStrip[slotIdx];
        if (under) {
          audio.playWheelTick(under.rarityIndex, rawT);
          if (!playedNearMiss && rawT > 0.6 && slotIdx >= WIN_INDEX - 2 && under.rarityIndex >= 8) {
            playedNearMiss = true;
            audio.playNearMiss();
          }
        }
      }

      if (rawT < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        finalize();
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafRef.current);
    };
  }, [spinId, winner]);

  // Keep centered on window resize when settled
  useEffect(() => {
    const onResize = () => {
      if (spinning || !settled) return;
      const vp = viewportRef.current;
      const tr = trackRef.current;
      if (vp && tr) {
        const offset = WIN_INDEX * STEP + CARD_W / 2 - vp.clientWidth / 2;
        tr.style.transition = 'none';
        tr.style.transform = `translate3d(${-offset}px, 0, 0)`;
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [spinning, settled]);

  const isGlitchWin = settled && winner?.rarity === '???' && !fakeoutActive;
  const isDisguisedAnomaly = Boolean(winner?.rarity === '???' && fakeoutDecoy && (spinning || fakeoutActive));

  return (
    <div className="w-full max-w-[980px] mx-auto select-none">
      <div
        ref={viewportRef}
        onClick={() => {
          if (spinning && finishNowRef.current) {
            finishNowRef.current();
          }
        }}
        title={spinning ? 'Click to skip spin' : undefined}
        className={`relative h-[154px] w-full overflow-hidden rounded-2xl glass-panel ${
          spinning ? 'cursor-pointer' : ''
        } ${frenzy ? 'frenzy-glow' : ''}`}
        style={{
          boxShadow: isGlitchWin
            ? 'inset 0 1px 0 rgba(255,255,255,0.35), -4px 0 28px rgba(244,114,182,0.5), 4px 0 28px rgba(56,189,248,0.5)'
            : settled && winner
            ? `inset 0 1px 0 rgba(255,255,255,0.22), 0 0 42px -12px ${winner.primary}66`
            : undefined,
        }}
      >
        {/* Top gilded manuscript measurement tick ruler */}
        <div
          aria-hidden="true"
          className="absolute top-0 inset-x-0 h-2.5 opacity-45 pointer-events-none"
          style={{
            backgroundImage: 'repeating-linear-gradient(90deg, rgba(242,212,146,0.7) 0 1px, transparent 1px 16px)',
          }}
        />

        {/* Center vertical gilded reticle & diamond pointers */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-1/2 -translate-x-1/2 z-20 pointer-events-none flex flex-col items-center justify-between"
        >
          <div
            className="w-3.5 h-3.5 rotate-45 -mt-1.5 bg-[#fff5db]"
            style={{
              boxShadow: frenzy
                ? '0 0 14px #f472b6, 0 0 26px #38bdf8'
                : '0 0 14px #f7e2ad, 0 0 24px #dfc07c',
            }}
          />
          <div
            className="w-[1.5px] flex-1"
            style={{
              background: frenzy
                ? 'linear-gradient(180deg, #ff6b9d 0%, #fde047 35%, #38bdf8 70%, #c084fc 100%)'
                : 'linear-gradient(180deg, rgba(255,245,216,0.95) 0%, rgba(223,192,124,0.5) 50%, rgba(255,245,216,0.95) 100%)',
              boxShadow: frenzy ? '0 0 14px rgba(244,114,182,0.85)' : '0 0 12px rgba(223,192,124,0.8)',
            }}
          />
          <div
            className="w-3.5 h-3.5 rotate-45 -mb-1.5 bg-[#fff5db]"
            style={{
              boxShadow: frenzy
                ? '0 0 14px #fde047, 0 0 26px #c084fc'
                : '0 0 14px #f7e2ad, 0 0 24px #dfc07c',
            }}
          />
        </div>

        {/* Theme-adaptive edge vignette masks */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-24 sm:w-36 z-10 pointer-events-none"
          style={{
            background: 'linear-gradient(90deg, var(--bg-mask) 0%, var(--bg-mask-mid) 46%, transparent 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-y-0 right-0 w-24 sm:w-36 z-10 pointer-events-none"
          style={{
            background: 'linear-gradient(270deg, var(--bg-mask) 0%, var(--bg-mask-mid) 46%, transparent 100%)',
          }}
        />

        {/* Sliding roulette card strip */}
        <div
          ref={trackRef}
          className="absolute top-1/2 -translate-y-1/2 left-0 flex items-center will-change-transform"
          style={{ gap: `${CARD_GAP}px` }}
        >
          {strip.map((el, idx) => {
            const isWinSlot = settled && idx === WIN_INDEX && winner && el.id === winner.id;
            const isUnderNeedle = spinning && idx === activeIdx;
            const isAnomaly = el.rarity === '???';
            const isUltraRare = el.rarityIndex >= 8;

            if (isAnomaly) {
              // Disguise ??? as a normal Starter/Common element whose name is eerily glitched out!
              if (fakeoutDecoy && (spinning || fakeoutActive)) {
                const glitchedTitle = corruptName(fakeoutDecoy.name, spinId + 11);
                return (
                  <button
                    key={`${spinId}-${idx}-${el.id}-decoy`}
                    type="button"
                    disabled={spinning}
                    className="fakeout-glitch relative shrink-0 h-[124px] rounded-xl flex flex-col items-center justify-center px-2 text-center overflow-hidden"
                    style={{
                      width: `${CARD_W}px`,
                      background: isWinSlot
                        ? `linear-gradient(180deg, ${fakeoutDecoy.primary}30 0%, rgba(10,14,28,0.94) 100%)`
                        : 'linear-gradient(180deg, rgba(199,216,255,0.08) 0%, rgba(10,14,28,0.88) 100%)',
                      border: isWinSlot
                        ? `1.5px solid ${fakeoutDecoy.glow}`
                        : '1px solid rgba(199,216,255,0.2)',
                      boxShadow: isWinSlot
                        ? `0 0 24px ${fakeoutDecoy.primary}55, -2px 0 12px rgba(255,42,133,0.25), 2px 0 12px rgba(0,240,255,0.25)`
                        : undefined,
                      transform: isWinSlot ? 'scale(1.055)' : 'scale(1)',
                    }}
                  >
                    <div
                      aria-hidden="true"
                      className="absolute bottom-0 inset-x-0 h-[2.5px]"
                      style={{
                        background: `linear-gradient(90deg, transparent, ${fakeoutDecoy.primary}, transparent)`,
                      }}
                    />
                    <MiniAura element={fakeoutDecoy} size={44} showGlow={Boolean(isWinSlot)} animated={Boolean(!spinning)} />
                    <div className="glitch-text mt-1.5 text-[11.5px] font-semibold truncate w-full leading-tight text-white">
                      {glitchedTitle}
                    </div>
                    <div
                      className="text-[10.5px] font-semibold truncate w-full leading-tight mt-0.5"
                      style={{ color: fakeoutDecoy.primary }}
                    >
                      {fakeoutDecoy.rarity}
                    </div>
                    <div className="text-[9.5px] font-mono-num truncate w-full leading-tight mt-0.5 text-theme-muted">
                      {formatOdds(fakeoutDecoy.odds)}
                    </div>
                  </button>
                );
              }

              return (
                <button
                  key={`${spinId}-${idx}-${el.id}`}
                  type="button"
                  disabled={spinning}
                  onClick={(e) => {
                    if (!spinning) {
                      e.stopPropagation();
                      onInspect(el);
                    }
                  }}
                  className="glitch-card relative shrink-0 h-[124px] rounded-xl flex flex-col items-center justify-center px-2 text-center overflow-hidden"
                  style={{
                    width: `${CARD_W}px`,
                    background:
                      'linear-gradient(135deg, rgba(15,23,42,0.96) 0%, rgba(56,189,248,0.18) 50%, rgba(244,114,182,0.22) 100%)',
                    border: '1.5px solid rgba(255,255,255,0.75)',
                    transform: isWinSlot ? 'scale(1.06)' : 'scale(1)',
                  }}
                >
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 top-3 h-[2px] bg-cyan-300/70 -translate-x-2 pointer-events-none"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-5 h-[2px] bg-pink-400/70 translate-x-2 pointer-events-none"
                  />
                  <MiniAura element={el} size={44} showGlow />
                  <div className="glitch-text mt-1.5 text-[11px] font-semibold truncate w-full leading-tight text-white">
                    {settled ? el.name : '0x??? // RIFT'}
                  </div>
                  <div className="glitch-text text-[10px] font-mono-num truncate w-full leading-tight mt-0.5 text-cyan-200">
                    ??? · ANOMALY
                  </div>
                  <div className="text-[9.5px] font-mono-num truncate w-full leading-tight mt-0.5 text-pink-200/90">
                    {formatOdds(el.odds)}
                  </div>
                </button>
              );
            }

            const isPrismatic = el.rarity === 'Prismatic';
            return (
              <button
                key={`${spinId}-${idx}-${el.id}`}
                type="button"
                disabled={spinning}
                onClick={(e) => {
                  if (!spinning) {
                    e.stopPropagation();
                    onInspect(el);
                  }
                }}
                className={`relative shrink-0 h-[124px] rounded-xl flex flex-col items-center justify-center px-2 text-center transition-transform duration-150 overflow-hidden ${
                  isPrismatic ? 'prismatic-card' : ''
                }`}
                style={{
                  width: `${CARD_W}px`,
                  background: isWinSlot
                    ? `linear-gradient(180deg, ${el.primary}34 0%, rgba(24,18,11,0.95) 100%)`
                    : isUltraRare
                    ? `linear-gradient(180deg, ${el.primary}20 0%, rgba(22,17,11,0.9) 100%)`
                    : 'linear-gradient(180deg, rgba(240,214,160,0.075) 0%, rgba(20,15,9,0.88) 100%)',
                  border: isWinSlot
                    ? `1.5px solid ${el.glow}`
                    : isUnderNeedle
                    ? `1px solid ${el.primary}`
                    : isUltraRare
                    ? `1px solid ${el.primary}66`
                    : '1px solid rgba(223,192,124,0.16)',
                  boxShadow: isWinSlot
                    ? `0 0 28px ${el.primary}66, inset 0 1px 0 rgba(255,248,224,0.55)`
                    : isUltraRare
                    ? `inset 0 0 18px ${el.primary}22`
                    : 'inset 0 1px 0 rgba(255,244,214,0.08)',
                  transform: isWinSlot ? 'scale(1.055)' : isUnderNeedle ? 'scale(1.025)' : 'scale(1)',
                }}
              >
                {/* Bottom rarity color light bar */}
                <div
                  aria-hidden="true"
                  className="absolute bottom-0 inset-x-0 h-[2.5px]"
                  style={{
                    background: isPrismatic
                      ? 'linear-gradient(90deg, #ff99c8, #fcf6bd, #a9def9, #d0f4de, #e4c1f9)'
                      : `linear-gradient(90deg, transparent, ${el.primary}, transparent)`,
                    opacity: isWinSlot || isUltraRare ? 1 : 0.65,
                  }}
                />
                <MiniAura element={el} size={44} showGlow={Boolean(isWinSlot || isUltraRare)} animated={Boolean(!spinning || isWinSlot)} />
                <div
                  className="mt-1.5 text-[11.5px] font-semibold truncate w-full leading-tight"
                  style={{ color: isWinSlot || isUltraRare ? '#fffaf0' : '#eadec6' }}
                >
                  {el.name}
                </div>
                <div
                  className={`text-[10.5px] font-semibold truncate w-full leading-tight mt-0.5 ${
                    isPrismatic ? 'rarity-prism-text' : ''
                  }`}
                  style={isPrismatic ? undefined : { color: el.primary }}
                >
                  {el.rarity}
                </div>
                <div className="text-[9.5px] font-mono-num truncate w-full leading-tight mt-0.5 text-[#b5a383]">
                  {formatOdds(el.odds)}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Subtle status / near-miss whisper line below track */}
      <div className="h-5 mt-2 flex items-center justify-center text-[11px] text-theme-muted">
        {spinning ? (
          <span>Click reel to skip</span>
        ) : isDisguisedAnomaly ? (
          <span className="fakeout-glitch font-mono-num tracking-wider text-theme-bright">
            Wait… something feels wrong. Click anywhere or press any key.
          </span>
        ) : isGlitchWin ? (
          <span className="glitch-text text-cyan-200 font-mono-num tracking-wider">
            SPACETIME FRACTURE DETECTED · UNINDEXED ANOMALY
          </span>
        ) : nearMissLabel ? (
          <span>
            Passed{' '}
            <strong style={{ color: nearMissLabel.primary }} className="font-medium">
              {nearMissLabel.name}
            </strong>{' '}
            <span className="font-mono-num opacity-70">
              ({nearMissLabel.rarity} · {formatOdds(nearMissLabel.odds)})
            </span>
          </span>
        ) : null}
      </div>
    </div>
  );
}
