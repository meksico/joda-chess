import type { AuthProviderMode } from '../ports/authPort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { Lang } from '../shared/types';
import { APP_VERSION } from '../shared/version';
import { EditorialPageShell } from './EditorialPageShell';
import { EditorialTag } from './EditorialPrimitives';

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

  const topBar = (
    <header className="editorial-signin-topbar">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="editorial-brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" focusable="false">
            <path d="M3 18h18v2H3v-2Zm0-11 4.5 4L12 5l4.5 6L21 7l-1.8 9H4.8L3 7Z" />
          </svg>
        </span>
        <span className="editorial-brand-title">{t.editorial.brandTitle}</span>
        <span className="editorial-signin-version editorial-tabular">v{APP_VERSION}</span>
      </div>
      <button
        type="button"
        onClick={onToggleLang}
        aria-label={t.switchLangAria}
        className="editorial-topbar-badge editorial-signin-lang-btn"
      >
        {lang === 'en' ? 'EN / UK' : 'UK / EN'}
      </button>
    </header>
  );

  return (
    <EditorialPageShell
      id={ANCHORS.signinView}
      ariaLabel={t.signinAria}
      topBar={topBar}
      bodyClassName="editorial-signin-scroll"
    >
      <div className="editorial-signin-hero">
        <h1 className="editorial-display editorial-signin-heading">{t.editorial.signinHeadline}</h1>
        <p className="editorial-signin-sub">{t.signinSub}</p>
      </div>

      <ul className="editorial-signin-features">
        {t.signinBullets.map((bullet) => (
          <li key={bullet} className="editorial-signin-feature-row">
            <span aria-hidden="true" className="editorial-signin-check">
              ✓
            </span>
            <span>{bullet}</span>
          </li>
        ))}
      </ul>

      <section
        id={ANCHORS.signinViewCard}
        aria-label={t.signinCardTitle}
        className="editorial-signin-card"
      >
        <svg
          viewBox="0 0 88 108"
          className="editorial-signin-king-silhouette"
          fill="currentColor"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M40 6h8v12h12v8H48v10c11 4 19 14 19 26 0 11-7 20-16 24l6 10H31l6-10c-9-4-16-13-16-24 0-12 8-22 19-26V26H28v-8h12V6Zm-18 92h44v10H22V98Z" />
        </svg>

        <div className="relative z-[1] flex flex-wrap items-center justify-between gap-2">
          <span className="editorial-signin-kicker">{t.editorial.signinKicker}</span>
          <EditorialTag
            tone="muted"
            testId="signin-provider-badge"
            className="editorial-signin-provider"
          >
            {t.signinModeBadge[authProvider]}
          </EditorialTag>
        </div>

        <h2 className="editorial-display editorial-signin-card-title relative z-[1]">
          {t.editorial.signinCardHeading}
        </h2>

        <button
          type="button"
          onClick={onSignIn}
          disabled={buttonDisabled}
          aria-busy={isLoadingSession || isSubmitting}
          className="arena-btn--primary editorial-signin-cta relative z-[1]"
        >
          <span aria-hidden="true" className="editorial-signin-google-badge">
            G
          </span>
          <span className="editorial-display editorial-signin-cta-label">
            {isLoadingSession
              ? t.signinLoading
              : isSubmitting
                ? t.signinSubmitting
                : t.googleLabel}
          </span>
          <span aria-hidden="true" className="editorial-signin-cta-arrow">
            →
          </span>
        </button>

        {activeAlert ? (
          <p
            role="alert"
            data-testid="signin-error-alert"
            className="arena-card--danger editorial-signin-alert relative z-[1]"
          >
            {activeAlert}
          </p>
        ) : null}
      </section>

      <p className="editorial-signin-quota">{t.signinQuota}</p>
    </EditorialPageShell>
  );
}
