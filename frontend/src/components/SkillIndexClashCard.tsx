import type { RefObject } from 'react';
import type { ChessPieceType } from '../domain/clashPair';
import { ClashPieceSvg } from './clashPieces';

export interface SkillIndexClashCardProps {
  score: number;
  maxScore?: number;
  statusLabel?: string;
  eyebrowLabel?: string;
  ctaLabel?: string;
  ariaLabel?: string;
  replayAriaLabel?: string;
  cardId?: string;
  scoreTestId?: string;
  whitePiece: ChessPieceType;
  blackPiece: ChessPieceType;
  onViewRadar?: () => void;
  onReplayClash?: () => void;
  radarButtonRef?: RefObject<HTMLButtonElement | null>;
  animationKey?: string | number;
}

export function SkillIndexClashCard({
  score,
  maxScore = 100,
  statusLabel = 'ACTIVE',
  eyebrowLabel = 'OVERALL SKILL INDEX',
  ctaLabel = 'VIEW 5D RADAR →',
  ariaLabel,
  replayAriaLabel = 'Shuffle chess clash pieces',
  cardId,
  scoreTestId,
  whitePiece,
  blackPiece,
  onViewRadar,
  onReplayClash,
  radarButtonRef,
  animationKey,
}: SkillIndexClashCardProps) {
  const stageKey = animationKey ?? `${whitePiece}-${blackPiece}`;

  const stageContent = (
    <div
      key={stageKey}
      className="editorial-clash-stage"
      aria-hidden="true"
      data-testid="hub-clash-stage"
      data-white-piece={whitePiece}
      data-black-piece={blackPiece}
    >
      <svg
        className="editorial-clash-bg"
        viewBox="0 0 240 160"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <polygon points="0,160 124,80 78,160" fill="var(--clash-wedge-mid)" opacity="0.58" />
        <polygon points="124,80 240,0 240,68" fill="var(--clash-wedge-light)" opacity="0.48" />
        <polygon points="124,80 240,104 240,160 156,160" fill="var(--clash-wedge-mid)" opacity="0.52" />
        <polygon points="48,0 124,80 96,0" fill="var(--clash-wedge-light)" opacity="0.28" />
      </svg>

      <svg
        className="editorial-clash-bang"
        viewBox="0 0 200 180"
        aria-hidden="true"
        focusable="false"
      >
        <polygon
          fill="var(--clash-bang-outer)"
          opacity="0.72"
          points="100,14 114,62 168,38 130,82 184,96 130,110 160,158 112,126 100,172 86,126 40,158 70,110 16,96 70,82 32,38 86,62"
        />
        <polygon
          fill="var(--clash-bang-core)"
          points="100,28 112,68 154,48 124,84 170,96 124,108 148,146 110,122 100,160 88,122 50,146 74,108 30,96 74,84 46,48 88,68"
        />
        <line x1="100" y1="6" x2="100" y2="24" stroke="var(--clash-bang-outer)" strokeWidth="3" />
        <line x1="100" y1="158" x2="100" y2="176" stroke="var(--clash-bang-outer)" strokeWidth="3" />
        <line x1="10" y1="96" x2="28" y2="96" stroke="var(--clash-bang-outer)" strokeWidth="3" />
        <line x1="172" y1="96" x2="190" y2="96" stroke="var(--clash-bang-outer)" strokeWidth="3" />
      </svg>

      <ClashPieceSvg
        piece={whitePiece}
        side="white"
        className="editorial-clash-piece editorial-clash-piece--white"
      />
      <ClashPieceSvg
        piece={blackPiece}
        side="black"
        className="editorial-clash-piece editorial-clash-piece--black"
      />
    </div>
  );

  return (
    <section
      id={cardId}
      className="editorial-hub-hero editorial-clash-card"
      aria-label={ariaLabel ?? eyebrowLabel}
    >
      {onReplayClash ? (
        <button
          type="button"
          onClick={onReplayClash}
          aria-label={replayAriaLabel}
          data-testid="hub-clash-replay-btn"
          className="editorial-clash-stage-btn"
        >
          {stageContent}
        </button>
      ) : (
        <div className="editorial-clash-stage-btn editorial-clash-stage-btn--static" aria-hidden="true">
          {stageContent}
        </div>
      )}

      <div className="editorial-clash-card__scrim" aria-hidden="true" />

      <span className="editorial-hub-active-pill editorial-clash-card__badge">{statusLabel}</span>

      <div className="editorial-clash-card__content">
        <span className="editorial-hub-hero__label">{eyebrowLabel}</span>

        <div className="editorial-hub-hero__score-row">
          <span
            data-testid={scoreTestId}
            className="editorial-display editorial-tabular editorial-hub-score-num"
          >
            {score}
          </span>
          <span className="editorial-tabular editorial-hub-score-denom">/ {maxScore}</span>
        </div>

        <button
          ref={radarButtonRef}
          type="button"
          onClick={onViewRadar}
          className="editorial-hub-radar-btn"
        >
          {ctaLabel}
        </button>
      </div>
    </section>
  );
}
