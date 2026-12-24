import type { AuthProviderMode } from '../ports/authPort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { Lang } from '../shared/types';
import { APP_VERSION } from '../shared/version';

interface SignInViewProps {
  t: CopyDictionary;
  lang: Lang;
  authProvider?: AuthProviderMode;
  isLoadingSession?: boolean;
  isSubmitting?: boolean;
  configMissing?: boolean;
  errorMessage?: string | null;
  onToggleLang: () => void;
  onSignIn: () => void;
}

export function SignInView({
  t,
  lang,
  authProvider = 'dev',
  isLoadingSession = false,
  isSubmitting = false,
  configMissing = false,
  errorMessage = null,
  onToggleLang,
  onSignIn,
}: SignInViewProps) {
  const buttonDisabled = isLoadingSession || isSubmitting || configMissing;
  const activeAlert = configMissing ? t.signinConfigMissing : errorMessage;

  return (
    <main
      id={ANCHORS.signinView}
      aria-label={t.signinAria}
      className="arena-shell arena-signin-glow items-center justify-center px-3 py-2 sm:px-6 sm:py-4"
    >
      <div className="grid w-full max-w-3xl grid-cols-1 items-center gap-3 sm:grid-cols-[1.15fr_0.85fr] sm:gap-6">
        <div className="min-w-0 space-y-2">
          <div className="arena-chip--selected inline-flex flex-wrap items-center gap-2 rounded-full px-2.5 py-0.5 text-[11px] font-bold">
            <span>♟️ JodaChess</span>
            <span>v{APP_VERSION}</span>
            <span aria-hidden="true" className="opacity-50">
              ·
            </span>
            <span data-testid="signin-provider-badge">{t.signinModeBadge[authProvider]}</span>
          </div>
          <h1 className="arena-text m-0 text-[clamp(1rem,2.4vw,1.6rem)] font-extrabold leading-tight">
            {t.signinHeading}
          </h1>
          <p className="arena-text-soft m-0 text-[clamp(0.72rem,1.35vw,0.9rem)] leading-snug">
            {t.signinSub}
          </p>
          <ul className="arena-text-soft m-0 list-none space-y-1 p-0 text-[clamp(0.7rem,1.25vw,0.82rem)]">
            {t.signinBullets.map((bullet) => (
              <li key={bullet} className="flex items-start gap-1.5">
                <span aria-hidden="true" className="arena-panel-accent font-extrabold">
                  ✓
                </span>
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        </div>

        <section
          id={ANCHORS.signinViewCard}
          aria-label={t.signinCardTitle}
          className="arena-modal-card flex min-w-0 flex-col gap-3 rounded-2xl p-3.5 sm:p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="arena-text m-0 text-xs font-bold">{t.signinCardTitle}</h2>
            <button
              type="button"
              onClick={onToggleLang}
              aria-label={t.switchLangAria}
              className="arena-btn min-h-8 rounded-lg px-2.5 text-[11px] font-bold"
            >
              {lang === 'en' ? 'EN / UK' : 'UK / EN'}
            </button>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            disabled={buttonDisabled}
            aria-busy={isLoadingSession || isSubmitting}
            className="arena-btn--primary flex min-h-11 w-full items-center justify-center gap-2.5 rounded-xl px-4 py-2 text-xs font-bold shadow-md disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-black text-slate-900"
            >
              G
            </span>
            <span>
              {isLoadingSession
                ? t.signinLoading
                : isSubmitting
                  ? t.signinSubmitting
                  : t.googleLabel}
            </span>
          </button>
          {activeAlert ? (
            <p
              role="alert"
              data-testid="signin-error-alert"
              className="arena-card--danger m-0 rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug"
            >
              {activeAlert}
            </p>
          ) : null}
          <p className="arena-text-muted m-0 text-center text-[11px]">{t.signinQuota}</p>
        </section>
      </div>
    </main>
  );
}
