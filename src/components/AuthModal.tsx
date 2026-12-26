import { useEffect, useState } from 'react';
import { X, Database } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api';
import { JLPT_LEVELS, TRACK_META } from '../shared/curriculum';
import type {
  CulturalTrack,
  HealthStatus,
  JlptLevel,
  RegisterKey,
  UserProfile,
} from '../shared/types';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'auth' | 'onboarding';
  health: HealthStatus | null;
  currentUser: UserProfile | null;
  onClose: () => void;
  onAuthenticated: (user: UserProfile, openOnboarding?: boolean) => void;
  onProfileUpdated: (user: UserProfile) => void;
  onRetryHealth?: () => Promise<void>;
}

const REGISTER_OPTIONS: Array<{ id: RegisterKey; label: string; desc: string }> = [
  { id: 'polite', label: 'Polite (です/ます)', desc: 'Best default for daily life and travel.' },
  { id: 'casual', label: 'Casual (タメ口)', desc: 'Natural phrasing for close friends.' },
  { id: 'keigo', label: 'Keigo (敬語)', desc: 'Workplace respect and client meetings.' },
];

export function AuthModal({
  open,
  initialMode = 'auth',
  health,
  currentUser,
  onClose,
  onAuthenticated,
  onProfileUpdated,
  onRetryHealth,
}: AuthModalProps) {
  const [step, setStep] = useState<'login' | 'register' | 'onboarding'>('login');
  const [retryingHealth, setRetryingHealth] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [jlptLevel, setJlptLevel] = useState<JlptLevel>(currentUser?.jlptLevel || 'N5');
  const [track, setTrack] = useState<CulturalTrack>(currentUser?.track || 'daily-life');
  const [politenessDefault, setPolitenessDefault] = useState<RegisterKey>(
    currentUser?.politenessDefault || 'polite'
  );
  const [showFurigana, setShowFurigana] = useState(currentUser?.showFurigana ?? true);
  const [showRomaji, setShowRomaji] = useState(currentUser?.showRomaji ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialMode === 'onboarding' && currentUser) {
      setStep('onboarding');
      setJlptLevel(currentUser.jlptLevel);
      setTrack(currentUser.track);
      setPolitenessDefault(currentUser.politenessDefault);
      setShowFurigana(currentUser.showFurigana);
      setShowRomaji(currentUser.showRomaji);
    } else {
      setStep('login');
    }
  }, [open, initialMode, currentUser]);

  if (!open) return null;

  const dbOffline = health ? !health.dbConnected : false;

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (step === 'register') {
        const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ email, password, displayName }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user, true);
        setStep('onboarding');
      } else {
        const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user, !res.user.onboardingComplete);
        if (!res.user.onboardingComplete) {
          setStep('onboarding');
        } else {
          onClose();
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in right now.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOnboardingSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          jlptLevel,
          track,
          politenessDefault,
          showFurigana,
          showRomaji,
          onboardingComplete: true,
        }),
      });
      onProfileUpdated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save preferences.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F242B]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-[#E4DFD3] bg-[#F9F7F2] p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute right-4 top-4 rounded-md p-1.5 text-[#5B6068] hover:bg-[#E4DFD3]/50 hover:text-[#1F242B]"
        >
          <X className="h-4 w-4" />
        </button>

        {step === 'onboarding' ? (
          <form onSubmit={handleOnboardingSave} className="space-y-5">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
                Placement Check
              </p>
              <h2
                id="auth-modal-title"
                className="mt-1 font-display text-[26px] font-medium tracking-[-0.02em] text-[#1F242B]"
              >
                Tune your study path
              </h2>
              <p className="mt-1 text-[14px] text-[#5B6068]">
                You can update these settings any time from your profile menu.
              </p>
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[#1F242B]">
                Current JLPT Target
              </label>
              <div className="mt-2 grid grid-cols-5 gap-2">
                {JLPT_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setJlptLevel(lvl)}
                    className={`rounded-md border py-2 font-mono text-[13px] font-medium transition-colors ${
                      jlptLevel === lvl
                        ? 'border-[#B83B2D] bg-white text-[#B83B2D]'
                        : 'border-[#E4DFD3] bg-white text-[#5B6068] hover:text-[#1F242B]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[#1F242B]">
                Focus Track
              </label>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(Object.keys(TRACK_META) as CulturalTrack[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTrack(t)}
                    className={`rounded-md border p-3 text-left transition-colors ${
                      track === t
                        ? 'border-[#2E4057] bg-white text-[#1F242B]'
                        : 'border-[#E4DFD3] bg-white/70 text-[#5B6068] hover:text-[#1F242B]'
                    }`}
                  >
                    <p className="text-[13px] font-medium text-[#1F242B]">
                      {TRACK_META[t].shortLabel}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-[#5B6068]">
                      {TRACK_META[t].levelRange}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[#1F242B]">
                Default Register
              </label>
              <div className="mt-2 space-y-2">
                {REGISTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPolitenessDefault(opt.id)}
                    className={`flex w-full items-center justify-between rounded-md border px-3.5 py-2.5 text-left transition-colors ${
                      politenessDefault === opt.id
                        ? 'border-[#2E4057] bg-white'
                        : 'border-[#E4DFD3] bg-white/70 hover:bg-white'
                    }`}
                  >
                    <span className="text-[13px] font-medium text-[#1F242B]">{opt.label}</span>
                    <span className="text-[12px] text-[#5B6068]">{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-6 border-t border-[#E4DFD3] pt-4 text-[13px] text-[#1F242B]">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={showFurigana}
                  onChange={(e) => setShowFurigana(e.target.checked)}
                  className="h-4 w-4 accent-[#2E4057]"
                />
                Show furigana above kanji
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={showRomaji}
                  onChange={(e) => setShowRomaji(e.target.checked)}
                  className="h-4 w-4 accent-[#2E4057]"
                />
                Show romaji helper
              </label>
            </div>

            {error ? <p className="text-[13px] text-[#B83B2D]">{error}</p> : null}

            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-[#E4DFD3] bg-white px-4 py-2 text-[13px] font-medium text-[#5B6068] hover:text-[#1F242B]"
              >
                Skip for now
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-[#2E4057] px-5 py-2 text-[13px] font-medium text-white hover:bg-[#223144] disabled:opacity-60"
              >
                {busy ? 'Saving...' : 'Save Preferences'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
                Account & Sync
              </p>
              <h2
                id="auth-modal-title"
                className="mt-1 font-display text-[26px] font-medium tracking-[-0.02em] text-[#1F242B]"
              >
                {step === 'register' ? 'Create your notebook' : 'Sign in to continue'}
              </h2>
              <p className="mt-1 text-[14px] text-[#5B6068]">
                Your lessons, saved phrases, JLPT research, and speaking debriefs sync to MongoDB.
              </p>
            </div>

            {dbOffline ? (
              <div className="rounded-md border border-[#9A6B26]/35 bg-[#FBF4E6] p-3.5 text-[13px] text-[#5C4115]">
                <div className="flex items-start gap-2.5">
                  <Database className="mt-0.5 h-4 w-4 shrink-0 text-[#9A6B26]" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">MongoDB connection required for accounts</p>
                    <p className="mt-1 break-words text-[12.5px] leading-relaxed">
                      {health?.dbMessage ||
                        'Set MONGODB_URI in your server environment to enable sign-in and cloud saving. You can still preview all lessons, 3D models, and JLPT searches without signing in.'}
                    </p>
                    {onRetryHealth ? (
                      <button
                        type="button"
                        disabled={retryingHealth}
                        onClick={async () => {
                          setRetryingHealth(true);
                          try {
                            await onRetryHealth();
                          } finally {
                            setRetryingHealth(false);
                          }
                        }}
                        className="mt-2.5 rounded-md border border-[#9A6B26]/40 bg-white px-3 py-1 text-[12px] font-medium text-[#5C4115] transition-colors hover:bg-[#F9F7F2] disabled:opacity-60"
                      >
                        {retryingHealth ? 'Checking...' : 'Retry connection'}
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}

            <div className="flex border-b border-[#E4DFD3]">
              <button
                type="button"
                onClick={() => {
                  setStep('login');
                  setError('');
                }}
                className={`border-b-2 px-4 py-2 text-[13.5px] font-medium transition-colors ${
                  step === 'login'
                    ? 'border-[#B83B2D] text-[#1F242B]'
                    : 'border-transparent text-[#5B6068] hover:text-[#1F242B]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep('register');
                  setError('');
                }}
                className={`border-b-2 px-4 py-2 text-[13.5px] font-medium transition-colors ${
                  step === 'register'
                    ? 'border-[#B83B2D] text-[#1F242B]'
                    : 'border-transparent text-[#5B6068] hover:text-[#1F242B]'
                }`}
              >
                Create Account
              </button>
            </div>

            {step === 'register' ? (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-[13px] font-medium text-[#1F242B]"
                >
                  Display name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Kenji, Maya, Alex..."
                  className="mt-1.5 w-full rounded-md border border-[#E4DFD3] bg-white px-3 py-2 text-[14px] text-[#1F242B] outline-none focus:border-[#2E4057]"
                />
              </div>
            ) : null}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-[13px] font-medium text-[#1F242B]"
              >
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-md border border-[#E4DFD3] bg-white px-3 py-2 text-[14px] text-[#1F242B] outline-none focus:border-[#2E4057]"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-[13px] font-medium text-[#1F242B]"
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                autoComplete={step === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="mt-1.5 w-full rounded-md border border-[#E4DFD3] bg-white px-3 py-2 text-[14px] text-[#1F242B] outline-none focus:border-[#2E4057]"
              />
            </div>

            {error ? <p className="text-[13px] text-[#B83B2D]">{error}</p> : null}

            <button
              type="submit"
              disabled={busy || dbOffline}
              className="w-full rounded-md bg-[#2E4057] py-2.5 text-[14px] font-medium text-white transition-colors hover:bg-[#223144] disabled:cursor-not-allowed disabled:opacity-55"
            >
              {busy
                ? 'Please wait...'
                : step === 'register'
                ? 'Create Account'
                : 'Sign In'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
