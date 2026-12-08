import { ArrowBigUp, Building2, FileText, MapPin } from 'lucide-react';
import type { IssueDTO } from '../../../shared/types';
import { CategoryBadge, PriorityBadge, StatusBadge } from './StatusBadge';

interface IssueCardProps {
  issue: IssueDTO;
  onSelect: (issueId: number) => void;
  onToggleUpvote: (issueId: number) => void;
  upvoting: boolean;
}

export function IssueCard({ issue, onSelect, onToggleUpvote, upvoting }: IssueCardProps) {
  return (
    <article
      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-300 hover:shadow-md"
      aria-labelledby={`issue-title-${issue.id}`}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
              {issue.complaintRef}
            </span>
            <CategoryBadge category={issue.category} />
            <StatusBadge status={issue.status} />
            <PriorityBadge priority={issue.priority} />
          </div>

          <button
            type="button"
            onClick={() => onToggleUpvote(issue.id)}
            disabled={upvoting}
            aria-pressed={issue.hasUpvoted}
            aria-label={`${issue.hasUpvoted ? 'Remove upvote from' : 'Upvote'} ${issue.title}. Current upvotes: ${issue.upvoteCount}`}
            className={`flex shrink-0 flex-col items-center rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
              issue.hasUpvoted
                ? 'border-blue-700 bg-blue-700 text-white shadow-sm'
                : 'border-slate-300 bg-slate-50 text-slate-800 hover:border-blue-500 hover:bg-blue-50'
            }`}
          >
            <ArrowBigUp
              className={`h-5 w-5 ${issue.hasUpvoted ? 'fill-white' : ''}`}
              aria-hidden="true"
            />
            <span>{issue.upvoteCount}</span>
          </button>
        </div>

        <div className="mt-3 flex gap-4">
          {issue.photoUrl && (
            <img
              src={issue.photoUrl}
              alt={issue.photoAlt || issue.title}
              loading="lazy"
              className="h-24 w-28 shrink-0 rounded-lg border border-slate-200 object-cover"
            />
          )}
          <div className="min-w-0 flex-1">
            <h3 id={`issue-title-${issue.id}`} className="text-base font-bold text-slate-900">
              <button
                type="button"
                onClick={() => onSelect(issue.id)}
                className="text-left hover:text-blue-700 hover:underline"
              >
                {issue.title}
              </button>
            </h3>
            <p className="mt-1 line-clamp-2 text-sm text-slate-600">{issue.description}</p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            {issue.address} ({issue.ward})
            {issue.distanceMeters !== undefined && (
              <strong className="ml-1 text-blue-800">
                {issue.distanceMeters < 1000
                  ? `${issue.distanceMeters}m away`
                  : `${(issue.distanceMeters / 1000).toFixed(1)}km away`}
              </strong>
            )}
          </span>
          <span className="inline-flex items-center gap-1">
            <Building2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            {issue.department}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onSelect(issue.id)}
          className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
        >
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          Complaint & Timeline
        </button>
      </div>
    </article>
  );
}
