import type { User } from 'firebase/auth';
import { AppView } from '../types/kanban';

interface HeaderProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  user: User | null;
  onOpenSyncModal: () => void;
}

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'board', label: 'Board' },
  { id: 'archive', label: 'Archive' },
  { id: 'guide', label: 'Rules' },
];

export function Header({
  activeView,
  onSelectView,
  user,
  onOpenSyncModal,
}: HeaderProps) {
  const displayName = user?.displayName?.split(' ')[0] || 'Synced';

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E6E5E0]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-13 sm:h-14 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => onSelectView('board')}
            className="font-editorial text-xl font-medium tracking-tight text-[#141413] whitespace-nowrap shrink-0 hover:text-[#1E40AF] transition-colors"
          >
            Pull &amp; Flow
          </button>

          {/* Zone 2 (Desktop): 3 concise single-line text navigation links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectView(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-1 text-sm whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'text-[#141413] font-semibold'
                      : 'text-[#575652] hover:text-[#141413] font-normal'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[#141413]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onOpenSyncModal}
              className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                user
                  ? 'border border-[#E6E5E0] bg-[#F9F9F7] text-[#141413] hover:border-[#D4D3CC]'
                  : 'bg-[#141413] text-white hover:bg-[#2B2B28]'
              }`}
            >
              {user ? displayName : 'Sync devices'}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile-only clean hairline nav bar (non-sticky to respect 15% mobile sticky cap) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden border-b border-[#E6E5E0] bg-white px-4 flex items-center justify-around gap-2"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative py-2.5 text-xs whitespace-nowrap shrink-0 transition-colors ${
                isActive ? 'text-[#141413] font-semibold' : 'text-[#575652] font-normal'
              }`}
            >
              <span>{item.label}</span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[#141413]"
                />
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
}
