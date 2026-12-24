import { useCallback, useEffect, useRef, useState } from 'react';
import { defaultAuthAdapter } from './adapters/firebaseAuthAdapter';
import { defaultApiAdapter } from './adapters/httpApiAdapter';
import { AdminFeedbackShell } from './components/AdminFeedbackShell';
import { AnnotatedDiaryView } from './components/AnnotatedDiaryView';
import { BadgeCabinetView } from './components/BadgeCabinetView';
import { LessonCardRunner } from './components/LessonCardRunner';
import { MistakeVaultView } from './components/MistakeVaultView';
import { PlayArenaShell } from './components/PlayArenaShell';
import { PortraitGuard } from './components/PortraitGuard';
import { RoadmapView } from './components/RoadmapView';
import { ScorecardViewShell } from './components/ScorecardViewShell';
import { SettingsModal } from './components/SettingsModal';
import { SignInView } from './components/SignInView';
import { ToastBanner } from './components/ToastBanner';
import { WoodpeckerDashboardView } from './components/WoodpeckerDashboardView';
import { DEFAULT_USER_SETTINGS, getBadgeLocalizedTitle } from './domain/gamification';
import type { Move12CheckInCapture } from './domain/move12CheckIn';
import { useAppRouter } from './hooks/useAppRouter';
import { useLandscapeGuard } from './hooks/useLandscapeGuard';
import { useToast } from './hooks/useToast';
import { AuthForbiddenError, AuthUnauthorizedError, type ApiPort } from './ports/apiPort';
import {
  AuthCancelledError,
  AuthConfigurationError,
  type AuthPort,
  type AuthState,
} from './ports/authPort';
import type { ChessEnginePort } from './ports/chessEnginePort';
import {
  applyBoardStyleToDocument,
  hydrateBoardStylePreference,
  subscribeBoardStylePreference,
} from './shared/boardThemes';
import { COPY } from './shared/i18n';
import {
  DEFAULT_PLAY_ROUTE,
  DEFAULT_ROADMAP_ROUTE,
  type AppRoute,
  type EtudeId,
  type RouteNoticeKey,
  type ScorecardTab,
} from './shared/routes';
import {
  DEFAULT_VISUAL_AIDS,
  type DebriefNote,
  type GamificationSummaryResponse,
  type Lang,
  type NewlyUnlockedBadge,
  type Persona,
  type Scores5D,
  type ToastTone,
  type UserSession,
  type UserSettings,
  type UserSettingsPatch,
  type VisualAidsState,
} from './shared/types';

interface AppProps {
  api?: ApiPort;
  auth?: AuthPort;
  engine?: ChessEnginePort;
}

const DEFAULT_USER: UserSession = {
  uid: 'dev-local-player',
  email: 'player@jodachess.local',
  displayName: 'Local Tester',
  isAdmin: true,
  settings: DEFAULT_USER_SETTINGS,
};

function stripSettingsParam(route: AppRoute): AppRoute {
  if (route.name === 'play') {
    if (route.mode === 'etude') {
      return { name: 'play', mode: 'etude', id: route.id };
    }
    if (route.mode === 'rapid_training') {
      return {
        name: 'play',
        mode: 'rapid_training',
        tc: route.tc,
        level: route.level,
        ...(route.checkin ? { checkin: route.checkin } : {}),
      };
    }
    return { name: 'play', mode: 'sparring', level: route.level };
  }
  if (route.name === 'roadmap') {
    return { name: 'roadmap', phase: route.phase };
  }
  if (route.name === 'badges') {
    return { name: 'badges', family: route.family, rank: route.rank };
  }
  if (route.name === 'diary') {
    return {
      name: 'diary',
      mode: route.mode,
      ...(route.imbalance ? { imbalance: route.imbalance } : {}),
      ...(route.qualifiedOnly ? { qualifiedOnly: true } : {}),
    };
  }
  if (route.name === 'woodpecker') {
    return route.cycle !== undefined
      ? { name: 'woodpecker', cycle: route.cycle }
      : { name: 'woodpecker' };
  }
  return route;
}

function withSettingsOpen(route: AppRoute): AppRoute | null {
  if (route.name === 'play') {
    if (route.mode === 'etude') {
      return { name: 'play', mode: 'etude', id: route.id, settings: 'open' };
    }
    if (route.mode === 'rapid_training') {
      return {
        name: 'play',
        mode: 'rapid_training',
        tc: route.tc,
        level: route.level,
        ...(route.checkin ? { checkin: route.checkin } : {}),
        settings: 'open',
      };
    }
    return { name: 'play', mode: 'sparring', level: route.level, settings: 'open' };
  }
  if (route.name === 'roadmap') {
    return { name: 'roadmap', phase: route.phase, settings: 'open' };
  }
  if (route.name === 'badges') {
    return { name: 'badges', family: route.family, rank: route.rank, settings: 'open' };
  }
  if (route.name === 'diary') {
    return {
      name: 'diary',
      mode: route.mode,
      ...(route.imbalance ? { imbalance: route.imbalance } : {}),
      ...(route.qualifiedOnly ? { qualifiedOnly: true } : {}),
      settings: 'open',
    };
  }
  if (route.name === 'woodpecker') {
    return {
      name: 'woodpecker',
      ...(route.cycle !== undefined ? { cycle: route.cycle } : {}),
      settings: 'open',
    };
  }
  return null;
}

export function App({
  api = defaultApiAdapter,
  auth = defaultAuthAdapter,
  engine,
}: AppProps) {
  const [lang, setLang] = useState<Lang>('en');
  const [persona, setPersona] = useState<Persona>('academy');
  const [visualAids, setVisualAids] = useState<VisualAidsState>(DEFAULT_VISUAL_AIDS);
  const [user, setUser] = useState<UserSession>(DEFAULT_USER);
  const [authState, setAuthState] = useState<AuthState>(() => auth.getState());
  const [authInitialized, setAuthInitialized] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [solvedEtudes, setSolvedEtudes] = useState<EtudeId[]>([]);
  const [lastSavedGameId, setLastSavedGameId] = useState<string | null>(null);
  const [debriefNotesByGameId, setDebriefNotesByGameId] = useState<
    Record<string, readonly DebriefNote[]>
  >({});
  const [move12CaptureByGameId, setMove12CaptureByGameId] = useState<
    Record<string, Move12CheckInCapture>
  >({});
  const [gamificationSummary, setGamificationSummary] =
    useState<GamificationSummaryResponse | null>(null);
  const [gamificationLoading, setGamificationLoading] = useState<boolean>(false);
  const [gamificationError, setGamificationError] = useState<boolean>(false);
  const [localSettingsOpen, setLocalSettingsOpen] = useState<boolean>(false);
  const [settingsSaving, setSettingsSaving] = useState<boolean>(false);
  const [settingsSaveError, setSettingsSaveError] = useState<string | null>(null);

  const pendingRouteRef = useRef<AppRoute | null>(null);
  const langRef = useRef<Lang>(lang);
  langRef.current = lang;
  const gamificationSummaryRef = useRef<GamificationSummaryResponse | null>(gamificationSummary);
  gamificationSummaryRef.current = gamificationSummary;
  const isPortraitBlocked = useLandscapeGuard();
  const { toast, showToast, dismissToast } = useToast();
  const t = COPY[lang];

  const handleEtudeSolved = useCallback((id: EtudeId) => {
    setSolvedEtudes((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const handleRouteNotice = useCallback(
    (notice: RouteNoticeKey) => {
      showToast(COPY[lang].toasts.routeNotices[notice], 'warning');
    },
    [lang, showToast],
  );

  const { route, navigate } = useAppRouter(handleRouteNotice);

  const routeHasSettingsOpen =
    (route.name === 'play' ||
      route.name === 'roadmap' ||
      route.name === 'badges' ||
      route.name === 'diary' ||
      route.name === 'woodpecker') &&
    route.settings === 'open';
  const isSettingsOpen = routeHasSettingsOpen || localSettingsOpen;

  const refreshGamificationSummary = useCallback(async () => {
    setGamificationLoading(true);
    setGamificationError(false);
    try {
      const summary = await api.getGamificationSummary();
      setGamificationSummary(summary);
      return summary;
    } catch {
      setGamificationError(true);
      return null;
    } finally {
      setGamificationLoading(false);
    }
  }, [api]);

  const handleBadgesUnlocked = useCallback(
    (badges: readonly NewlyUnlockedBadge[]) => {
      if (badges.length === 0) {
        return;
      }
      const activeLang = langRef.current;
      const activeCopy = COPY[activeLang];
      const firstTitle = getBadgeLocalizedTitle(badges[0], activeLang);
      const message =
        badges.length === 1
          ? activeCopy.toasts.badgeUnlockedSingle(firstTitle)
          : activeCopy.toasts.badgeUnlockedMultiple(firstTitle, badges.length - 1);
      showToast(message, 'success');
      void refreshGamificationSummary();
    },
    [refreshGamificationSummary, showToast],
  );

  const handleOpenSettings = useCallback(() => {
    setSettingsSaveError(null);
    const nextRoute = withSettingsOpen(route);
    if (nextRoute) {
      navigate(nextRoute);
    } else {
      setLocalSettingsOpen(true);
    }
  }, [navigate, route]);

  const handleCloseSettings = useCallback(() => {
    setLocalSettingsOpen(false);
    setSettingsSaveError(null);
    if (routeHasSettingsOpen) {
      navigate(stripSettingsParam(route), { replace: true });
    }
  }, [navigate, route, routeHasSettingsOpen]);

  const handleSaveSettings = useCallback(
    async (patch: Required<UserSettingsPatch>) => {
      setSettingsSaving(true);
      setSettingsSaveError(null);
      const prevUnlockedIds = new Set(
        (gamificationSummaryRef.current?.achievements ?? [])
          .filter((item) => item.unlocked)
          .map((item) => item.badgeId),
      );
      try {
        const updatedUser = await api.patchMe({ settings: patch });
        setUser(updatedUser);
        const refreshed = await refreshGamificationSummary();
        const newlyUnlocked = (refreshed?.achievements ?? []).filter(
          (item) => item.unlocked && !prevUnlockedIds.has(item.badgeId),
        );
        const activeLang = langRef.current;
        const activeCopy = COPY[activeLang];
        if (newlyUnlocked.length > 0) {
          const firstTitle = getBadgeLocalizedTitle(newlyUnlocked[0], activeLang);
          const msg =
            newlyUnlocked.length === 1
              ? activeCopy.toasts.badgeUnlockedSingle(firstTitle)
              : activeCopy.toasts.badgeUnlockedMultiple(firstTitle, newlyUnlocked.length - 1);
          showToast(msg, 'success');
        } else {
          showToast(activeCopy.toasts.settingsSaved, 'success');
        }
        setLocalSettingsOpen(false);
        if (routeHasSettingsOpen) {
          navigate(stripSettingsParam(route), { replace: true });
        }
      } catch (err: unknown) {
        const activeCopy = COPY[langRef.current];
        const detail =
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : activeCopy.gamification.settingsSaveError;
        setSettingsSaveError(detail);
        showToast(activeCopy.toasts.settingsSaveError, 'error');
      } finally {
        setSettingsSaving(false);
      }
    },
    [api, navigate, refreshGamificationSummary, route, routeHasSettingsOpen, showToast],
  );

  // Hydrate board theme/frame/mood dataset attributes for live adaptive styling (#100)
  useEffect(() => {
    hydrateBoardStylePreference();
    return subscribeBoardStylePreference(applyBoardStyleToDocument);
  }, []);

  // Initialize AuthPort and subscribe to auth state / ID-token transitions
  useEffect(() => {
    let active = true;
    const unsubscribe = auth.subscribe((nextState) => {
      if (active) {
        setAuthState(nextState);
      }
    });
    void auth
      .initialize()
      .then((initialState) => {
        if (active) {
          setAuthState(initialState);
          setAuthInitialized(true);
        }
      })
      .catch((err: unknown) => {
        // Refs #26: Never swallow auth initialization failures silently.
        console.error('[JodaChess Auth] initialize() rejected:', err);
        if (active) {
          const fallback = auth.getState();
          setAuthState(
            fallback.status === 'loading'
              ? { ...fallback, status: 'unauthenticated' }
              : fallback,
          );
          setAuthError(err instanceof Error ? err.message : COPY[langRef.current].signinFailed);
          setAuthInitialized(true);
        }
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [auth]);

  // Enforce upfront Google Sign-In gate when AUTH_PROVIDER=firebase
  const requiresFirebaseGate =
    authState.provider === 'firebase' && authState.status !== 'authenticated';

  useEffect(() => {
    if (authState.provider === 'firebase' && authState.status === 'unauthenticated') {
      if (route.name !== 'signin') {
        pendingRouteRef.current = route;
        navigate({ name: 'signin' }, { replace: true });
      }
    }
  }, [authState.provider, authState.status, navigate, route]);

  // Sync user profile via /api/me & gamification summary whenever authenticated
  useEffect(() => {
    if (!authInitialized) {
      return;
    }
    if (authState.provider === 'firebase' && authState.status !== 'authenticated') {
      return;
    }
    let active = true;
    void api
      .getMe()
      .then((loadedUser) => {
        if (!active) {
          return;
        }
        setUser(loadedUser);
        setAuthError(null);
        void refreshGamificationSummary();
        if (authState.provider === 'firebase' && route.name === 'signin' && !isSigningIn) {
          const target = pendingRouteRef.current ?? DEFAULT_PLAY_ROUTE;
          pendingRouteRef.current = null;
          navigate(target, { replace: true });
        }
      })
      .catch((err: unknown) => {
        if (!active) {
          return;
        }
        if (err instanceof AuthForbiddenError) {
          setAuthError(COPY[lang].signinNotAllowed);
          void auth.signOut();
          navigate({ name: 'signin' }, { replace: true });
          return;
        }
        if (err instanceof AuthUnauthorizedError && authState.provider === 'firebase') {
          void auth.signOut();
          navigate({ name: 'signin' }, { replace: true });
        }
      });
    return () => {
      active = false;
    };
  }, [
    api,
    auth,
    authInitialized,
    authState.identity?.uid,
    authState.provider,
    authState.status,
    isSigningIn,
    lang,
    navigate,
    refreshGamificationSummary,
    route.name,
  ]);

  const handleToggleLang = () => {
    const nextLang: Lang = lang === 'en' ? 'uk' : 'en';
    setLang(nextLang);
    showToast(COPY[nextLang].toasts.langSwitched, 'info');
  };

  const handleTogglePersona = () => {
    const nextPersona: Persona = persona === 'academy' ? 'hustler' : 'academy';
    setPersona(nextPersona);
    showToast(t.toasts.personaSwitched(t.coachNames[nextPersona]), 'info');
  };

  const handleToggleVisualAid = (key: keyof VisualAidsState) => {
    setVisualAids((prev) => {
      const nextValue = !prev[key];
      showToast(t.toasts.aidToggled(t.aidLabels[key], nextValue), 'info');
      return { ...prev, [key]: nextValue };
    });
  };

  const handleSignIn = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await auth.signInWithGoogle();
      const loadedUser = await api.getMe();
      setUser(loadedUser);
      void refreshGamificationSummary();
      const toastMsg =
        auth.provider === 'firebase'
          ? t.toasts.signedInGoogle(loadedUser.email)
          : t.toasts.signedIn;
      showToast(toastMsg, 'success');
      const target = pendingRouteRef.current ?? DEFAULT_PLAY_ROUTE;
      pendingRouteRef.current = null;
      navigate(target);
    } catch (err: unknown) {
      if (err instanceof AuthCancelledError) {
        showToast(t.signinCancelled, 'info');
      } else if (err instanceof AuthForbiddenError) {
        setAuthError(t.signinNotAllowed);
        await auth.signOut();
      } else if (err instanceof AuthConfigurationError) {
        setAuthError(t.signinConfigMissing);
      } else {
        console.error('[JodaChess Auth] Google Sign-In failed:', err);
        const detail =
          err instanceof Error && err.message.trim() ? ` (${err.message.trim()})` : '';
        setAuthError(`${t.signinFailed}${detail}`);
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = () => {
    setAuthError(null);
    pendingRouteRef.current = null;
    void auth.signOut();
    setUser(DEFAULT_USER);
    setGamificationSummary(null);
    setLocalSettingsOpen(false);
    showToast(t.toasts.signedOut, 'info');
    navigate({ name: 'signin' });
  };

  const handleMissingGame = useCallback(() => {
    showToast(COPY[lang].toasts.routeNotices.missingGame, 'warning');
    navigate(DEFAULT_PLAY_ROUTE, { replace: true });
  }, [lang, navigate, showToast]);

  const handleMissingModule = useCallback(() => {
    showToast(COPY[langRef.current].toasts.routeNotices.missingModule, 'warning');
    navigate(DEFAULT_ROADMAP_ROUTE, { replace: true });
  }, [navigate, showToast]);

  const handlePulseSaved = () => {
    showToast(t.toasts.pulseSubmitted, 'success');
    navigate(DEFAULT_PLAY_ROUTE);
  };

  const handlePulseError = () => {
    showToast(t.toasts.pulseError, 'error');
  };

  const handleGameSaved = useCallback(
    (
      gameId: string,
      scores5d: Scores5D,
      debriefNotes: readonly DebriefNote[],
      customToast?: { message: string; tone?: ToastTone },
      initialTab?: ScorecardTab,
      move12Capture?: Move12CheckInCapture | null,
    ) => {
      setLastSavedGameId(gameId);
      setUser((prev) => ({ ...prev, latestScores5d: scores5d }));
      if (debriefNotes.length > 0) {
        setDebriefNotesByGameId((prev) => ({ ...prev, [gameId]: debriefNotes }));
      }
      if (move12Capture) {
        setMove12CaptureByGameId((prev) => ({ ...prev, [gameId]: move12Capture }));
      }
      showToast(customToast?.message ?? COPY[lang].toasts.gameSaved, customToast?.tone ?? 'success');
      navigate(
        initialTab
          ? { name: 'scorecard', gameId, tab: initialTab }
          : { name: 'scorecard', gameId },
      );
    },
    [lang, navigate, showToast],
  );

  const effectiveSettings: UserSettings = user.settings ??
    (gamificationSummary
      ? {
          timezone: gamificationSummary.timezone,
          restDays: gamificationSummary.restDays,
          dailyGoalMin: gamificationSummary.dailyGoalMin,
          fatigueCapMin: gamificationSummary.fatigueCapMin,
        }
      : DEFAULT_USER_SETTINGS);

  return (
    <>
      {isPortraitBlocked ? (
        <PortraitGuard t={t} lang={lang} onToggleLang={handleToggleLang} />
      ) : requiresFirebaseGate || route.name === 'signin' ? (
        <SignInView
          t={t}
          lang={lang}
          authProvider={authState.provider}
          isLoadingSession={authState.provider === 'firebase' && authState.status === 'loading'}
          isSubmitting={isSigningIn}
          configMissing={authState.provider === 'firebase' && !authState.configReady}
          errorMessage={authError ?? authState.initError ?? null}
          onToggleLang={handleToggleLang}
          onSignIn={() => void handleSignIn()}
        />
      ) : route.name === 'play' ? (
        <PlayArenaShell
          t={t}
          lang={lang}
          persona={persona}
          visualAids={visualAids}
          route={route}
          user={user}
          api={api}
          engine={engine}
          solvedEtudes={solvedEtudes}
          lastSavedGameId={lastSavedGameId}
          gamificationSummary={gamificationSummary}
          onEtudeSolved={handleEtudeSolved}
          onGameSaved={handleGameSaved}
          onNavigate={(next) => navigate(next)}
          onToggleLang={handleToggleLang}
          onTogglePersona={handleTogglePersona}
          onToggleVisualAid={handleToggleVisualAid}
          onSignOut={handleSignOut}
          onOpenSettings={handleOpenSettings}
          onBadgesUnlocked={handleBadgesUnlocked}
          onRefreshGamification={() => void refreshGamificationSummary()}
          onNotify={(msg: string, tone: ToastTone = 'info') => showToast(msg, tone)}
        />
      ) : route.name === 'scorecard' ? (
        <ScorecardViewShell
          t={t}
          lang={lang}
          gameId={route.gameId}
          tab={route.tab}
          api={api}
          debriefNotes={debriefNotesByGameId[route.gameId] ?? []}
          initialMove12Capture={move12CaptureByGameId[route.gameId] ?? null}
          onChangeTab={(nextTab) =>
            navigate({ name: 'scorecard', gameId: route.gameId, tab: nextTab })
          }
          onToggleLang={handleToggleLang}
          onOpenSettings={handleOpenSettings}
          onPlayAgain={() => navigate(DEFAULT_PLAY_ROUTE)}
          onMissingGame={handleMissingGame}
          onPulseSaved={handlePulseSaved}
          onPulseError={handlePulseError}
          onBadgesUnlocked={handleBadgesUnlocked}
          onRefreshGamification={() => void refreshGamificationSummary()}
          onNotify={(msg: string, tone: ToastTone = 'info') => showToast(msg, tone)}
        />
      ) : route.name === 'roadmap' ? (
        <RoadmapView
          t={t}
          lang={lang}
          selectedPhase={route.phase}
          api={api}
          gamificationSummary={gamificationSummary}
          settingsOpen={isSettingsOpen}
          onSelectPhase={(phase) => navigate({ name: 'roadmap', phase })}
          onOpenModule={(moduleId, tab = 'lesson') =>
            navigate({ name: 'learn', moduleId, tab })
          }
          onOpenMistakeVault={(moduleId) =>
            navigate(moduleId ? { name: 'mistakeVault', moduleId } : { name: 'mistakeVault' })
          }
          onOpenWoodpecker={() => navigate({ name: 'woodpecker' })}
          onOpenBadges={() => navigate({ name: 'badges', family: 'ALL', rank: 'ALL' })}
          onOpenSettings={handleOpenSettings}
          onToggleLang={handleToggleLang}
          onBackToBoard={() => navigate(DEFAULT_PLAY_ROUTE)}
        />
      ) : route.name === 'learn' ? (
        <LessonCardRunner
          t={t}
          lang={lang}
          moduleId={route.moduleId}
          tab={route.tab}
          visualAids={visualAids}
          api={api}
          engine={engine}
          gamificationSummary={gamificationSummary}
          onChangeTab={(tab) => navigate({ name: 'learn', moduleId: route.moduleId, tab })}
          onToggleLang={handleToggleLang}
          onBackToRoadmap={(phase = 'phase_1') => navigate({ name: 'roadmap', phase })}
          onBackToBoard={() => navigate(DEFAULT_PLAY_ROUTE)}
          onOpenModule={(nextModuleId, nextTab = 'lesson') =>
            navigate({ name: 'learn', moduleId: nextModuleId, tab: nextTab })
          }
          onOpenMistakeVault={(moduleId) =>
            navigate(moduleId ? { name: 'mistakeVault', moduleId } : { name: 'mistakeVault' })
          }
          onOpenWoodpeckerDashboard={(cycle) =>
            navigate(cycle !== undefined ? { name: 'woodpecker', cycle } : { name: 'woodpecker' })
          }
          onStartMove12Rapid={() =>
            navigate({
              name: 'play',
              mode: 'rapid_training',
              tc: '15+10',
              level: 4,
              checkin: 'move12',
            })
          }
          onStartTransferRapid={() =>
            navigate({
              name: 'play',
              mode: 'rapid_training',
              tc: '10+5',
              level: 6,
            })
          }
          onOpenSettings={handleOpenSettings}
          onBadgesUnlocked={handleBadgesUnlocked}
          onRefreshGamification={() => void refreshGamificationSummary()}
          onMissingModule={handleMissingModule}
          onNotify={(msg: string, tone: ToastTone = 'info') => showToast(msg, tone)}
        />
      ) : route.name === 'mistakeVault' ? (
        <MistakeVaultView
          t={t}
          lang={lang}
          moduleIdFilter={route.moduleId}
          visualAids={visualAids}
          api={api}
          onClearModuleFilter={() => navigate({ name: 'mistakeVault' })}
          onOpenModule={(nextModuleId, nextTab = 'practice') =>
            navigate({ name: 'learn', moduleId: nextModuleId, tab: nextTab })
          }
          onBackToRoadmap={(phase = 'phase_2') => navigate({ name: 'roadmap', phase })}
          onBackToBoard={() => navigate(DEFAULT_PLAY_ROUTE)}
          onToggleLang={handleToggleLang}
          onOpenSettings={handleOpenSettings}
          onBadgesUnlocked={handleBadgesUnlocked}
          onRefreshGamification={() => void refreshGamificationSummary()}
          onNotify={(msg: string, tone: ToastTone = 'info') => showToast(msg, tone)}
        />
      ) : route.name === 'woodpecker' ? (
        <WoodpeckerDashboardView
          t={t}
          lang={lang}
          selectedCycle={route.cycle}
          api={api}
          gamificationSummary={gamificationSummary}
          settingsOpen={isSettingsOpen}
          onSelectCycle={(cycle) => navigate({ name: 'woodpecker', cycle })}
          onOpenModule={(moduleId, tab = 'practice') =>
            navigate({ name: 'learn', moduleId, tab })
          }
          onOpenRoadmap={(phase = 'phase_5') => navigate({ name: 'roadmap', phase })}
          onOpenBadges={() => navigate({ name: 'badges', family: 'ALL', rank: 'ALL' })}
          onOpenSettings={handleOpenSettings}
          onToggleLang={handleToggleLang}
          onBackToBoard={() => navigate(DEFAULT_PLAY_ROUTE)}
        />
      ) : route.name === 'badges' ? (
        <BadgeCabinetView
          t={t}
          lang={lang}
          family={route.family}
          rank={route.rank}
          summary={gamificationSummary}
          loading={gamificationLoading}
          loadError={gamificationError}
          settingsOpen={isSettingsOpen}
          onChangeFilters={(next) =>
            navigate({
              name: 'badges',
              family: next.family,
              rank: next.rank,
            })
          }
          onRefresh={() => void refreshGamificationSummary()}
          onOpenDiary={() => navigate({ name: 'diary', mode: 'all' })}
          onOpenSettings={handleOpenSettings}
          onToggleLang={handleToggleLang}
          onBackToBoard={() => navigate(DEFAULT_PLAY_ROUTE)}
        />
      ) : route.name === 'diary' ? (
        <AnnotatedDiaryView
          t={t}
          lang={lang}
          mode={route.mode}
          imbalance={route.imbalance}
          qualifiedOnly={route.qualifiedOnly}
          api={api}
          gamificationSummary={gamificationSummary}
          settingsOpen={isSettingsOpen}
          onChangeFilters={(next) =>
            navigate({
              name: 'diary',
              mode: next.mode,
              ...(next.imbalance ? { imbalance: next.imbalance } : {}),
              ...(next.qualifiedOnly ? { qualifiedOnly: true } : {}),
            })
          }
          onOpenScorecard={(gameId, tab) =>
            navigate(tab ? { name: 'scorecard', gameId, tab } : { name: 'scorecard', gameId })
          }
          onStartRapidMove12={() =>
            navigate({
              name: 'play',
              mode: 'rapid_training',
              tc: '15+10',
              level: 4,
              checkin: 'move12',
            })
          }
          onOpenBadges={() => navigate({ name: 'badges', family: 'ALL', rank: 'ALL' })}
          onOpenSettings={handleOpenSettings}
          onToggleLang={handleToggleLang}
          onBackToBoard={() => navigate(DEFAULT_PLAY_ROUTE)}
        />
      ) : (
        <AdminFeedbackShell
          t={t}
          lang={lang}
          filter={route.filter}
          fromDate={route.fromDate}
          limit={route.limit}
          api={api}
          onChangeFilter={(nextFilter) =>
            navigate({
              name: 'admin',
              filter: nextFilter,
              ...(route.fromDate ? { fromDate: route.fromDate } : {}),
              ...(route.limit !== undefined ? { limit: route.limit } : {}),
            })
          }
          onChangeQuery={(next) =>
            navigate({
              name: 'admin',
              filter: next.filter,
              ...(next.fromDate ? { fromDate: next.fromDate } : {}),
              ...(next.limit !== undefined && next.limit !== 25 ? { limit: next.limit } : {}),
            })
          }
          onToggleLang={handleToggleLang}
          onOpenSettings={handleOpenSettings}
          onBackToBoard={() => navigate(DEFAULT_PLAY_ROUTE)}
          onOpenScorecard={(gameId) => navigate({ name: 'scorecard', gameId })}
          onNotify={(msg: string, tone: ToastTone = 'info') => showToast(msg, tone)}
        />
      )}
      {!isPortraitBlocked && !requiresFirebaseGate && route.name !== 'signin' && (
        <SettingsModal
          t={t}
          isOpen={isSettingsOpen}
          initialSettings={effectiveSettings}
          isSaving={settingsSaving}
          saveError={settingsSaveError}
          onClose={handleCloseSettings}
          onSave={handleSaveSettings}
        />
      )}
      <ToastBanner toast={toast} t={t} onDismiss={dismissToast} />
    </>
  );
}

export default App;
