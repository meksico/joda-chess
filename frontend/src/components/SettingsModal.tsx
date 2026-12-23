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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-2">
      <div
        ref={dialogRef}
        id={ANCHORS.settingsModal}
        role="dialog"
        aria-modal="true"
        aria-label={g.settingsModalAria}
        className="flex max-h-[calc(100dvh-1rem)] w-full max-w-md flex-col gap-2.5 overflow-y-auto rounded-2xl border border-sky-400/70 bg-slate-900 p-3 text-slate-100 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span aria-hidden="true">⚙️</span>
            <h2 className="m-0 truncate text-sm font-extrabold text-slate-50">
              {g.settingsModalTitle}
            </h2>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label={g.closeSettingsAria}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-600 bg-slate-800 text-xs font-bold text-slate-100 hover:bg-slate-700 disabled:opacity-60"
          >
            ✕
          </button>
        </div>

        <section
          id={ANCHORS.settingsModalBoardStyle}
          aria-label={g.settingsBoardStyleTitle}
          className="flex flex-col gap-2 border-b border-slate-800 pb-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-slate-200">{g.settingsBoardStyleTitle}</span>
            <div
              id={ANCHORS.settingsModalBoardFrame}
              role="group"
              aria-label={g.settingsBoardFrameLabel}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950/60 p-0.5"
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
                    className={`min-h-[26px] rounded-md border px-2 text-[10px] font-bold transition-colors ${
                      active
                        ? 'border-sky-400/70 bg-sky-500/25 text-sky-100'
                        : 'border-transparent text-slate-300 hover:bg-slate-800'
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
                    className={`flex min-h-[34px] min-w-0 items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left transition-colors ${
                      selected
                        ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                        : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:border-slate-500 hover:bg-slate-700/80'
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

          <p className="m-0 text-[10px] text-slate-400">{g.settingsBoardStyleHint}</p>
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
                className="text-[11px] font-bold text-slate-200"
              >
                {g.settingsTimezoneLabel}
              </label>
              {browserTimezone && browserTimezone !== timezone && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setTimezone(browserTimezone)}
                  className="rounded border border-sky-500/50 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-sky-500/25"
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
              className="min-h-[34px] w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-xs font-semibold text-slate-100"
            >
              {timezoneOptions.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
            <p className="m-0 text-[10px] text-slate-400">{g.settingsTimezoneHint}</p>
          </div>

          <fieldset
            id={ANCHORS.settingsModalRestDays}
            className="m-0 flex flex-col gap-1 border-0 p-0"
          >
            <legend className="mb-1 text-[11px] font-bold text-slate-200">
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
                    className={`min-h-[32px] rounded-lg border px-1 text-[11px] font-bold transition-colors ${
                      selected
                        ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                        : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {shortLabel}
                  </button>
                );
              })}
            </div>
            <p className="m-0 text-[10px] text-slate-400">{g.settingsRestDaysHint}</p>
            {restDayNotice && (
              <p role="alert" className="m-0 text-[10px] font-semibold text-amber-300">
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
                className="text-[11px] font-bold text-slate-200"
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
                className="min-h-[34px] w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-xs font-semibold text-slate-100"
              />
              <div className="flex flex-wrap gap-1">
                {DAILY_GOAL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isSaving}
                    aria-pressed={dailyGoalMin === preset}
                    onClick={() => setDailyGoalMin(preset)}
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                      dailyGoalMin === preset
                        ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                        : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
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
                className="text-[11px] font-bold text-slate-200"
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
                className="min-h-[34px] w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-xs font-semibold text-slate-100"
              />
              <p className="m-0 text-[10px] text-slate-400">{g.settingsFatigueCapHint}</p>
            </div>
          </div>

          {saveError && (
            <p
              role="alert"
              className="m-0 rounded-lg border border-rose-400/60 bg-rose-950/70 px-2.5 py-1.5 text-[11px] font-semibold text-rose-100"
            >
              {saveError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="min-h-[32px] rounded-lg border border-slate-600 bg-slate-800 px-3 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-60"
            >
              {g.settingsCancelBtn}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              aria-busy={isSaving}
              className="min-h-[32px] rounded-lg border border-emerald-400 bg-emerald-500 px-3.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
            >
              {isSaving ? g.settingsSavingBtn : g.settingsSaveBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
