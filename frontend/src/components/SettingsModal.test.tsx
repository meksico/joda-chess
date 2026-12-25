import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_USER_SETTINGS } from '../domain/gamification';
import { COPY } from '../shared/i18n';
import { DEFAULT_VISUAL_AIDS } from '../shared/types';
import { SettingsModal } from './SettingsModal';

describe('SettingsModal (2-tab layout)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('defaults to Board & Play tab with theme picker, visual aids toggles, and coach persona', async () => {
    const user = userEvent.setup();
    const onToggleVisualAid = vi.fn();
    const onSelectPersona = vi.fn();

    render(
      <SettingsModal
        t={COPY.en}
        isOpen
        initialSettings={DEFAULT_USER_SETTINGS}
        visualAids={DEFAULT_VISUAL_AIDS}
        persona="academy"
        onClose={vi.fn()}
        onSave={vi.fn()}
        onToggleVisualAid={onToggleVisualAid}
        onSelectPersona={onSelectPersona}
      />,
    );

    const boardTab = screen.getByRole('tab', { name: COPY.en.gamification.settingsTabBoard });
    const scheduleTab = screen.getByRole('tab', { name: COPY.en.gamification.settingsTabSchedule });
    expect(boardTab).toHaveAttribute('aria-selected', 'true');
    expect(scheduleTab).toHaveAttribute('aria-selected', 'false');

    expect(screen.getByRole('tabpanel', { name: COPY.en.gamification.settingsTabBoard })).toBeInTheDocument();
    expect(screen.getByText(COPY.en.gamification.settingsVisualAidsZeroHintNote)).toBeInTheDocument();

    const soundToggle = screen.getByRole('button', { name: /Tactile Sound Effects/i });
    expect(soundToggle).toHaveAttribute('aria-pressed', 'true');
    await user.click(soundToggle);
    expect(onToggleVisualAid).toHaveBeenCalledWith('sound');

    const hustlerBtn = screen.getByRole('button', { name: /Park Hustler/i });
    expect(hustlerBtn).toHaveAttribute('aria-pressed', 'false');
    await user.click(hustlerBtn);
    expect(onSelectPersona).toHaveBeenCalledWith('hustler');
  });

  it('switches to Schedule tab or opens directly via initialTab="schedule" and submits settings', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <SettingsModal
        t={COPY.en}
        isOpen
        initialTab="schedule"
        initialSettings={{ ...DEFAULT_USER_SETTINGS, timezone: 'Europe/Kyiv', dailyGoalMin: 30 }}
        visualAids={DEFAULT_VISUAL_AIDS}
        persona="academy"
        onClose={vi.fn()}
        onSave={onSave}
        onToggleVisualAid={vi.fn()}
        onSelectPersona={vi.fn()}
      />,
    );

    const scheduleTab = screen.getByRole('tab', { name: COPY.en.gamification.settingsTabSchedule });
    expect(scheduleTab).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.getByRole('tabpanel', { name: COPY.en.gamification.settingsTabSchedule }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: COPY.en.gamification.settingsSaveBtn }));
    expect(onSave).toHaveBeenCalledWith({
      timezone: 'Europe/Kyiv',
      restDays: DEFAULT_USER_SETTINGS.restDays,
      dailyGoalMin: 30,
      fatigueCapMin: DEFAULT_USER_SETTINGS.fatigueCapMin,
    });
  });

  it('highlights zero-hint note when rendered in a zero-hint context', () => {
    render(
      <SettingsModal
        t={COPY.en}
        isOpen
        isZeroHintContext
        initialSettings={DEFAULT_USER_SETTINGS}
        visualAids={DEFAULT_VISUAL_AIDS}
        persona="academy"
        onClose={vi.fn()}
        onSave={vi.fn()}
        onToggleVisualAid={vi.fn()}
        onSelectPersona={vi.fn()}
      />,
    );

    const note = screen.getByText(COPY.en.gamification.settingsVisualAidsZeroHintNote);
    expect(note).toHaveClass('arena-text-warning');
  });
});
