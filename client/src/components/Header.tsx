import { BarChart3, Building2, LogIn, LogOut, MapPin, PlusCircle, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface HeaderProps {
  activeTab: 'feed' | 'analytics';
  onTabChange: (tab: 'feed' | 'analytics') => void;
  onReportClick: () => void;
}

export function Header({ activeTab, onTabChange, onReportClick }: HeaderProps) {
  const { user, openAuthModal, logout } = useAuth();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-md focus:bg-blue-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-white shadow-sm">
            <MapPin className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-slate-900">LocalFix</span>
              <span className="hidden rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-800 sm:inline-block">
                Civic Tracker
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Geo-tagged neighborhood reporting & municipal accountability
            </p>
          </div>
        </div>

        <nav aria-label="Primary navigation" className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => onTabChange('feed')}
            aria-current={activeTab === 'feed' ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition ${
              activeTab === 'feed'
                ? 'bg-white text-blue-800 shadow-sm'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <MapPin className="h-4 w-4" aria-hidden="true" />
            Issues & Map
          </button>
          <button
            type="button"
            onClick={() => onTabChange('analytics')}
            aria-current={activeTab === 'analytics' ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition ${
              activeTab === 'analytics'
                ? 'bg-white text-blue-800 shadow-sm'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            Accountability
          </button>
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onReportClick}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Report Issue
          </button>

          {user ? (
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              {user.role === 'official' ? (
                <Building2 className="h-4 w-4 text-blue-700" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              )}
              <div className="hidden text-left text-xs sm:block">
                <p className="font-semibold text-slate-900">{user.name}</p>
                <p className="text-[11px] uppercase tracking-wide text-slate-600">
                  {user.role === 'official' ? 'Municipal Official' : 'Resident'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign out"
                title="Sign out"
                className="rounded-md p-1 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
