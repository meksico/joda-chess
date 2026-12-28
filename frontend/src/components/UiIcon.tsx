import { UICON_NAMES, type UIconName } from '../shared/uicons';

export { UICON_NAMES, type UIconName };

export type UiIconSize = 'xs' | 'sm' | 'md' | 'lg';

export interface UiIconProps {
  name: UIconName;
  size?: UiIconSize;
  className?: string;
  label?: string;
}

export function UiIcon({ name, size = 'md', className, label }: UiIconProps) {
  const classes = `ui-icon ui-icon--${size} fi fi-ts-${name}${className ? ` ${className}` : ''}`;

  if (label) {
    return <i className={classes} data-uicon={name} role="img" aria-label={label} />;
  }

  return <i className={classes} data-uicon={name} aria-hidden="true" />;
}
