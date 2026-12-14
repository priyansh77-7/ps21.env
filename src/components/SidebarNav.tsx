import { BarChart3, Network, Package, Users, X } from 'lucide-react';
import type { PublicUser } from '../../services/auth-service/types';
import { getInitials, getRoleLabel } from '../utils/format';

export type WorkspaceSection = 'overview' | 'orders' | 'users' | 'explorer';

interface SidebarNavProps {
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  currentUser: PublicUser | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: WorkspaceSection;
  label: string;
  subtitle: string;
  icon: typeof BarChart3;
}> = [
  { id: 'overview', label: 'Overview', subtitle: 'AnalyticsService', icon: BarChart3 },
  { id: 'orders', label: 'Orders', subtitle: 'OrdersService', icon: Package },
  { id: 'users', label: 'Users & Auth', subtitle: 'AuthService', icon: Users },
  { id: 'explorer', label: 'Graft Explorer', subtitle: 'Topology & RPC', icon: Network },
];

export function SidebarNav({
  activeSection,
  onSelectSection,
  currentUser,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const handleSelect = (section: WorkspaceSection) => {
    onSelectSection(section);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex h-16 items-center justify-between px-6 border-b border-slate-200">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          GraftMesh
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav aria-label="Primary workspace navigation" className="flex-1 px-3 py-5 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                isActive
                  ? 'bg-blue-50 text-blue-700 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-600' : 'text-slate-400'}`}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm leading-5 whitespace-nowrap truncate">{item.label}</span>
                <span
                  className={`block text-xs font-mono truncate ${
                    isActive ? 'text-blue-600/80' : 'text-slate-400'
                  }`}
                >
                  {item.subtitle}
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-4">
        {currentUser ? (
          <button
            type="button"
            onClick={() => handleSelect('users')}
            className="w-full flex items-center gap-3 rounded-lg p-2 text-left hover:bg-slate-100 transition-colors"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-semibold text-white">
              {getInitials(currentUser.name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-900 truncate">{currentUser.name}</p>
              <p className="text-xs text-slate-500 truncate">
                {getRoleLabel(currentUser.role)} · {currentUser.organization}
              </p>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleSelect('users')}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
          >
            Sign in to workspace
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            aria-label="Dismiss navigation backdrop"
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
          />
          <div className="relative z-50 w-72 max-w-[85vw]">{navContent}</div>
        </div>
      )}
    </>
  );
}
