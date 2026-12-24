import type { ReactNode } from 'react';
import type { LearnTab } from '../shared/routes';
import type { Lang } from '../shared/types';

export interface LearnArenaTopBarProps {
  backRoadmapLabel: string;
  onBackToRoadmap: () => void;
  contextBadge: ReactNode;
  leftAction?: ReactNode;
  rightActions?: ReactNode;
  lang: Lang;
  switchLangAria: string;
  onToggleLang: () => void;
  backBoardLabel: string;
  onBackToBoard: () => void;
  settingsAria?: string;
  onOpenSettings?: () => void;
}

export function LearnArenaTopBar({
  backRoadmapLabel,
  onBackToRoadmap,
  contextBadge,
  leftAction,
  rightActions,
  lang,
  switchLangAria,
  onToggleLang,
  backBoardLabel,
  onBackToBoard,
  settingsAria,
  onOpenSettings,
}: LearnArenaTopBarProps) {
  return (
    <header className="arena-topbar compact-arena-hud">
      <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={onBackToRoadmap}
          className="arena-topbar-pill min-h-[26px] md:min-h-[30px] shrink-0 whitespace-nowrap rounded-full px-2 text-[10px] font-bold"
        >
          {backRoadmapLabel}
        </button>

        <div className="flex min-w-0 items-center gap-1 truncate rounded-full border border-white/15 bg-white/[0.08] px-2 py-0.5 text-[10px] font-bold text-slate-100">
          {contextBadge}
        </div>

        {leftAction && <div className="flex shrink-0 items-center gap-1">{leftAction}</div>}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {rightActions}
        {onOpenSettings && settingsAria && (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={settingsAria}
            title={settingsAria}
            className="arena-topbar-pill min-h-[26px] md:min-h-[30px] shrink-0 rounded-full px-1.5 text-[10px] font-bold"
          >
            <span aria-hidden="true">⚙️</span>
          </button>
        )}
        <button
          type="button"
          onClick={onToggleLang}
          aria-label={switchLangAria}
          className="arena-topbar-pill min-h-[26px] md:min-h-[30px] shrink-0 rounded-full px-1.5 sm:px-2 text-[10px] font-bold"
        >
          {lang.toUpperCase()}
        </button>
        <button
          type="button"
          onClick={onBackToBoard}
          className="arena-topbar-pill min-h-[26px] md:min-h-[30px] shrink-0 whitespace-nowrap rounded-full px-1.5 sm:px-2 text-[10px] font-bold"
        >
          {backBoardLabel}
        </button>
      </div>
    </header>
  );
}

export interface LearnArenaPanelTabsProps {
  activeTab: LearnTab;
  tabsAriaLabel: string;
  lessonLabel: string;
  practiceLabel: string;
  lessonControlsId?: string;
  practiceControlsId?: string;
  practiceTone?: 'practice' | 'purple';
  onChangeTab: (tab: LearnTab) => void;
  rightSlot?: ReactNode;
}

export function LearnArenaPanelTabs({
  activeTab,
  tabsAriaLabel,
  lessonLabel,
  practiceLabel,
  lessonControlsId,
  practiceControlsId,
  practiceTone = 'practice',
  onChangeTab,
  rightSlot,
}: LearnArenaPanelTabsProps) {
  const isLesson = activeTab === 'lesson';
  const activePracticeClass =
    practiceTone === 'purple' ? 'arena-tab--purple' : 'arena-tab--practice';

  return (
    <header className="arena-panel-header compact-coach-header flex h-[38px] shrink-0 items-center justify-between gap-1.5 px-2.5">
      <div
        role="tablist"
        aria-label={tabsAriaLabel}
        className="flex min-w-0 items-center gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={isLesson}
          aria-controls={lessonControlsId}
          onClick={() => onChangeTab('lesson')}
          className={`min-h-[26px] rounded-md px-2 text-[10px] font-bold ${
            isLesson ? 'arena-tab--lesson' : 'arena-tab'
          }`}
        >
          {lessonLabel}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!isLesson}
          aria-controls={practiceControlsId}
          onClick={() => onChangeTab('practice')}
          className={`min-h-[26px] rounded-md px-2 text-[10px] font-bold ${
            !isLesson ? activePracticeClass : 'arena-tab'
          }`}
        >
          {practiceLabel}
        </button>
      </div>

      {rightSlot && <div className="flex shrink-0 items-center gap-1">{rightSlot}</div>}
    </header>
  );
}

export interface AppPageTopBarProps {
  leftSlot: ReactNode;
  rightSlot?: ReactNode;
  lang: Lang;
  switchLangAria: string;
  onToggleLang: () => void;
  settingsAria?: string;
  onOpenSettings?: () => void;
  backBoardLabel?: string;
  onBackToBoard?: () => void;
}

export function AppPageTopBar({
  leftSlot,
  rightSlot,
  lang,
  switchLangAria,
  onToggleLang,
  settingsAria,
  onOpenSettings,
  backBoardLabel,
  onBackToBoard,
}: AppPageTopBarProps) {
  return (
    <header className="arena-topbar compact-arena-hud">
      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">{leftSlot}</div>

      <div className="flex shrink-0 items-center gap-1">
        {rightSlot}
        {onOpenSettings && settingsAria && (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={settingsAria}
            title={settingsAria}
            className="arena-topbar-pill min-h-[26px] md:min-h-[30px] shrink-0 rounded-full px-1.5 text-[10px] font-bold"
          >
            <span aria-hidden="true">⚙️</span>
          </button>
        )}
        <button
          type="button"
          onClick={onToggleLang}
          aria-label={switchLangAria}
          className="arena-topbar-pill min-h-[26px] md:min-h-[30px] shrink-0 rounded-full px-1.5 sm:px-2 text-[10px] font-bold"
        >
          {lang.toUpperCase()}
        </button>
        {onBackToBoard && backBoardLabel && (
          <button
            type="button"
            onClick={onBackToBoard}
            className="arena-topbar-pill min-h-[26px] md:min-h-[30px] shrink-0 whitespace-nowrap rounded-full px-1.5 sm:px-2.5 text-[10px] font-bold"
          >
            {backBoardLabel}
          </button>
        )}
      </div>
    </header>
  );
}
