import { Download, MailCheck, Printer, RefreshCw } from 'lucide-react';
import type { MunicipalComplaintDossier } from '../../../shared/types';

interface ComplaintDossierProps {
  dossier: MunicipalComplaintDossier;
  canResend: boolean;
  resending: boolean;
  onResend: () => void;
}

export function ComplaintDossier({
  dossier,
  canResend,
  resending,
  onResend,
}: ComplaintDossierProps) {
  function handleDownloadTxt() {
    const blob = new Blob([dossier.formalLetter], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${dossier.complaintRef}-municipal-complaint.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section
      id="printable-complaint-dossier"
      aria-labelledby="dossier-heading"
      className="rounded-xl border border-slate-200 bg-slate-50 p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="dossier-heading" className="text-base font-bold text-slate-900">
            Auto-Generated Municipal Complaint Dossier
          </h3>
          <p className="text-xs text-slate-600">
            Routed to <strong>{dossier.department}</strong> ({dossier.departmentEmail}) • Target SLA:{' '}
            {dossier.slaHours}h
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print / Save PDF
          </button>
          <button
            type="button"
            onClick={handleDownloadTxt}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download Letter
          </button>
          {canResend && (
            <button
              type="button"
              onClick={onResend}
              disabled={resending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} aria-hidden="true" />
              {resending ? 'Dispatching...' : 'Re-dispatch Notice'}
            </button>
          )}
        </div>
      </div>

      <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-slate-800">
        {dossier.formalLetter}
      </pre>

      <div className="no-print mt-4">
        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">
          Automated Municipal Dispatch Log ({dossier.dispatches.length})
        </h4>
        <ul className="mt-2 space-y-1.5">
          {dossier.dispatches.map((d) => (
            <li
              key={d.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2">
                <MailCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                <span className="font-medium text-slate-900">{d.payloadSummary}</span>
              </div>
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                {d.channel} • {d.deliveryStatus} • {new Date(d.createdAt + 'Z').toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
