import { useState, FormEvent } from 'react';
import { X, AudioWaveform, ShieldCheck } from 'lucide-react';
import { AuthUser, MoMoNetwork } from '../types';
import { api, ApiError } from '../api/client';
import { useI18n } from '../i18n';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthModal({
  open,
  initialMode = 'login',
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const { lang } = useI18n();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<AuthUser['role']>('artist_producer');
  const [city, setCity] = useState('Douala');
  const [momoNetwork, setMomoNetwork] = useState<MoMoNetwork>('mtn');
  const [momoPhone, setMomoPhone] = useState('670000000');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        const res = await api.login(email, password);
        onAuthenticated(res.user);
        onClose();
      } else {
        const res = await api.register({
          email,
          password,
          name,
          role,
          city,
          momoPhone,
          momoNetwork,
        });
        onAuthenticated(res.user);
        onClose();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickDemoLogin = async (demoEmail: string, demoPassword: string) => {
    setError('');
    setBusy(true);
    try {
      const res = await api.login(demoEmail, demoPassword);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Demo sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-lg bg-white border border-light-outline-variant p-6 flex flex-col gap-5 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-studio-red text-white flex items-center justify-center shrink-0">
              <AudioWaveform className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-headline text-title-lg text-light-on-surface">
                {mode === 'login'
                  ? lang === 'fr'
                    ? 'Connexion Lungobay'
                    : 'Sign in to Lungobay'
                  : lang === 'fr'
                    ? 'Créer un compte'
                    : 'Create Account'}
              </h3>
              <p className="font-label text-label-sm text-light-on-surface-variant">
                {lang === 'fr' ? 'Auditeurs, Artistes & Beatmakers' : 'Listeners, Artists & Beatmakers'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-md hover:bg-light-surface-container-low flex items-center justify-center text-light-on-surface-variant"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 bg-light-surface-container-low border border-light-outline-variant p-1 rounded-md">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`py-2 rounded font-label text-label-sm transition-colors ${
              mode === 'login' ? 'bg-studio-black text-white' : 'text-light-on-surface-variant'
            }`}
          >
            {lang === 'fr' ? 'Connexion' : 'Sign In'}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`py-2 rounded font-label text-label-sm transition-colors ${
              mode === 'register' ? 'bg-studio-black text-white' : 'text-light-on-surface-variant'
            }`}
          >
            {lang === 'fr' ? 'Inscription' : 'Create Account'}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          {mode === 'register' && (
            <>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm text-light-on-surface-variant">
                  {lang === 'fr' ? 'Nom / Nom d’artiste' : 'Display / Artist Name'}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Tzy Panchak"
                  className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-body text-body-md text-light-on-surface focus:border-studio-black outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    {lang === 'fr' ? 'Profil' : 'Account Role'}
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as AuthUser['role'])}
                    className="rounded-md border border-light-outline-variant bg-white px-3 py-2.5 font-body text-body-md text-light-on-surface"
                  >
                    <option value="artist_producer">Artist &amp; Producer</option>
                    <option value="artist">Artist</option>
                    <option value="producer">Producer / Beatmaker</option>
                    <option value="promoter">Show Promoter / Event Host</option>
                    <option value="listener">Listener / Fan</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    {lang === 'fr' ? 'Ville' : 'City'}
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Douala"
                    className="rounded-md border border-light-outline-variant bg-white px-3 py-2.5 font-body text-body-md text-light-on-surface"
                  />
                </div>
              </div>
            </>
          )}

          <div className="flex flex-col gap-1">
            <label className="font-label text-label-sm text-light-on-surface-variant">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="artist@lungobay.cm"
              className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-body text-body-md text-light-on-surface focus:border-studio-black outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="font-label text-label-sm text-light-on-surface-variant">
              {lang === 'fr' ? 'Mot de passe' : 'Password'}
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-body text-body-md text-light-on-surface focus:border-studio-black outline-none"
            />
          </div>

          {mode === 'register' && (
            <div className="grid grid-cols-[120px_1fr] gap-2.5">
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm text-light-on-surface-variant">
                  MoMo
                </label>
                <select
                  value={momoNetwork}
                  onChange={(e) => setMomoNetwork(e.target.value as MoMoNetwork)}
                  className="rounded-md border border-light-outline-variant bg-white px-2.5 py-2.5 font-label text-label-sm text-light-on-surface"
                >
                  <option value="mtn">MTN MoMo</option>
                  <option value="orange">Orange</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm text-light-on-surface-variant">
                  {lang === 'fr' ? 'Numéro MoMo (retraits)' : 'MoMo Payout Number'}
                </label>
                <input
                  type="tel"
                  value={momoPhone}
                  onChange={(e) => setMomoPhone(e.target.value)}
                  placeholder="677 412 890"
                  className="rounded-md border border-light-outline-variant bg-white px-3 py-2.5 font-mono text-mono-md text-light-on-surface tabular-nums focus:border-studio-black outline-none"
                />
              </div>
            </div>
          )}

          {error && <p className="font-body text-xs text-studio-red">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-md bg-studio-red text-white px-5 py-3 font-label text-label-lg hover:bg-studio-red-hover transition-colors disabled:opacity-60"
          >
            {busy
              ? lang === 'fr'
                ? 'Chargement...'
                : 'Please wait...'
              : mode === 'login'
                ? lang === 'fr'
                  ? 'Se connecter'
                  : 'Sign In'
                : lang === 'fr'
                  ? 'Créer mon compte'
                  : 'Create Account'}
          </button>
        </form>

        <div className="border-t border-light-outline-variant pt-4 flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-light-on-surface-variant font-label text-label-sm">
            <ShieldCheck className="w-4 h-4 text-studio-red shrink-0" />
            <span>
              {lang === 'fr'
                ? 'Accès rapide Admin & Studios Créateurs'
                : 'Quick Sign-In (Admin & Artist Studios)'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleQuickDemoLogin('kezzywest@lungobay.cm', 'lungobay2026')}
              className="rounded-md bg-studio-black text-white px-3 py-2 text-left hover:bg-studio-charcoal transition-colors disabled:opacity-60 flex flex-col gap-0.5"
            >
              <span className="font-label text-xs flex items-center justify-between gap-1">
                <span>Kezzy West</span>
                <span className="text-[10px] text-amber-300 font-mono">GOLD</span>
              </span>
              <span className="font-mono text-[10px] text-studio-muted truncate">
                kezzywest@lungobay.cm
              </span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleQuickDemoLogin('chazeblackhero@lungobay.cm', 'lungobay2026')}
              className="rounded-md bg-studio-black text-white px-3 py-2 text-left hover:bg-studio-charcoal transition-colors disabled:opacity-60 flex flex-col gap-0.5"
            >
              <span className="font-label text-xs flex items-center justify-between gap-1">
                <span>Chaze Black Hero</span>
                <span className="text-[10px] text-studio-red font-mono">FEAT</span>
              </span>
              <span className="font-mono text-[10px] text-studio-muted truncate">
                chazeblackhero@lungobay.cm
              </span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleQuickDemoLogin('admin@lungobay.cm', 'admin2026')}
              className="rounded-md bg-studio-red text-white px-3 py-2 font-label text-xs hover:bg-studio-red-hover transition-colors disabled:opacity-60"
            >
              Admin Panel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleQuickDemoLogin('promoter@lungobay.cm', 'lungobay2026')}
              className="rounded-md bg-light-surface-container-low border border-light-outline-variant text-light-on-surface px-3 py-2 text-left hover:border-studio-black transition-colors disabled:opacity-60 flex flex-col gap-0.5"
            >
              <span className="font-label text-xs">Show Promoter</span>
              <span className="font-mono text-[10px] text-light-on-surface-variant truncate">
                promoter@lungobay.cm
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
