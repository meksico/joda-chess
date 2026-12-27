import type { ReactNode } from 'react';

export interface EditorialPageShellProps {
  id: string;
  ariaLabel: string;
  topBar?: ReactNode;
  subHeader?: ReactNode;
  children: ReactNode;
  bottomBar?: ReactNode;
  overlays?: ReactNode;
  scrollable?: boolean;
  bodyClassName?: string;
  wide?: boolean;
  className?: string;
  columnClassName?: string;
}

export function EditorialPageShell({
  id,
  ariaLabel,
  topBar,
  subHeader,
  children,
  bottomBar,
  overlays,
  scrollable = true,
  bodyClassName,
  wide = false,
  className,
  columnClassName,
}: EditorialPageShellProps) {
  const mainClass = `arena-shell editorial-shell editorial-page-shell${className ? ` ${className}` : ''}`;
  const columnClass = `editorial-column${wide ? ' editorial-column--wide' : ''}${
    columnClassName ? ` ${columnClassName}` : ''
  }`;
  const scrollClass = `editorial-page-scroll${bodyClassName ? ` ${bodyClassName}` : ''}`;

  return (
    <main id={id} aria-label={ariaLabel} data-editorial-shell="page" className={mainClass}>
      <div className={columnClass}>
        {topBar}
        {subHeader}
        {scrollable ? <div className={scrollClass}>{children}</div> : children}
        {bottomBar}
      </div>
      {overlays}
    </main>
  );
}
