import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MessageSquare, PanelLeftClose, Send, Sparkles, X } from 'lucide-react';
import { api, type ChatMessage } from '../game/api';

interface ChatSidebarProps {
  signedIn: boolean;
  username: string | null;
  refreshSignal: number;
  onOpenAuth: () => void;
  /** Desktop collapse state */
  desktopOpen: boolean;
  onToggleDesktop: () => void;
  /** Mobile drawer state */
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onUnreadChange?: (count: number) => void;
}

function formatClock(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function ChatWidget({
  signedIn,
  username,
  refreshSignal,
  onOpenAuth,
  desktopOpen,
  onToggleDesktop,
  mobileOpen,
  onCloseMobile,
  onUnreadChange,
}: ChatSidebarProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);

  const lastIdRef = useRef(0);
  const seenIdsRef = useRef<Set<number>>(new Set());
  const desktopListRef = useRef<HTMLDivElement | null>(null);
  const mobileListRef = useRef<HTMLDivElement | null>(null);
  const visibleRef = useRef(true);

  useEffect(() => {
    const isLg = typeof window !== 'undefined' && window.innerWidth >= 1024;
    visibleRef.current = isLg ? desktopOpen : mobileOpen;
    if (visibleRef.current && unread > 0) {
      setUnread(0);
      onUnreadChange?.(0);
    }
  }, [desktopOpen, mobileOpen]);

  const mergeMessages = (incoming: ChatMessage[] | undefined, countUnread: boolean) => {
    if (!Array.isArray(incoming) || !incoming.length) return;
    const fresh: ChatMessage[] = [];
    for (const m of incoming) {
      if (!seenIdsRef.current.has(m.id)) {
        seenIdsRef.current.add(m.id);
        fresh.push(m);
        if (m.id > lastIdRef.current) lastIdRef.current = m.id;
      }
    }
    if (!fresh.length) return;
    setMessages((prev) => [...prev, ...fresh].slice(-120));
    if (countUnread && !visibleRef.current) {
      setUnread((u) => {
        const next = Math.min(99, u + fresh.length);
        onUnreadChange?.(next);
        return next;
      });
    }
  };

  useEffect(() => {
    let active = true;
    const poll = async (initial: boolean) => {
      try {
        const res = await api.chatList(initial ? 0 : lastIdRef.current);
        if (!active) return;
        mergeMessages(res.messages, !initial);
      } catch {
        // Silent retry (also keeps standalone file:// mode clean)
      }
    };

    poll(true);
    const id = window.setInterval(() => poll(false), 3500);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (refreshSignal === 0) return;
    api
      .chatList(lastIdRef.current)
      .then((res) => mergeMessages(res.messages, true))
      .catch(() => {});
  }, [refreshSignal]);

  useEffect(() => {
    requestAnimationFrame(() => {
      if (desktopListRef.current) {
        desktopListRef.current.scrollTop = desktopListRef.current.scrollHeight;
      }
      if (mobileListRef.current) {
        mobileListRef.current.scrollTop = mobileListRef.current.scrollHeight;
      }
    });
  }, [messages.length, desktopOpen, mobileOpen]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending || !signedIn) return;
    setSending(true);
    setErr(null);
    try {
      const res = await api.chatSend(text);
      setDraft('');
      mergeMessages([res.message], false);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const renderFeed = (ref: React.RefObject<HTMLDivElement | null>) => (
    <div
      ref={ref}
      className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5 text-[13.5px] leading-snug"
    >
      {messages.length === 0 ? (
        <div className="h-full flex flex-col items-center justify-center text-center px-4 py-12 text-theme-muted/65">
          <Sparkles className="w-5 h-5 mb-2.5 opacity-50 text-theme-accent" />
          <p className="text-sm italic">Quiet across the firmament…</p>
          <p className="text-[11.5px] mt-1 opacity-70">
            Player messages, Prismatic+ pulls, and ??? anomalies echo here.
          </p>
        </div>
      ) : (
        messages.map((m) => {
          if (m.kind === 'anomaly') {
            return (
              <div
                key={m.id}
                className="rounded-xl px-3 py-2 border border-cyan-200/35 bg-gradient-to-r from-pink-500/15 via-slate-950/80 to-cyan-400/15 shadow-[0_0_20px_-8px_rgba(103,232,249,0.45)]"
              >
                <span className="glitch-text font-mono-num text-[11.5px] tracking-wide text-white block">
                  {m.text}
                </span>
              </div>
            );
          }
          if (m.kind === 'announcement') {
            return (
              <div
                key={m.id}
                className="rounded-xl px-3 py-2 border border-theme-soft bg-white/[0.045]"
              >
                <span
                  className="text-[12.5px] font-medium block"
                  style={{ color: m.color || 'var(--accent-bright)' }}
                >
                  ✦ {m.text}
                </span>
              </div>
            );
          }
          const isSelf = username && m.username.toLowerCase() === username.toLowerCase();
          return (
            <div
              key={m.id}
              className="break-words rounded-lg px-2 py-1 hover:bg-white/[0.03] transition-colors"
            >
              <span className="font-mono-num text-[10px] text-theme-muted/50 mr-1.5">
                {formatClock(m.createdAt)}
              </span>
              <span
                className={`font-semibold text-[13px] mr-1.5 ${
                  m.isDev
                    ? 'rarity-prism-text'
                    : isSelf
                    ? 'text-theme-bright'
                    : 'text-theme-accent'
                }`}
              >
                {m.username}
                {m.isDev ? ' ✦' : ''}:
              </span>
              <span className="text-theme-ink/95">{m.text}</span>
            </div>
          );
        })
      )}
    </div>
  );

  const renderComposer = () => (
    <>
      {err && (
        <div className="px-3.5 py-1.5 text-[11px] text-rose-300 bg-rose-950/45 border-t border-rose-400/20">
          {err}
        </div>
      )}
      {signedIn ? (
        <form onSubmit={handleSend} className="p-3 border-t border-theme-soft flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={220}
            placeholder="Whisper to the Sanctum…"
            className="flex-1 min-w-0 bg-black/35 border border-theme-soft rounded-xl px-3 py-2 text-[13px] text-theme-ink placeholder:text-theme-muted/50 focus:outline-none focus:border-white/40 transition-colors"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="ethereal-btn rounded-xl p-2 disabled:opacity-40 cursor-pointer shrink-0"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      ) : (
        <div className="px-3.5 py-3 border-t border-theme-soft flex items-center justify-between text-xs text-theme-muted bg-black/15">
          <span>Sign in to join chat</span>
          <button
            type="button"
            onClick={onOpenAuth}
            className="text-theme-bright font-medium underline underline-offset-2 hover:text-white cursor-pointer"
          >
            Sign In
          </button>
        </div>
      )}
    </>
  );

  return (
    <>
      {/* Desktop full-height persistent sidebar */}
      <AnimatePresence initial={false}>
        {desktopOpen && (
          <motion.aside
            key="chat-sidebar-desktop"
            aria-label="Sanctum Chat sidebar"
            initial={{ opacity: 0, width: 0, marginRight: 0 }}
            animate={{ opacity: 1, width: 292, marginRight: 20 }}
            exit={{ opacity: 0, width: 0, marginRight: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="hidden lg:flex shrink-0 overflow-hidden"
          >
            <div className="glass-panel rounded-[1.25rem] w-[292px] h-[calc(100vh-148px)] min-h-[540px] sticky top-6 flex flex-col overflow-hidden">
              <header className="px-4 py-3.5 border-b border-theme-soft flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-theme-accent" />
                  <h2 className="font-display text-xs tracking-[0.16em] uppercase text-theme-bright">
                    Sanctum Chat
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onToggleDesktop}
                  className="p-1.5 rounded-lg text-theme-muted hover:text-white hover:bg-white/[0.06] transition cursor-pointer"
                  aria-label="Hide chat sidebar"
                  title="Hide chat sidebar"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </header>
              {renderFeed(desktopListRef)}
              {renderComposer()}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Mobile / tablet slide-over drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            key="chat-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onCloseMobile}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs lg:hidden flex"
          >
            <motion.aside
              aria-label="Sanctum Chat drawer"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-panel h-full w-[min(86vw,340px)] flex flex-col overflow-hidden border-r border-theme rounded-r-2xl"
            >
              <header className="px-4 py-3.5 border-b border-theme-soft flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-theme-accent" />
                  <h2 className="font-display text-xs tracking-[0.16em] uppercase text-theme-bright">
                    Sanctum Chat
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onCloseMobile}
                  className="p-1.5 rounded-lg text-theme-muted hover:text-white hover:bg-white/[0.06] transition cursor-pointer"
                  aria-label="Close chat"
                >
                  <X className="w-4 h-4" />
                </button>
              </header>
              {renderFeed(mobileListRef)}
              {renderComposer()}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
