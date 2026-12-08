import { X, Star, Check, Layers, Coins } from 'lucide-react';
import { ElementDef, formatCompact, formatExactOdds, getSellValue } from '../game/elements';
import { MiniAura } from './MiniAura';

interface ElementInspectModalProps {
  element: ElementDef | null;
  count: number;
  isEquipped: boolean;
  isFavorite: boolean;
  onClose: () => void;
  onEquip?: (id: number) => void;
  onFavorite?: (id: number) => void;
  onSell?: (id: number, mode: 'one' | 'dupes' | 'all') => void;
  onPreviewOnStage?: (el: ElementDef) => void;
}

export function ElementInspectModal({
  element,
  count,
  isEquipped,
  isFavorite,
  onClose,
  onEquip,
  onFavorite,
  onSell,
  onPreviewOnStage,
}: ElementInspectModalProps) {
  if (!element) return null;
  const owned = count > 0;
  const sellVal = getSellValue(element);
  const isGlitch = element.rarity === '???';
  const isPrism = element.rarity === 'Prismatic';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090603]/82 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label={element.name}
      onClick={onClose}
    >
      <div
        className={`glass-panel relative w-full max-w-md rounded-2xl p-6 sm:p-8 text-amber-50 ${
          isGlitch ? 'glitch-card' : isPrism ? 'prismatic-card' : ''
        }`}
        onClick={(e) => e.stopPropagation()}
        style={{
          boxShadow: isGlitch
            ? 'inset 0 1px 0 rgba(255,255,255,0.3), -6px 0 36px rgba(244,114,182,0.38), 6px 0 36px rgba(56,189,248,0.38)'
            : `inset 0 1px 0 rgba(254,243,199,0.22), 0 24px 80px -20px ${element.primary}40`,
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 p-2 rounded-lg text-amber-200/60 hover:text-amber-50 hover:bg-amber-200/10 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex flex-col items-center text-center">
          <div className="mb-4">
            <MiniAura element={element} size={112} showGlow />
          </div>
          <div className="text-xs tracking-wide text-amber-100/60">
            <span
              style={isPrism ? undefined : { color: element.primary }}
              className={isGlitch ? 'glitch-text' : isPrism ? 'rarity-prism-text font-semibold' : ''}
            >
              {element.rarity}
            </span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono-num">#{element.id.toString().padStart(4, '0')}</span>
            {owned && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-mono-num text-amber-100/85">Owned ×{count.toLocaleString('en-US')}</span>
              </>
            )}
          </div>
          <h2
            className={`mt-1.5 font-display text-3xl font-semibold tracking-wide text-balance ${
              isGlitch ? 'glitch-text' : isPrism ? 'rarity-prism-text' : ''
            }`}
            style={
              isPrism
                ? undefined
                : {
                    color: element.rarityIndex >= 12 ? '#fffdf7' : element.primary,
                    textShadow: `0 0 28px ${element.primary}66`,
                  }
            }
          >
            {element.name}
          </h2>
          <p className="mt-3 font-prose italic text-base text-amber-100/85 leading-relaxed max-w-sm">
            “{element.lore}”
          </p>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4 py-4 border-y border-white/10 text-sm">
          <div>
            <div className="text-xs text-slate-400">Base Probability</div>
            <div className="font-mono-num text-sm font-medium text-white mt-0.5">
              {formatExactOdds(element.odds)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Cipher Output</div>
            <div className="font-mono-num text-sm font-medium text-white mt-0.5">
              +{formatCompact(element.cps)} / sec
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Sell Value</div>
            <div className="font-mono-num text-sm font-medium text-amber-200 mt-0.5">
              {formatCompact(sellVal)} Ciphers
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Aura Pattern</div>
            <div className="text-sm text-slate-200 mt-0.5 capitalize">{element.aura}</div>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-2.5">
          {owned && onEquip && (
            <button
              type="button"
              onClick={() => onEquip(element.id)}
              className="ethereal-btn flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-medium text-white cursor-pointer whitespace-nowrap"
            >
              {isEquipped ? (
                <>
                  <Check className="w-4 h-4" />
                  Equipped
                </>
              ) : (
                <>
                  <Layers className="w-4 h-4" />
                  Equip Aura
                </>
              )}
            </button>
          )}
          {onPreviewOnStage && (
            <button
              type="button"
              onClick={() => {
                onPreviewOnStage(element);
                onClose();
              }}
              className="glass-subtle py-2.5 px-4 rounded-xl text-sm font-medium text-slate-200 hover:text-white hover:border-white/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              View Aura
            </button>
          )}
          {owned && onFavorite && (
            <button
              type="button"
              onClick={() => onFavorite(element.id)}
              aria-label={isFavorite ? 'Remove favorite' : 'Mark favorite'}
              className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
                isFavorite
                  ? 'border-amber-300/50 bg-amber-400/15 text-amber-200'
                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-white'
              }`}
            >
              <Star className={`w-4 h-4 ${isFavorite ? 'fill-amber-200' : ''}`} />
            </button>
          )}
        </div>

        {owned && onSell && (
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              disabled={isFavorite && count <= 1}
              onClick={() => onSell(element.id, 'one')}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-amber-300/25 bg-amber-400/10 text-amber-100 text-xs font-medium hover:bg-amber-400/20 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Coins className="w-3.5 h-3.5" />
              Sell 1 (+{formatCompact(sellVal)})
            </button>
            {count > 1 && (
              <button
                type="button"
                onClick={() => onSell(element.id, 'dupes')}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-amber-300/25 bg-amber-400/10 text-amber-100 text-xs font-medium hover:bg-amber-400/20 transition-colors cursor-pointer whitespace-nowrap"
              >
                Sell {count - 1} Dupes (+{formatCompact(sellVal * (count - 1))})
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
