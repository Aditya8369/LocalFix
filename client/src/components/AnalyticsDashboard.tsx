import { CheckCircle2, Clock, Flame, TrendingUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CATEGORY_META, STATUS_META, type AnalyticsSummary } from '../../../shared/types';
import { api } from '../api/client';

export function AnalyticsDashboard() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.analytics
      .summary()
      .then((res) => {
        if (!cancelled) setSummary(res.summary);
      })
      .catch(() => {
        if (!cancelled) setError('Unable to load municipal accountability metrics.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
        Loading accountability metrics...
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
        {error ?? 'No analytics available.'}
      </div>
    );
  }

  const maxCategoryCount = Math.max(...summary.byCategory.map((c) => c.count), 1);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          Public Civic Accountability Scorecard
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Live transparency metrics across all neighborhood reports, resident upvotes, and municipal resolution speed.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Total Reports</span>
              <TrendingUp className="h-4 w-4 text-blue-700" aria-hidden="true" />
            </div>
            <p className="mt-2 text-3xl font-extrabold text-slate-900">{summary.totalIssues}</p>
            <p className="mt-1 text-xs text-slate-600">
              {summary.openIssues} currently open • {summary.totalUpvotes} total upvotes
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
              <span>Resolution Rate</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            </div>
            <p className="mt-2 text-3xl font-extrabold text-emerald-950">
              {summary.resolutionRatePercent}%
            </p>
            <p className="mt-1 text-xs text-emerald-900">
              {summary.resolvedIssues} issues verified resolved
            </p>
          </div>

          <div className="rounded-xl border border-red-200 bg-red-50/60 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-red-900">
              <span>Critical Unresolved</span>
              <Flame className="h-4 w-4 text-red-700" aria-hidden="true" />
            </div>
            <p className="mt-2 text-3xl font-extrabold text-red-950">
              {summary.criticalIssues}
            </p>
            <p className="mt-1 text-xs text-red-900">
              Issues with 15+ resident upvotes pending fix
            </p>
          </div>

          <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-blue-900">
              <span>Avg. Resolution Time</span>
              <Clock className="h-4 w-4 text-blue-700" aria-hidden="true" />
            </div>
            <p className="mt-2 text-3xl font-extrabold text-blue-950">
              {summary.avgResolutionHours !== null ? `${summary.avgResolutionHours}h` : '—'}
            </p>
            <p className="mt-1 text-xs text-blue-900">From initial submission to resolution</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-bold text-slate-900">Issues & Upvotes by Category</h3>
          <div className="mt-4 space-y-4">
            {summary.byCategory.map((item) => {
              const meta = CATEGORY_META[item.category];
              const widthPct = Math.round((item.count / maxCategoryCount) * 100);
              return (
                <div key={item.category}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-800">{meta.label}</span>
                    <span className="text-xs text-slate-600">
                      {item.count} reports • {item.resolved} resolved • {item.upvotes} upvotes
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-blue-700"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-bold text-slate-900">Most Affected Wards & Status</h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2 pr-4">Ward / Neighborhood</th>
                  <th className="py-2 pr-4">Total</th>
                  <th className="py-2">Open</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.byWard.map((row) => (
                  <tr key={row.ward}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900">{row.ward}</td>
                    <td className="py-2.5 pr-4 text-slate-700">{row.count}</td>
                    <td className="py-2.5 font-semibold text-amber-800">{row.open}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Status Breakdown
            </h4>
            <div className="mt-2 flex flex-wrap gap-2">
              {summary.byStatus.map((s) => (
                <span
                  key={s.status}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-800"
                >
                  {STATUS_META[s.status].label}: {s.count}
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
