import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { Lang } from '../shared/types';
import { APP_VERSION } from '../shared/version';

interface PortraitGuardProps {
  t: CopyDictionary;
  lang: Lang;
  onToggleLang: () => void;
}

export function PortraitGuard({ t, lang, onToggleLang }: PortraitGuardProps) {
  return (
    <section
      id={ANCHORS.portraitGuard}
      aria-label={t.guardAria}
      className="arena-shell arena-signin-glow items-center justify-center px-4 py-6 text-center"
    >
      <div className="arena-panel-card arena-panel-card--centered flex w-full max-w-xs flex-col items-center gap-4 p-5">
        <div
          aria-hidden="true"
          className="portrait-tilt-icon arena-tilt-icon flex h-12 w-16 items-center justify-center rounded-lg text-2xl"
        >
          📱
        </div>
        <h1 className="arena-text m-0 max-w-xs text-lg font-bold">{t.guardTitle}</h1>
        <p className="arena-text-soft m-0 max-w-xs text-sm leading-relaxed">{t.guardDesc}</p>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={t.switchLangAria}
            className="arena-btn min-h-11 rounded-lg px-4 text-xs font-bold"
          >
            {lang.toUpperCase()}
          </button>
          <span className="arena-panel-badge rounded-full px-3 py-1 text-xs font-semibold">
            v{APP_VERSION}
          </span>
        </div>
      </div>
    </section>
  );
}
