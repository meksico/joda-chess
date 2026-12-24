import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LearnArenaPanelTabs, LearnArenaTopBar } from './LearnArenaChrome';

describe('LearnArenaChrome', () => {
  it('renders LearnArenaTopBar with dark topbar class, settings, lang, and navigation callbacks', async () => {
    const user = userEvent.setup();
    const onBackToRoadmap = vi.fn();
    const onToggleLang = vi.fn();
    const onBackToBoard = vi.fn();
    const onOpenSettings = vi.fn();

    const { container } = render(
      <LearnArenaTopBar
        backRoadmapLabel="← Roadmap"
        onBackToRoadmap={onBackToRoadmap}
        contextBadge={<span>MG-1.1.1</span>}
        leftAction={<button type="button">Reset</button>}
        rightActions={<button type="button">Vault</button>}
        lang="en"
        switchLangAria="Switch language"
        onToggleLang={onToggleLang}
        backBoardLabel="Back to Board"
        onBackToBoard={onBackToBoard}
        settingsAria="Settings"
        onOpenSettings={onOpenSettings}
      />,
    );

    const header = container.querySelector('header');
    expect(header).toHaveClass('arena-topbar');
    expect(screen.getByText('MG-1.1.1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vault' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '← Roadmap' }));
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: 'Switch language' }));
    await user.click(screen.getByRole('button', { name: 'Back to Board' }));

    expect(onBackToRoadmap).toHaveBeenCalledTimes(1);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    expect(onToggleLang).toHaveBeenCalledTimes(1);
    expect(onBackToBoard).toHaveBeenCalledTimes(1);
  });

  it('renders LearnArenaPanelTabs with tablist a11y attributes, purple tone, and rightSlot', async () => {
    const user = userEvent.setup();
    const onChangeTab = vi.fn();

    render(
      <LearnArenaPanelTabs
        activeTab="practice"
        tabsAriaLabel="Module tabs"
        lessonLabel="Lesson"
        practiceLabel="Practice"
        lessonControlsId="learn-arena__lesson"
        practiceControlsId="learn-arena__practice"
        practiceTone="purple"
        onChangeTab={onChangeTab}
        rightSlot={<span>0 Hints · Exam</span>}
      />,
    );

    expect(screen.getByRole('tablist', { name: 'Module tabs' })).toBeInTheDocument();
    const lessonTab = screen.getByRole('tab', { name: 'Lesson' });
    const practiceTab = screen.getByRole('tab', { name: 'Practice' });

    expect(lessonTab).toHaveAttribute('aria-selected', 'false');
    expect(lessonTab).toHaveAttribute('aria-controls', 'learn-arena__lesson');
    expect(practiceTab).toHaveAttribute('aria-selected', 'true');
    expect(practiceTab).toHaveAttribute('aria-controls', 'learn-arena__practice');
    expect(practiceTab).toHaveClass('arena-tab--purple');
    expect(screen.getByText('0 Hints · Exam')).toBeInTheDocument();

    await user.click(lessonTab);
    expect(onChangeTab).toHaveBeenCalledWith('lesson');
  });
});
