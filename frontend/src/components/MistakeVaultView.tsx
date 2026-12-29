import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createWebAudioSoundFx, type SoundFxPort } from '../audio/soundFx';
import { prependFeedEvent, type ArenaFeedEvent } from '../domain/arenaMessageFeed';
import type { ArrowHint, SquareCoord } from '../domain/chessTypes';
import {
  buildPuzzleAttemptPayload,
  buildPuzzleHintArrow,
  createPuzzleSession,
  formatThemeTag,
  getActivePuzzleItem,
  getPuzzleLegalTargets,
  MISTAKE_VAULT_GRADUATION_STREAK,
  requestPuzzleHint,
  submitPuzzleMove,
  type PuzzleSessionState,
} from '../domain/puzzleRunner';
import { analyzePosition } from '../domain/tacticalFacts';
import { CurriculumGateLockedError, type ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { LearnTab, PhaseId } from '../shared/routes';
import {
  isPhase2PuzzleExercise,
  type CurriculumSessionCreateRequest,
  type GamificationSummaryResponse,
  type Lang,
  type MistakeVaultItem,
  type ModuleSpec,
  type NewlyUnlockedBadge,
  type PuzzleExerciseSpec,
  type ToastTone,
  type VisualAidsState,
} from '../shared/types';
import { usePortraitLayout } from '../hooks/usePortraitLayout';
import { AppTopBar } from './AppTopBar';
import { ChessBoard } from './ChessBoard';
import { EditorialArenaActionBar, EditorialArenaShell } from './EditorialArenaShell';
import { EditorialMessageDeck, type ArenaDeckCard } from './EditorialMessageDeck';
import { EditorialTag } from './EditorialPrimitives';
import { FatigueBanner } from './FatigueBanner';
import type { SettingsTab } from './SettingsModal';

export interface MistakeVaultViewProps {
  t: CopyDictionary;
  lang: Lang;
  moduleIdFilter?: string;
  visualAids: VisualAidsState;
  api: ApiPort;
  gamificationSummary?: GamificationSummaryResponse | null;
  onClearModuleFilter: () => void;
  onOpenModule: (moduleId: string, tab?: LearnTab) => void;
  onBackToRoadmap: (phase?: PhaseId) => void;
  onBackToBoard: () => void;
  onToggleLang: () => void;
  onOpenSettings?: (tab?: SettingsTab) => void;
  onBadgesUnlocked?: (badges: readonly NewlyUnlockedBadge[]) => void;
  onRefreshGamification?: () => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

type VaultFeedPayload =
  | { kind: 'prompt' }
  | { kind: 'hint'; text: string }
  | { kind: 'wrong_retry'; wrongSan: string }
  | { kind: 'solved'; san: string; matchedAltMove: boolean };

function createInitialVaultPromptEvent(): ArenaFeedEvent<VaultFeedPayload> {
  return {
    id: 'prompt',
    kind: 'prompt',
    tone: 'default',
    seq: 1,
    payload: { kind: 'prompt' },
  };
}

function buildVaultSessionId(exerciseId: string): string {
  const nonce = Math.random().toString(36).slice(2, 8);
  return `vault-${exerciseId.replace(/[^a-zA-Z0-9_-]/g, '')}-${nonce}`;
}

function buildSyntheticVaultModule(exercise: PuzzleExerciseSpec): ModuleSpec {
  return {
    moduleId: exercise.moduleId,
    code: exercise.moduleId.toUpperCase(),
    phaseId: exercise.phaseId,
    tierCode:
      exercise.phaseId === 'phase_4'
        ? '4.1'
        : exercise.phaseId === 'phase_3'
          ? '3.1'
          : '2.1',
    order: 1,
    title: { en: exercise.moduleId, uk: exercise.moduleId },
    objective: exercise.prompt,
    subTier: 'Core',
    playableInRelease: 'v0.2.0',
    primaryMode: 'PUZZLE_GUIDED',
    isDiagnosticMix: false,
    hintsEnabled: true,
    sessionDrawCount: 1,
    poolSize: 1,
    skillWeights: { material: 0.2, tactics: 0.4, calculation: 0.2, kingSafety: 0.1, tempo: 0.1 },
    exitGate: {
      ruleType: 'min_score',
      minScore100: 60,
      starRubric: { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 },
    },
  };
}

export function MistakeVaultView({
  t,
  lang,
  moduleIdFilter,
  visualAids,
  api,
  gamificationSummary = null,
  onClearModuleFilter,
  onOpenModule,
  onBackToRoadmap,
  onBackToBoard: _onBackToBoard,
  onToggleLang,
  onOpenSettings,
  onBadgesUnlocked,
  onRefreshGamification,
  onNotify,
}: MistakeVaultViewProps) {
  void _onBackToBoard;
  const [items, setItems] = useState<MistakeVaultItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<boolean>(false);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<SquareCoord | null>(null);
  const [activeSession, setActiveSession] = useState<PuzzleSessionState | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [graduatedIds, setGraduatedIds] = useState<string[]>([]);
  const [feedEvents, setFeedEvents] = useState<ArenaFeedEvent<VaultFeedPayload>[]>(() => [
    createInitialVaultPromptEvent(),
  ]);

  const itemStartedAtRef = useRef<number>(Date.now());
  const feedSeqRef = useRef<number>(1);
  const soundFxRef = useRef<SoundFxPort | null>(null);

  const pushFeedEvent = useCallback((event: Omit<ArenaFeedEvent<VaultFeedPayload>, 'seq'>) => {
    const nextSeq = feedSeqRef.current + 1;
    feedSeqRef.current = nextSeq;
    setFeedEvents((prev) => prependFeedEvent(prev, { ...event, seq: nextSeq }));
  }, []);

  const resetItemFeed = useCallback(() => {
    feedSeqRef.current = 1;
    setFeedEvents([createInitialVaultPromptEvent()]);
  }, []);
  const visualAidsRef = useRef(visualAids);
  visualAidsRef.current = visualAids;

  const playSound = useCallback((effect: 'move' | 'capture' | 'blunder' | 'win') => {
    if (!visualAidsRef.current.sound) {
      return;
    }
    if (!soundFxRef.current) {
      soundFxRef.current = createWebAudioSoundFx({ enabled: true });
    }
    soundFxRef.current.setEnabled(true);
    soundFxRef.current.play(effect);
  }, []);

  useEffect(() => {
    return () => {
      if (soundFxRef.current) {
        soundFxRef.current.dispose();
        soundFxRef.current = null;
      }
    };
  }, []);

  const initSessionForVaultItem = useCallback((entry: MistakeVaultItem | null) => {
    setSelectedSquare(null);
    resetItemFeed();
    itemStartedAtRef.current = Date.now();
    if (entry?.exercise && isPhase2PuzzleExercise(entry.exercise)) {
      setActiveSession(
        createPuzzleSession(buildSyntheticVaultModule(entry.exercise), [entry.exercise]),
      );
    } else {
      setActiveSession(null);
    }
  }, [resetItemFeed]);

  const loadVault = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const response = await api.getMistakeVault({
        limit: 50,
        moduleId: moduleIdFilter,
      });
      setItems(response.items);
      const nextEntry = response.items[0] ?? null;
      setSelectedExerciseId(nextEntry?.state.exerciseId ?? null);
      initSessionForVaultItem(nextEntry);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [api, initSessionForVaultItem, moduleIdFilter]);

  useEffect(() => {
    void loadVault();
  }, [loadVault]);

  // Escape closes Mistake Vault back to Roadmap when no board square or overlay is open
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || selectedSquare) {
        return;
      }
      if (
        document.getElementById(ANCHORS.accountMenuPopover) ||
        document.getElementById(ANCHORS.streakHudPopover) ||
        document.getElementById(ANCHORS.settingsModal)
      ) {
        return;
      }
      onBackToRoadmap('phase_2');
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onBackToRoadmap, selectedSquare]);

  const activeVaultItem: MistakeVaultItem | null = useMemo(() => {
    if (items.length === 0) {
      return null;
    }
    if (selectedExerciseId) {
      const match = items.find((entry) => entry.state.exerciseId === selectedExerciseId);
      if (match) {
        return match;
      }
    }
    return items[0] ?? null;
  }, [items, selectedExerciseId]);

  const activePhase2Exercise =
    activeVaultItem?.exercise && isPhase2PuzzleExercise(activeVaultItem.exercise)
      ? activeVaultItem.exercise
      : null;

  useEffect(() => {
    if (!activePhase2Exercise) {
      setActiveSession(null);
      return;
    }
    setActiveSession((prev) => {
      if (prev && prev.items[0]?.exercise.exerciseId === activePhase2Exercise.exerciseId) {
        return prev;
      }
      itemStartedAtRef.current = Date.now();
      resetItemFeed();
      return createPuzzleSession(buildSyntheticVaultModule(activePhase2Exercise), [
        activePhase2Exercise,
      ]);
    });
  }, [activePhase2Exercise, resetItemFeed]);

  const activePuzzleItem = activeSession ? getActivePuzzleItem(activeSession) : null;
  const boardFen =
    activePuzzleItem?.currentFen ??
    activeVaultItem?.exercise?.fen ??
    '4k3/8/8/8/8/8/8/4K3 w - - 0 1';

  const tacticalSummary = useMemo(() => {
    try {
      return analyzePosition(boardFen);
    } catch {
      return analyzePosition('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
    }
  }, [boardFen]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare || !activePuzzleItem || activePuzzleItem.status !== 'active') {
      return [];
    }
    return getPuzzleLegalTargets(boardFen, selectedSquare);
  }, [activePuzzleItem, boardFen, selectedSquare]);

  const activeArrows: ArrowHint[] = useMemo(() => {
    if (!activePuzzleItem) {
      return [];
    }
    const arrow = buildPuzzleHintArrow(activePuzzleItem);
    return arrow ? [arrow] : [];
  }, [activePuzzleItem]);

  const recordVaultAttempt = useCallback(
    async (finishedSession: PuzzleSessionState, vaultEntry: MistakeVaultItem) => {
      const puzzleItem = getActivePuzzleItem(finishedSession);
      if (!puzzleItem) {
        return;
      }
      const attempt = buildPuzzleAttemptPayload(puzzleItem);
      const payload: CurriculumSessionCreateRequest = {
        sessionId: buildVaultSessionId(vaultEntry.state.exerciseId),
        moduleId: vaultEntry.state.moduleId,
        durationSec: Math.max(1, Math.round(attempt.solveTimeMs / 1000)),
        hintsUsed: attempt.hintsUsed,
        completedLesson: true,
        attempts: [attempt],
      };

      setSaving(true);
      try {
        const response = await api.submitCurriculumSession(payload);
        if (response.newlyUnlockedBadges && response.newlyUnlockedBadges.length > 0) {
          onBadgesUnlocked?.(response.newlyUnlockedBadges);
        } else {
          onRefreshGamification?.();
        }
        const updatedState = response.mistakeVaultUpdated.find(
          (entry) => entry.exerciseId === vaultEntry.state.exerciseId,
        );
        const cleanSolve = attempt.solved && attempt.mistakesCount === 0 && !attempt.timedOut;

        if (updatedState && !updatedState.inMistakeVault) {
          setGraduatedIds((prev) =>
            prev.includes(vaultEntry.state.exerciseId)
              ? prev
              : [...prev, vaultEntry.state.exerciseId],
          );
          setItems((prev) =>
            prev.filter((item) => item.state.exerciseId !== vaultEntry.state.exerciseId),
          );
        } else if (updatedState) {
          setItems((prev) =>
            prev.map((item) =>
              item.state.exerciseId === vaultEntry.state.exerciseId
                ? { ...item, state: updatedState }
                : item,
            ),
          );
        } else {
          // Fallback local streak update when offline demo adapter returns empty mistakeVaultUpdated
          const nextStreak = cleanSolve ? vaultEntry.state.streakCount + 1 : 0;
          if (nextStreak >= MISTAKE_VAULT_GRADUATION_STREAK) {
            setGraduatedIds((prev) => [...prev, vaultEntry.state.exerciseId]);
            setItems((prev) =>
              prev.filter((item) => item.state.exerciseId !== vaultEntry.state.exerciseId),
            );
          } else {
            setItems((prev) =>
              prev.map((item) =>
                item.state.exerciseId === vaultEntry.state.exerciseId
                  ? { ...item, state: { ...item.state, streakCount: nextStreak } }
                  : item,
              ),
            );
          }
        }
      } catch (err: unknown) {
        if (err instanceof CurriculumGateLockedError) {
          // Preview mode does not emit error toasts.
        } else {
          onNotify(t.toasts.vaultSaveError, 'error');
        }
      } finally {
        setSaving(false);
      }
    },
    [api, onBadgesUnlocked, onNotify, onRefreshGamification, t.toasts],
  );

  const handleTapSquare = (square: SquareCoord) => {
    if (!activeSession || !activePuzzleItem || !activeVaultItem || activePuzzleItem.status !== 'active') {
      return;
    }

    if (selectedSquare && legalTargets.includes(square)) {
      const solveTimeMs = Date.now() - itemStartedAtRef.current;
      const outcome = submitPuzzleMove(activeSession, selectedSquare, square, solveTimeMs);
      setSelectedSquare(null);
      if (outcome.kind === 'illegal') {
        return;
      }

      setActiveSession(outcome.state);
      const updatedItem = getActivePuzzleItem(outcome.state);
      if (outcome.kind === 'solved') {
        playSound('win');
        pushFeedEvent({
          id: `vault-solved-${feedSeqRef.current + 1}`,
          kind: 'solved',
          tone: 'success',
          payload: {
            kind: 'solved',
            san: updatedItem?.lastMove?.san ?? '',
            matchedAltMove: Boolean(updatedItem?.matchedAltMove),
          },
        });
        void recordVaultAttempt(outcome.state, activeVaultItem);
      } else if (outcome.kind === 'correct_step') {
        playSound(outcome.isCapture ? 'capture' : 'move');
      } else {
        playSound('blunder');
        pushFeedEvent({
          id: `vault-retry-${feedSeqRef.current + 1}`,
          kind: 'wrong_retry',
          tone: 'warning',
          payload: {
            kind: 'wrong_retry',
            wrongSan: updatedItem?.lastWrongMoveSan ?? '—',
          },
        });
      }
      return;
    }

    if (selectedSquare === square) {
      setSelectedSquare(null);
      return;
    }

    const occupant = tacticalSummary.attackerDefenderMap[square]?.occupant ?? null;
    if (
      occupant &&
      occupant.color === activePuzzleItem.exercise.playerColor &&
      occupant.color === tacticalSummary.turn
    ) {
      setSelectedSquare(square);
      return;
    }
    setSelectedSquare(null);
  };

  const handleHint = () => {
    if (!activeSession) {
      return;
    }
    const res = requestPuzzleHint(activeSession);
    if (!res.applied) {
      return;
    }
    setActiveSession(res.state);
    const updated = getActivePuzzleItem(res.state);
    const fallbackUci =
      updated?.exercise.solutionTree.uciMoves[updated.plyIndex] ??
      updated?.exercise.solutionTree.uciMoves[0] ??
      '';
    pushFeedEvent({
      id: `vault-hint-${feedSeqRef.current + 1}`,
      kind: 'hint',
      tone: 'info',
      payload: {
        kind: 'hint',
        text: updated?.exercise.hintText?.[lang] ?? t.editorial.msgDeckHintMove(fallbackUci),
      },
    });
  };

  const handleResetActive = () => {
    if (!activePhase2Exercise) {
      return;
    }
    itemStartedAtRef.current = Date.now();
    resetItemFeed();
    setSelectedSquare(null);
    setActiveSession(
      createPuzzleSession(buildSyntheticVaultModule(activePhase2Exercise), [
        activePhase2Exercise,
      ]),
    );
  };

  const c = t.curriculum;
  const isPortrait = usePortraitLayout();
  const graduationPct = activeVaultItem
    ? Math.min(
        100,
        Math.round((activeVaultItem.state.streakCount / MISTAKE_VAULT_GRADUATION_STREAK) * 100),
      )
    : 0;

  const getQueueEntryLabel = (entry: MistakeVaultItem): string => {
    const firstTag = entry.exercise?.themeTags?.[0];
    if (firstTag) {
      return formatThemeTag(firstTag, lang);
    }
    return entry.moduleTitle?.[lang] ?? entry.state.exerciseId;
  };

  const topBarNode = (
    <AppTopBar
      variant="editorial-game"
      t={t}
      lang={lang}
      gamificationSummary={gamificationSummary}
      onToggleLang={onToggleLang}
      onOpenSettings={onOpenSettings}
      onBack={
        moduleIdFilter
          ? () => onOpenModule(moduleIdFilter, 'practice')
          : () => onBackToRoadmap('phase_2')
      }
      backAriaLabel={moduleIdFilter ? t.backToModuleBtn : c.learnBackRoadmap}
      showMenuButton={true}
      leftSlot={
        <div className="flex min-w-0 flex-col justify-center">
          <h1 className="editorial-header-title m-0">{c.mistakeVaultTitle}</h1>
          <span className="editorial-header-subtitle">{t.editorial.vaultHeaderSubtitle}</span>
        </div>
      }
      rightSlot={
        <div className="editorial-topbar-badge-group">
          {moduleIdFilter && (
            <button
              type="button"
              onClick={onClearModuleFilter}
              aria-label={`${c.mistakeVaultFilteredByModule(moduleIdFilter)} · ${c.mistakeVaultClearFilterBtn}`}
              className="editorial-topbar-badge editorial-topbar-badge--interactive"
            >
              {t.editorial.vaultFilteredBadge}
            </button>
          )}
          <span className="editorial-topbar-badge editorial-tabular">
            {c.mistakeVaultQueueCount(items.length)}
          </span>
        </div>
      }
    />
  );

  if (loading || loadError || items.length === 0) {
    const emptyStateNode = (
      <>
        <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />
        <div className="editorial-vault-empty-card">
          {loading ? (
            <p className="m-0 text-[12px] font-semibold text-[var(--muted)]">
              {c.mistakeVaultLoading}
            </p>
          ) : loadError ? (
            <>
              <p className="m-0 text-[12px] font-semibold text-[var(--panel-danger-text)]">
                {c.mistakeVaultLoadError}
              </p>
              <button
                type="button"
                onClick={() => void loadVault()}
                className="editorial-inline-btn"
              >
                {c.roadmapRetryBtn}
              </button>
            </>
          ) : (
            <>
              <h2 className="editorial-display m-0 text-[22px] text-[var(--ink)]">
                {c.mistakeVaultEmptyTitle}
              </h2>
              <p className="m-0 max-w-md text-[12px] text-[var(--muted)]">
                {c.mistakeVaultEmptyDesc}
              </p>
              {graduatedIds.length > 0 && (
                <EditorialTag tone="success" className="editorial-tabular">
                  {c.mistakeVaultGraduatedBadge} ({graduatedIds.length})
                </EditorialTag>
              )}
            </>
          )}
        </div>
      </>
    );

    const emptyActionBar = (
      <EditorialArenaActionBar columns={moduleIdFilter && !loading ? 3 : 2}>
        <button
          type="button"
          onClick={() => void loadVault()}
          className="editorial-play-action-btn"
        >
          {c.mistakeVaultRefreshBtn}
        </button>
        {moduleIdFilter && !loading && (
          <button
            type="button"
            onClick={onClearModuleFilter}
            className="editorial-play-action-btn"
          >
            {c.mistakeVaultClearFilterBtn}
          </button>
        )}
        {loadError ? (
          <button
            type="button"
            onClick={() => void loadVault()}
            className="editorial-play-action-btn arena-btn--primary"
          >
            {c.roadmapRetryBtn}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onBackToRoadmap('phase_2')}
            className="editorial-play-action-btn arena-btn--primary"
          >
            {c.learnBackRoadmap}
          </button>
        )}
      </EditorialArenaActionBar>
    );

    return (
      <EditorialArenaShell
        id={ANCHORS.mistakeVault}
        ariaLabel={c.mistakeVaultAria}
        isPortrait={isPortrait}
        topBar={topBarNode}
        board={null}
        desktopSidePanel={null}
        emptyState={emptyStateNode}
        portraitActionBar={emptyActionBar}
      />
    );
  }

  const queueTabsNode = (
    <section
      id={ANCHORS.mistakeVaultList}
      aria-label={c.mistakeVaultTitle}
      data-scroll-x="true"
      className="editorial-vault-queue-tabs"
    >
      {items.map((entry) => {
        const isSelected = activeVaultItem?.state.exerciseId === entry.state.exerciseId;
        return (
          <button
            key={entry.state.exerciseId}
            type="button"
            aria-pressed={isSelected}
            data-module-id={entry.state.moduleId}
            onClick={() => setSelectedExerciseId(entry.state.exerciseId)}
            className={`editorial-filter-chip${isSelected ? ' editorial-filter-chip--active' : ''}`}
          >
            <span>{getQueueEntryLabel(entry)}</span>
            <span className="editorial-tabular">
              {entry.state.streakCount}/{MISTAKE_VAULT_GRADUATION_STREAK}
            </span>
          </button>
        );
      })}
    </section>
  );

  const graduationBarNode = activeVaultItem ? (
    <div className="editorial-vault-grad-bar--inline">
      <div className="flex flex-nowrap items-center justify-between gap-2 text-[10px]">
        <span className="editorial-tabular shrink-0 font-extrabold uppercase text-[var(--ink)]">
          {c.mistakeVaultStreakBadge(
            activeVaultItem.state.streakCount,
            MISTAKE_VAULT_GRADUATION_STREAK,
          )}
        </span>
        <span className="min-w-0 truncate text-[var(--muted)]">{c.mistakeVaultNextReviewNote}</span>
      </div>
      <div className="editorial-drill-progress-track">
        <div
          className="editorial-drill-progress-fill"
          style={{ width: `${graduationPct}%` }}
        />
      </div>
    </div>
  ) : null;

  const boardNode = activePhase2Exercise ? (
    <ChessBoard
      t={t}
      tacticalSummary={tacticalSummary}
      selectedSquare={selectedSquare}
      legalTargets={legalTargets}
      lastMove={
        activePuzzleItem?.lastMove
          ? { from: activePuzzleItem.lastMove.from, to: activePuzzleItem.lastMove.to }
          : null
      }
      pendingBlunder={null}
      arrows={activeArrows}
      visualAids={{ ...visualAids, arrows: true }}
      onTapSquare={handleTapSquare}
      onClearSelection={() => setSelectedSquare(null)}
      suppressEscape={false}
      boardId={ANCHORS.mistakeVaultBoard}
      arrowsId={ANCHORS.mistakeVaultArrows}
      ariaLabel={c.mistakeVaultBoardAria}
    />
  ) : (
    <div className="editorial-vault-empty-card">
      <p className="m-0 text-[12px] font-semibold text-[var(--muted)]">
        {c.mistakeVaultSandboxNote}
      </p>
      {activeVaultItem && (
        <button
          type="button"
          onClick={() => onOpenModule(activeVaultItem.state.moduleId, 'practice')}
          className="editorial-inline-btn"
        >
          {c.mistakeVaultOpenSandboxBtn}
        </button>
      )}
    </div>
  );

  const statusBarNode = (
    <div className="editorial-play-status-bar">
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate font-bold text-[var(--ink)]">
          {activeVaultItem?.moduleTitle?.[lang] ?? t.editorial.vaultHeaderSubtitle}
        </span>
        {activeVaultItem && (
          <span className="editorial-tabular shrink-0 text-[var(--muted)]">
            {c.puzzleItemTimeSec(activeVaultItem.state.avgSolveTimeMs)}
          </span>
        )}
      </div>
      <span className="editorial-tabular shrink-0 text-[var(--muted)]">
        {activePhase2Exercise
          ? c.turnToMoveLabel(activePhase2Exercise.playerColor)
          : c.mistakeVaultQueueCount(items.length)}
      </span>
    </div>
  );

  const actionBarNode = (
    <EditorialArenaActionBar columns={3}>
      <button
        type="button"
        disabled={
          saving ||
          !activePhase2Exercise ||
          !activePuzzleItem ||
          activePuzzleItem.status !== 'active' ||
          activePuzzleItem.hintsUsed >= 1
        }
        onClick={handleHint}
        className="editorial-play-action-btn"
      >
        {c.microCheckHintBtn}
      </button>
      {activePhase2Exercise ? (
        <button
          type="button"
          disabled={saving}
          onClick={handleResetActive}
          className="editorial-play-action-btn"
        >
          {c.learnResetBoard}
        </button>
      ) : (
        <button
          type="button"
          disabled={saving}
          onClick={() => void loadVault()}
          className="editorial-play-action-btn"
        >
          {c.mistakeVaultRefreshBtn}
        </button>
      )}
      {activeVaultItem ? (
        <button
          type="button"
          onClick={() => onOpenModule(activeVaultItem.state.moduleId, 'practice')}
          className="editorial-play-action-btn arena-btn--primary"
        >
          {activePhase2Exercise ? c.mistakeVaultOpenModuleBtn : c.mistakeVaultOpenSandboxBtn}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onBackToRoadmap('phase_2')}
          className="editorial-play-action-btn arena-btn--primary"
        >
          {c.learnBackRoadmap}
        </button>
      )}
    </EditorialArenaActionBar>
  );

  const deckCards: ArenaDeckCard[] = feedEvents.map((event) => {
    const payload = event.payload;
    if (payload.kind === 'hint') {
      return {
        id: event.id,
        tone: event.tone,
        content: (
          <p className="editorial-drill-banner editorial-drill-banner--info m-0 font-semibold">
            {payload.text}
          </p>
        ),
      };
    }

    if (payload.kind === 'wrong_retry') {
      return {
        id: event.id,
        tone: event.tone,
        content: (
          <p
            role="status"
            className="editorial-drill-banner editorial-drill-banner--warning m-0 font-bold"
          >
            {c.puzzleWrongRetryBanner(payload.wrongSan)}
          </p>
        ),
      };
    }

    if (payload.kind === 'solved') {
      return {
        id: event.id,
        tone: event.tone,
        content: (
          <div
            role="status"
            className="editorial-drill-banner editorial-drill-banner--success font-bold"
          >
            <span>{c.puzzleSolvedBanner(payload.san, payload.matchedAltMove)}</span>
          </div>
        ),
      };
    }

    return {
      id: event.id,
      tone: event.tone,
      content: (
        <div className="editorial-drill-card">
          {graduationBarNode}
          {activeVaultItem && activePhase2Exercise ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="truncate text-[10px] font-bold uppercase tracking-[0.05em] text-[var(--muted)]">
                  {activeVaultItem.moduleTitle?.[lang] ?? t.editorial.vaultHeaderSubtitle}
                </span>
                <EditorialTag tone="success" className="editorial-tabular">
                  {activeVaultItem.state.streakCount}/{MISTAKE_VAULT_GRADUATION_STREAK}
                </EditorialTag>
              </div>
              <p className="m-0 text-[11.5px] font-semibold text-[var(--ink)]">
                {activePhase2Exercise.prompt[lang]}
              </p>
              {activePhase2Exercise.themeTags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {activePhase2Exercise.themeTags.map((tag) => (
                    <EditorialTag key={tag} tone="info">
                      {formatThemeTag(tag, lang)}
                    </EditorialTag>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="m-0 text-[11px] text-[var(--muted)]">{c.mistakeVaultSandboxNote}</p>
          )}
        </div>
      ),
    };
  });

  const deckNode = (
    <div
      className={`editorial-msg-deck-host${isPortrait ? '' : ' editorial-msg-deck-host--desktop'}`}
    >
      <EditorialMessageDeck
        items={deckCards}
        mode={isPortrait ? 'portrait-deck' : 'desktop-feed'}
        ariaLabel={t.editorial.msgDeckAria}
        prevAriaLabel={t.editorial.msgDeckPrevAria}
        nextAriaLabel={t.editorial.msgDeckNextAria}
        scrubberAriaLabel={t.editorial.msgDeckScrubberAria}
        counterAriaLabel={t.editorial.msgDeckCounterAria}
        topSlot={
          <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />
        }
      />
    </div>
  );

  return (
    <EditorialArenaShell
      id={ANCHORS.mistakeVault}
      ariaLabel={c.mistakeVaultAria}
      isPortrait={isPortrait}
      topBar={topBarNode}
      portraitTopSlot={
        <>
          {queueTabsNode}
          {deckNode}
        </>
      }
      board={boardNode}
      statusBar={statusBarNode}
      portraitActionBar={actionBarNode}
      desktopSidePanel={
        <aside className="editorial-arena-side-panel">
          {queueTabsNode}
          <div className="editorial-drill-side-body">{deckNode}</div>
          {actionBarNode}
        </aside>
      }
    />
  );
}
