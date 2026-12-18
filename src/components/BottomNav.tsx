import { useTranslation } from 'react-i18next';
import type { AppTab } from '../domain/types';
import { DumbbellIcon, PaletteIcon, TrophyIcon, UserIcon } from './Icons';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  const { t } = useTranslation();

  const items: { id: AppTab; labelKey: string; icon: typeof DumbbellIcon }[] = [
    { id: 'routines', labelKey: 'nav.routines', icon: DumbbellIcon },
    { id: 'records', labelKey: 'nav.records', icon: TrophyIcon },
    { id: 'profile', labelKey: 'nav.profile', icon: UserIcon },
    { id: 'themes', labelKey: 'nav.themes', icon: PaletteIcon },
  ];

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 border-t border-subtle/80 bg-app/90 backdrop-blur-md">
      <div className="mx-auto grid max-w-2xl grid-cols-4 px-1.5 py-1">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex min-h-[3.25rem] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-semibold transition-colors ${
                isActive
                  ? 'bg-accent-soft text-accent'
                  : 'text-muted hover:text-primary'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="max-w-full truncate">{t(item.labelKey)}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
