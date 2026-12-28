export const UICON_NAMES = [
  'bank',
  'chess-pawn',
  'chess-rook',
  'roadmap',
  'map',
  'vault',
  'notebook',
  'books',
  'medal',
  'trophy',
  'settings',
  'shield',
  'shield-check',
  'shield-alt',
  'flame',
  'fire-flame-simple',
  'fire-flame-curved',
  'social-network',
  'sparkles',
  'broom',
  'bullseye-arrow',
  'question',
  'palette',
  'calendar',
  'graduation-cap',
  'sunglasses',
  'octagon-exclamation',
  'stopwatch',
  'clock',
  'hourglass-end',
  'two-swords',
  'puzzle-piece',
  'lock',
  'compass-alt',
  'bolt',
  'thunderstorm',
  'crown',
  'scale',
  'balance-scale-left',
  'eye',
  'brain',
  'castle',
  'star',
  'gem',
  'infinity',
  'leaf',
] as const;

export type UIconName = (typeof UICON_NAMES)[number];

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
