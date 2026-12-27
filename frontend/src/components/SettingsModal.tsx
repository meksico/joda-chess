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
import {
  DEFAULT_VISUAL_AIDS,
  type Persona,
  type UserSettings,
  type UserSettingsPatch,
  type VisualAidsState,
} from '../shared/types';
import { EditorialSegmentedToggle, EditorialTag } from './EditorialPrimitives';

export type SettingsTab = 'board' | 'schedule';

export interface SettingsModalProps {
  t: CopyDictionary;
  isOpen: boolean;
  initialTab?: SettingsTab;
  initialSettings?: UserSettings | null;
  visualAids?: VisualAidsState;
  persona?: Persona;
  isZeroHintContext?: boolean;
  isSaving?: boolean;
  saveError?: string | null;
  onClose: () => void;
  onSave: (patch: Required<UserSettingsPatch>) => Promise<void> | void;
  onToggleVisualAid?: (key: keyof VisualAidsState) => void;
  onSelectPersona?: (persona: Persona) => void;
}

const DAILY_GOAL_PRESETS: readonly number[] = [15, 20, 30, 45, 60] as const;
const VISUAL_AID_KEYS: readonly (keyof VisualAidsState)[] = [
  'values',
  'halos',
  'arrows',
  'ad',
  'sound',
] as const;

export function SettingsModal({
  t,
  isOpen,
  initialTab = 'board',
  initialSettings,
  visualAids = DEFAULT_VISUAL_AIDS,
  persona = 'academy',
  isZeroHintContext = false,
  isSaving = false,
  saveError = null,
  onClose,
  onSave,
  onToggleVisualAid,
  onSelectPersona,
}: SettingsModalProps) {
  const effectiveInitial = initialSettings ?? DEFAULT_USER_SETTINGS;
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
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
    setActiveTab(initialTab);
    const src = initialSettings ?? DEFAULT_USER_SETTINGS;
    setTimezone(normalizeIanaTimezone(src.timezone) ?? 'UTC');
    setRestDays([...src.restDays].sort((a, b) => a - b));
    setDailyGoalMin(src.dailyGoalMin);
    setFatigueCapMin(src.fatigueCapMin);
    setRestDayNotice(null);
    setBoardStyle(readBoardStylePreference());
  }, [isOpen, initialSettings, initialTab]);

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
    <div className="arena-modal-backdrop editorial-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-2">
      <div
        ref={dialogRef}
        id={ANCHORS.settingsModal}
        role="dialog"
        aria-modal="true"
        aria-label={g.settingsModalAria}
        className="arena-modal-card editorial-modal editorial-settings-modal"
      >
        <div className="editorial-modal__head">
          <div className="flex min-w-0 items-center gap-2">
            <span aria-hidden="true" className="text-sm">
              ⚙️
            </span>
            <h2 className="editorial-display editorial-modal__title">{g.settingsModalTitle}</h2>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label={g.closeSettingsAria}
            className="editorial-menu-btn disabled:opacity-60"
          >
            ✕
          </button>
        </div>

        <EditorialSegmentedToggle
          ariaLabel={g.settingsTabsAria}
          value={activeTab}
          onChange={setActiveTab}
          fullWidth
          options={[
            {
              value: 'board',
              label: g.settingsTabBoard,
              controlsId: ANCHORS.settingsModalBoardPanel,
            },
            {
              value: 'schedule',
              label: g.settingsTabSchedule,
              controlsId: ANCHORS.settingsModalSchedulePanel,
            },
          ]}
        />

        {activeTab === 'board' ? (
          <div
            id={ANCHORS.settingsModalBoardPanel}
            role="tabpanel"
            aria-label={g.settingsTabBoard}
            className="editorial-modal__body"
          >
            <section
              id={ANCHORS.settingsModalBoardStyle}
              aria-label={g.settingsBoardStyleTitle}
              className="editorial-modal__section"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="editorial-modal__section-title">
                  {g.settingsBoardStyleTitle}
                </span>
                <div
                  id={ANCHORS.settingsModalBoardFrame}
                  role="group"
                  aria-label={g.settingsBoardFrameLabel}
                  className="editorial-settings-frame-group"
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
                        className={`editorial-settings-frame-btn${
                          active ? ' editorial-settings-frame-btn--active' : ''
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
                <div className="editorial-settings-theme-grid">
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
                        className={`editorial-settings-theme-btn${
                          selected ? ' editorial-settings-theme-btn--active' : ''
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="editorial-settings-swatch"
                          style={{
                            borderColor:
                              boardStyle.frame === 'tray'
                                ? meta.swatches.frame
                                : meta.swatches.lip,
                            boxShadow: `0 2px 0 ${meta.swatches.lip}`,
                          }}
                        >
                          <span style={{ backgroundColor: meta.swatches.light }} />
                          <span style={{ backgroundColor: meta.swatches.dark }} />
                          <span style={{ backgroundColor: meta.swatches.dark }} />
                          <span style={{ backgroundColor: meta.swatches.light }} />
                        </span>
                        <span className="min-w-0 truncate">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <p className="editorial-modal__hint">{g.settingsBoardStyleHint}</p>
            </section>

            <section
              id={ANCHORS.settingsModalVisualAids}
              aria-label={g.settingsVisualAidsTitle}
              className="editorial-modal__section"
            >
              <span className="editorial-modal__section-title">
                {g.settingsVisualAidsTitle}
              </span>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {VISUAL_AID_KEYS.map((key) => {
                  const enabled = visualAids[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={enabled}
                      data-visual-aid-option={key}
                      disabled={!onToggleVisualAid}
                      onClick={() => onToggleVisualAid?.(key)}
                      className="editorial-settings-aid-btn disabled:opacity-60"
                    >
                      <span className="min-w-0 truncate">{t.aidLabels[key]}</span>
                      <EditorialTag tone={enabled ? 'accent' : 'muted'}>
                        {enabled ? 'ON' : 'OFF'}
                      </EditorialTag>
                    </button>
                  );
                })}
              </div>
              <p
                className={
                  isZeroHintContext
                    ? 'arena-text-warning editorial-modal__hint editorial-modal__hint--strong'
                    : 'editorial-modal__hint'
                }
              >
                {g.settingsVisualAidsZeroHintNote}
              </p>
            </section>

            <section
              id={ANCHORS.settingsModalPersona}
              aria-label={g.settingsPersonaTitle}
              className="editorial-modal__section editorial-modal__section--last"
            >
              <span className="editorial-modal__section-title">{g.settingsPersonaTitle}</span>
              <div
                role="group"
                aria-label={g.settingsPersonaTitle}
                className="grid grid-cols-2 gap-1.5"
              >
                {(['academy', 'hustler'] as const).map((option) => {
                  const selected = persona === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={selected}
                      data-persona-option={option}
                      disabled={!onSelectPersona}
                      onClick={() => onSelectPersona?.(option)}
                      className={`editorial-settings-persona-btn disabled:opacity-60${
                        selected ? ' editorial-settings-persona-btn--active' : ''
                      }`}
                    >
                      <span aria-hidden="true">{option === 'academy' ? '🎓' : '🕶️'}</span>
                      <span className="truncate">{t.coachNames[option]}</span>
                    </button>
                  );
                })}
              </div>
              <p className="editorial-modal__hint">{g.settingsPersonaHint}</p>
            </section>
          </div>
        ) : (
          <div
            id={ANCHORS.settingsModalSchedulePanel}
            role="tabpanel"
            aria-label={g.settingsTabSchedule}
          >
            <form
              id={ANCHORS.settingsModalForm}
              onSubmit={handleSubmit}
              className="editorial-modal__form"
            >
              <div className="editorial-modal__body">
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={ANCHORS.settingsModalTimezone}
                      className="editorial-modal__section-title"
                    >
                      {g.settingsTimezoneLabel}
                    </label>
                    {browserTimezone && browserTimezone !== timezone && (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => setTimezone(browserTimezone)}
                        className="editorial-inline-btn"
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
                    className="editorial-modal__input"
                  >
                    {timezoneOptions.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                  <p className="editorial-modal__hint">{g.settingsTimezoneHint}</p>
                </div>

                <fieldset
                  id={ANCHORS.settingsModalRestDays}
                  className="m-0 flex flex-col gap-1 border-0 p-0"
                >
                  <legend className="editorial-modal__section-title mb-1">
                    {g.settingsRestDaysLabel}
                  </legend>
                  <div className="editorial-settings-days-grid">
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
                          className={`editorial-settings-day-btn${
                            selected ? ' editorial-settings-day-btn--active' : ''
                          }`}
                        >
                          {shortLabel}
                        </button>
                      );
                    })}
                  </div>
                  <p className="editorial-modal__hint">{g.settingsRestDaysHint}</p>
                  {restDayNotice && (
                    <p role="alert" className="arena-text-warning m-0 text-[10.5px] font-semibold">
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
                      className="editorial-modal__section-title"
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
                      className="editorial-modal__input editorial-tabular"
                    />
                    <div className="flex flex-wrap gap-1">
                      {DAILY_GOAL_PRESETS.map((preset) => {
                        const active = dailyGoalMin === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            disabled={isSaving}
                            aria-pressed={active}
                            onClick={() => setDailyGoalMin(preset)}
                            className={`editorial-settings-preset-btn editorial-tabular${
                              active ? ' editorial-settings-preset-btn--active' : ''
                            }`}
                          >
                            {preset}m
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor={ANCHORS.settingsModalFatigueCap}
                      className="editorial-modal__section-title"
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
                      className="editorial-modal__input editorial-tabular"
                    />
                    <p className="editorial-modal__hint">{g.settingsFatigueCapHint}</p>
                  </div>
                </div>

                {saveError && (
                  <p role="alert" className="arena-card--danger editorial-modal__alert">
                    {saveError}
                  </p>
                )}
              </div>

              <div className="editorial-modal__footer">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={onClose}
                  className="editorial-modal__footer-btn"
                >
                  {g.settingsCancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  aria-busy={isSaving}
                  className="arena-btn--primary editorial-modal__footer-btn"
                >
                  {isSaving ? g.settingsSavingBtn : g.settingsSaveBtn}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
