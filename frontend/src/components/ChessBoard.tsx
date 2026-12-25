import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { FILES, RANKS } from '../domain/boardGeometry';
import type {
  ArrowHint,
  PositionTacticalSummary,
  SquareControlInfo,
  SquareCoord,
  TradeOutcome,
} from '../domain/chessTypes';
import { ANCHORS } from '../shared/anchors';
import {
  getLuxuryPieceSpriteUrl,
  preloadLuxuryPieceSprites,
  readBoardStylePreference,
  subscribeBoardStylePreference,
  type BoardFrameMode,
  type BoardStylePreference,
  type BoardThemeId,
} from '../shared/boardThemes';
import type { CopyDictionary } from '../shared/i18n';
import type { VisualAidsState } from '../shared/types';
import type { PendingBlunderState } from '../state/gameStore';
import { BoardArrowsOverlay } from './BoardArrowsOverlay';

interface ChessBoardProps {
  t: CopyDictionary;
  tacticalSummary: PositionTacticalSummary;
  selectedSquare: SquareCoord | null;
  legalTargets: readonly SquareCoord[];
  lastMove: { from: SquareCoord; to: SquareCoord } | null;
  pendingBlunder: PendingBlunderState | null;
  arrows: readonly ArrowHint[];
  visualAids: VisualAidsState;
  onTapSquare: (square: SquareCoord) => void;
  onClearSelection: () => void;
  suppressEscape?: boolean;
  boardId?: string;
  arrowsId?: string;
  ariaLabel?: string;
  visibleFiles?: readonly string[];
  visibleRanks?: readonly number[];
  gemSquares?: readonly SquareCoord[];
  mineSquares?: readonly SquareCoord[];
  highlightSquares?: readonly SquareCoord[];
  lessonHighlightSquares?: readonly SquareCoord[];
  boardTheme?: BoardThemeId;
  boardFrame?: BoardFrameMode;
  hideAdPill?: boolean;
}

export interface BoardAdPillProps {
  t: CopyDictionary;
  control: SquareControlInfo;
  onClearSelection: () => void;
  className?: string;
}

export function BoardAdPill({
  t,
  control,
  onClearSelection,
  className = '',
}: BoardAdPillProps) {
  return (
    <div
      id={ANCHORS.playArenaAdPill}
      role="status"
      data-trade-outcome={control.tradeOutcome}
      data-square={control.square}
      className={`arena-ad-pill flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold shadow-lg ${OUTCOME_PILL_CLASSES[control.tradeOutcome]} ${className}`}
    >
      <span className="min-w-0 truncate whitespace-nowrap">
        {t.formatAdPill(
          control.square,
          control.attackers,
          control.defenders,
          control.tradeOutcome,
          control.netTradeValue,
        )}
      </span>
      <button
        type="button"
        onClick={onClearSelection}
        aria-label={t.dismissAdPillAria}
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/15 text-[9px] font-bold text-slate-100 hover:bg-white/25"
      >
        ✕
      </button>
    </div>
  );
}

const OUTCOME_PILL_CLASSES: Record<TradeOutcome, string> = {
  free_capture: 'border-emerald-400 text-emerald-100',
  winning_capture: 'border-emerald-400 text-emerald-100',
  even_trade: 'border-amber-400 text-amber-100',
  losing_capture: 'border-rose-400 text-rose-100',
  safe: 'border-sky-400 text-slate-100',
};

function isLightSquare(fileLetter: string, rankNum: number): boolean {
  const globalFileIdx = FILES.indexOf(fileLetter as (typeof FILES)[number]);
  const globalRowIdx = 8 - rankNum;
  return (globalRowIdx + Math.max(0, globalFileIdx)) % 2 === 0;
}

export function ChessBoard({
  t,
  tacticalSummary,
  selectedSquare,
  legalTargets,
  lastMove,
  pendingBlunder,
  arrows,
  visualAids,
  onTapSquare,
  onClearSelection,
  suppressEscape = false,
  boardId = ANCHORS.playArenaBoard,
  arrowsId = ANCHORS.playArenaArrows,
  ariaLabel,
  visibleFiles = FILES,
  visibleRanks = RANKS,
  gemSquares = [],
  mineSquares = [],
  highlightSquares = [],
  lessonHighlightSquares = [],
  boardTheme,
  boardFrame,
  hideAdPill = false,
}: ChessBoardProps) {
  const [storedPref, setStoredPref] = useState<BoardStylePreference>(() =>
    readBoardStylePreference(),
  );

  useEffect(() => {
    preloadLuxuryPieceSprites();
  }, []);

  useEffect(() => subscribeBoardStylePreference(setStoredPref), []);

  useEffect(() => {
    if (!selectedSquare || suppressEscape) {
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) {
        return;
      }
      if (
        document.getElementById(ANCHORS.accountMenuPopover) ||
        document.getElementById(ANCHORS.streakHudPopover) ||
        document.getElementById(ANCHORS.settingsModal)
      ) {
        return;
      }
      onClearSelection();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedSquare, suppressEscape, onClearSelection]);

  const resolvedTheme = boardTheme ?? storedPref.theme;
  const resolvedFrame = boardFrame ?? storedPref.frame;

  const legalTargetSet = useMemo(() => new Set(legalTargets), [legalTargets]);
  const gemSet = useMemo(() => new Set(gemSquares), [gemSquares]);
  const mineSet = useMemo(() => new Set(mineSquares), [mineSquares]);
  const highlightSet = useMemo(() => new Set(highlightSquares), [highlightSquares]);
  const lessonHighlightSet = useMemo(
    () => new Set(lessonHighlightSquares),
    [lessonHighlightSquares],
  );

  const hangingSquareSet = useMemo(() => {
    const set = new Set(tacticalSummary.hangingSquares);
    if (pendingBlunder) {
      for (const sq of pendingBlunder.hangingSquares) {
        set.add(sq);
      }
    }
    return set;
  }, [tacticalSummary.hangingSquares, pendingBlunder]);

  const selectedControl = selectedSquare
    ? tacticalSummary.attackerDefenderMap[selectedSquare] ?? null
    : null;

  const inspectedAttackerSet = useMemo(() => {
    if (!visualAids.ad || !selectedControl || !selectedControl.occupant) {
      return new Set<SquareCoord>();
    }
    return new Set(selectedControl.attackerSquares);
  }, [visualAids.ad, selectedControl]);

  const inspectedDefenderSet = useMemo(() => {
    if (!visualAids.ad || !selectedControl || !selectedControl.occupant) {
      return new Set<SquareCoord>();
    }
    return new Set(selectedControl.defenderSquares);
  }, [visualAids.ad, selectedControl]);

  const squares = useMemo(
    () =>
      visibleRanks.flatMap((rankNum, row) =>
        visibleFiles.map((fileLetter, col) => {
          const coord = `${fileLetter}${rankNum}`;
          const control = tacticalSummary.attackerDefenderMap[coord];
          const occupant = control?.occupant ?? null;
          const pieceCode = occupant
            ? occupant.color === 'w'
              ? occupant.type.toUpperCase()
              : occupant.type
            : null;
          const spriteUrl = occupant
            ? getLuxuryPieceSpriteUrl(occupant.color, occupant.type)
            : null;
          return {
            coord,
            row,
            col,
            fileLabel: fileLetter,
            rankLabel: String(rankNum),
            isLight: isLightSquare(fileLetter, rankNum),
            pieceCode,
            spriteUrl,
            pieceColor: occupant?.color ?? null,
            value: occupant?.value ?? 0,
          };
        }),
      ),
    [tacticalSummary, visibleFiles, visibleRanks],
  );

  const bottomRank = visibleRanks[visibleRanks.length - 1] ?? 1;
  const tileLipCells = useMemo(
    () =>
      visibleFiles.map((fileLetter) => ({
        fileLetter,
        isLight: isLightSquare(fileLetter, bottomRank),
      })),
    [visibleFiles, bottomRank],
  );

  const showAdPill =
    visualAids.ad &&
    selectedControl !== null &&
    (selectedControl.occupant !== null ||
      selectedControl.attackers > 0 ||
      selectedControl.defenders > 0);

  const filesCount = visibleFiles.length;
  const ranksCount = visibleRanks.length;

  const boardStyleVars = {
    '--cb-cols': filesCount,
    '--cb-rows': ranksCount,
  } as CSSProperties;

  return (
    <div className="cboard-stage relative flex h-full w-full min-h-0 min-w-0 flex-1 items-center justify-center">
      <div
        id={boardId}
        role="grid"
        aria-label={ariaLabel ?? t.chessboardAria}
        data-board-cols={filesCount}
        data-board-rows={ranksCount}
        data-board-theme={resolvedTheme}
        data-board-frame={resolvedFrame}
        style={boardStyleVars}
        className={`cboard cboard--${resolvedFrame}`}
      >
        <div className="cb-inner">
          <div className="cb-rail-ranks" aria-hidden="true">
            {visibleRanks.map((rankNum) => (
              <span key={rankNum}>{rankNum}</span>
            ))}
          </div>

          <div
            className="cb-grid-well"
            style={{
              gridTemplateColumns: `repeat(${filesCount}, var(--sq-size))`,
              gridTemplateRows: `repeat(${ranksCount}, var(--sq-size))`,
            }}
          >
            {squares.map((sq) => {
              const isSelected = selectedSquare === sq.coord;
              const isLegalTarget = legalTargetSet.has(sq.coord);
              const isGem = gemSet.has(sq.coord);
              const isMine = mineSet.has(sq.coord);
              const isKeyHighlight = highlightSet.has(sq.coord);
              const isLessonHighlight = lessonHighlightSet.has(sq.coord);
              const isLastMove =
                lastMove !== null &&
                (lastMove.from === sq.coord || lastMove.to === sq.coord);
              const showDangerHalo =
                visualAids.halos && hangingSquareSet.has(sq.coord);
              const adRole = inspectedAttackerSet.has(sq.coord)
                ? 'attacker'
                : inspectedDefenderSet.has(sq.coord)
                  ? 'defender'
                  : undefined;

              let statusClass = '';
              if (isMine) {
                statusClass = 'cb-sq--mine';
              } else if (
                showDangerHalo &&
                pendingBlunder?.hangingSquares.includes(sq.coord)
              ) {
                statusClass = 'cb-sq--blunder';
              } else if (adRole === 'attacker') {
                statusClass = 'cb-sq--ad-attacker';
              } else if (adRole === 'defender') {
                statusClass = 'cb-sq--ad-defender';
              } else if (isGem) {
                statusClass = 'cb-sq--gem';
              } else if (isKeyHighlight) {
                statusClass = 'cb-sq--key';
              } else if (isLessonHighlight) {
                statusClass = 'cb-sq--lesson-highlight';
              }

              const squareClasses = [
                'cb-sq',
                sq.isLight ? 'cb-sq--light' : 'cb-sq--dark',
                isLastMove ? 'cb-sq--last' : '',
                isSelected ? 'cb-sq--selected' : '',
                statusClass,
              ]
                .filter(Boolean)
                .join(' ');

              const squareZIndex = (sq.row + 1) * 10 + (isSelected ? 5 : 0);

              return (
                <button
                  key={sq.coord}
                  type="button"
                  aria-label={sq.coord}
                  aria-pressed={isSelected}
                  data-piece={sq.pieceCode ?? undefined}
                  data-legal-target={isLegalTarget ? 'true' : undefined}
                  data-last-move={isLastMove ? 'true' : undefined}
                  data-hanging={showDangerHalo ? 'true' : undefined}
                  data-hanging-side={
                    showDangerHalo && sq.pieceColor
                      ? sq.pieceColor === 'w'
                        ? 'player'
                        : 'opponent'
                      : undefined
                  }
                  data-ad-role={adRole}
                  data-gem={isGem ? 'true' : undefined}
                  data-mine={isMine ? 'true' : undefined}
                  data-key-square={isKeyHighlight ? 'true' : undefined}
                  data-lesson-highlight={isLessonHighlight ? 'true' : undefined}
                  onClick={() => onTapSquare(sq.coord)}
                  style={{ zIndex: squareZIndex }}
                  className={squareClasses}
                >
                  {showDangerHalo && (
                    <span
                      aria-hidden="true"
                      data-danger-halo="true"
                      className="cb-danger-halo"
                    />
                  )}
                  {isMine && !sq.spriteUrl && (
                    <span aria-hidden="true" className="cb-mine-wrap">
                      <svg viewBox="0 0 32 32" width="100%" height="100%">
                        <circle
                          cx="16"
                          cy="16"
                          r="10"
                          fill="#dc4552"
                          stroke="#5c131a"
                          strokeWidth="2.5"
                        />
                        <path
                          d="M16 2v4M16 26v4M2 16h4M26 16h4M6 6l3 3M23 23l3 3M26 6l-3 3M9 23l-3 3"
                          stroke="#7f1d28"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        />
                      </svg>
                    </span>
                  )}
                  {isGem && !sq.spriteUrl && (
                    <span aria-hidden="true" className="cb-gem-wrap">
                      <svg viewBox="0 0 64 64" width="100%" height="100%">
                        <polygon
                          points="32,4 56,22 46,56 18,56 8,22"
                          fill="#34d399"
                          stroke="#064e3b"
                          strokeWidth="3"
                          strokeLinejoin="round"
                        />
                        <polygon
                          points="32,4 19,22 8,22"
                          fill="#d1fae5"
                          opacity="0.72"
                        />
                        <polygon
                          points="32,4 45,22 56,22"
                          fill="#6ee7b7"
                          opacity="0.85"
                        />
                        <polygon
                          points="19,22 32,56 18,56 8,22"
                          fill="#10b981"
                          opacity="0.78"
                        />
                        <polygon
                          points="45,22 56,22 46,56 32,56"
                          fill="#059669"
                          opacity="0.88"
                        />
                      </svg>
                    </span>
                  )}
                  {sq.spriteUrl && (
                    <span aria-hidden="true" className="piece-wrap--luxury">
                      <img
                        src={sq.spriteUrl}
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className="piece-img"
                      />
                    </span>
                  )}
                  {isLegalTarget && (
                    <span
                      aria-hidden="true"
                      className={sq.spriteUrl || isGem ? 'cb-legal-ring' : 'cb-legal-dot'}
                    />
                  )}
                  {visualAids.values && sq.value > 0 && (
                    <span
                      aria-hidden="true"
                      data-piece-value={sq.value}
                      className="cb-val-badge"
                    >
                      {sq.value}
                    </span>
                  )}
                </button>
              );
            })}

            {visualAids.arrows && (
              <BoardArrowsOverlay
                id={arrowsId}
                arrows={arrows}
                visibleFiles={visibleFiles}
                visibleRanks={visibleRanks}
              />
            )}
          </div>

          <div className="cb-rail-files" aria-hidden="true">
            {visibleFiles.map((fileLetter) => (
              <span key={fileLetter}>{fileLetter}</span>
            ))}
          </div>
        </div>

        <div
          className="cb-tile-lip"
          aria-hidden="true"
          style={{ gridTemplateColumns: `repeat(${filesCount}, var(--sq-size))` }}
        >
          {tileLipCells.map((cell) => (
            <span
              key={cell.fileLetter}
              className={cell.isLight ? 'cb-lip-cell--light' : 'cb-lip-cell--dark'}
            />
          ))}
        </div>
        <div className="cb-frame-lip" aria-hidden="true" />
      </div>

      {!hideAdPill && showAdPill && selectedControl && (
        <BoardAdPill
          t={t}
          control={selectedControl}
          onClearSelection={onClearSelection}
          className="cboard-ad-pill"
        />
      )}
    </div>
  );
}
