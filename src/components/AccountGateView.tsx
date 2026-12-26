import { useState } from 'react';
import { Database, ArrowRight } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api';
import { BEGINNER_CHAPTERS } from '../shared/beginnerPath';
import type { HealthStatus, UserProfile } from '../shared/types';

interface AccountGateViewProps {
  health: HealthStatus | null;
  onRetryHealth: () => Promise<void>;
  onAuthenticated: (user: UserProfile, isNewAccount: boolean) => void;
}

export function AccountGateView({
  health,
  onRetryHealth,
  onAuthenticated,
}: AccountGateViewProps) {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState('');

  const dbOffline = health ? !health.dbConnected : false;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'register') {
        const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ email, password, displayName }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user, true);
      } else {
        const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user, false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in right now.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#F9F7F2] text-[#1F242B]">
      {/* Minimal Header */}
      <header className="mx-auto flex w-full max-w-[1160px] items-center justify-between px-5 py-6 md:px-8">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-[#B83B2D] font-jp text-[13px] font-medium text-[#B83B2D]"
          >
            漢
          </span>
          <span className="font-display text-[20px] font-medium tracking-[-0.02em]">
            Nihongo Sensei
          </span>
        </div>
        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
          5 words a day
        </span>
      </header>

      {/* Main Calm Split: Step-by-Step Preview + Account Card */}
      <main className="mx-auto grid w-full max-w-[1160px] flex-1 grid-cols-1 items-center gap-10 px-5 pb-12 pt-4 md:px-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#B83B2D]">
            Start from zero · 6 guided chapters
          </p>
          <h1 className="mt-3 font-display text-[38px] font-medium leading-[1.12] tracking-[-0.025em] text-[#1F242B] [text-wrap:balance] md:text-[48px]">
            Learn Japanese one calm step at a time.
          </h1>
          <p className="mt-4 max-w-[48ch] text-[15.5px] leading-[1.65] text-[#5B6068]">
            Build real vocabulary through short 5-word chapters, native audio, interactive 3D objects, and gentle daily review cards — without overwhelming grammar walls.
          </p>

          {/* Quiet 6-Chapter Roadmap Preview */}
          <ol className="mt-8 grid grid-cols-1 gap-x-8 gap-y-3 border-t border-[#E4DFD3] pt-6 sm:grid-cols-2">
            {BEGINNER_CHAPTERS.map((ch) => (
              <li key={ch.id} className="flex items-start gap-3">
                <span className="mt-0.5 font-mono text-[11px] tabular-nums text-[#B83B2D]">
                  0{ch.order}
                </span>
                <div>
                  <p className="text-[13.5px] font-medium text-[#1F242B]">{ch.title}</p>
                  <p className="text-[12px] text-[#5B6068]">{ch.sceneName}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        {/* Account Form Card */}
        <div className="washi-sheet p-6 md:p-7 lg:col-span-5">
          <div className="flex border-b border-[#E4DFD3]">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`border-b-2 px-4 py-2 text-[14px] font-medium transition-colors ${
                mode === 'register'
                  ? 'border-[#B83B2D] text-[#1F242B]'
                  : 'border-transparent text-[#5B6068] hover:text-[#1F242B]'
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`border-b-2 px-4 py-2 text-[14px] font-medium transition-colors ${
                mode === 'login'
                  ? 'border-[#B83B2D] text-[#1F242B]'
                  : 'border-transparent text-[#5B6068] hover:text-[#1F242B]'
              }`}
            >
              Sign In
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <p className="text-[13px] text-[#5B6068]">
              {mode === 'register'
                ? 'Save your daily streak, chapter unlocks, and word mastery in MongoDB.'
                : 'Welcome back. Sign in to pick up where you left off.'}
            </p>

            {dbOffline ? (
              <div className="rounded-md border border-[#9A6B26]/35 bg-[#FBF4E6] p-3.5 text-[12.5px] text-[#5C4115]">
                <div className="flex items-start gap-2.5">
                  <Database className="mt-0.5 h-4 w-4 shrink-0 text-[#9A6B26]" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">MongoDB connection needed</p>
                    <p className="mt-1 break-words leading-relaxed">
                      {health?.dbMessage ||
                        'Set MONGODB_URI in Settings > Secrets and allow 0.0.0.0/0 under Atlas Network Access.'}
                    </p>
                    <button
                      type="button"
                      disabled={retrying}
                      onClick={async () => {
                        setRetrying(true);
                        try {
                          await onRetryHealth();
                        } finally {
                          setRetrying(false);
                        }
                      }}
                      className="mt-2.5 rounded-md border border-[#9A6B26]/40 bg-white px-3 py-1 text-[12px] font-medium text-[#5C4115] hover:bg-[#F9F7F2] disabled:opacity-60"
                    >
                      {retrying ? 'Checking...' : 'Retry connection'}
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {mode === 'register' ? (
              <div>
                <label htmlFor="gate-name" className="block text-[13px] font-medium text-[#1F242B]">
                  Your name
                </label>
                <input
                  id="gate-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g., Maya"
                  className="mt-1.5 w-full rounded-md border border-[#E4DFD3] bg-[#F9F7F2] px-3.5 py-2.5 text-[14px] text-[#1F242B] outline-none focus:border-[#2E4057]"
                />
              </div>
            ) : null}

            <div>
              <label htmlFor="gate-email" className="block text-[13px] font-medium text-[#1F242B]">
                Email
              </label>
              <input
                id="gate-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-md border border-[#E4DFD3] bg-[#F9F7F2] px-3.5 py-2.5 text-[14px] text-[#1F242B] outline-none focus:border-[#2E4057]"
              />
            </div>

            <div>
              <label htmlFor="gate-pass" className="block text-[13px] font-medium text-[#1F242B]">
                Password
              </label>
              <input
                id="gate-pass"
                type="password"
                required
                minLength={8}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="mt-1.5 w-full rounded-md border border-[#E4DFD3] bg-[#F9F7F2] px-3.5 py-2.5 text-[14px] text-[#1F242B] outline-none focus:border-[#2E4057]"
              />
            </div>

            {error ? <p className="text-[13px] text-[#B83B2D]">{error}</p> : null}

            <button
              type="submit"
              disabled={busy || dbOffline}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#2E4057] py-2.5 text-[14px] font-medium text-white transition-colors hover:bg-[#223144] disabled:cursor-not-allowed disabled:opacity-55"
            >
              {busy ? 'Starting...' : mode === 'register' ? 'Start Learning' : 'Sign In'}
              {!busy ? <ArrowRight className="h-4 w-4" /> : null}
            </button>
          </form>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-[1160px] px-5 py-5 text-[12px] text-[#5B6068] md:px-8">
        Nihongo Sensei · Step-by-step Japanese vocabulary with audio &amp; interactive 3D
      </footer>
    </div>
  );
}
