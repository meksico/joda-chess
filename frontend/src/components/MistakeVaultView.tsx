import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createWebAudioSoundFx, type SoundFxPort } from '../audio/soundFx';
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
import { AppTopBar } from './AppTopBar';
import { ChessBoard } from './ChessBoard';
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

  const itemStartedAtRef = useRef<number>(Date.now());
  const soundFxRef = useRef<SoundFxPort | null>(null);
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
    itemStartedAtRef.current = Date.now();
    if (entry?.exercise && isPhase2PuzzleExercise(entry.exercise)) {
      setActiveSession(
        createPuzzleSession(buildSyntheticVaultModule(entry.exercise), [entry.exercise]),
      );
    } else {
      setActiveSession(null);
    }
  }, []);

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
      return createPuzzleSession(buildSyntheticVaultModule(activePhase2Exercise), [
        activePhase2Exercise,
      ]);
    });
  }, [activePhase2Exercise]);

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
          onNotify(t.toasts.vaultGraduated, 'success');
        } else if (updatedState) {
          setItems((prev) =>
            prev.map((item) =>
              item.state.exerciseId === vaultEntry.state.exerciseId
                ? { ...item, state: updatedState }
                : item,
            ),
          );
          onNotify(
            cleanSolve
              ? t.toasts.vaultProgressSaved(
                  updatedState.streakCount,
                  MISTAKE_VAULT_GRADUATION_STREAK,
                )
              : t.toasts.vaultRetryNeeded,
            cleanSolve ? 'success' : 'warning',
          );
        } else {
          // Fallback local streak update when offline demo adapter returns empty mistakeVaultUpdated
          const nextStreak = cleanSolve ? vaultEntry.state.streakCount + 1 : 0;
          if (nextStreak >= MISTAKE_VAULT_GRADUATION_STREAK) {
            setGraduatedIds((prev) => [...prev, vaultEntry.state.exerciseId]);
            setItems((prev) =>
              prev.filter((item) => item.state.exerciseId !== vaultEntry.state.exerciseId),
            );
            onNotify(t.toasts.vaultGraduated, 'success');
          } else {
            setItems((prev) =>
              prev.map((item) =>
                item.state.exerciseId === vaultEntry.state.exerciseId
                  ? { ...item, state: { ...item.state, streakCount: nextStreak } }
                  : item,
              ),
            );
            onNotify(
              cleanSolve
                ? t.toasts.vaultProgressSaved(nextStreak, MISTAKE_VAULT_GRADUATION_STREAK)
                : t.toasts.vaultRetryNeeded,
              cleanSolve ? 'success' : 'warning',
            );
          }
        }
      } catch (err: unknown) {
        if (err instanceof CurriculumGateLockedError) {
          onNotify(t.toasts.puzzleSessionLockedPreview, 'warning');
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
      if (outcome.kind === 'solved') {
        playSound('win');
        void recordVaultAttempt(outcome.state, activeVaultItem);
      } else if (outcome.kind === 'correct_step') {
        playSound(outcome.isCapture ? 'capture' : 'move');
        onNotify(
          t.toasts.puzzleCorrectStep(outcome.playerMoveSan ?? '', outcome.opponentReplySan ?? ''),
          'info',
        );
      } else {
        playSound('blunder');
        onNotify(t.toasts.puzzleWrongRetry(outcome.playerMoveSan ?? ''), 'warning');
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
    onNotify(t.toasts.puzzleHintRevealed, 'info');
  };

  const handleResetActive = () => {
    if (!activePhase2Exercise) {
      return;
    }
    itemStartedAtRef.current = Date.now();
    setSelectedSquare(null);
    setActiveSession(
      createPuzzleSession(buildSyntheticVaultModule(activePhase2Exercise), [
        activePhase2Exercise,
      ]),
    );
  };

  const c = t.curriculum;

  return (
    <main
      id={ANCHORS.mistakeVault}
      aria-label={c.mistakeVaultAria}
      className="arena-shell"
    >
      <AppTopBar
        t={t}
        lang={lang}
        gamificationSummary={gamificationSummary}
        onToggleLang={onToggleLang}
        onOpenSettings={onOpenSettings}
        leftSlot={
          <>
            {moduleIdFilter && (
              <button
                type="button"
                onClick={() => onOpenModule(moduleIdFilter, 'practice')}
                className="arena-topbar-pill min-h-[26px] md:min-h-[30px] shrink-0 whitespace-nowrap rounded-full px-2 text-[10px] font-bold"
              >
                {t.backToModuleBtn}
              </button>
            )}
            <h1 className="min-w-0 truncate text-[11px] font-extrabold text-[var(--topbar-text)] sm:text-xs">
              {c.mistakeVaultTitle}
            </h1>
            <span className="arena-topbar-pill--warning shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold">
              {c.mistakeVaultQueueCount(items.length)}
            </span>
            {moduleIdFilter && (
              <button
                type="button"
                onClick={onClearModuleFilter}
                aria-label={`${c.mistakeVaultFilteredByModule(moduleIdFilter)} · ${c.mistakeVaultClearFilterBtn}`}
                className="arena-topbar-pill--accent inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
              >
                <span className="max-w-[72px] truncate sm:max-w-none">
                  {c.mistakeVaultFilteredByModule(moduleIdFilter)}
                </span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadVault()}
              aria-label={c.mistakeVaultRefreshBtn}
              className="arena-topbar-pill min-h-[26px] md:min-h-[30px] shrink-0 whitespace-nowrap rounded-full px-1.5 sm:px-2 text-[10px] font-bold"
            >
              {t.unifiedRefreshBtn}
            </button>
          </>
        }
      />

      {loading ? (
        <>
          <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />
          <div className="arena-stage">
            <div className="arena-panel-card arena-panel-card--centered items-center justify-center p-5 text-center text-xs font-semibold arena-text-soft">
              {c.mistakeVaultLoading}
            </div>
          </div>
        </>
      ) : loadError ? (
        <>
          <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />
          <div className="arena-stage">
            <div className="arena-panel-card arena-panel-card--centered items-center justify-center gap-3 p-5 text-center">
              <p className="text-xs font-semibold arena-text-danger">{c.mistakeVaultLoadError}</p>
              <button
                type="button"
                onClick={() => void loadVault()}
                className="arena-btn--info rounded-lg px-3 py-1.5 text-xs font-bold"
              >
                {c.roadmapRetryBtn}
              </button>
            </div>
          </div>
        </>
      ) : items.length === 0 ? (
        <>
          <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />
          <div className="arena-stage">
            <div className="arena-panel-card arena-panel-card--centered items-center justify-center gap-2.5 p-5 text-center">
              <h2 className="text-sm font-extrabold arena-text-success">{c.mistakeVaultEmptyTitle}</h2>
              <p className="max-w-md text-xs arena-text-soft">{c.mistakeVaultEmptyDesc}</p>
              {graduatedIds.length > 0 && (
                <span className="arena-card--success rounded-full border px-2.5 py-0.5 text-[11px] font-bold">
                  {c.mistakeVaultGraduatedBadge} ({graduatedIds.length})
                </span>
              )}
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                {moduleIdFilter && (
                  <button
                    type="button"
                    onClick={onClearModuleFilter}
                    className="arena-btn--info rounded-lg px-3 py-1.5 text-xs font-bold"
                  >
                    {c.mistakeVaultClearFilterBtn}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onBackToRoadmap('phase_2')}
                  className="arena-btn--primary rounded-lg px-3 py-1.5 text-xs font-bold"
                >
                  {c.learnBackRoadmap}
                </button>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="arena-stage">
          <div className="arena-stage__grid">
            <section className="arena-board-zone">
              {activePhase2Exercise ? (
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
                <div className="arena-panel-card arena-panel-card--centered items-center justify-center gap-2 p-4 text-center">
                  <p className="text-xs font-semibold arena-text-soft">{c.mistakeVaultSandboxNote}</p>
                  {activeVaultItem && (
                    <button
                      type="button"
                      onClick={() => onOpenModule(activeVaultItem.state.moduleId, 'practice')}
                      className="arena-btn--primary rounded-lg px-3 py-1 text-xs font-extrabold"
                    >
                      {c.mistakeVaultOpenSandboxBtn}
                    </button>
                  )}
                </div>
              )}
            </section>

            <aside className="arena-panel-card">
              <div className="arena-panel-header compact-coach-header flex h-[38px] shrink-0 items-center justify-between gap-2 px-3">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="arena-card--warning shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-extrabold">
                    {activeVaultItem?.state.moduleId.toUpperCase() ?? c.mistakeVaultTitle}
                  </span>
                  <span className="truncate text-[11px] font-bold arena-text">
                    {activeVaultItem?.moduleTitle?.[lang] ?? activeVaultItem?.state.moduleId ?? ''}
                  </span>
                </div>
                {activeVaultItem && (
                  <span className="arena-card--success shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-extrabold">
                    {c.mistakeVaultStreakBadge(
                      activeVaultItem.state.streakCount,
                      MISTAKE_VAULT_GRADUATION_STREAK,
                    )}
                  </span>
                )}
              </div>

              <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />

              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 py-2">
                {activeVaultItem && (
                  <div className="arena-surface-card p-2.5">
                    {activePhase2Exercise && (
                      <>
                        <p className="text-[11px] font-semibold arena-text">
                          {activePhase2Exercise.prompt[lang]}
                        </p>
                        {activePhase2Exercise.themeTags.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {activePhase2Exercise.themeTags.map((tag) => (
                              <span
                                key={tag}
                                className="arena-card--purple rounded border px-1.5 py-0.5 text-[9px] font-bold"
                              >
                                {formatThemeTag(tag, lang)}
                              </span>
                            ))}
                          </div>
                        )}
                        {activePuzzleItem?.hintRevealed && activePhase2Exercise.hintText && (
                          <p className="arena-card--info mt-1.5 rounded border px-2 py-1 text-[10px]">
                            {activePhase2Exercise.hintText[lang]}
                          </p>
                        )}
                        {activePuzzleItem?.lastWrongMoveSan && (
                          <p
                            role="status"
                            className="arena-card--warning mt-1.5 rounded border px-2 py-1 text-[10px] font-bold"
                          >
                            {c.puzzleWrongRetryBanner(activePuzzleItem.lastWrongMoveSan)}
                          </p>
                        )}
                      </>
                    )}

                    <p className="mt-1.5 text-[10px] arena-text-muted">{c.mistakeVaultNextReviewNote}</p>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {activePhase2Exercise && activePuzzleItem?.status === 'active' && (
                        <button
                          type="button"
                          disabled={saving || activePuzzleItem.hintsUsed >= 1}
                          onClick={handleHint}
                          className="arena-btn--info min-h-[24px] rounded-md px-2 py-0.5 text-[10px] font-bold disabled:opacity-45"
                        >
                          {c.microCheckHintBtn}
                        </button>
                      )}
                      {activePhase2Exercise && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleResetActive}
                          className="arena-btn min-h-[24px] rounded-md px-2 py-0.5 text-[10px] font-bold disabled:opacity-45"
                        >
                          {c.learnResetBoard}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenModule(activeVaultItem.state.moduleId, 'practice')}
                        className="arena-btn--primary min-h-[24px] rounded-md px-2 py-0.5 text-[10px] font-bold"
                      >
                        {c.mistakeVaultOpenModuleBtn}
                      </button>
                    </div>
                  </div>
                )}

                <section
                  id={ANCHORS.mistakeVaultList}
                  aria-label={c.mistakeVaultTitle}
                  className="flex flex-col gap-1"
                >
                  {items.map((entry) => {
                    const isSelected = activeVaultItem?.state.exerciseId === entry.state.exerciseId;
                    return (
                      <button
                        key={entry.state.exerciseId}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedExerciseId(entry.state.exerciseId)}
                        className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left ${
                          isSelected ? 'arena-option-card--warning' : 'arena-option-card'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[10px] font-extrabold">
                            <span className="arena-text-warning">
                              {entry.state.moduleId.toUpperCase()}
                            </span>
                            <span className="truncate font-semibold arena-text-soft">
                              {entry.moduleTitle?.[lang] ?? entry.state.exerciseId}
                            </span>
                          </div>
                          {entry.exercise && (
                            <p className="truncate text-[10px] arena-text-muted">
                              {entry.exercise.prompt[lang]}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1 text-[9px] font-bold">
                          <span className="arena-card--success rounded border px-1.5 py-0.5">
                            {entry.state.streakCount}/{MISTAKE_VAULT_GRADUATION_STREAK}
                          </span>
                          <span className="arena-panel-badge rounded px-1.5 py-0.5">
                            {c.puzzleItemTimeSec(entry.state.avgSolveTimeMs)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </section>
              </div>
            </aside>
          </div>
        </div>
      )}
    </main>
  );
}
