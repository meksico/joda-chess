import { useEffect, useState } from 'react';

export const MAX_PORTRAIT_LAYOUT_WIDTH = 1024;

export function isPortraitLayoutViewport(width: number, height: number): boolean {
  return width <= MAX_PORTRAIT_LAYOUT_WIDTH && height > width;
}

export function usePortraitLayout(): boolean {
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    isPortraitLayoutViewport(window.innerWidth, window.innerHeight),
  );

  useEffect(() => {
    const syncOrientation = () => {
      setIsPortrait(isPortraitLayoutViewport(window.innerWidth, window.innerHeight));
    };

    syncOrientation();
    window.addEventListener('resize', syncOrientation);
    window.addEventListener('orientationchange', syncOrientation);

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia(
            `(orientation: portrait) and (max-width: ${MAX_PORTRAIT_LAYOUT_WIDTH}px)`,
          )
        : null;

    if (mediaQuery) {
      mediaQuery.addEventListener('change', syncOrientation);
    }

    return () => {
      window.removeEventListener('resize', syncOrientation);
      window.removeEventListener('orientationchange', syncOrientation);
      if (mediaQuery) {
        mediaQuery.removeEventListener('change', syncOrientation);
      }
    };
  }, []);

  return isPortrait;
}
