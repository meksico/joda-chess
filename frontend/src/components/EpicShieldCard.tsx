import type { HubEpicCardModel } from '../hooks/useHubController';
import {
  type BoardThemeId,
  EPIC_TILE_HEIGHT,
  EPIC_TILE_WIDTH,
  getEpicTileUrl,
} from '../shared/boardThemes';
import type { PhaseId } from '../shared/routes';

export interface EpicShieldCardProps {
  epic: HubEpicCardModel;
  theme: BoardThemeId;
  phaseLabel: string;
  progressLabel: string;
  onSelect: (phaseId: PhaseId) => void;
}

export function EpicShieldCard({
  epic,
  theme,
  phaseLabel,
  progressLabel,
  onSelect,
}: EpicShieldCardProps) {
  return (
    <button
      type="button"
      data-phase-id={epic.phaseId}
      data-epic-theme={theme}
      onClick={() => onSelect(epic.phaseId)}
      className="editorial-shield-card"
    >
      <span className="editorial-shield-card__art-wrap">
        <img
          className="editorial-shield-card__art"
          src={getEpicTileUrl(theme, epic.order)}
          width={EPIC_TILE_WIDTH}
          height={EPIC_TILE_HEIGHT}
          alt=""
          decoding="async"
        />
      </span>
      <span className="editorial-shield-card__ribbon">
        <span className="editorial-shield-card__ribbon-phase">{phaseLabel}</span>
        <span className="editorial-shield-card__ribbon-elo editorial-tabular">
          {epic.eloLabel}
        </span>
      </span>
      <span className="editorial-shield-card__body-frame">
        <span className="editorial-shield-card__inner">
          <span className="editorial-display editorial-shield-card__title">
            {epic.title}
          </span>
          <span className="editorial-shield-card__summary">{epic.summary}</span>
          <span className="editorial-shield-card__progress">
            <span className="editorial-shield-card__progress-row">
              <span>{progressLabel}</span>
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
      </span>
    </button>
  );
}

export function EpicShieldCardSkeleton() {
  return (
    <div
      className="editorial-shield-card editorial-shield-card--skeleton"
      aria-hidden="true"
    >
      <span className="editorial-shield-card__art-wrap editorial-shield-card__art-wrap--skeleton" />
      <span className="editorial-shield-card__ribbon editorial-shield-card__ribbon--skeleton" />
      <span className="editorial-shield-card__body-frame">
        <span className="editorial-shield-card__inner" />
      </span>
    </div>
  );
}
