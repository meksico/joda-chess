import { useCallback, useEffect, useRef, useState } from 'react';
import { defaultAuthAdapter } from './adapters/firebaseAuthAdapter';
import { defaultApiAdapter } from './adapters/httpApiAdapter';
import { AdminFeedbackShell } from './components/AdminFeedbackShell';
import { AnnotatedDiaryView } from './components/AnnotatedDiaryView';
import { AppChromeProvider } from './components/AppTopBar';
import { BadgeCabinetView } from './components/BadgeCabinetView';
import { HubView } from './components/HubView';
import { LessonCardRunner } from './components/LessonCardRunner';
import { MistakeVaultView } from './components/MistakeVaultView';
import { PlayArenaShell } from './components/PlayArenaShell';
import { RoadmapView } from './components/RoadmapView';
import { ScorecardViewShell } from './components/ScorecardViewShell';
import { SettingsModal, type SettingsTab } from './components/SettingsModal';
import { SignInView } from './components/SignInView';
import { ToastBanner } from './components/ToastBanner';
import { DEFAULT_USER_SETTINGS, getBadgeLocalizedTitle } from './domain/gamification';
import type { Move12CheckInCapture } from './domain/move12CheckIn';
import { useAppRouter } from './hooks/useAppRouter';
import { clearHubControllerCache } from './hooks/useHubController';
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
  preloadEpicTileSprites,
  subscribeBoardStylePreference,
} from './shared/boardThemes';
import { COPY } from './shared/i18n';
import {
  DEFAULT_HUB_ROUTE,
  DEFAULT_PLAY_ROUTE,
  DEFAULT_ROADMAP_ROUTE,
  type AppRoute,
  type RouteNoticeKey,
  type ScorecardTab,
} from './shared/routes';
import {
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
import {
  readVisualAidsPreference,
  saveVisualAidsPreference,
  subscribeVisualAidsPreference,
} from './shared/visualAidsStorage';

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
  if (route.name === 'signin') {
    return route;
  }
  const rest = { ...route };
  delete rest.settings;
  return rest;
}

function withSettingsOpen(route: AppRoute): AppRoute | null {
  if (route.name === 'signin') {
    return null;
  }
  return { ...route, settings: 'open' };
}

export function App({
  api = defaultApiAdapter,
  auth = defaultAuthAdapter,
  engine,
}: AppProps) {
  const [lang, setLang] = useState<Lang>('en');
  const [persona, setPersona] = useState<Persona>('academy');
  const [visualAids, setVisualAids] = useState<VisualAidsState>(() =>
    readVisualAidsPreference(),
  );
  const [user, setUser] = useState<UserSession>(DEFAULT_USER);
  const [authState, setAuthState] = useState<AuthState>(() => auth.getState());
  const [authInitialized, setAuthInitialized] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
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
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('board');
  const [settingsSaving, setSettingsSaving] = useState<boolean>(false);
  const [settingsSaveError, setSettingsSaveError] = useState<string | null>(null);

  const pendingRouteRef = useRef<AppRoute | null>(null);
  const langRef = useRef<Lang>(lang);
  langRef.current = lang;
  const userToggledLangRef = useRef<boolean>(false);
  const userToggledPersonaRef = useRef<boolean>(false);
  const lastPlayRouteRef = useRef<Extract<AppRoute, { name: 'play' }>>(
    DEFAULT_PLAY_ROUTE as Extract<AppRoute, { name: 'play' }>,
  );
  const scorecardReturnRouteRef = useRef<AppRoute | null>(null);
  const gamificationSummaryRef = useRef<GamificationSummaryResponse | null>(gamificationSummary);
  gamificationSummaryRef.current = gamificationSummary;
  const { toast, showToast, dismissToast } = useToast();
  const t = COPY[lang];

  const handleRouteNotice = useCallback(
    (notice: RouteNoticeKey) => {
      showToast(COPY[langRef.current].toasts.routeNotices[notice], 'warning');
    },
    [showToast],
  );

  const { route, navigate } = useAppRouter(handleRouteNotice);

  // Track last active play route (mode/level/tc/checkin, stripped of ?settings)
  // and clear stale Scorecard return ref when entering /play (#120).
  useEffect(() => {
    if (route.name === 'play') {
      lastPlayRouteRef.current = stripSettingsParam(route) as Extract<AppRoute, { name: 'play' }>;
      scorecardReturnRouteRef.current = null;
    }
  }, [route]);

  const isSettingsOpen = route.name !== 'signin' && route.settings === 'open';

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

  const handleOpenSettings = useCallback(
    (tab: SettingsTab = 'board') => {
      setSettingsInitialTab(tab);
      setSettingsSaveError(null);
      const nextRoute = withSettingsOpen(route);
      if (nextRoute) {
        navigate(nextRoute);
      }
    },
    [navigate, route],
  );

  const handleCloseSettings = useCallback(() => {
    setSettingsSaveError(null);
    if (isSettingsOpen) {
      navigate(stripSettingsParam(route), { replace: true });
    }
  }, [isSettingsOpen, navigate, route]);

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
        if (isSettingsOpen) {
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
    [api, isSettingsOpen, navigate, refreshGamificationSummary, route, showToast],
  );

  // Hydrate board theme/frame/mood dataset attributes for live adaptive styling (#100)
  useEffect(() => {
    const initialPref = hydrateBoardStylePreference();
    preloadEpicTileSprites(initialPref.theme);
    return subscribeBoardStylePreference((pref) => {
      applyBoardStyleToDocument(pref);
      preloadEpicTileSprites(pref.theme);
    });
  }, []);

  // Hydrate and subscribe to persisted visual aids & sound preferences (#119)
  useEffect(() => {
    setVisualAids(readVisualAidsPreference());
    return subscribeVisualAidsPreference(setVisualAids);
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

  // Sync user profile via /api/me & gamification summary whenever authenticated.
  // Keep `lang` out of deps so toggling language never triggers a stale getMe() overwrite (#119).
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
        if (loadedUser.preferredLang && !userToggledLangRef.current) {
          setLang(loadedUser.preferredLang);
        }
        if (loadedUser.preferredPersona && !userToggledPersonaRef.current) {
          setPersona(loadedUser.preferredPersona);
        }
        setAuthError(null);
        void refreshGamificationSummary();
        if (authState.provider === 'firebase' && route.name === 'signin' && !isSigningIn) {
          const target = pendingRouteRef.current ?? DEFAULT_HUB_ROUTE;
          pendingRouteRef.current = null;
          navigate(target, { replace: true });
        }
      })
      .catch((err: unknown) => {
        if (!active) {
          return;
        }
        if (err instanceof AuthForbiddenError) {
          setAuthError(COPY[langRef.current].signinNotAllowed);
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
    navigate,
    refreshGamificationSummary,
    route.name,
  ]);

  const handleSelectLang = useCallback(
    (nextLang: Lang) => {
      userToggledLangRef.current = true;
      setLang(nextLang);
      showToast(COPY[nextLang].toasts.langSwitched, 'info');
      if (!requiresFirebaseGate && route.name !== 'signin') {
        void Promise.resolve(api.patchMe({ preferredLang: nextLang }))
          .then((updated) => {
            if (updated) {
              setUser(updated);
            }
          })
          .catch(() => {
            // Keep optimistic language choice if backend patch is unreachable.
          });
      }
    },
    [api, requiresFirebaseGate, route.name, showToast],
  );

  const handleToggleLang = useCallback(() => {
    const nextLang: Lang = langRef.current === 'en' ? 'uk' : 'en';
    handleSelectLang(nextLang);
  }, [handleSelectLang]);

  const handleSelectPersona = useCallback(
    (nextPersona: Persona) => {
      userToggledPersonaRef.current = true;
      setPersona(nextPersona);
      const activeCopy = COPY[langRef.current];
      showToast(activeCopy.toasts.personaSwitched(activeCopy.coachNames[nextPersona]), 'info');
      if (!requiresFirebaseGate && route.name !== 'signin') {
        void Promise.resolve(api.patchMe({ preferredPersona: nextPersona }))
          .then((updated) => {
            if (updated) {
              setUser(updated);
            }
          })
          .catch(() => {
            // Keep optimistic persona choice if backend patch is unreachable.
          });
      }
    },
    [api, requiresFirebaseGate, route.name, showToast],
  );

  const handleTogglePersona = useCallback(() => {
    handleSelectPersona(persona === 'academy' ? 'hustler' : 'academy');
  }, [handleSelectPersona, persona]);

  const handleToggleVisualAid = useCallback(
    (key: keyof VisualAidsState) => {
      setVisualAids((prev) => {
        const nextValue = !prev[key];
        const persisted = saveVisualAidsPreference({ [key]: nextValue });
        const activeCopy = COPY[langRef.current];
        showToast(activeCopy.toasts.aidToggled(activeCopy.aidLabels[key], nextValue), 'info');
        return persisted;
      });
    },
    [showToast],
  );

  const handleSignIn = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await auth.signInWithGoogle();
      const loadedUser = await api.getMe();
      setUser(loadedUser);
      if (loadedUser.preferredLang && !userToggledLangRef.current) {
        setLang(loadedUser.preferredLang);
      }
      if (loadedUser.preferredPersona && !userToggledPersonaRef.current) {
        setPersona(loadedUser.preferredPersona);
      }
      void refreshGamificationSummary();
      const toastMsg =
        auth.provider === 'firebase'
          ? t.toasts.signedInGoogle(loadedUser.email)
          : t.toasts.signedIn;
      showToast(toastMsg, 'success');
      const target = pendingRouteRef.current ?? DEFAULT_HUB_ROUTE;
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
    scorecardReturnRouteRef.current = null;
    userToggledLangRef.current = false;
    userToggledPersonaRef.current = false;
    void auth.signOut();
    setUser(DEFAULT_USER);
    setGamificationSummary(null);
    clearHubControllerCache(api);
    showToast(t.toasts.signedOut, 'info');
    navigate({ name: 'signin' });
  };

  const handleMissingGame = useCallback(() => {
    showToast(COPY[langRef.current].toasts.routeNotices.missingGame, 'warning');
    navigate(lastPlayRouteRef.current, { replace: true });
  }, [navigate, showToast]);

  const handleMissingModule = useCallback(() => {
    showToast(COPY[langRef.current].toasts.routeNotices.missingModule, 'warning');
    navigate(DEFAULT_ROADMAP_ROUTE, { replace: true });
  }, [navigate, showToast]);

  const handlePulseSaved = () => {
    showToast(t.toasts.pulseSubmitted, 'success');
    navigate(lastPlayRouteRef.current);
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
      scorecardReturnRouteRef.current = null;
      setLastSavedGameId(gameId);
      setUser((prev) => ({ ...prev, latestScores5d: scores5d }));
      if (debriefNotes.length > 0) {
        setDebriefNotesByGameId((prev) => ({ ...prev, [gameId]: debriefNotes }));
      }
      if (move12Capture) {
        setMove12CaptureByGameId((prev) => ({ ...prev, [gameId]: move12Capture }));
      }
      showToast(
        customToast?.message ?? COPY[langRef.current].toasts.gameSaved,
        customToast?.tone ?? 'success',
      );
      navigate(
        initialTab
          ? { name: 'scorecard', gameId, tab: initialTab }
          : { name: 'scorecard', gameId },
      );
    },
    [navigate, showToast],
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

  const isZeroHintContext =
    route.name === 'learn' &&
    (route.moduleId.startsWith('yu_') || route.moduleId === 'st_2_4_6');

  const isAuthenticatedView =
    !requiresFirebaseGate && route.name !== 'signin';

  const appChromeValue = {
    t,
    lang,
    route,
    user,
    gamificationSummary,
    lastPlayRoute: lastPlayRouteRef.current,
    onNavigate: (next: AppRoute) => navigate(next),
    onSelectLang: handleSelectLang,
    onOpenSettings: handleOpenSettings,
    onSignOut: handleSignOut,
  };

  return (
    <>
      {requiresFirebaseGate || route.name === 'signin' ? (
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
      ) : (
        <AppChromeProvider value={appChromeValue}>
          {route.name === 'hub' ? (
        <HubView
          t={t}
          lang={lang}
          user={user}
          api={api}
          gamificationSummary={gamificationSummary}
          onOpenPhase={(phase) => navigate({ name: 'roadmap', phase })}
          onOpenRoadmap={() => navigate(DEFAULT_ROADMAP_ROUTE)}
          onOpenPlay={() => navigate(lastPlayRouteRef.current)}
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
          lastSavedGameId={lastSavedGameId}
          gamificationSummary={gamificationSummary}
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
          onPlayAgain={() => navigate(scorecardReturnRouteRef.current ?? lastPlayRouteRef.current)}
          onBack={(loadedSummary) => {
            if (scorecardReturnRouteRef.current) {
              const target = scorecardReturnRouteRef.current;
              scorecardReturnRouteRef.current = null;
              navigate(target);
              return;
            }
            if (loadedSummary?.mode === 'rapid_training') {
              const tc = loadedSummary.timeControl === '10+5' ? '10+5' : '15+10';
              navigate({
                name: 'play',
                mode: 'rapid_training',
                tc,
                level: loadedSummary.level,
              });
              return;
            }
            if (loadedSummary?.mode === 'sparring') {
              const sparringLevel =
                loadedSummary.level === 2 || loadedSummary.level === 3
                  ? loadedSummary.level
                  : 1;
              navigate({
                name: 'play',
                mode: 'sparring',
                level: sparringLevel,
              });
              return;
            }
            navigate(lastPlayRouteRef.current);
          }}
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
          selectedCycle={route.cycle}
          api={api}
          gamificationSummary={gamificationSummary}
          settingsOpen={isSettingsOpen}
          onSelectPhase={(phase, cycle) =>
            navigate(
              phase === 'phase_5' && cycle !== undefined
                ? { name: 'roadmap', phase, cycle }
                : { name: 'roadmap', phase },
            )
          }
          onOpenModule={(moduleId, tab = 'lesson') =>
            navigate({ name: 'learn', moduleId, tab })
          }
          onOpenMistakeVault={(moduleId) =>
            navigate(moduleId ? { name: 'mistakeVault', moduleId } : { name: 'mistakeVault' })
          }
          onOpenBadges={() => navigate({ name: 'badges', family: 'ALL', rank: 'ALL' })}
          onOpenSettings={handleOpenSettings}
          onToggleLang={handleToggleLang}
          onBackToBoard={() => navigate(lastPlayRouteRef.current)}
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
          onBackToRoadmap={(phase = 'phase_1', cycle) =>
            navigate(
              phase === 'phase_5' && cycle !== undefined
                ? { name: 'roadmap', phase, cycle }
                : { name: 'roadmap', phase },
            )
          }
          onBackToBoard={() => navigate(lastPlayRouteRef.current)}
          onOpenModule={(nextModuleId, nextTab = 'lesson') =>
            navigate({ name: 'learn', moduleId: nextModuleId, tab: nextTab })
          }
          onOpenMistakeVault={(moduleId) =>
            navigate(moduleId ? { name: 'mistakeVault', moduleId } : { name: 'mistakeVault' })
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
          gamificationSummary={gamificationSummary}
          onClearModuleFilter={() => navigate({ name: 'mistakeVault' })}
          onOpenModule={(nextModuleId, nextTab = 'practice') =>
            navigate({ name: 'learn', moduleId: nextModuleId, tab: nextTab })
          }
          onBackToRoadmap={(phase = 'phase_2') => navigate({ name: 'roadmap', phase })}
          onBackToBoard={() => navigate(lastPlayRouteRef.current)}
          onToggleLang={handleToggleLang}
          onOpenSettings={handleOpenSettings}
          onBadgesUnlocked={handleBadgesUnlocked}
          onRefreshGamification={() => void refreshGamificationSummary()}
          onNotify={(msg: string, tone: ToastTone = 'info') => showToast(msg, tone)}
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
          onBackToBoard={() => navigate(lastPlayRouteRef.current)}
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
          onOpenScorecard={(gameId, tab) => {
            scorecardReturnRouteRef.current = stripSettingsParam(route);
            navigate(tab ? { name: 'scorecard', gameId, tab } : { name: 'scorecard', gameId });
          }}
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
          onBackToBoard={() => navigate(lastPlayRouteRef.current)}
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
          onBackToBoard={() => navigate(lastPlayRouteRef.current)}
          onOpenScorecard={(gameId) => {
            scorecardReturnRouteRef.current = stripSettingsParam(route);
            navigate({ name: 'scorecard', gameId });
          }}
          onNotify={(msg: string, tone: ToastTone = 'info') => showToast(msg, tone)}
        />
      )}
        </AppChromeProvider>
      )}
      {isAuthenticatedView && (
        <SettingsModal
          t={t}
          isOpen={isSettingsOpen}
          initialTab={settingsInitialTab}
          initialSettings={effectiveSettings}
          visualAids={visualAids}
          persona={persona}
          isZeroHintContext={isZeroHintContext}
          isSaving={settingsSaving}
          saveError={settingsSaveError}
          onClose={handleCloseSettings}
          onSave={handleSaveSettings}
          onToggleVisualAid={handleToggleVisualAid}
          onSelectPersona={handleSelectPersona}
        />
      )}
      <ToastBanner toast={toast} t={t} onDismiss={dismissToast} />
    </>
  );
}

export default App;
