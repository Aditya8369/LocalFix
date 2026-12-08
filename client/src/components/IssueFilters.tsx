import { LayoutGrid, List, Map as MapIcon, Navigation, Search } from 'lucide-react';
import {
  CATEGORY_META,
  STATUS_META,
  type IssueCategory,
  type IssuePriority,
  type IssueStatus,
} from '../../../shared/types';
import type { ListIssuesParams } from '../api/client';

interface IssueFiltersProps {
  filters: ListIssuesParams;
  viewMode: 'split' | 'list' | 'map';
  onViewModeChange: (mode: 'split' | 'list' | 'map') => void;
  onChange: (next: ListIssuesParams) => void;
  onUseNearestLocation: () => void;
  locating: boolean;
}

export function IssueFilters({
  filters,
  viewMode,
  onViewModeChange,
  onChange,
  onUseNearestLocation,
  locating,
}: IssueFiltersProps) {
  return (
    <section
      aria-label="Filter and sort neighborhood issues"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="md:col-span-4">
          <label htmlFor="filter-search" className="sr-only">
            Search issues by keyword, street, or complaint reference
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="filter-search"
              type="search"
              value={filters.search ?? ''}
              onChange={(e) => onChange({ ...filters, search: e.target.value, page: 1 })}
              placeholder="Search street, issue, or ref (LF-2026-...)"
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
            />
          </div>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="filter-category" className="sr-only">
            Filter by category
          </label>
          <select
            id="filter-category"
            value={filters.category ?? ''}
            onChange={(e) =>
              onChange({
                ...filters,
                category: e.target.value as IssueCategory | '',
                page: 1,
              })
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Categories</option>
            {Object.entries(CATEGORY_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="filter-status" className="sr-only">
            Filter by status
          </label>
          <select
            id="filter-status"
            value={filters.status ?? ''}
            onChange={(e) =>
              onChange({
                ...filters,
                status: e.target.value as IssueStatus | '',
                page: 1,
              })
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Statuses</option>
            {Object.entries(STATUS_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="filter-priority" className="sr-only">
            Filter by priority
          </label>
          <select
            id="filter-priority"
            value={filters.priority ?? ''}
            onChange={(e) =>
              onChange({
                ...filters,
                priority: e.target.value as IssuePriority | '',
                page: 1,
              })
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Priorities</option>
            <option value="critical">Critical (15+ votes)</option>
            <option value="high">High (5+ votes)</option>
            <option value="normal">Normal</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="filter-sort" className="sr-only">
            Sort issues
          </label>
          <select
            id="filter-sort"
            value={filters.sort ?? 'upvotes'}
            onChange={(e) => {
              const sort = e.target.value as ListIssuesParams['sort'];
              if (sort === 'nearest') {
                onUseNearestLocation();
              } else {
                onChange({ ...filters, sort, page: 1 });
              }
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="upvotes">Most Upvoted</option>
            <option value="priority">Highest Priority</option>
            <option value="newest">Newest First</option>
            <option value="nearest">Nearest to Me</option>
          </select>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onUseNearestLocation}
            disabled={locating}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            <Navigation className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            {locating ? 'Getting GPS...' : 'Sort Nearest to My GPS'}
          </button>
          {(filters.category || filters.status || filters.priority || filters.search) && (
            <button
              type="button"
              onClick={() =>
                onChange({
                  sort: 'upvotes',
                  page: 1,
                })
              }
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>

        <div role="group" aria-label="View layout" className="inline-flex rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => onViewModeChange('split')}
            aria-pressed={viewMode === 'split'}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
              viewMode === 'split' ? 'bg-white text-blue-800 shadow-sm' : 'text-slate-600'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            Split
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('list')}
            aria-pressed={viewMode === 'list'}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
              viewMode === 'list' ? 'bg-white text-blue-800 shadow-sm' : 'text-slate-600'
            }`}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            List
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('map')}
            aria-pressed={viewMode === 'map'}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
              viewMode === 'map' ? 'bg-white text-blue-800 shadow-sm' : 'text-slate-600'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Map
          </button>
        </div>
      </div>
    </section>
  );
}
