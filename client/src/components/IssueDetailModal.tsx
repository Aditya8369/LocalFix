import { ArrowBigUp, Building2, Calendar, Clock, MapPin, ShieldCheck, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  STATUS_META,
  type IssueDetailDTO,
  type IssueStatus,
} from '../../../shared/types';
import { ApiError, api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { AccessibleModal } from './AccessibleModal';
import { ComplaintDossier } from './ComplaintDossier';
import { CategoryBadge, PriorityBadge, StatusBadge } from './StatusBadge';

interface IssueDetailModalProps {
  issueId: number | null;
  onClose: () => void;
  onUpdated: (issue: IssueDetailDTO) => void;
  onToggleUpvote: (issueId: number) => void;
}

export function IssueDetailModal({
  issueId,
  onClose,
  onUpdated,
  onToggleUpvote,
}: IssueDetailModalProps) {
  const { user } = useAuth();
  const [issue, setIssue] = useState<IssueDetailDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  // Official status form
  const [nextStatus, setNextStatus] = useState<IssueStatus>('acknowledged');
  const [statusNote, setStatusNote] = useState('');
  const [resolutionFile, setResolutionFile] = useState<File | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (issueId === null) {
      setIssue(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setStatusMessage(null);

    api.issues
      .detail(issueId)
      .then((res) => {
        if (!cancelled) {
          setIssue(res.issue);
          setNextStatus(res.issue.status === 'submitted' ? 'acknowledged' : res.issue.status);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Failed to load issue details.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [issueId]);

  async function handleUpvoteInsideModal() {
    if (!issue) return;
    await onToggleUpvote(issue.id);
    const refreshed = await api.issues.detail(issue.id);
    setIssue(refreshed.issue);
  }

  async function handleResendComplaint() {
    if (!issue) return;
    setResending(true);
    try {
      const res = await api.issues.resendComplaint(issue.id);
      setIssue(res.issue);
      onUpdated(res.issue);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to re-dispatch complaint.');
    } finally {
      setResending(false);
    }
  }

  async function handleStatusSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!issue) return;
    setUpdatingStatus(true);
    setError(null);
    setStatusMessage(null);

    try {
      const fd = new FormData();
      fd.append('status', nextStatus);
      fd.append('note', statusNote);
      if (resolutionFile) {
        fd.append('resolutionPhoto', resolutionFile);
      }
      const res = await api.issues.updateStatus(issue.id, fd);
      setIssue(res.issue);
      onUpdated(res.issue);
      setStatusNote('');
      setResolutionFile(null);
      setStatusMessage(`Status updated to "${STATUS_META[nextStatus].label}" and logged publicly.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update status.');
    } finally {
      setUpdatingStatus(false);
    }
  }

  return (
    <AccessibleModal
      open={issueId !== null}
      onClose={onClose}
      labelledBy="detail-modal-title"
      maxWidthClass="max-w-4xl"
    >
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {issue && (
                <>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700">
                    {issue.complaintRef}
                  </span>
                  <CategoryBadge category={issue.category} />
                  <StatusBadge status={issue.status} />
                  <PriorityBadge priority={issue.priority} />
                </>
              )}
            </div>
            <h2 id="detail-modal-title" className="mt-2 text-xl font-bold text-slate-900">
              {issue ? issue.title : 'Loading civic issue...'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close issue detail dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {loading && <p className="py-10 text-center text-sm text-slate-600">Loading details...</p>}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
          >
            {error}
          </div>
        )}

        {issue && !loading && (
          <div className="mt-5 space-y-6">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              <div className="space-y-3 md:col-span-2">
                <p className="text-sm leading-relaxed text-slate-800">{issue.description}</p>

                <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 sm:grid-cols-2">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-blue-700" aria-hidden="true" />
                    <span>
                      {issue.address} ({issue.ward})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-blue-700" aria-hidden="true" />
                    <span>{issue.department}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    <span>Reported {new Date(issue.createdAt + 'Z').toLocaleString()}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    <span>
                      GPS: {issue.latitude.toFixed(5)}, {issue.longitude.toFixed(5)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleUpvoteInsideModal()}
                    aria-pressed={issue.hasUpvoted}
                    className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition ${
                      issue.hasUpvoted
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-300 bg-white text-slate-800 hover:border-blue-500 hover:bg-blue-50'
                    }`}
                  >
                    <ArrowBigUp
                      className={`h-5 w-5 ${issue.hasUpvoted ? 'fill-white' : ''}`}
                      aria-hidden="true"
                    />
                    {issue.hasUpvoted ? 'Upvoted' : 'Upvote This Issue'} ({issue.upvoteCount})
                  </button>
                  <span className="text-xs text-slate-600">
                    5+ upvotes = High Priority • 15+ upvotes = Critical Auto-Escalation
                  </span>
                </div>
              </div>

              <div>
                {issue.photoUrl ? (
                  <img
                    src={issue.photoUrl}
                    alt={issue.photoAlt || issue.title}
                    className="h-48 w-full rounded-xl border border-slate-200 object-cover"
                  />
                ) : (
                  <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500">
                    No photo attached to this report.
                  </div>
                )}
              </div>
            </div>

            {user?.role === 'official' && (
              <section
                aria-labelledby="official-action-heading"
                className="rounded-xl border border-blue-200 bg-blue-50/70 p-4"
              >
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-blue-800" aria-hidden="true" />
                  <h3 id="official-action-heading" className="text-sm font-bold text-blue-950">
                    Municipal Official Action Panel
                  </h3>
                </div>

                {statusMessage && (
                  <div
                    role="status"
                    className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900"
                  >
                    {statusMessage}
                  </div>
                )}

                <form onSubmit={handleStatusSubmit} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <label htmlFor="official-status" className="block text-xs font-semibold text-slate-800">
                      New Status
                    </label>
                    <select
                      id="official-status"
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as IssueStatus)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {Object.entries(STATUS_META).map(([key, meta]) => (
                        <option key={key} value={key}>
                          {meta.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-8">
                    <label htmlFor="official-note" className="block text-xs font-semibold text-slate-800">
                      Public Accountability Note
                    </label>
                    <input
                      id="official-note"
                      type="text"
                      required
                      minLength={3}
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="e.g., Field crew dispatched with asphalt patching unit."
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-12">
                    <div className="text-xs font-medium text-slate-700">
                      <label htmlFor="official-resolution-photo">
                        Optional Resolution Proof Photo:
                      </label>
                      <input
                        id="official-resolution-photo"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => setResolutionFile(e.target.files?.[0] ?? null)}
                        className="ml-2 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={updatingStatus}
                      className="rounded-lg bg-blue-800 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
                    >
                      {updatingStatus ? 'Updating...' : 'Publish Official Update'}
                    </button>
                  </div>
                </form>
              </section>
            )}

            <section aria-labelledby="timeline-heading">
              <h3 id="timeline-heading" className="text-base font-bold text-slate-900">
                Public Status & Accountability Timeline
              </h3>
              <ol className="mt-3 space-y-3 border-l-2 border-slate-200 pl-4">
                {issue.history.map((entry) => (
                  <li key={entry.id} className="relative">
                    <span
                      className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-blue-700 ring-4 ring-white"
                      aria-hidden="true"
                    />
                    <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={entry.toStatus} />
                          <span className="font-semibold text-slate-900">
                            {entry.changedByName}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                            {entry.changedByRole}
                          </span>
                        </div>
                        <span className="text-slate-500">
                          {new Date(entry.createdAt + 'Z').toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-slate-700">{entry.note}</p>
                      {entry.resolutionPhotoUrl && (
                        <img
                          src={entry.resolutionPhotoUrl}
                          alt="Municipal resolution verification"
                          className="mt-2 h-28 w-40 rounded-lg border border-slate-200 object-cover"
                        />
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <ComplaintDossier
              dossier={issue.dossier}
              canResend={Boolean(user)}
              resending={resending}
              onResend={() => void handleResendComplaint()}
            />
          </div>
        )}
    </AccessibleModal>
  );
}
