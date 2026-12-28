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
import { deriveAvatarInitials } from '../domain/hubStats';
import { ANCHORS } from '../shared/anchors';
import { COPY, type CopyDictionary } from '../shared/i18n';
import { DEFAULT_PLAY_ROUTE, type AppRoute } from '../shared/routes';
import type { GamificationSummaryResponse, Lang, UserSession } from '../shared/types';
import { APP_VERSION } from '../shared/version';
import { EditorialModal } from './EditorialModal';
import type { SettingsTab } from './SettingsModal';
import { StreakHudPill } from './StreakHudPill';
import { UiIcon } from './UiIcon';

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

export type AppTopBarVariant =
  | 'default'
  | 'editorial-hub'
  | 'editorial-roadmap'
  | 'editorial-game';

export interface AppTopBarProps {
  id?: string;
  variant?: AppTopBarVariant;
  leftSlot?: ReactNode;
  rightSlot?: ReactNode;
  title?: ReactNode;
  subtitle?: ReactNode;
  onBack?: () => void;
  backAriaLabel?: string;
  showMenuButton?: boolean;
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
    case 'hub':
      return 'hub';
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
  variant = 'default',
  leftSlot,
  rightSlot,
  title,
  subtitle,
  onBack,
  backAriaLabel,
  showMenuButton = true,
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

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  const routeKey = buildRouteKey(effectiveRoute);
  const prevRouteKeyRef = useRef(routeKey);
  useEffect(() => {
    if (prevRouteKeyRef.current !== routeKey) {
      prevRouteKeyRef.current = routeKey;
      setMenuOpen(false);
    }
  }, [routeKey]);

  const isHubActive = effectiveRoute.name === 'hub';
  const isPlayActive = effectiveRoute.name === 'play';
  const isRoadmapActive =
    effectiveRoute.name === 'roadmap' || effectiveRoute.name === 'learn';
  const isMistakeVaultActive = effectiveRoute.name === 'mistakeVault';
  const isDiaryActive = effectiveRoute.name === 'diary';
  const isBadgesActive = effectiveRoute.name === 'badges';
  const isAdminActive = effectiveRoute.name === 'admin';

  const navItemClass = (active: boolean) =>
    active ? 'arena-btn--primary editorial-menu-item' : 'arena-btn editorial-menu-item';

  const go = (next: AppRoute) => {
    closeMenu();
    effectiveOnNavigate(next);
  };

  const avatarLabel = effectiveUser.displayName?.trim() || effectiveUser.email;
  const avatarInitials = deriveAvatarInitials(effectiveUser.displayName, effectiveUser.email);

  const renderHeader = () => {
    if (variant === 'editorial-hub') {
      return (
        <header
          id={id ?? ANCHORS.appTopbar}
          data-topbar-variant="editorial-hub"
          className="arena-topbar editorial-topbar editorial-topbar--hub"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {leftSlot ?? (
              <>
                <span className="editorial-brand-mark" aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="currentColor"
                    focusable="false"
                  >
                    <path d="M3 18h18v2H3v-2Zm0-11 4.5 4L12 5l4.5 6L21 7l-1.8 9H4.8L3 7Z" />
                  </svg>
                </span>
                <span className="editorial-brand-title">{effectiveT.editorial.brandTitle}</span>
              </>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <StreakHudPill
              variant="editorial"
              t={effectiveT}
              summary={effectiveSummary}
              onOpenBadges={() =>
                effectiveOnNavigate({ name: 'badges', family: 'ALL', rank: 'ALL' })
              }
              onOpenSettings={() => effectiveOnOpenSettings?.('schedule')}
            />
            <button
              ref={triggerRef}
              type="button"
              data-testid="editorial-avatar-btn"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-controls={ANCHORS.accountMenuPopover}
              aria-label={effectiveT.editorial.avatarMenuAria(avatarLabel)}
              className="editorial-avatar-btn"
            >
              {avatarInitials}
            </button>
          </div>
        </header>
      );
    }

    if (variant === 'editorial-roadmap' || variant === 'editorial-game') {
      const modifier =
        variant === 'editorial-roadmap' ? 'editorial-topbar--roadmap' : 'editorial-topbar--game';
      return (
        <header
          id={id ?? ANCHORS.appTopbar}
          data-topbar-variant={variant}
          className={`arena-topbar editorial-topbar ${modifier}`}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label={backAriaLabel ?? effectiveT.editorial.backToHubAria}
                className="editorial-back-btn"
              >
                ←
              </button>
            )}
            {leftSlot ?? (
              <div className="flex min-w-0 flex-col justify-center">
                {title !== undefined && <div className="editorial-header-title">{title}</div>}
                {subtitle !== undefined && (
                  <div className="editorial-header-subtitle">{subtitle}</div>
                )}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {rightSlot}
            {showMenuButton && (
              <button
                ref={triggerRef}
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-controls={ANCHORS.accountMenuPopover}
                aria-label={effectiveT.accountMenuAria}
                className="editorial-menu-btn"
              >
                ☰
              </button>
            )}
          </div>
        </header>
      );
    }

    return (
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
    );
  };

  return (
    <>
      {renderHeader()}

      <EditorialModal
        isOpen={menuOpen}
        onClose={closeMenu}
        dialogId={ANCHORS.accountMenuPopover}
        title={effectiveT.accountMenuAria}
        ariaLabel={effectiveT.accountMenuAria}
        closeAriaLabel={effectiveT.closeAccountMenuAria}
        triggerRef={triggerRef}
        size="sm"
      >
        <div className="editorial-menu-list">
          {/* Group 1: Core play & training */}
          <button
            type="button"
            onClick={() => go({ name: 'hub' })}
            aria-current={isHubActive ? 'page' : undefined}
            className={navItemClass(isHubActive)}
          >
            <UiIcon size="md" name="bank" />
            <span>{effectiveT.editorial.navHub}</span>
          </button>
          <button
            type="button"
            onClick={() => go(effectiveLastPlay)}
            aria-current={isPlayActive ? 'page' : undefined}
            className={navItemClass(isPlayActive)}
          >
            <UiIcon size="md" name="chess-pawn" />
            <span>{effectiveT.navPlay}</span>
          </button>
          <button
            type="button"
            onClick={() => go({ name: 'roadmap', phase: 'phase_1' })}
            aria-current={isRoadmapActive ? 'page' : undefined}
            className={navItemClass(isRoadmapActive)}
          >
            <UiIcon size="md" name="roadmap" />
            <span>{effectiveT.navRoadmap}</span>
          </button>
          <button
            type="button"
            onClick={() => go({ name: 'mistakeVault' })}
            aria-current={isMistakeVaultActive ? 'page' : undefined}
            className={navItemClass(isMistakeVaultActive)}
          >
            <UiIcon size="md" name="vault" />
            <span>{effectiveT.navMistakeVault}</span>
          </button>

          <hr className="editorial-menu-sep" />

          {/* Group 2: Progress & journal */}
          <button
            type="button"
            onClick={() => go({ name: 'diary', mode: 'all' })}
            aria-current={isDiaryActive ? 'page' : undefined}
            className={navItemClass(isDiaryActive)}
          >
            <UiIcon size="md" name="notebook" />
            <span>{effectiveT.diary.navDiary}</span>
          </button>
          <button
            type="button"
            onClick={() => go({ name: 'badges', family: 'ALL', rank: 'ALL' })}
            aria-current={isBadgesActive ? 'page' : undefined}
            className={navItemClass(isBadgesActive)}
          >
            <UiIcon size="md" name="medal" />
            <span>{effectiveT.gamification.navBadges}</span>
          </button>

          <hr className="editorial-menu-sep" />

          {/* Group 3: Preferences & admin */}
          {effectiveOnOpenSettings && (
            <button
              type="button"
              onClick={() => {
                closeMenu();
                effectiveOnOpenSettings('board');
              }}
              className="arena-btn editorial-menu-item"
            >
              <UiIcon size="md" name="settings" />
              <span>{effectiveT.gamification.navSettings}</span>
            </button>
          )}
          <div className="editorial-menu-lang-row">
            <span className="arena-text-soft text-xs font-semibold">
              {effectiveT.menuLangLabel}
            </span>
            <div
              role="group"
              aria-label={effectiveT.switchLangAria}
              className="editorial-menu-lang-group"
            >
              {(['en', 'uk'] as const).map((code) => {
                const active = effectiveLang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleLanguagePick(code)}
                    className={`editorial-menu-lang-btn ${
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
              <UiIcon size="md" name="shield" />
              <span>{effectiveT.navAdmin}</span>
            </button>
          )}

          <hr className="editorial-menu-sep" />

          {/* Group 4: Account footer */}
          <div className="flex flex-col gap-0.5 px-1 py-0.5">
            <span className="arena-text truncate text-xs font-bold">{effectiveUser.email}</span>
            <span className="arena-text-muted text-[10.5px] font-semibold editorial-tabular">
              JodaChess v{APP_VERSION}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              closeMenu();
              effectiveOnSignOut();
            }}
            className="arena-btn--danger editorial-menu-item"
          >
            {effectiveT.navSignout}
          </button>
          <a
            href="https://www.flaticon.com/uicons"
            target="_blank"
            rel="noopener noreferrer"
            className="editorial-menu-attribution"
          >
            Uicons by Flaticon
          </a>
        </div>
      </EditorialModal>
    </>
  );
}
