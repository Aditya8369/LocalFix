import { useCallback, useEffect, useState } from 'react';
import type { IssueDTO, IssueDetailDTO } from '../../shared/types';
import { ApiError, api, type ListIssuesParams } from './api/client';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { AuthModal } from './components/AuthModal';
import { Header } from './components/Header';
import { IssueCard } from './components/IssueCard';
import { IssueDetailModal } from './components/IssueDetailModal';
import { IssueFilters } from './components/IssueFilters';
import { IssueMap } from './components/IssueMap';
import { ReportIssueModal } from './components/ReportIssueModal';
import { AuthProvider, useAuth } from './context/AuthContext';

function LocalFixShell() {
  const { user, openAuthModal } = useAuth();
  const [activeTab, setActiveTab] = useState<'feed' | 'analytics'>('feed');
  const [viewMode, setViewMode] = useState<'split' | 'list' | 'map'>('split');
  const [filters, setFilters] = useState<ListIssuesParams>({ sort: 'upvotes', page: 1, limit: 12 });
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [issues, setIssues] = useState<IssueDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [upvotingId, setUpvotingId] = useState<number | null>(null);
  const [selectedIssueId, setSelectedIssueId] = useState<number | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchIssues = useCallback(async (params: ListIssuesParams) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.issues.list(params);
      setIssues(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load neighborhood issues.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(filters.search ?? '');
    }, 250);
    return () => window.clearTimeout(timer);
  }, [filters.search]);

  useEffect(() => {
    void fetchIssues({
      ...filters,
      search: debouncedSearch,
    });
  }, [
    filters.category,
    filters.status,
    filters.priority,
    filters.ward,
    filters.sort,
    filters.lat,
    filters.lng,
    filters.page,
    filters.limit,
    debouncedSearch,
    fetchIssues,
    user?.id,
  ]);

  function handleReportClick() {
    if (!user) {
      openAuthModal('Please sign in or use a demo account to report a neighborhood issue.');
      return;
    }
    setReportOpen(true);
  }

  async function handleToggleUpvote(issueId: number) {
    if (!user) {
      openAuthModal('Sign in to upvote issues and push urgent neighborhood fixes to the top.');
      return;
    }

    setUpvotingId(issueId);
    try {
      const res = await api.issues.toggleUpvote(issueId);
      setIssues((prev) =>
        prev.map((item) => (item.id === issueId ? { ...item, ...res.issue } : item))
      );
      if (res.escalated) {
        setAnnouncement(
          `Priority escalated to ${res.issue.priority.toUpperCase()} for ${res.issue.complaintRef}! An automated escalation notice was dispatched.`
        );
      } else {
        setAnnouncement(
          `Updated upvote count for ${res.issue.complaintRef} (${res.issue.upvoteCount} upvotes).`
        );
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update upvote.');
    } finally {
      setUpvotingId(null);
    }
  }

  function handleUseNearestLocation() {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFilters((prev) => ({
          ...prev,
          sort: 'nearest',
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          page: 1,
        }));
        setLocating(false);
      },
      () => {
        setError('Could not access GPS location. Please allow location permission or pick another sort.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  function handleIssueCreated(created: IssueDetailDTO) {
    setAnnouncement(
      `Report submitted! Complaint ${created.complaintRef} was auto-generated and dispatched to ${created.department}.`
    );
    setSelectedIssueId(created.id);
    void fetchIssues(filters);
  }

  function handleIssueUpdated(updated: IssueDetailDTO) {
    setIssues((prev) =>
      prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onReportClick={handleReportClick}
      />

      <main id="main-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-6 rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-900 to-blue-700 p-5 text-white shadow-sm">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight">
                Make Neighborhood Civic Issues Visible & Accountable
              </h1>
              <p className="mt-1 max-w-3xl text-sm text-blue-100">
                Post geo-tagged photos of potholes, garbage, broken streetlights, or water leaks.
                Residents upvote what impacts the street most; LocalFix auto-generates formal
                municipal complaints and tracks public resolution status.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2 text-xs font-semibold">
              <span className="rounded-lg bg-white/15 px-3 py-1.5">
                {total} Tracked Issue{total === 1 ? '' : 's'}
              </span>
              <span className="rounded-lg bg-white/15 px-3 py-1.5">
                Auto-Routed Municipal Dossiers
              </span>
            </div>
          </div>
        </div>

        {announcement && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950"
          >
            <span>{announcement}</span>
            <button
              type="button"
              onClick={() => setAnnouncement(null)}
              className="text-xs font-bold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-xs font-bold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'analytics' ? (
          <AnalyticsDashboard />
        ) : (
          <div className="space-y-5">
            <IssueFilters
              filters={filters}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              onChange={setFilters}
              onUseNearestLocation={handleUseNearestLocation}
              locating={locating}
            />

            <div
              className={`grid grid-cols-1 gap-6 ${
                viewMode === 'split' ? 'lg:grid-cols-12' : ''
              }`}
            >
              {viewMode !== 'map' && (
                <section
                  aria-label="Neighborhood issue feed"
                  className={viewMode === 'split' ? 'space-y-4 lg:col-span-7' : 'space-y-4'}
                >
                  <p className="sr-only" aria-live="polite">
                    Showing {issues.length} of {total} neighborhood issues.
                  </p>
                  {loading ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
                      Loading neighborhood issues...
                    </div>
                  ) : issues.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
                      <p className="text-base font-bold text-slate-800">
                        No matching neighborhood issues found
                      </p>
                      <p className="mt-1 text-sm text-slate-600">
                        Try adjusting your filters or report a new geo-tagged issue.
                      </p>
                    </div>
                  ) : (
                    <>
                      {issues.map((issue) => (
                        <IssueCard
                          key={issue.id}
                          issue={issue}
                          onSelect={setSelectedIssueId}
                          onToggleUpvote={(id) => void handleToggleUpvote(id)}
                          upvoting={upvotingId === issue.id}
                        />
                      ))}

                      {total > (filters.limit ?? 12) && (
                        <nav
                          aria-label="Issue feed pagination"
                          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"
                        >
                          <span className="text-slate-600">
                            Page {filters.page ?? 1} of{' '}
                            {Math.max(1, Math.ceil(total / (filters.limit ?? 12)))} ({total} total)
                          </span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={(filters.page ?? 1) <= 1}
                              onClick={() =>
                                setFilters((prev) => ({ ...prev, page: Math.max(1, (prev.page ?? 1) - 1) }))
                              }
                              className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                            >
                              Previous
                            </button>
                            <button
                              type="button"
                              disabled={
                                (filters.page ?? 1) >= Math.ceil(total / (filters.limit ?? 12))
                              }
                              onClick={() =>
                                setFilters((prev) => ({ ...prev, page: (prev.page ?? 1) + 1 }))
                              }
                              className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                            >
                              Next
                            </button>
                          </div>
                        </nav>
                      )}
                    </>
                  )}
                </section>
              )}

              {viewMode !== 'list' && (
                <aside
                  aria-label="Neighborhood map view"
                  className={
                    viewMode === 'split' ? 'lg:sticky lg:top-20 lg:col-span-5 lg:self-start' : ''
                  }
                >
                  <IssueMap
                    issues={issues}
                    onSelectIssue={setSelectedIssueId}
                    heightClass={viewMode === 'map' ? 'h-[640px]' : 'h-[560px]'}
                  />
                </aside>
              )}
            </div>
          </div>
        )}
      </main>

      <AuthModal />
      <ReportIssueModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onCreated={handleIssueCreated}
        onUpvoteExisting={(id) => void handleToggleUpvote(id)}
      />
      <IssueDetailModal
        issueId={selectedIssueId}
        onClose={() => setSelectedIssueId(null)}
        onUpdated={handleIssueUpdated}
        onToggleUpvote={(id) => void handleToggleUpvote(id)}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <LocalFixShell />
    </AuthProvider>
  );
}
