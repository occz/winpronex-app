import { useTranslation } from 'react-i18next';
import type { AppTab } from '../domain/types';
import { DumbbellIcon, TrophyIcon, UserIcon } from './Icons';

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
  ];

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-800/90 bg-slate-950/95 backdrop-blur">
      <div className="mx-auto grid max-w-2xl grid-cols-3">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-xs font-medium transition-colors ${
                isActive ? 'text-sky-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate px-1">{t(item.labelKey)}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
