import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { DEFAULT_USER_SETTINGS } from '../domain/gamification';
import { useDismissibleOverlay } from '../hooks/useDismissibleOverlay';
import { ANCHORS } from '../shared/anchors';
import { COPY, type CopyDictionary } from '../shared/i18n';
import { DEFAULT_PLAY_ROUTE, type AppRoute } from '../shared/routes';
import type { GamificationSummaryResponse, Lang, UserSession } from '../shared/types';
import { APP_VERSION } from '../shared/version';
import type { SettingsTab } from './SettingsModal';
import { StreakHudPill } from './StreakHudPill';

export interface AppChromeContextValue {
  t: CopyDictionary;
  lang: Lang;
  route: AppRoute;
  user: UserSession;
  gamificationSummary: GamificationSummaryResponse | null;
  lastPlayRoute: Extract<AppRoute, { name: 'play' }>;
  onNavigate: (next: AppRoute) => void;
  onSelectLang: (nextLang: Lang) => void;
  onOpenSettings: (tab?: SettingsTab) => void;
  onSignOut: () => void;
}

const FALLBACK_USER: UserSession = {
  uid: 'dev-local-player',
  email: 'player@jodachess.local',
  displayName: 'Local Tester',
  isAdmin: false,
  settings: DEFAULT_USER_SETTINGS,
};

const AppChromeContext = createContext<AppChromeContextValue | null>(null);

export function AppChromeProvider({
  value,
  children,
}: {
  value: AppChromeContextValue;
  children: ReactNode;
}) {
  return <AppChromeContext.Provider value={value}>{children}</AppChromeContext.Provider>;
}

export function useAppChrome(): AppChromeContextValue | null {
  return useContext(AppChromeContext);
}

export interface AppTopBarProps {
  id?: string;
  leftSlot: ReactNode;
  t?: CopyDictionary;
  lang?: Lang;
  route?: AppRoute;
  user?: UserSession;
  gamificationSummary?: GamificationSummaryResponse | null;
  lastPlayRoute?: Extract<AppRoute, { name: 'play' }>;
  onNavigate?: (next: AppRoute) => void;
  onSelectLang?: (nextLang: Lang) => void;
  onToggleLang?: () => void;
  onOpenSettings?: (tab?: SettingsTab) => void;
  onSignOut?: () => void;
}

const NOOP = () => {};

function buildRouteKey(route: AppRoute): string {
  switch (route.name) {
    case 'play':
      return route.mode === 'rapid_training'
        ? `play:${route.mode}:${route.tc}:${route.level}`
        : `play:${route.mode}:${route.level}`;
    case 'learn':
      return `learn:${route.moduleId}:${route.tab}`;
    case 'roadmap':
      return `roadmap:${route.phase}:${route.cycle ?? ''}`;
    case 'mistakeVault':
      return `mistakeVault:${route.moduleId ?? ''}`;
    case 'scorecard':
      return `scorecard:${route.gameId}:${route.tab ?? ''}`;
    case 'badges':
      return `badges:${route.family}:${route.rank}`;
    case 'diary':
      return `diary:${route.mode}:${route.imbalance ?? ''}:${String(Boolean(route.qualifiedOnly))}`;
    case 'admin':
      return `admin:${route.filter}`;
    case 'signin':
      return 'signin';
  }
}

export function AppTopBar({
  id,
  leftSlot,
  t,
  lang,
  route,
  user,
  gamificationSummary,
  lastPlayRoute,
  onNavigate,
  onSelectLang,
  onToggleLang,
  onOpenSettings,
  onSignOut,
}: AppTopBarProps) {
  const ctx = useAppChrome();
  const effectiveLang: Lang = lang ?? ctx?.lang ?? 'en';
  const effectiveT: CopyDictionary = t ?? ctx?.t ?? COPY[effectiveLang];
  const effectiveRoute: AppRoute = route ?? ctx?.route ?? DEFAULT_PLAY_ROUTE;
  const effectiveUser: UserSession = user ?? ctx?.user ?? FALLBACK_USER;
  const effectiveSummary: GamificationSummaryResponse | null =
    gamificationSummary !== undefined ? gamificationSummary : (ctx?.gamificationSummary ?? null);
  const effectiveLastPlay: Extract<AppRoute, { name: 'play' }> =
    lastPlayRoute ??
    ctx?.lastPlayRoute ??
    (DEFAULT_PLAY_ROUTE as Extract<AppRoute, { name: 'play' }>);
  const effectiveOnNavigate = onNavigate ?? ctx?.onNavigate ?? NOOP;
  const effectiveOnOpenSettings = onOpenSettings ?? ctx?.onOpenSettings;
  const effectiveOnSignOut = onSignOut ?? ctx?.onSignOut ?? NOOP;

  const handleLanguagePick = (nextLang: Lang) => {
    if (nextLang === effectiveLang) {
      return;
    }
    if (onSelectLang) {
      onSelectLang(nextLang);
    } else if (ctx?.onSelectLang) {
      ctx.onSelectLang(nextLang);
    } else if (onToggleLang) {
      onToggleLang();
    }
  };

  const [menuOpen, setMenuOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  useDismissibleOverlay({
    isOpen: menuOpen,
    onClose: closeMenu,
    containerRef: popoverRef,
    triggerRef,
  });

  const routeKey = buildRouteKey(effectiveRoute);
  const prevRouteKeyRef = useRef(routeKey);
  useEffect(() => {
    if (prevRouteKeyRef.current !== routeKey) {
      prevRouteKeyRef.current = routeKey;
      setMenuOpen(false);
    }
  }, [routeKey]);

  const isPlayActive = effectiveRoute.name === 'play';
  const isRoadmapActive =
    effectiveRoute.name === 'roadmap' || effectiveRoute.name === 'learn';
  const isMistakeVaultActive = effectiveRoute.name === 'mistakeVault';
  const isDiaryActive = effectiveRoute.name === 'diary';
  const isBadgesActive = effectiveRoute.name === 'badges';
  const isAdminActive = effectiveRoute.name === 'admin';

  const navItemClass = (active: boolean) =>
    active
      ? 'arena-btn--primary rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold'
      : 'arena-btn rounded-lg px-2.5 py-1.5 text-left text-[11px] font-semibold';

  const go = (next: AppRoute) => {
    closeMenu();
    effectiveOnNavigate(next);
  };

  return (
    <>
      <header id={id ?? ANCHORS.appTopbar} className="arena-topbar compact-arena-hud">
        <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-1.5">{leftSlot}</div>

        <div className="flex shrink-0 items-center gap-1">
          <StreakHudPill
            t={effectiveT}
            summary={effectiveSummary}
            onOpenBadges={() => effectiveOnNavigate({ name: 'badges', family: 'ALL', rank: 'ALL' })}
            onOpenSettings={() => effectiveOnOpenSettings?.('schedule')}
          />
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls={ANCHORS.accountMenuPopover}
            aria-label={effectiveT.accountMenuAria}
            className="arena-topbar-pill min-h-[26px] md:min-h-[30px] rounded-full px-2 text-[10px] font-bold"
          >
            ☰
          </button>
        </div>
      </header>

      {menuOpen && (
        <div
          ref={popoverRef}
          id={ANCHORS.accountMenuPopover}
          role="dialog"
          aria-label={effectiveT.accountMenuAria}
          className="arena-popover-card fixed top-[38px] md:top-[48px] right-2 z-40 flex max-h-[calc(100dvh-2.75rem)] w-56 max-w-[calc(100vw-1rem)] flex-col gap-1 overflow-y-auto rounded-xl p-2.5"
        >
          {/* Group 1: Core play & training */}
          <button
            type="button"
            onClick={() => go(effectiveLastPlay)}
            aria-current={isPlayActive ? 'page' : undefined}
            className={navItemClass(isPlayActive)}
          >
            ♟️ {effectiveT.navPlay}
          </button>
          <button
            type="button"
            onClick={() => go({ name: 'roadmap', phase: 'phase_1' })}
            aria-current={isRoadmapActive ? 'page' : undefined}
            className={navItemClass(isRoadmapActive)}
          >
            🗺️ {effectiveT.navRoadmap}
          </button>
          <button
            type="button"
            onClick={() => go({ name: 'mistakeVault' })}
            aria-current={isMistakeVaultActive ? 'page' : undefined}
            className={navItemClass(isMistakeVaultActive)}
          >
            🗂 {effectiveT.navMistakeVault}
          </button>

          <hr className="my-0.5 border-current/15" />

          {/* Group 2: Progress & journal */}
          <button
            type="button"
            onClick={() => go({ name: 'diary', mode: 'all' })}
            aria-current={isDiaryActive ? 'page' : undefined}
            className={navItemClass(isDiaryActive)}
          >
            {effectiveT.diary.navDiary}
          </button>
          <button
            type="button"
            onClick={() => go({ name: 'badges', family: 'ALL', rank: 'ALL' })}
            aria-current={isBadgesActive ? 'page' : undefined}
            className={navItemClass(isBadgesActive)}
          >
            {effectiveT.gamification.navBadges}
          </button>

          <hr className="my-0.5 border-current/15" />

          {/* Group 3: Preferences & admin */}
          {effectiveOnOpenSettings && (
            <button
              type="button"
              onClick={() => {
                closeMenu();
                effectiveOnOpenSettings('board');
              }}
              className="arena-btn rounded-lg px-2.5 py-1.5 text-left text-[11px] font-semibold"
            >
              {effectiveT.gamification.navSettings}
            </button>
          )}
          <div className="arena-surface-subtle flex items-center justify-between gap-2 rounded-lg px-2.5 py-1">
            <span className="arena-text-soft text-[11px] font-semibold">
              {effectiveT.menuLangLabel}
            </span>
            <div
              role="group"
              aria-label={effectiveT.switchLangAria}
              className="flex items-center gap-0.5"
            >
              {(['en', 'uk'] as const).map((code) => {
                const active = effectiveLang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleLanguagePick(code)}
                    className={`min-h-[24px] rounded-md px-2 text-[10px] font-bold ${
                      active ? 'arena-btn--primary' : 'arena-btn'
                    }`}
                  >
                    {code.toUpperCase()}
                  </button>
                );
              })}
            </div>
          </div>
          {effectiveUser.isAdmin && (
            <button
              type="button"
              onClick={() => go({ name: 'admin', filter: 'all' })}
              aria-current={isAdminActive ? 'page' : undefined}
              className={navItemClass(isAdminActive)}
            >
              🛡️ {effectiveT.navAdmin}
            </button>
          )}

          <hr className="my-0.5 border-current/15" />

          {/* Group 4: Account footer */}
          <div className="arena-text flex items-center justify-between gap-2 px-0.5 text-[11px] font-bold">
            <span className="truncate">{effectiveUser.email}</span>
            <button
              type="button"
              onClick={closeMenu}
              aria-label={effectiveT.closeAccountMenuAria}
              className="arena-btn rounded-md px-2 py-0.5 text-[10px] font-bold"
            >
              ✕
            </button>
          </div>
          <div className="arena-text-muted px-0.5 text-[10px] font-semibold">
            JodaChess v{APP_VERSION}
          </div>
          <button
            type="button"
            onClick={() => {
              closeMenu();
              effectiveOnSignOut();
            }}
            className="arena-btn--danger rounded-lg px-2.5 py-1.5 text-left text-[11px] font-semibold"
          >
            {effectiveT.navSignout}
          </button>
        </div>
      )}
    </>
  );
}
