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
    expect(boardTab.querySelector('.fi-ts-palette')).not.toBeNull();
    expect(scheduleTab.querySelector('.fi-ts-calendar')).not.toBeNull();
    expect(screen.getByRole('dialog').querySelector('.fi-ts-settings')).not.toBeNull();

    expect(screen.getByRole('tabpanel', { name: COPY.en.gamification.settingsTabBoard })).toBeInTheDocument();
    expect(screen.getByText(COPY.en.gamification.settingsVisualAidsZeroHintNote)).toBeInTheDocument();

    const soundToggle = screen.getByRole('button', { name: /Tactile Sound Effects/i });
    expect(soundToggle).toHaveAttribute('aria-pressed', 'true');
    await user.click(soundToggle);
    expect(onToggleVisualAid).toHaveBeenCalledWith('sound');

    const academyBtn = screen.getByRole('button', { name: /Academy Coach/i });
    const hustlerBtn = screen.getByRole('button', { name: /Park Hustler/i });
    expect(academyBtn.querySelector('.fi-ts-graduation-cap')).not.toBeNull();
    expect(hustlerBtn.querySelector('.fi-ts-sunglasses')).not.toBeNull();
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

  it('enforces editorial 0px chrome, segmented tabs, and tabular numeric inputs (#158)', () => {
    const { container } = render(
      <SettingsModal
        t={COPY.en}
        isOpen
        initialTab="schedule"
        initialSettings={DEFAULT_USER_SETTINGS}
        visualAids={DEFAULT_VISUAL_AIDS}
        persona="academy"
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    const modal = container.querySelector('#settings-modal');
    expect(modal).toHaveClass('editorial-modal', 'editorial-settings-modal');
    expect(modal?.querySelector('.editorial-segmented')).not.toBeNull();
    expect(modal?.querySelector('h2')).toHaveClass('editorial-display');
    expect(modal?.querySelector('#settings-modal__daily-goal')).toHaveClass('editorial-tabular');
    expect(modal?.querySelector('#settings-modal__fatigue-cap')).toHaveClass('editorial-tabular');
    expect(modal?.innerHTML).not.toMatch(/\brounded(?:-[a-z0-9[\]]+)?\b/);
  });
});
