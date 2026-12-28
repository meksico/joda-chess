import { useEffect, useState } from 'react';
import {
  type BoardThemeId,
  isBoardThemeId,
  readBoardTheme,
  subscribeBoardStylePreference,
} from '../shared/boardThemes';

function resolveCurrentBoardTheme(): BoardThemeId {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.dataset.boardTheme;
    if (isBoardThemeId(attr)) {
      return attr;
    }
  }
  return readBoardTheme();
}

export function useBoardTheme(): BoardThemeId {
  const [theme, setTheme] = useState<BoardThemeId>(resolveCurrentBoardTheme);

  useEffect(() => {
    setTheme(resolveCurrentBoardTheme());
    const unsubscribe = subscribeBoardStylePreference((pref) => {
      setTheme(pref.theme);
    });

    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
      return unsubscribe;
    }

    const observer = new MutationObserver(() => {
      setTheme(resolveCurrentBoardTheme());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-board-theme'],
    });

    return () => {
      unsubscribe();
      observer.disconnect();
    };
  }, []);

  return theme;
}
