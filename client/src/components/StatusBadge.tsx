import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Construction,
  Droplets,
  Flame,
  Lightbulb,
  Send,
  ShieldAlert,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  CATEGORY_META,
  STATUS_META,
  type IssueCategory,
  type IssuePriority,
  type IssueStatus,
} from '../../../shared/types';

export function CategoryBadge({ category }: { category: IssueCategory }) {
  const meta = CATEGORY_META[category];
  const config: Record<IssueCategory, { cls: string; Icon: typeof Construction }> = {
    pothole: { cls: 'bg-amber-50 text-amber-900 border-amber-200', Icon: Construction },
    garbage: { cls: 'bg-emerald-50 text-emerald-900 border-emerald-200', Icon: Trash2 },
    streetlight: { cls: 'bg-indigo-50 text-indigo-900 border-indigo-200', Icon: Lightbulb },
    water_leak: { cls: 'bg-sky-50 text-sky-900 border-sky-200', Icon: Droplets },
    other: { cls: 'bg-slate-100 text-slate-800 border-slate-300', Icon: AlertTriangle },
  };
  const { cls, Icon } = config[category];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function StatusBadge({ status }: { status: IssueStatus }) {
  const meta = STATUS_META[status];
  const config: Record<IssueStatus, { cls: string; Icon: typeof Send }> = {
    submitted: { cls: 'bg-slate-100 text-slate-800 border-slate-300', Icon: Send },
    acknowledged: { cls: 'bg-blue-50 text-blue-900 border-blue-200', Icon: Clock },
    in_progress: { cls: 'bg-purple-50 text-purple-900 border-purple-200', Icon: Wrench },
    resolved: { cls: 'bg-green-50 text-green-900 border-green-200', Icon: CheckCircle2 },
    rejected: { cls: 'bg-rose-50 text-rose-900 border-rose-200', Icon: XCircle },
  };
  const { cls, Icon } = config[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}
      title={meta.description}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: IssuePriority }) {
  if (priority === 'critical') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-900">
        <Flame className="h-3.5 w-3.5" aria-hidden="true" />
        Critical Priority
      </span>
    );
  }
  if (priority === 'high') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-orange-300 bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-orange-900">
        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
        High Priority
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700">
      Normal
    </span>
  );
}
