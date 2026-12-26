import { useRef } from 'react';
import type { ScorecardDimensionKey } from '../domain/scorecard5d';
import { useDismissibleOverlay } from '../hooks/useDismissibleOverlay';
import { useHubController } from '../hooks/useHubController';
import type { ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { PhaseId } from '../shared/routes';
import type { GamificationSummaryResponse, Lang, UserSession } from '../shared/types';
import { AppTopBar } from './AppTopBar';
import { EditorialBottomNav, type EditorialBottomNavTab } from './EditorialBottomNav';
import { RadarChart5D } from './RadarChart5D';

export interface HubViewProps {
  t: CopyDictionary;
  lang: Lang;
  user: UserSession;
  api: ApiPort;
  gamificationSummary: GamificationSummaryResponse | null;
  onOpenPhase: (phase: PhaseId) => void;
  onOpenRoadmap: () => void;
  onOpenPlay: () => void;
}

const RADAR_DIMENSIONS: readonly ScorecardDimensionKey[] = [
  'material',
  'tactics',
  'calculation',
  'kingSafety',
  'tempo',
];

const SKELETON_COUNT = 3;

export function HubView({
  t,
  lang,
  user,
  api,
  gamificationSummary,
  onOpenPhase,
  onOpenRoadmap,
  onOpenPlay,
}: HubViewProps) {
  const {
    loading,
    loadError,
    stats,
    epics,
    radarModalOpen,
    openRadarModal,
    closeRadarModal,
    reload,
  } = useHubController({ api, lang, user, gamificationSummary });

  const radarTriggerRef = useRef<HTMLButtonElement | null>(null);
  const modalPanelRef = useRef<HTMLDivElement | null>(null);

  useDismissibleOverlay({
    isOpen: radarModalOpen,
    onClose: closeRadarModal,
    containerRef: modalPanelRef,
    triggerRef: radarTriggerRef,
  });

  const handleSelectNavTab = (tab: EditorialBottomNavTab) => {
    if (tab === 'roadmap') {
      onOpenRoadmap();
    } else if (tab === 'play') {
      onOpenPlay();
    }
  };

  return (
    <main
      id={ANCHORS.hubView}
      aria-label={t.editorial.hubAria}
      className="arena-shell editorial-shell"
    >
      <div className="editorial-column">
        <AppTopBar variant="editorial-hub" />

        <div className="editorial-hub-scroll">
          <section aria-labelledby="hub-view-heading">
            <h1 id="hub-view-heading" className="editorial-display editorial-hub-heading">
              {t.editorial.hubHeading}
            </h1>
            <p className="editorial-hub-subtitle">{t.editorial.hubSubtitle}</p>
          </section>

          <section id={ANCHORS.hubHeroCard} className="editorial-hub-hero">
            <svg
              viewBox="0 0 88 108"
              className="editorial-hub-king-silhouette"
              fill="currentColor"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M40 6h8v12h12v8H48v10c11 4 19 14 19 26 0 11-7 20-16 24l6 10H31l6-10c-9-4-16-13-16-24 0-12 8-22 19-26V26H28v-8h12V6Zm-18 92h44v10H22V98Z" />
            </svg>

            <div className="editorial-hub-hero__top">
              <span className="editorial-hub-hero__label">{t.editorial.hubSkillIndexLabel}</span>
              <span className="editorial-hub-active-pill">{t.editorial.hubStatusActive}</span>
            </div>

            <div className="editorial-hub-hero__score-row">
              <span
                data-testid="hub-skill-index"
                className="editorial-display editorial-tabular editorial-hub-score-num"
              >
                {stats.overallSkillIndex}
              </span>
              <span className="editorial-tabular editorial-hub-score-denom">/ 100</span>
            </div>

            <button
              ref={radarTriggerRef}
              type="button"
              onClick={openRadarModal}
              className="editorial-hub-radar-btn"
            >
              {t.editorial.hubViewRadarCta}
            </button>
          </section>

          <section id={ANCHORS.hubStatsStrip} className="editorial-hub-stats">
            <div className="editorial-hub-stat-cell">
              <span className="editorial-hub-stat-label">{t.editorial.hubStatGames}</span>
              <span
                data-testid="hub-stat-games"
                className="editorial-display editorial-tabular editorial-hub-stat-value"
              >
                {stats.totalGames}
              </span>
            </div>
            <div className="editorial-hub-stat-cell">
              <span className="editorial-hub-stat-label">{t.editorial.hubStatWins}</span>
              <span
                data-testid="hub-stat-wins"
                className="editorial-display editorial-tabular editorial-hub-stat-value"
              >
                {stats.wins}
              </span>
            </div>
            <div className="editorial-hub-stat-cell">
              <span className="editorial-hub-stat-label">{t.editorial.hubStatDraws}</span>
              <span
                data-testid="hub-stat-draws"
                className="editorial-display editorial-tabular editorial-hub-stat-value"
              >
                {stats.draws}
              </span>
            </div>
            <div className="editorial-hub-stat-cell">
              <span className="editorial-hub-stat-label">{t.editorial.hubStatLosses}</span>
              <span
                data-testid="hub-stat-losses"
                className="editorial-display editorial-tabular editorial-hub-stat-value"
              >
                {stats.losses}
              </span>
            </div>
          </section>

          <section id={ANCHORS.hubEpicsCarousel} className="editorial-epics-section">
            <div className="editorial-epics-header">
              <h2 className="editorial-display editorial-epics-title">
                {t.editorial.hubEpicsHeading}
              </h2>
              <span className="editorial-epics-swipe" aria-hidden="true">
                {t.editorial.hubSwipeHint}
              </span>
            </div>

            {loadError ? (
              <div role="alert" className="editorial-hub-error">
                <span>{t.editorial.hubLoadError}</span>
                <button
                  type="button"
                  onClick={reload}
                  className="arena-btn--primary shrink-0 px-3 py-1.5 text-[11px] font-bold uppercase"
                >
                  {t.editorial.hubRetryBtn}
                </button>
              </div>
            ) : loading ? (
              <div
                data-scroll-x="true"
                data-testid="hub-epics-skeleton"
                className="editorial-epics-track"
                aria-busy="true"
              >
                {Array.from({ length: SKELETON_COUNT }).map((_, idx) => (
                  <div
                    key={idx}
                    className="editorial-shield-card editorial-shield-card--skeleton"
                    aria-hidden="true"
                  >
                    <span className="editorial-shield-card__inner" />
                  </div>
                ))}
              </div>
            ) : (
              <div data-scroll-x="true" className="editorial-epics-track">
                {epics.map((epic) => (
                  <button
                    key={epic.phaseId}
                    type="button"
                    data-phase-id={epic.phaseId}
                    onClick={() => onOpenPhase(epic.phaseId)}
                    className="editorial-shield-card"
                  >
                    <span className="editorial-shield-card__inner">
                      <span className="editorial-shield-card__meta">
                        <span>{t.editorial.hubPhasePrefix(epic.order)}</span>
                        <span className="editorial-tabular">{epic.eloLabel}</span>
                      </span>
                      <span className="editorial-display editorial-shield-card__title">
                        {epic.title}
                      </span>
                      <span className="editorial-shield-card__summary">{epic.summary}</span>
                      <span className="editorial-shield-card__progress">
                        <span className="editorial-shield-card__progress-row">
                          <span>{t.editorial.hubProgressLabel}</span>
                          <span className="editorial-tabular">
                            {epic.masteredModules}/{epic.totalModules}
                          </span>
                        </span>
                        <span className="editorial-shield-card__bar">
                          <span
                            className="editorial-shield-card__bar-fill"
                            style={{ width: `${epic.progressPct}%` }}
                          />
                        </span>
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <button
            id={ANCHORS.hubSparringCta}
            type="button"
            onClick={onOpenPlay}
            className="editorial-sparring-card"
          >
            <span>
              <span className="editorial-display editorial-sparring-card__title">
                {t.editorial.hubSparringTitle}
              </span>
              <span className="editorial-sparring-card__subtitle">
                {t.editorial.hubSparringSubtitle}
              </span>
            </span>
            <span className="editorial-display editorial-sparring-vs" aria-hidden="true">
              VS
            </span>
          </button>
        </div>

        <EditorialBottomNav activeTab="hub" t={t} onSelectTab={handleSelectNavTab} />
      </div>

      {radarModalOpen && (
        <div
          id={ANCHORS.hubRadarModal}
          className="editorial-radar-modal__backdrop"
        >
          <div
            ref={modalPanelRef}
            role="dialog"
            aria-modal="true"
            aria-label={t.editorial.hubRadarModalTitle}
            className="editorial-radar-modal__panel"
          >
            <div className="editorial-radar-modal__head">
              <h2 className="editorial-display m-0 text-[20px]">
                {t.editorial.hubRadarModalTitle}
              </h2>
              <button
                type="button"
                onClick={closeRadarModal}
                aria-label={t.editorial.hubRadarCloseAria}
                className="editorial-menu-btn"
              >
                ✕
              </button>
            </div>

            <div className="editorial-radar-modal__chart">
              <RadarChart5D scores={stats.scores5d} t={t} />
            </div>

            {!stats.hasRatedGames && (
              <p className="editorial-radar-empty-note">{t.editorial.hubRadarEmptyNote}</p>
            )}

            <div className="flex flex-col gap-2">
              {RADAR_DIMENSIONS.map((key) => {
                const value = Math.max(0, Math.min(100, Math.round(stats.scores5d[key])));
                return (
                  <div key={key} data-testid={`hub-radar-dim-${key}`} className="editorial-radar-dim-row">
                    <div className="editorial-radar-dim-meta">
                      <span>{t.dimLabels[key]}</span>
                      <span className="editorial-tabular">{value} / 100</span>
                    </div>
                    <div className="editorial-radar-dim-bar">
                      <div
                        className="editorial-radar-dim-fill"
                        style={{ width: `${value}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
