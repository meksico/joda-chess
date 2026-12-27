import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';

export type EditorialBottomNavTab = 'hub' | 'roadmap' | 'play';

export interface EditorialBottomNavProps {
  activeTab?: EditorialBottomNavTab | null;
  t: CopyDictionary;
  onSelectTab: (tab: EditorialBottomNavTab) => void;
  hidden?: boolean;
  className?: string;
}

export function EditorialBottomNav({
  activeTab = null,
  t,
  onSelectTab,
  hidden = false,
  className,
}: EditorialBottomNavProps) {
  if (hidden) {
    return null;
  }

  const tabs: readonly { id: EditorialBottomNavTab; label: string }[] = [
    { id: 'hub', label: t.editorial.tabHub },
    { id: 'roadmap', label: t.editorial.tabRoadmap },
    { id: 'play', label: t.editorial.tabPlay },
  ];

  const navClass = className ? `editorial-bottom-nav ${className}` : 'editorial-bottom-nav';

  return (
    <nav id={ANCHORS.editorialBottomNav} aria-label={t.editorial.bottomNavAria} className={navClass}>
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        const tabClass = isActive
          ? 'editorial-bottom-nav__tab editorial-bottom-nav__tab--active'
          : 'editorial-bottom-nav__tab';
        return (
          <button
            key={tab.id}
            type="button"
            data-nav-tab={tab.id}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelectTab(tab.id)}
            className={tabClass}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
