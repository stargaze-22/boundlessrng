import { useEffect, useState, FormEvent } from 'react';
import { X, Download, LogOut, ShieldCheck } from 'lucide-react';
import { api, UserState } from '../game/api';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  user: UserState | null;
  onAuthed: (user: UserState) => void;
  onLoggedOut: () => void;
}

export function AuthModal({ open, onClose, user, onAuthed, onLoggedOut }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [unclaimedDevs, setUnclaimedDevs] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    api.authStatus()
      .then((res) => {
        if (Array.isArray(res?.unclaimedDevs)) setUnclaimedDevs(res.unclaimedDevs);
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const authed =
        mode === 'register'
          ? await api.register(username.trim(), password)
          : await api.login(username.trim(), password);
      setPassword('');
      onAuthed(authed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await api.logout();
      onLoggedOut();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#03050b]/80 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Account"
      onClick={onClose}
    >
      <div
        className="glass-panel relative w-full max-w-md rounded-2xl p-6 sm:p-8 text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {user ? (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-wide text-white">
                {user.username}
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                {user.isDev ? 'Developer account · Synced to global leaderboard' : 'Player account · Synced to global leaderboard'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 py-4 border-y border-white/10 text-sm">
              <div>
                <div className="text-slate-400 text-xs">Total Rolls</div>
                <div className="font-mono-num text-lg font-medium text-white mt-0.5">
                  {user.totalRolls.toLocaleString('en-US')}
                </div>
              </div>
              <div>
                <div className="text-amber-100/60 text-xs">Unique Elements</div>
                <div className="font-mono-num text-lg font-medium text-amber-50 mt-0.5">
                  {user.uniqueCount} / 1,250
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs text-slate-400">PythonAnywhere Export</div>
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href="/api/export/app.py"
                  download="app.py"
                  className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg glass-subtle text-xs font-medium text-slate-200 hover:text-white hover:border-white/25 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  app.py
                </a>
                <a
                  href="/api/export/index.html"
                  download="index.html"
                  className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg glass-subtle text-xs font-medium text-slate-200 hover:text-white hover:border-white/25 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  index.html
                </a>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-rose-400/30 bg-rose-500/10 text-rose-200 text-sm font-medium hover:bg-rose-500/20 transition-colors cursor-pointer disabled:opacity-50"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-wide text-white">
                {mode === 'register' ? 'Create Account' : 'Sign In'}
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Save your elements, earn offline Ciphers, and join the global leaderboard.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/8">
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white/14 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white/14 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Sign In
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="auth-username" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Username
                </label>
                <input
                  id="auth-username"
                  type="text"
                  required
                  minLength={2}
                  maxLength={20}
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Letters, numbers, underscores"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/12 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-300/60 transition-colors"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  maxLength={128}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/12 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-300/60 transition-colors"
                />
              </div>

              {error && (
                <div role="alert" className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="ethereal-btn w-full py-2.5 px-4 rounded-xl text-sm font-medium text-white cursor-pointer disabled:opacity-50"
              >
                {busy
                  ? 'Please wait...'
                  : mode === 'register'
                  ? 'Create Account'
                  : 'Sign In'}
              </button>
            </form>

            {mode === 'register' && unclaimedDevs.length > 0 && (
              <div className="flex items-start gap-2.5 text-xs text-slate-400 pt-2 border-t border-white/8">
                <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                <p>
                  First-run developer claim open for{' '}
                  <span className="text-slate-200 font-mono-num">{unclaimedDevs.join(', ')}</span>. Registering sets and hashes its password.
                </p>
              </div>
            )}

            <div className="pt-3 border-t border-white/8 flex items-center justify-between text-xs text-slate-400">
              <span>PythonAnywhere files</span>
              <div className="flex items-center gap-3">
                <a href="/api/export/app.py" download="app.py" className="hover:text-white underline-offset-4 hover:underline">
                  app.py
                </a>
                <span aria-hidden="true">·</span>
                <a href="/api/export/index.html" download="index.html" className="hover:text-white underline-offset-4 hover:underline">
                  templates/index.html
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
