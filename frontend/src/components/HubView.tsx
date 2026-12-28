import { useRef, useState } from 'react';
import {
  type ClashPiecePair,
  selectNextClashPair,
  selectRandomClashPair,
} from '../domain/clashPair';
import type { ScorecardDimensionKey } from '../domain/scorecard5d';
import { useHubController } from '../hooks/useHubController';
import type { ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { PhaseId } from '../shared/routes';
import type { GamificationSummaryResponse, Lang, UserSession } from '../shared/types';
import { AppTopBar } from './AppTopBar';
import { EditorialBottomNav, type EditorialBottomNavTab } from './EditorialBottomNav';
import { EditorialModal } from './EditorialModal';
import { EditorialPageShell } from './EditorialPageShell';
import { EditorialKpiStrip } from './EditorialPrimitives';
import { RadarChart5D } from './RadarChart5D';
import { SkillIndexClashCard } from './SkillIndexClashCard';

export interface HubViewProps {
  t: CopyDictionary;
  lang: Lang;
  user: UserSession;
  api: ApiPort;
  gamificationSummary: GamificationSummaryResponse | null;
  initialClashPair?: ClashPiecePair;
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
  initialClashPair,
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
  const [clashPair, setClashPair] = useState<ClashPiecePair>(
    () => initialClashPair ?? selectRandomClashPair(),
  );
  const [clashNonce, setClashNonce] = useState<number>(0);

  const handleReplayClash = () => {
    setClashPair((prev) => selectNextClashPair(prev));
    setClashNonce((prev) => prev + 1);
  };

  const handleSelectNavTab = (tab: EditorialBottomNavTab) => {
    if (tab === 'roadmap') {
      onOpenRoadmap();
    } else if (tab === 'play') {
      onOpenPlay();
    }
  };

  const radarModal = (
    <EditorialModal
      isOpen={radarModalOpen}
      onClose={closeRadarModal}
      backdropId={ANCHORS.hubRadarModal}
      dialogClassName="editorial-radar-modal__panel"
      ariaLabel={t.editorial.hubRadarModalTitle}
      title={t.editorial.hubRadarModalTitle}
      closeAriaLabel={t.editorial.hubRadarCloseAria}
      triggerRef={radarTriggerRef}
      size="sm"
    >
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
    </EditorialModal>
  );

  return (
    <EditorialPageShell
      id={ANCHORS.hubView}
      ariaLabel={t.editorial.hubAria}
      topBar={<AppTopBar variant="editorial-hub" />}
      bodyClassName="editorial-hub-scroll"
      bottomBar={<EditorialBottomNav activeTab="hub" t={t} onSelectTab={handleSelectNavTab} />}
      overlays={radarModal}
    >
      <section aria-labelledby="hub-view-heading">
        <h1 id="hub-view-heading" className="editorial-display editorial-hub-heading">
          {t.editorial.hubHeading}
        </h1>
        <p className="editorial-hub-subtitle">{t.editorial.hubSubtitle}</p>
      </section>

      <SkillIndexClashCard
        cardId={ANCHORS.hubHeroCard}
        scoreTestId="hub-skill-index"
        score={stats.overallSkillIndex}
        maxScore={100}
        eyebrowLabel={t.editorial.hubSkillIndexLabel}
        statusLabel={t.editorial.hubStatusActive}
        ctaLabel={t.editorial.hubViewRadarCta}
        ariaLabel={t.editorial.hubSkillIndexLabel}
        replayAriaLabel={t.editorial.hubClashReplayAria}
        whitePiece={clashPair.whitePiece}
        blackPiece={clashPair.blackPiece}
        animationKey={`${clashPair.whitePiece}-${clashPair.blackPiece}-${clashNonce}`}
        onViewRadar={openRadarModal}
        onReplayClash={handleReplayClash}
        radarButtonRef={radarTriggerRef}
      />

      <EditorialKpiStrip
        id={ANCHORS.hubStatsStrip}
        className="editorial-hub-stats"
        items={[
          { key: 'games', label: t.editorial.hubStatGames, value: stats.totalGames, testId: 'hub-stat-games' },
          { key: 'wins', label: t.editorial.hubStatWins, value: stats.wins, testId: 'hub-stat-wins' },
          { key: 'draws', label: t.editorial.hubStatDraws, value: stats.draws, testId: 'hub-stat-draws' },
          { key: 'losses', label: t.editorial.hubStatLosses, value: stats.losses, testId: 'hub-stat-losses' },
        ]}
      />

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
    </EditorialPageShell>
  );
}
