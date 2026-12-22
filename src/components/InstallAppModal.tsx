import {
  X,
  Download,
  Smartphone,
  Share,
  PlusSquare,
  CheckCircle2,
  AudioWaveform,
  Zap,
  Wifi,
} from 'lucide-react';
import { useI18n } from '../i18n';

interface InstallAppModalProps {
  open: boolean;
  isIos: boolean;
  isInstalled: boolean;
  canPromptNatively: boolean;
  installing: boolean;
  onClose: () => void;
  onNativeInstall: () => void;
}

export function InstallAppModal({
  open,
  isIos,
  isInstalled,
  canPromptNatively,
  installing,
  onClose,
  onNativeInstall,
}: InstallAppModalProps) {
  const { lang } = useI18n();
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-app-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-t-xl sm:rounded-lg bg-white border border-light-outline-variant p-6 flex flex-col gap-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-studio-black p-1.5 flex items-center justify-center shrink-0">
              <div className="w-full h-full rounded-lg bg-studio-red text-white flex items-center justify-center">
                <AudioWaveform className="w-5 h-5" />
              </div>
            </div>
            <div>
              <h3 id="install-app-title" className="font-headline text-title-lg text-light-on-surface">
                {lang === 'fr' ? 'Installer l’app Lungobay' : 'Install Lungobay App'}
              </h3>
              <p className="font-label text-label-sm text-light-on-surface-variant">
                {lang === 'fr' ? 'Android · iPhone · PC & Mac · Gratuit' : 'Android · iPhone · Desktop · Free'}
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

        {/* Benefits strip */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-2.5 flex flex-col items-center text-center gap-1">
            <Zap className="w-4 h-4 text-studio-red" />
            <span className="font-label text-[11px] text-light-on-surface">
              {lang === 'fr' ? 'Accès 1 clic' : '1-Tap Launch'}
            </span>
          </div>
          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-2.5 flex flex-col items-center text-center gap-1">
            <Smartphone className="w-4 h-4 text-studio-red" />
            <span className="font-label text-[11px] text-light-on-surface">
              {lang === 'fr' ? 'Plein écran' : 'Full Screen'}
            </span>
          </div>
          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-2.5 flex flex-col items-center text-center gap-1">
            <Wifi className="w-4 h-4 text-studio-red" />
            <span className="font-label text-[11px] text-light-on-surface">
              {lang === 'fr' ? 'Ultra rapide' : 'Instant Load'}
            </span>
          </div>
        </div>

        {isInstalled ? (
          <div className="rounded-md bg-studio-black text-white p-4 flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-studio-red shrink-0" />
            <p className="font-body text-body-md">
              {lang === 'fr'
                ? 'Lungobay est déjà installé sur votre appareil.'
                : 'Lungobay is already installed on your device.'}
            </p>
          </div>
        ) : canPromptNatively ? (
          <div className="flex flex-col gap-3">
            <p className="font-body text-body-md text-light-on-surface-variant">
              {lang === 'fr'
                ? 'Installez Lungobay directement depuis votre navigateur sans passer par Play Store ni App Store.'
                : 'Install Lungobay directly from your browser onto your home screen or desktop — no app store required.'}
            </p>
            <button
              type="button"
              disabled={installing}
              onClick={onNativeInstall}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-studio-red text-white px-5 py-3 font-label text-label-lg hover:bg-studio-red-hover transition-colors disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>
                {installing
                  ? lang === 'fr'
                    ? 'Installation...'
                    : 'Installing...'
                  : lang === 'fr'
                    ? 'Installer Lungobay maintenant'
                    : 'Install Lungobay Now'}
              </span>
            </button>
          </div>
        ) : isIos ? (
          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-4 flex flex-col gap-3">
            <p className="font-label text-label-sm text-light-on-surface">
              {lang === 'fr'
                ? 'Installer sur iPhone / iPad (Safari) :'
                : 'Install on iPhone / iPad (Safari):'}
            </p>
            <ol className="flex flex-col gap-2.5 font-body text-body-md text-light-on-surface-variant">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-studio-black text-white font-mono text-xs flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span className="inline-flex flex-wrap items-center gap-1">
                  {lang === 'fr' ? 'Appuyez sur le bouton Partager' : 'Tap the Share button'}
                  <Share className="w-4 h-4 text-studio-red inline" />
                  {lang === 'fr' ? 'en bas de Safari.' : 'at the bottom of Safari.'}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-studio-black text-white font-mono text-xs flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span className="inline-flex flex-wrap items-center gap-1">
                  {lang === 'fr' ? 'Choisissez' : 'Scroll down and tap'}
                  <strong className="text-light-on-surface">
                    {lang === 'fr' ? 'Sur l’écran d’accueil' : 'Add to Home Screen'}
                  </strong>
                  <PlusSquare className="w-4 h-4 text-studio-red inline" />
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-studio-black text-white font-mono text-xs flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span>
                  {lang === 'fr' ? (
                    <>
                      Appuyez sur <strong className="text-light-on-surface">Ajouter</strong> en haut à droite.
                    </>
                  ) : (
                    <>
                      Tap <strong className="text-light-on-surface">Add</strong> in the top-right corner.
                    </>
                  )}
                </span>
              </li>
            </ol>
          </div>
        ) : (
          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-4 flex flex-col gap-2.5">
            <p className="font-label text-label-sm text-light-on-surface">
              {lang === 'fr'
                ? 'Installer depuis votre navigateur :'
                : 'Install directly from your browser:'}
            </p>
            <ol className="flex flex-col gap-2 font-body text-body-md text-light-on-surface-variant">
              <li>
                <strong className="text-light-on-surface">Chrome / Edge (PC &amp; Mac):</strong>{' '}
                {lang === 'fr'
                  ? 'Cliquez sur l’icône d’installation dans la barre d’adresse (en haut à droite) ou Menu → Installer Lungobay.'
                  : 'Click the Install icon in the address bar (top right), or open the browser menu → Install Lungobay.'}
              </li>
              <li>
                <strong className="text-light-on-surface">Android (Chrome / Samsung):</strong>{' '}
                {lang === 'fr'
                  ? 'Ouvrez le menu (⋮) → « Installer l’application ».'
                  : 'Tap the browser menu (⋮) → "Install app" or "Add to Home screen".'}
              </li>
            </ol>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-md border border-light-outline-variant px-4 py-2.5 font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low transition-colors"
        >
          {lang === 'fr' ? 'Fermer' : 'Close'}
        </button>
      </div>
    </div>
  );
}
