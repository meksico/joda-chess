import { type CSSProperties, type KeyboardEvent, type ReactNode, useRef } from 'react';

export interface EditorialKpiItem {
  key: string;
  label: string;
  value: ReactNode;
  testId?: string;
}

export interface EditorialKpiStripProps {
  id?: string;
  ariaLabel?: string;
  items: readonly EditorialKpiItem[];
  columns?: number;
  compact?: boolean;
  className?: string;
}

export function EditorialKpiStrip({
  id,
  ariaLabel,
  items,
  columns,
  compact = false,
  className,
}: EditorialKpiStripProps) {
  const colCount = columns ?? Math.max(1, items.length);
  const style = { '--ed-kpi-cols': String(colCount) } as CSSProperties;
  const stripClass = `editorial-kpi-strip${compact ? ' editorial-kpi-strip--compact' : ''}${
    className ? ` ${className}` : ''
  }`;

  return (
    <section id={id} aria-label={ariaLabel} style={style} className={stripClass}>
      {items.map((item) => (
        <div key={item.key} className="editorial-kpi-cell">
          <span className="editorial-kpi-label">{item.label}</span>
          <span
            data-testid={item.testId}
            className="editorial-display editorial-tabular editorial-kpi-value"
          >
            {item.value}
          </span>
        </div>
      ))}
    </section>
  );
}

export interface EditorialFilterOption<T extends string> {
  value: T;
  label: string;
  count?: number;
  disabled?: boolean;
  testId?: string;
}

export interface EditorialFilterRowProps<T extends string> {
  id?: string;
  ariaLabel: string;
  options: readonly EditorialFilterOption<T>[];
  value: T;
  onChange: (next: T) => void;
  className?: string;
}

export function EditorialFilterRow<T extends string>({
  id,
  ariaLabel,
  options,
  value,
  onChange,
  className,
}: EditorialFilterRowProps<T>) {
  const rowClass = `editorial-filter-row${className ? ` ${className}` : ''}`;

  return (
    <div id={id} role="group" aria-label={ariaLabel} data-scroll-x="true" className={rowClass}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            data-testid={opt.testId}
            data-filter-value={opt.value}
            aria-pressed={active}
            disabled={opt.disabled}
            onClick={() => onChange(opt.value)}
            className={`editorial-filter-chip${active ? ' editorial-filter-chip--active' : ''}`}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && <span className="editorial-tabular">· {opt.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export interface EditorialSegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  ariaLabel?: string;
  controlsId?: string;
  disabled?: boolean;
  testId?: string;
}

export interface EditorialSegmentedToggleProps<T extends string> {
  id?: string;
  ariaLabel: string;
  options: readonly EditorialSegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  roleMode?: 'tablist' | 'group';
  fullWidth?: boolean;
  className?: string;
}

export function EditorialSegmentedToggle<T extends string>({
  id,
  ariaLabel,
  options,
  value,
  onChange,
  roleMode = 'tablist',
  fullWidth = false,
  className,
}: EditorialSegmentedToggleProps<T>) {
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const style = { '--ed-seg-cols': String(Math.max(1, options.length)) } as CSSProperties;
  const wrapClass = `editorial-segmented${fullWidth ? ' editorial-segmented--full' : ''}${
    className ? ` ${className}` : ''
  }`;

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIdx: number) => {
    if (roleMode !== 'tablist' || options.length === 0) {
      return;
    }
    const enabledIndices = options
      .map((opt, idx) => (opt.disabled ? -1 : idx))
      .filter((idx) => idx >= 0);
    if (enabledIndices.length === 0) {
      return;
    }
    const currentPos = enabledIndices.indexOf(currentIdx);
    let targetIdx: number | null = null;
    if (event.key === 'ArrowRight') {
      targetIdx = enabledIndices[(currentPos + 1) % enabledIndices.length];
    } else if (event.key === 'ArrowLeft') {
      targetIdx =
        enabledIndices[(currentPos - 1 + enabledIndices.length) % enabledIndices.length];
    } else if (event.key === 'Home') {
      targetIdx = enabledIndices[0];
    } else if (event.key === 'End') {
      targetIdx = enabledIndices[enabledIndices.length - 1];
    }
    if (targetIdx === null) {
      return;
    }
    event.preventDefault();
    const nextOption = options[targetIdx];
    onChange(nextOption.value);
    btnRefs.current[targetIdx]?.focus();
  };

  if (roleMode === 'group') {
    return (
      <div id={id} role="group" aria-label={ariaLabel} style={style} className={wrapClass}>
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              data-testid={opt.testId}
              data-segment-value={opt.value}
              aria-label={opt.ariaLabel}
              aria-pressed={active}
              disabled={opt.disabled}
              onClick={() => onChange(opt.value)}
              className={`editorial-segmented__btn${
                active ? ' editorial-segmented__btn--active' : ''
              }`}
            >
              {opt.icon !== undefined ? (
                <>
                  {opt.icon}
                  <span>{opt.label}</span>
                </>
              ) : (
                opt.label
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div id={id} role="tablist" aria-label={ariaLabel} style={style} className={wrapClass}>
      {options.map((opt, idx) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            data-testid={opt.testId}
            data-segment-value={opt.value}
            aria-label={opt.ariaLabel}
            aria-selected={active}
            aria-controls={opt.controlsId}
            tabIndex={active ? 0 : -1}
            disabled={opt.disabled}
            onKeyDown={(event) => handleTabKeyDown(event, idx)}
            onClick={() => onChange(opt.value)}
            className={`editorial-segmented__btn${
              active ? ' editorial-segmented__btn--active' : ''
            }`}
          >
            {opt.icon !== undefined ? (
              <>
                {opt.icon}
                <span>{opt.label}</span>
              </>
            ) : (
              opt.label
            )}
          </button>
        );
      })}
    </div>
  );
}

export type EditorialTagTone =
  | 'default'
  | 'accent'
  | 'muted'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info';

export interface EditorialTagProps {
  id?: string;
  tone?: EditorialTagTone;
  ariaLabel?: string;
  testId?: string;
  className?: string;
  children: ReactNode;
}

export function EditorialTag({
  id,
  tone = 'default',
  ariaLabel,
  testId,
  className,
  children,
}: EditorialTagProps) {
  const toneClass = tone === 'default' ? '' : ` editorial-tag--${tone}`;
  const tagClass = `editorial-tag${toneClass}${className ? ` ${className}` : ''}`;

  return (
    <span id={id} data-testid={testId} aria-label={ariaLabel} className={tagClass}>
      {children}
    </span>
  );
}
