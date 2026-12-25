import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LearnArenaPanelTabs } from './LearnArenaChrome';

describe('LearnArenaChrome', () => {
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
