import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  buildTimezoneOptions,
  DEFAULT_USER_SETTINGS,
  detectBrowserTimezone,
  normalizeIanaTimezone,
  toggleRestDaySelection,
} from '../domain/gamification';
import { useDismissibleOverlay } from '../hooks/useDismissibleOverlay';
import { ANCHORS } from '../shared/anchors';
import {
  BOARD_FRAME_MODES,
  BOARD_THEMES,
  readBoardStylePreference,
  saveBoardStylePreference,
  subscribeBoardStylePreference,
  type BoardFrameMode,
  type BoardStylePreference,
  type BoardThemeId,
} from '../shared/boardThemes';
import type { CopyDictionary } from '../shared/i18n';
import type { UserSettings, UserSettingsPatch } from '../shared/types';

export interface SettingsModalProps {
  t: CopyDictionary;
  isOpen: boolean;
  initialSettings?: UserSettings | null;
  isSaving?: boolean;
  saveError?: string | null;
  onClose: () => void;
  onSave: (patch: Required<UserSettingsPatch>) => Promise<void> | void;
}

const DAILY_GOAL_PRESETS: readonly number[] = [15, 20, 30, 45, 60] as const;

export function SettingsModal({
  t,
  isOpen,
  initialSettings,
  isSaving = false,
  saveError = null,
  onClose,
  onSave,
}: SettingsModalProps) {
  const effectiveInitial = initialSettings ?? DEFAULT_USER_SETTINGS;
  const [timezone, setTimezone] = useState<string>(
    normalizeIanaTimezone(effectiveInitial.timezone) ?? 'UTC',
  );
  const [restDays, setRestDays] = useState<number[]>([...effectiveInitial.restDays]);
  const [dailyGoalMin, setDailyGoalMin] = useState<number>(effectiveInitial.dailyGoalMin);
  const [fatigueCapMin, setFatigueCapMin] = useState<number>(effectiveInitial.fatigueCapMin);
  const [restDayNotice, setRestDayNotice] = useState<'min' | 'max' | null>(null);
  const [boardStyle, setBoardStyle] = useState<BoardStylePreference>(() =>
    readBoardStylePreference(),
  );

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const browserTimezone = useMemo(() => detectBrowserTimezone(), []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const src = initialSettings ?? DEFAULT_USER_SETTINGS;
    setTimezone(normalizeIanaTimezone(src.timezone) ?? 'UTC');
    setRestDays([...src.restDays].sort((a, b) => a - b));
    setDailyGoalMin(src.dailyGoalMin);
    setFatigueCapMin(src.fatigueCapMin);
    setRestDayNotice(null);
    setBoardStyle(readBoardStylePreference());
  }, [isOpen, initialSettings]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    return subscribeBoardStylePreference(setBoardStyle);
  }, [isOpen]);

  useDismissibleOverlay({
    isOpen,
    onClose: () => {
      if (!isSaving) {
        onClose();
      }
    },
    containerRef: dialogRef,
  });

  const timezoneOptions = useMemo(
    () => buildTimezoneOptions(timezone, browserTimezone),
    [timezone, browserTimezone],
  );

  if (!isOpen) {
    return null;
  }

  const g = t.gamification;

  const handleSelectBoardTheme = (theme: BoardThemeId) => {
    setBoardStyle(saveBoardStylePreference({ theme }));
  };

  const handleSelectBoardFrame = (frame: BoardFrameMode) => {
    setBoardStyle(saveBoardStylePreference({ frame }));
  };

  const handleToggleRestDay = (dayIndex: number) => {
    const result = toggleRestDaySelection(restDays, dayIndex);
    setRestDays(result.nextDays);
    setRestDayNotice(result.error);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) {
      return;
    }
    const safeGoal = Math.max(5, Math.min(180, Math.round(dailyGoalMin) || 20));
    const safeCap = Math.max(30, Math.min(240, Math.round(fatigueCapMin) || 90));
    const safeRestDays = restDays.length >= 1 && restDays.length <= 2 ? restDays : [6];
    void onSave({
      timezone: normalizeIanaTimezone(timezone) ?? 'UTC',
      restDays: [...safeRestDays].sort((a, b) => a - b),
      dailyGoalMin: safeGoal,
      fatigueCapMin: safeCap,
    });
  };

  return (
    <div className="arena-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-2">
      <div
        ref={dialogRef}
        id={ANCHORS.settingsModal}
        role="dialog"
        aria-modal="true"
        aria-label={g.settingsModalAria}
        className="arena-modal-card flex max-h-[calc(100dvh-1rem)] w-full max-w-md flex-col gap-2.5 overflow-y-auto rounded-2xl p-3"
      >
        <div className="arena-divider flex items-center justify-between gap-2 border-b pb-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span aria-hidden="true">⚙️</span>
            <h2 className="arena-text m-0 truncate text-sm font-extrabold">
              {g.settingsModalTitle}
            </h2>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label={g.closeSettingsAria}
            className="arena-btn inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold disabled:opacity-60"
          >
            ✕
          </button>
        </div>

        <section
          id={ANCHORS.settingsModalBoardStyle}
          aria-label={g.settingsBoardStyleTitle}
          className="arena-divider flex flex-col gap-2 border-b pb-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="arena-text-soft text-[11px] font-bold">{g.settingsBoardStyleTitle}</span>
            <div
              id={ANCHORS.settingsModalBoardFrame}
              role="group"
              aria-label={g.settingsBoardFrameLabel}
              className="arena-surface-subtle inline-flex items-center gap-1 rounded-lg p-0.5"
            >
              {BOARD_FRAME_MODES.map((mode) => {
                const active = boardStyle.frame === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={active}
                    data-board-frame-option={mode}
                    onClick={() => handleSelectBoardFrame(mode)}
                    className={`min-h-[26px] rounded-md px-2 text-[10px] font-bold transition-colors ${
                      active ? 'arena-chip--selected' : 'arena-chip border-transparent bg-transparent'
                    }`}
                  >
                    {g.settingsBoardFrameLabels[mode]}
                  </button>
                );
              })}
            </div>
          </div>

          <fieldset id={ANCHORS.settingsModalBoardThemes} className="m-0 border-0 p-0">
            <legend className="sr-only">{g.settingsBoardThemesLabel}</legend>
            <div className="grid grid-cols-3 gap-1.5">
              {BOARD_THEMES.map((meta) => {
                const selected = boardStyle.theme === meta.id;
                const label = g.settingsBoardThemeLabels[meta.id];
                return (
                  <button
                    key={meta.id}
                    type="button"
                    aria-pressed={selected}
                    data-board-theme-option={meta.id}
                    title={label}
                    onClick={() => handleSelectBoardTheme(meta.id)}
                    className={`flex min-h-[34px] min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-left transition-colors ${
                      selected ? 'arena-chip--selected' : 'arena-option-card'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="inline-grid h-5 w-5 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-[4px] border-2"
                      style={{
                        borderColor:
                          boardStyle.frame === 'tray' ? meta.swatches.frame : meta.swatches.lip,
                        boxShadow: `0 2px 0 ${meta.swatches.lip}`,
                      }}
                    >
                      <span style={{ backgroundColor: meta.swatches.light }} />
                      <span style={{ backgroundColor: meta.swatches.dark }} />
                      <span style={{ backgroundColor: meta.swatches.dark }} />
                      <span style={{ backgroundColor: meta.swatches.light }} />
                    </span>
                    <span className="min-w-0 truncate text-[10px] font-bold leading-tight">
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <p className="arena-text-muted m-0 text-[10px]">{g.settingsBoardStyleHint}</p>
        </section>

        <form
          id={ANCHORS.settingsModalForm}
          onSubmit={handleSubmit}
          className="flex flex-col gap-2.5"
        >
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={ANCHORS.settingsModalTimezone}
                className="arena-text-soft text-[11px] font-bold"
              >
                {g.settingsTimezoneLabel}
              </label>
              {browserTimezone && browserTimezone !== timezone && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setTimezone(browserTimezone)}
                  className="arena-btn--accent rounded px-1.5 py-0.5 text-[10px] font-bold disabled:opacity-60"
                >
                  {g.settingsDetectTzBtn} ({browserTimezone})
                </button>
              )}
            </div>
            <select
              id={ANCHORS.settingsModalTimezone}
              value={timezone}
              disabled={isSaving}
              onChange={(event) => setTimezone(event.target.value)}
              className="arena-input min-h-[34px] w-full rounded-lg px-2.5 text-xs font-semibold"
            >
              {timezoneOptions.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
            <p className="arena-text-muted m-0 text-[10px]">{g.settingsTimezoneHint}</p>
          </div>

          <fieldset
            id={ANCHORS.settingsModalRestDays}
            className="m-0 flex flex-col gap-1 border-0 p-0"
          >
            <legend className="arena-text-soft mb-1 text-[11px] font-bold">
              {g.settingsRestDaysLabel}
            </legend>
            <div className="grid grid-cols-7 gap-1">
              {g.weekdayShortNames.map((shortLabel, idx) => {
                const selected = restDays.includes(idx);
                return (
                  <button
                    key={shortLabel}
                    type="button"
                    disabled={isSaving}
                    aria-pressed={selected}
                    aria-label={g.weekdayFullNames[idx]}
                    onClick={() => handleToggleRestDay(idx)}
                    className={`min-h-[32px] rounded-lg px-1 text-[11px] font-bold transition-colors ${
                      selected ? 'arena-btn--active-success' : 'arena-chip'
                    }`}
                  >
                    {shortLabel}
                  </button>
                );
              })}
            </div>
            <p className="arena-text-muted m-0 text-[10px]">{g.settingsRestDaysHint}</p>
            {restDayNotice && (
              <p role="alert" className="arena-text-warning m-0 text-[10px] font-semibold">
                {restDayNotice === 'min'
                  ? g.settingsRestDaysMinError
                  : g.settingsRestDaysMaxError}
              </p>
            )}
          </fieldset>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label
                htmlFor={ANCHORS.settingsModalDailyGoal}
                className="arena-text-soft text-[11px] font-bold"
              >
                {g.settingsDailyGoalLabel}
              </label>
              <input
                id={ANCHORS.settingsModalDailyGoal}
                type="number"
                min={5}
                max={180}
                step={5}
                disabled={isSaving}
                value={dailyGoalMin}
                onChange={(event) => setDailyGoalMin(Number(event.target.value))}
                className="arena-input min-h-[34px] w-full rounded-lg px-2.5 text-xs font-semibold"
              />
              <div className="flex flex-wrap gap-1">
                {DAILY_GOAL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isSaving}
                    aria-pressed={dailyGoalMin === preset}
                    onClick={() => setDailyGoalMin(preset)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      dailyGoalMin === preset ? 'arena-chip--selected' : 'arena-chip'
                    }`}
                  >
                    {preset}m
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor={ANCHORS.settingsModalFatigueCap}
                className="arena-text-soft text-[11px] font-bold"
              >
                {g.settingsFatigueCapLabel}
              </label>
              <input
                id={ANCHORS.settingsModalFatigueCap}
                type="number"
                min={30}
                max={240}
                step={15}
                disabled={isSaving}
                value={fatigueCapMin}
                onChange={(event) => setFatigueCapMin(Number(event.target.value))}
                className="arena-input min-h-[34px] w-full rounded-lg px-2.5 text-xs font-semibold"
              />
              <p className="arena-text-muted m-0 text-[10px]">{g.settingsFatigueCapHint}</p>
            </div>
          </div>

          {saveError && (
            <p
              role="alert"
              className="arena-card--danger m-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold"
            >
              {saveError}
            </p>
          )}

          <div className="arena-divider flex items-center justify-end gap-2 border-t pt-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="arena-btn min-h-[32px] rounded-lg px-3 text-xs font-bold disabled:opacity-60"
            >
              {g.settingsCancelBtn}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              aria-busy={isSaving}
              className="arena-btn--primary min-h-[32px] rounded-lg px-3.5 text-xs font-extrabold disabled:opacity-60"
            >
              {isSaving ? g.settingsSavingBtn : g.settingsSaveBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
