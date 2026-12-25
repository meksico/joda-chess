import type { ReactNode } from 'react';
import type { LearnTab } from '../shared/routes';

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
