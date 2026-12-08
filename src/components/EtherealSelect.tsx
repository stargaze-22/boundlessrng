import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
  swatch?: string;
  disabled?: boolean;
}

interface EtherealSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  ariaLabel: string;
  icon?: ReactNode;
  placeholder?: string;
  size?: 'xs' | 'sm' | 'md';
  align?: 'left' | 'right';
  className?: string;
  menuClassName?: string;
  disabled?: boolean;
}

export function EtherealSelect({
  value,
  onChange,
  options,
  ariaLabel,
  icon,
  placeholder = 'Select…',
  size = 'sm',
  align = 'left',
  className = '',
  menuClassName = '',
  disabled = false,
}: EtherealSelectProps) {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number; openUp: boolean }>({
    top: 0,
    left: 0,
    width: 180,
    openUp: false,
  });

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();

  const selectedIndex = useMemo(
    () => options.findIndex((o) => o.value === value),
    [options, value]
  );
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null;

  const updatePosition = () => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const estMenuHeight = Math.min(280, options.length * 36 + 16);
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < estMenuHeight && spaceAbove > spaceBelow;
    const minW = Math.max(rect.width, 168);
    let left = align === 'right' ? rect.right - minW : rect.left;
    left = Math.max(10, Math.min(left, window.innerWidth - minW - 10));
    setCoords({
      top: openUp ? rect.top - 8 : rect.bottom + 8,
      left,
      width: minW,
      openUp,
    });
  };

  useEffect(() => {
    if (!open) return;
    setHighlightIdx(selectedIndex >= 0 ? selectedIndex : 0);
    updatePosition();

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        buttonRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightIdx((idx) => (idx + 1) % Math.max(1, options.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightIdx((idx) => (idx - 1 + Math.max(1, options.length)) % Math.max(1, options.length));
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const picked = options[highlightIdx];
        if (picked && !picked.disabled) {
          onChange(picked.value);
          setOpen(false);
          buttonRef.current?.focus();
        }
      }
    };
    const onReflow = () => updatePosition();

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onReflow);
    window.addEventListener('scroll', onReflow, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onReflow);
      window.removeEventListener('scroll', onReflow, true);
    };
  }, [open, options.length, highlightIdx, selectedIndex]);

  const sizeClasses =
    size === 'xs'
      ? 'h-8 px-2.5 text-xs gap-1.5 rounded-lg'
      : size === 'md'
      ? 'h-10 px-3.5 text-sm gap-2 rounded-xl'
      : 'h-9 px-3 text-xs gap-2 rounded-xl';

  const menu = (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={menuRef}
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          initial={{
            opacity: 0,
            y: coords.openUp ? 8 : -8,
            scale: 0.96,
          }}
          animate={{
            opacity: 1,
            y: 0,
            scale: 1,
          }}
          exit={{
            opacity: 0,
            y: coords.openUp ? 6 : -6,
            scale: 0.97,
          }}
          transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
          style={{
            position: 'fixed',
            left: coords.left,
            minWidth: coords.width,
            maxWidth: 'min(92vw, 340px)',
            ...(coords.openUp
              ? { bottom: window.innerHeight - coords.top, transformOrigin: 'bottom center' }
              : { top: coords.top, transformOrigin: 'top center' }),
          }}
          className={`z-[120] ethereal-dropdown-menu rounded-xl p-1.5 max-h-[280px] overflow-y-auto ${menuClassName}`}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === highlightIdx;
            return (
              <motion.button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={opt.disabled}
                onMouseEnter={() => setHighlightIdx(idx)}
                onClick={() => {
                  if (opt.disabled) return;
                  onChange(opt.value);
                  setOpen(false);
                }}
                whileTap={{ scale: 0.985 }}
                className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2.5 text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-white/[0.14] text-theme-bright font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                    : isHighlighted
                    ? 'bg-white/[0.08] text-theme-ink'
                    : 'text-theme-muted hover:text-theme-ink'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {opt.swatch && (
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/30"
                      style={{
                        backgroundColor: opt.swatch,
                        boxShadow: `0 0 8px ${opt.swatch}`,
                      }}
                    />
                  )}
                  <span className="truncate">{opt.label}</span>
                  {opt.sublabel && (
                    <span className="text-[10.5px] font-mono-num opacity-60 shrink-0">
                      {opt.sublabel}
                    </span>
                  )}
                </span>
                {isSelected && <Check className="w-3.5 h-3.5 text-theme-accent shrink-0" />}
              </motion.button>
            );
          })}
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => !disabled && setOpen((o) => !o)}
        className={`ethereal-select-trigger inline-flex items-center justify-between text-theme-ink transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${sizeClasses} ${
          open ? 'border-white/50 shadow-[0_0_20px_-6px_var(--btn-glow)]' : ''
        } ${className}`}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {icon && <span className="shrink-0 text-theme-accent flex items-center">{icon}</span>}
          {selected?.swatch && (
            <span
              className="w-2 h-2 rounded-full shrink-0 ring-1 ring-white/30"
              style={{
                backgroundColor: selected.swatch,
                boxShadow: `0 0 6px ${selected.swatch}`,
              }}
            />
          )}
          <span className="truncate">{selected ? selected.label : placeholder}</span>
        </span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 28 }}
          className="shrink-0 text-theme-muted flex items-center"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </motion.span>
      </button>
      {typeof document !== 'undefined' ? createPortal(menu, document.body) : null}
    </>
  );
}
