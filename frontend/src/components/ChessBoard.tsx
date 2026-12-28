import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  clientPointToSquare,
  computeMoveGuidePaths,
  computeSquareDelta,
  detectCastlingRookMove,
  FILES,
  RANKS,
  squareToBoardCenter,
  squareToGridCell,
  type MoveGuidePath,
} from '../domain/boardGeometry';
import type {
  ArrowHint,
  PieceColor,
  PieceType,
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
import { BoardMoveGuidesOverlay } from './BoardMoveGuidesOverlay';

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

const DRAG_THRESHOLD_PX = 6;
const SNAPBACK_MS = 185;
const GUIDE_FADE_MS = 250;
const OPPONENT_GLIDE_MS = 310;
const USER_MOVE_SUPPRESS_MS = 1200;

interface RecentUserMove {
  from: SquareCoord;
  to: SquareCoord;
  at: number;
}

interface GlidingPieceItem {
  from: SquareCoord;
  to: SquareCoord;
  toCol: number;
  toRow: number;
  dxCols: number;
  dyRows: number;
  spriteUrl: string;
}

interface OpponentGlideState {
  seq: number;
  items: readonly GlidingPieceItem[];
}

function buildOccupantMap(summary: PositionTacticalSummary): Record<SquareCoord, string> {
  const map: Record<SquareCoord, string> = {};
  for (const [sq, control] of Object.entries(summary.attackerDefenderMap)) {
    const occ = control?.occupant;
    if (occ) {
      map[sq] = `${occ.color}${occ.type}`;
    }
  }
  return map;
}

interface PointerDragSession {
  pointerId: number;
  pointerType: string;
  originSquare: SquareCoord;
  pieceType: PieceType;
  spriteUrl: string;
  startClientX: number;
  startClientY: number;
  wasAlreadySelected: boolean;
  didDrag: boolean;
}

interface ActiveDragState {
  originSquare: SquareCoord;
  pieceType: PieceType;
  spriteUrl: string;
  pointerType: string;
  relX: number;
  relY: number;
  hoverSquare: SquareCoord | null;
}

interface SnapbackState {
  originSquare: SquareCoord;
  spriteUrl: string;
  toX: number;
  toY: number;
  dx: number;
  dy: number;
  fromScale: number;
  seq: number;
}

interface MoveGuideState {
  origin: SquareCoord;
  originPieceSignature: string;
  originBoardId: string;
  paths: readonly MoveGuidePath[];
  phase: 'visible' | 'fading';
  seq: number;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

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
  const [dragState, setDragState] = useState<ActiveDragState | null>(null);
  const [snapbackState, setSnapbackState] = useState<SnapbackState | null>(null);
  const [moveGuideState, setMoveGuideState] = useState<MoveGuideState | null>(null);
  const [opponentGlideState, setOpponentGlideState] = useState<OpponentGlideState | null>(
    null,
  );

  const gridWellRef = useRef<HTMLDivElement | null>(null);
  const selectedSquareRef = useRef<SquareCoord | null>(selectedSquare);
  const legalTargetsRef = useRef<readonly SquareCoord[]>(legalTargets);
  const tacticalSummaryRef = useRef<PositionTacticalSummary>(tacticalSummary);
  const visibleFilesRef = useRef<readonly string[]>(visibleFiles);
  const visibleRanksRef = useRef<readonly number[]>(visibleRanks);
  const pointerSessionRef = useRef<PointerDragSession | null>(null);
  const suppressNextClickRef = useRef(false);
  const suppressClickTimerRef = useRef<number | null>(null);
  const snapbackTimerRef = useRef<number | null>(null);
  const guideFadeTimerRef = useRef<number | null>(null);
  const guideSeqRef = useRef(0);
  const lastUserMoveRef = useRef<RecentUserMove | null>(null);
  const prevBoardIdRef = useRef<string | undefined>(undefined);
  const prevLastMoveKeyRef = useRef<string | null | undefined>(undefined);
  const prevOccupantMapRef = useRef<Record<SquareCoord, string> | null>(null);
  const prevOrientationKeyRef = useRef<string | undefined>(undefined);
  const opponentGlideTimerRef = useRef<number | null>(null);
  const opponentGlideSeqRef = useRef(0);

  const lastMoveFrom = lastMove?.from ?? null;
  const lastMoveTo = lastMove?.to ?? null;
  const lastMoveKey =
    lastMoveFrom !== null && lastMoveTo !== null ? `${lastMoveFrom}->${lastMoveTo}` : null;
  const visibleFilesKey = visibleFiles.join(',');
  const visibleRanksKey = visibleRanks.join(',');

  useLayoutEffect(() => {
    selectedSquareRef.current = selectedSquare;
    legalTargetsRef.current = legalTargets;
    tacticalSummaryRef.current = tacticalSummary;
    visibleFilesRef.current = visibleFiles;
    visibleRanksRef.current = visibleRanks;
  }, [selectedSquare, legalTargets, tacticalSummary, visibleFiles, visibleRanks]);

  useEffect(() => {
    preloadLuxuryPieceSprites();
  }, []);

  useEffect(() => subscribeBoardStylePreference(setStoredPref), []);

  useEffect(() => {
    return () => {
      if (suppressClickTimerRef.current !== null) {
        window.clearTimeout(suppressClickTimerRef.current);
      }
      if (snapbackTimerRef.current !== null) {
        window.clearTimeout(snapbackTimerRef.current);
      }
      if (guideFadeTimerRef.current !== null) {
        window.clearTimeout(guideFadeTimerRef.current);
      }
      if (opponentGlideTimerRef.current !== null) {
        window.clearTimeout(opponentGlideTimerRef.current);
      }
    };
  }, []);

  const recordUserMove = useCallback((from: SquareCoord, to: SquareCoord) => {
    lastUserMoveRef.current = { from, to, at: Date.now() };
  }, []);

  const cancelOpponentGlide = useCallback(() => {
    if (opponentGlideTimerRef.current !== null) {
      window.clearTimeout(opponentGlideTimerRef.current);
      opponentGlideTimerRef.current = null;
    }
    setOpponentGlideState(null);
  }, []);

  useLayoutEffect(() => {
    const nextOrientationKey = `${visibleFilesKey}|${visibleRanksKey}`;
    if (prevOrientationKeyRef.current === undefined) {
      prevOrientationKeyRef.current = nextOrientationKey;
      return;
    }
    if (prevOrientationKeyRef.current !== nextOrientationKey) {
      prevOrientationKeyRef.current = nextOrientationKey;
      cancelOpponentGlide();
    }
  }, [visibleFilesKey, visibleRanksKey, cancelOpponentGlide]);

  useLayoutEffect(() => {
    const prevBoardId = prevBoardIdRef.current;
    const prevLastMoveKey = prevLastMoveKeyRef.current;
    const prevOccupantMap = prevOccupantMapRef.current;
    const currentOccupantMap = buildOccupantMap(tacticalSummary);

    prevBoardIdRef.current = boardId;
    prevLastMoveKeyRef.current = lastMoveKey;
    prevOccupantMapRef.current = currentOccupantMap;

    if (prevLastMoveKey === undefined || prevOccupantMap === null) {
      return;
    }
    if (prevBoardId !== boardId) {
      cancelOpponentGlide();
      return;
    }
    if (lastMoveFrom === null || lastMoveTo === null || lastMoveKey === null) {
      cancelOpponentGlide();
      return;
    }
    if (lastMoveKey === prevLastMoveKey) {
      return;
    }

    cancelOpponentGlide();

    if (prefersReducedMotion() || lastMoveFrom === lastMoveTo) {
      return;
    }

    const recentUserMove = lastUserMoveRef.current;
    if (
      recentUserMove &&
      recentUserMove.from === lastMoveFrom &&
      recentUserMove.to === lastMoveTo &&
      Date.now() - recentUserMove.at <= USER_MOVE_SUPPRESS_MS
    ) {
      return;
    }

    const fromNow = currentOccupantMap[lastMoveFrom];
    const toNow = currentOccupantMap[lastMoveTo];
    const fromPrev = prevOccupantMap[lastMoveFrom];
    if (fromNow !== undefined || toNow === undefined || fromPrev === undefined) {
      return;
    }
    if (fromPrev[0] !== toNow[0] || (fromPrev[1] !== toNow[1] && fromPrev[1] !== 'p')) {
      return;
    }

    const allSquares = new Set<string>([
      ...Object.keys(prevOccupantMap),
      ...Object.keys(currentOccupantMap),
    ]);
    let changedCount = 0;
    for (const sq of allSquares) {
      if (prevOccupantMap[sq] !== currentOccupantMap[sq]) {
        changedCount += 1;
      }
    }
    // Guard against cross-puzzle/new-game FEN swaps while allowing castling and 2-ply puzzle replies.
    if (changedCount > 6) {
      return;
    }

    const files = visibleFilesRef.current;
    const ranks = visibleRanksRef.current;
    const delta = computeSquareDelta(lastMoveFrom, lastMoveTo, files, ranks);
    const toCell = squareToGridCell(lastMoveTo, files, ranks);
    if (!delta || !toCell) {
      return;
    }

    const toColor = toNow[0] as PieceColor;
    const toType = toNow[1] as PieceType;
    const items: GlidingPieceItem[] = [
      {
        from: lastMoveFrom,
        to: lastMoveTo,
        toCol: toCell.col,
        toRow: toCell.row,
        dxCols: delta.dxCols,
        dyRows: delta.dyRows,
        spriteUrl: getLuxuryPieceSpriteUrl(toColor, toType),
      },
    ];

    const rookMove = detectCastlingRookMove(lastMoveFrom, lastMoveTo, toType);
    if (rookMove) {
      const expectedRook = `${toColor}r`;
      if (
        currentOccupantMap[rookMove.from] === undefined &&
        currentOccupantMap[rookMove.to] === expectedRook &&
        prevOccupantMap[rookMove.from] === expectedRook
      ) {
        const rookDelta = computeSquareDelta(rookMove.from, rookMove.to, files, ranks);
        const rookToCell = squareToGridCell(rookMove.to, files, ranks);
        if (rookDelta && rookToCell) {
          items.push({
            from: rookMove.from,
            to: rookMove.to,
            toCol: rookToCell.col,
            toRow: rookToCell.row,
            dxCols: rookDelta.dxCols,
            dyRows: rookDelta.dyRows,
            spriteUrl: getLuxuryPieceSpriteUrl(toColor, 'r'),
          });
        }
      }
    }

    opponentGlideSeqRef.current += 1;
    setOpponentGlideState({
      seq: opponentGlideSeqRef.current,
      items,
    });
    opponentGlideTimerRef.current = window.setTimeout(() => {
      opponentGlideTimerRef.current = null;
      setOpponentGlideState(null);
    }, OPPONENT_GLIDE_MS);
  }, [boardId, lastMoveFrom, lastMoveTo, lastMoveKey, tacticalSummary, cancelOpponentGlide]);

  const cancelSnapback = useCallback(() => {
    if (snapbackTimerRef.current !== null) {
      window.clearTimeout(snapbackTimerRef.current);
      snapbackTimerRef.current = null;
    }
    setSnapbackState(null);
  }, []);

  const dismissMoveGuides = useCallback(() => {
    if (prefersReducedMotion()) {
      if (guideFadeTimerRef.current !== null) {
        window.clearTimeout(guideFadeTimerRef.current);
        guideFadeTimerRef.current = null;
      }
      setMoveGuideState(null);
      return;
    }
    setMoveGuideState((prev) => {
      if (!prev || prev.phase === 'fading') {
        return prev;
      }
      if (guideFadeTimerRef.current !== null) {
        window.clearTimeout(guideFadeTimerRef.current);
      }
      guideFadeTimerRef.current = window.setTimeout(() => {
        guideFadeTimerRef.current = null;
        setMoveGuideState(null);
      }, GUIDE_FADE_MS);
      return { ...prev, phase: 'fading' };
    });
  }, []);

  const showMoveGuides = useCallback(
    (
      originSquare: SquareCoord,
      pieceType: PieceType,
      pieceSignature: string,
      targets: readonly SquareCoord[],
    ) => {
      const paths = computeMoveGuidePaths(
        originSquare,
        pieceType,
        targets,
        visibleFilesRef.current,
        visibleRanksRef.current,
      );
      if (guideFadeTimerRef.current !== null) {
        window.clearTimeout(guideFadeTimerRef.current);
        guideFadeTimerRef.current = null;
      }
      if (paths.length === 0) {
        setMoveGuideState(null);
        return;
      }
      guideSeqRef.current += 1;
      setMoveGuideState({
        origin: originSquare,
        originPieceSignature: pieceSignature,
        originBoardId: boardId,
        paths,
        phase: 'visible',
        seq: guideSeqRef.current,
      });
    },
    [boardId],
  );

  useEffect(() => {
    if (!moveGuideState || moveGuideState.phase !== 'visible') {
      return;
    }
    const occupant =
      tacticalSummary.attackerDefenderMap[moveGuideState.origin]?.occupant ?? null;
    const currentSignature = occupant ? `${occupant.color}${occupant.type}` : '';
    if (
      selectedSquare !== moveGuideState.origin ||
      currentSignature !== moveGuideState.originPieceSignature ||
      boardId !== moveGuideState.originBoardId
    ) {
      dismissMoveGuides();
    }
  }, [moveGuideState, selectedSquare, tacticalSummary, boardId, dismissMoveGuides]);

  const handleGridPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      suppressNextClickRef.current = false;
      if (suppressClickTimerRef.current !== null) {
        window.clearTimeout(suppressClickTimerRef.current);
        suppressClickTimerRef.current = null;
      }
      if (event.pointerType === 'mouse' && event.button !== 0) {
        return;
      }
      if (pointerSessionRef.current !== null) {
        return;
      }
      const targetEl = event.target as HTMLElement | null;
      const pressedFromDom =
        targetEl?.closest<HTMLElement>('[data-square]')?.dataset.square ?? null;
      const gridEl = gridWellRef.current;
      const pressedSq =
        pressedFromDom ??
        (gridEl
          ? clientPointToSquare(
              event.clientX,
              event.clientY,
              gridEl.getBoundingClientRect(),
              visibleFilesRef.current,
              visibleRanksRef.current,
            )
          : null);
      if (!pressedSq) {
        return;
      }

      cancelOpponentGlide();
      dismissMoveGuides();
      cancelSnapback();

      const isLegalCapture = legalTargetsRef.current.includes(pressedSq);
      const occupant =
        tacticalSummaryRef.current.attackerDefenderMap[pressedSq]?.occupant ?? null;
      if (!occupant || isLegalCapture) {
        return;
      }

      const wasAlreadySelected = selectedSquareRef.current === pressedSq;
      if (!wasAlreadySelected) {
        onTapSquare(pressedSq);
      }

      try {
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } catch {
        // Ignore capture errors in synthetic/jsdom pointer events.
      }

      pointerSessionRef.current = {
        pointerId: event.pointerId,
        pointerType: event.pointerType || 'mouse',
        originSquare: pressedSq,
        pieceType: occupant.type,
        spriteUrl: getLuxuryPieceSpriteUrl(occupant.color, occupant.type),
        startClientX: event.clientX,
        startClientY: event.clientY,
        wasAlreadySelected,
        didDrag: false,
      };
    },
    [cancelOpponentGlide, cancelSnapback, dismissMoveGuides, onTapSquare],
  );

  const handleGridPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const session = pointerSessionRef.current;
    if (!session || event.pointerId !== session.pointerId) {
      return;
    }
    const gridEl = gridWellRef.current;
    if (!gridEl) {
      return;
    }
    if (!session.didDrag) {
      const moved = Math.hypot(
        event.clientX - session.startClientX,
        event.clientY - session.startClientY,
      );
      if (moved < DRAG_THRESHOLD_PX) {
        return;
      }
      if (
        selectedSquareRef.current !== session.originSquare ||
        legalTargetsRef.current.length === 0
      ) {
        return;
      }
      session.didDrag = true;
    }

    const rect = gridEl.getBoundingClientRect();
    const relX = event.clientX - rect.left;
    const relY = event.clientY - rect.top;
    const hoverSquare = clientPointToSquare(
      event.clientX,
      event.clientY,
      rect,
      visibleFilesRef.current,
      visibleRanksRef.current,
    );

    setDragState({
      originSquare: session.originSquare,
      pieceType: session.pieceType,
      spriteUrl: session.spriteUrl,
      pointerType: session.pointerType,
      relX,
      relY,
      hoverSquare,
    });
  }, []);

  const handleGridPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const session = pointerSessionRef.current;
      if (!session || event.pointerId !== session.pointerId) {
        return;
      }
      pointerSessionRef.current = null;

      try {
        if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
          event.currentTarget.releasePointerCapture?.(event.pointerId);
        }
      } catch {
        // Ignore release errors in synthetic/jsdom pointer events.
      }

      suppressNextClickRef.current = true;
      if (suppressClickTimerRef.current !== null) {
        window.clearTimeout(suppressClickTimerRef.current);
      }
      suppressClickTimerRef.current = window.setTimeout(() => {
        suppressNextClickRef.current = false;
        suppressClickTimerRef.current = null;
      }, 0);

      if (!session.didDrag) {
        if (session.wasAlreadySelected) {
          onTapSquare(session.originSquare);
        }
        return;
      }

      setDragState(null);

      const gridEl = gridWellRef.current;
      const rect = gridEl?.getBoundingClientRect() ?? null;
      const dropSq = rect
        ? clientPointToSquare(
            event.clientX,
            event.clientY,
            rect,
            visibleFilesRef.current,
            visibleRanksRef.current,
          )
        : null;

      if (dropSq !== null && legalTargetsRef.current.includes(dropSq)) {
        recordUserMove(session.originSquare, dropSq);
        onTapSquare(dropSq);
        return;
      }

      if (dropSq === session.originSquare) {
        return;
      }

      if (rect && rect.width > 0 && rect.height > 0 && !prefersReducedMotion()) {
        const originCenterPct = squareToBoardCenter(
          session.originSquare,
          visibleFilesRef.current,
          visibleRanksRef.current,
        );
        if (originCenterPct) {
          const toX = (originCenterPct.x / 100) * rect.width;
          const toY = (originCenterPct.y / 100) * rect.height;
          const sqSize = rect.width / visibleFilesRef.current.length;
          const isTouch = session.pointerType === 'touch';
          const fromX = event.clientX - rect.left;
          const fromY = event.clientY - rect.top - (isTouch ? sqSize : 0);
          const fromScale = isTouch ? 1.8 : 1.25;
          guideSeqRef.current += 1;
          setSnapbackState({
            originSquare: session.originSquare,
            spriteUrl: session.spriteUrl,
            toX,
            toY,
            dx: fromX - toX,
            dy: fromY - toY,
            fromScale,
            seq: guideSeqRef.current,
          });
          if (snapbackTimerRef.current !== null) {
            window.clearTimeout(snapbackTimerRef.current);
          }
          snapbackTimerRef.current = window.setTimeout(() => {
            snapbackTimerRef.current = null;
            setSnapbackState(null);
          }, SNAPBACK_MS);
        }
      }

      const occupant =
        tacticalSummaryRef.current.attackerDefenderMap[session.originSquare]?.occupant ??
        null;
      const pieceSignature = occupant
        ? `${occupant.color}${occupant.type}`
        : `w${session.pieceType}`;
      showMoveGuides(
        session.originSquare,
        session.pieceType,
        pieceSignature,
        legalTargetsRef.current,
      );
    },
    [onTapSquare, recordUserMove, showMoveGuides],
  );

  const handleGridPointerCancel = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const session = pointerSessionRef.current;
    if (!session || event.pointerId !== session.pointerId) {
      return;
    }
    pointerSessionRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      }
    } catch {
      // Ignore release errors in synthetic/jsdom pointer events.
    }
    setDragState(null);
    suppressNextClickRef.current = false;
  }, []);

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
  const glidingDestSet = useMemo(
    () => new Set(opponentGlideState?.items.map((item) => item.to) ?? []),
    [opponentGlideState],
  );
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
            ref={gridWellRef}
            className="cb-grid-well"
            onPointerDown={handleGridPointerDown}
            onPointerMove={handleGridPointerMove}
            onPointerUp={handleGridPointerUp}
            onPointerCancel={handleGridPointerCancel}
            style={{
              gridTemplateColumns: `repeat(${filesCount}, var(--sq-size))`,
              gridTemplateRows: `repeat(${ranksCount}, var(--sq-size))`,
            }}
          >
            {squares.map((sq) => {
              const isSelected = selectedSquare === sq.coord;
              const isLegalTarget = legalTargetSet.has(sq.coord);
              const isDraggingOrigin =
                dragState?.originSquare === sq.coord ||
                snapbackState?.originSquare === sq.coord;
              const isGlidingDest = glidingDestSet.has(sq.coord);
              const isDragHover = dragState?.hoverSquare === sq.coord;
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
                isDraggingOrigin ? 'cb-sq--dragging-origin' : '',
                isGlidingDest ? 'cb-sq--gliding-dest' : '',
                isDragHover ? 'cb-sq--drag-hover' : '',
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
                  data-square={sq.coord}
                  data-piece={sq.pieceCode ?? undefined}
                  data-legal-target={isLegalTarget ? 'true' : undefined}
                  data-last-move={isLastMove ? 'true' : undefined}
                  data-dragging-origin={isDraggingOrigin ? 'true' : undefined}
                  data-drag-hover={isDragHover ? 'true' : undefined}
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
                  onClick={(event) => {
                    cancelOpponentGlide();
                    if (suppressNextClickRef.current && event.detail !== 0) {
                      suppressNextClickRef.current = false;
                      return;
                    }
                    if (
                      selectedSquareRef.current &&
                      legalTargetsRef.current.includes(sq.coord)
                    ) {
                      recordUserMove(selectedSquareRef.current, sq.coord);
                    }
                    onTapSquare(sq.coord);
                  }}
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

            {moveGuideState && (
              <BoardMoveGuidesOverlay
                key={moveGuideState.seq}
                origin={moveGuideState.origin}
                paths={moveGuideState.paths}
                phase={moveGuideState.phase}
              />
            )}

            {visualAids.arrows && (
              <BoardArrowsOverlay
                id={arrowsId}
                arrows={arrows}
                visibleFiles={visibleFiles}
                visibleRanks={visibleRanks}
              />
            )}

            {opponentGlideState && (
              <div className="cb-glide-layer" aria-hidden="true">
                {opponentGlideState.items.map((item) => (
                  <div
                    key={`${opponentGlideState.seq}-${item.to}`}
                    className="cb-glide-slot"
                    style={
                      {
                        '--glide-to-col': String(item.toCol),
                        '--glide-to-row': String(item.toRow),
                      } as CSSProperties
                    }
                  >
                    <span
                      aria-hidden="true"
                      data-opponent-animating="true"
                      data-glide-from={item.from}
                      data-glide-to={item.to}
                      className="piece-wrap--luxury piece-wrap--gliding"
                      style={
                        {
                          '--glide-dx-cols': String(item.dxCols),
                          '--glide-dy-rows': String(item.dyRows),
                        } as CSSProperties
                      }
                    >
                      <img
                        src={item.spriteUrl}
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className="cb-drag-piece-img"
                      />
                    </span>
                  </div>
                ))}
              </div>
            )}

            {(dragState || snapbackState) && (
              <div className="cb-drag-layer" aria-hidden="true">
                {dragState && (
                  <>
                    {dragState.pointerType === 'touch' && (
                      <div
                        aria-hidden="true"
                        data-testid="board-touch-halo"
                        className="cb-touch-halo"
                        style={{
                          left: `${dragState.relX}px`,
                          top: `${dragState.relY}px`,
                        }}
                      />
                    )}
                    <div
                      aria-hidden="true"
                      data-testid="board-drag-piece"
                      data-drag-pointer-type={dragState.pointerType}
                      data-drag-origin={dragState.originSquare}
                      className={`cb-drag-piece ${
                        dragState.pointerType === 'touch'
                          ? 'cb-drag-piece--touch'
                          : 'cb-drag-piece--mouse'
                      }`}
                      style={{
                        left: `${dragState.relX}px`,
                        top: `${dragState.relY}px`,
                      }}
                    >
                      <img
                        src={dragState.spriteUrl}
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className="cb-drag-piece-img"
                      />
                    </div>
                  </>
                )}
                {!dragState && snapbackState && (
                  <div
                    key={snapbackState.seq}
                    aria-hidden="true"
                    data-testid="board-snapback-piece"
                    data-snapback-origin={snapbackState.originSquare}
                    className="cb-snapback-piece"
                    style={
                      {
                        left: `${snapbackState.toX}px`,
                        top: `${snapbackState.toY}px`,
                        '--snap-dx': `${snapbackState.dx}px`,
                        '--snap-dy': `${snapbackState.dy}px`,
                        '--snap-scale': String(snapbackState.fromScale),
                      } as CSSProperties
                    }
                  >
                    <img
                      src={snapbackState.spriteUrl}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="cb-drag-piece-img"
                    />
                  </div>
                )}
              </div>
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
