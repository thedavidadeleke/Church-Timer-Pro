import React, { useMemo, useState } from 'react';
import { Check, ClipboardCopy, Download, X } from 'lucide-react';
import type { TimerState } from '../types/timer';
import {
  buildServiceReportRows,
  formatAdjustmentBadge,
  formatClockTime,
  formatDurationBadge,
  formatEventTimeframe,
} from '../utils/timerLogic';

interface ServiceReportModalProps {
  isOpen: boolean;
  state: TimerState;
  nowMs: number;
  onClose: () => void;
}

export const ServiceReportModal: React.FC<ServiceReportModalProps> = ({
  isOpen,
  state,
  nowMs,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  const rows = useMemo(() => buildServiceReportRows(state, nowMs), [state, nowMs]);

  if (!isOpen) return null;

  const totalPlanned = rows.reduce((sum, r) => sum + r.plannedDurationSeconds, 0);
  const totalAdjusted = rows.reduce((sum, r) => sum + r.adjustedSeconds, 0);
  const totalActual = rows.reduce((sum, r) => sum + r.actualElapsedSeconds, 0);
  const totalOvertime = rows.reduce((sum, r) => sum + r.overtimeSeconds, 0);

  const formatVariance = (seconds: number) => {
    if (seconds === 0) return '00:00';
    const sign = seconds > 0 ? '+' : '-';
    return `${sign}${formatDurationBadge(Math.abs(seconds))}`;
  };

  const buildPlainTextSummary = () => {
    const header = `${state.settings.churchName} — Service Time Report`;
    const dateLine = `Generated: ${new Date(nowMs).toLocaleString()}`;
    const totals = `Planned: ${formatDurationBadge(totalPlanned)} | Adjusted: ${formatVariance(totalAdjusted)} | Actual: ${formatDurationBadge(totalActual)} | Overtime: ${formatDurationBadge(totalOvertime)}`;
    const lines = rows.map((r, i) => {
      const tf = formatEventTimeframe(r);
      const ext = r.adjustedSeconds ? ` | Adj ${formatAdjustmentBadge(r.adjustedSeconds)}` : '';
      const ot = r.overtimeSeconds > 0 ? ` | Overtime +${formatDurationBadge(r.overtimeSeconds)}` : '';
      return `${i + 1}. ${r.title}${tf ? ` (${tf})` : ''} — Planned ${formatDurationBadge(r.plannedDurationSeconds)}${ext} | Spent ${formatDurationBadge(r.actualElapsedSeconds)}${ot}`;
    });
    return [header, dateLine, totals, '', ...lines].join('\n');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainTextSummary());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleExportCsv = () => {
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const header = [
      'Order',
      'Event',
      'Speaker',
      'Scheduled Timeframe',
      'Planned Duration',
      'Adjustment',
      'Effective Duration',
      'Actual Time Spent',
      'Overtime',
      'Started At',
    ];
    const body = rows.map((r, idx) => [
      String(idx + 1),
      escapeCsv(r.title),
      escapeCsv(r.speaker || ''),
      escapeCsv(formatEventTimeframe(r)),
      formatDurationBadge(r.plannedDurationSeconds),
      r.adjustedSeconds ? formatAdjustmentBadge(r.adjustedSeconds) : '0:00',
      formatDurationBadge(r.effectiveDurationSeconds),
      formatDurationBadge(r.actualElapsedSeconds),
      r.overtimeSeconds > 0 ? `+${formatDurationBadge(r.overtimeSeconds)}` : '0:00',
      escapeCsv(r.startedAtMs ? formatClockTime(new Date(r.startedAtMs), '12h') : ''),
    ]);
    const csv = [header.join(','), ...body.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${state.settings.churchName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-time-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(
      {
        churchName: state.settings.churchName,
        generatedAt: new Date(nowMs).toISOString(),
        totals: {
          plannedDurationSeconds: totalPlanned,
          adjustedSeconds: totalAdjusted,
          actualElapsedSeconds: totalActual,
          overtimeSeconds: totalOvertime,
        },
        events: rows,
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${state.settings.churchName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-time-report.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="service-report-title"
      data-testid="service-report-modal"
    >
      <div className="bg-[var(--ctp-surface)] text-[var(--ctp-text)] border border-[var(--ctp-border)] rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-[var(--ctp-border)] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="service-report-title" className="font-display text-lg font-bold">
              Service Time Report
            </h2>
            <p className="text-xs text-[var(--ctp-text-muted)] mt-0.5">
              {state.settings.churchName} · How time was spent across the Order of Service
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close service report"
            className="p-2 rounded-lg text-[var(--ctp-text-muted)] hover:text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-5">
          {/* Summary Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-[var(--ctp-surface-alt)] border border-[var(--ctp-border)]">
              <div className="text-[11px] font-medium text-[var(--ctp-text-muted)]">Total Planned</div>
              <div className="font-timer text-lg font-bold mt-1">{formatDurationBadge(totalPlanned)}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[var(--ctp-surface-alt)] border border-[var(--ctp-border)]">
              <div className="text-[11px] font-medium text-[var(--ctp-text-muted)]">Extended / Cut</div>
              <div
                className={`font-timer text-lg font-bold mt-1 ${
                  totalAdjusted > 0
                    ? 'text-amber-500'
                    : totalAdjusted < 0
                      ? 'text-sky-500'
                      : 'text-[var(--ctp-text)]'
                }`}
              >
                {formatVariance(totalAdjusted)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[var(--ctp-surface-alt)] border border-[var(--ctp-border)]">
              <div className="text-[11px] font-medium text-[var(--ctp-text-muted)]">Actual Spent</div>
              <div className="font-timer text-lg font-bold mt-1 text-[var(--ctp-accent)]">
                {formatDurationBadge(totalActual)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[var(--ctp-surface-alt)] border border-[var(--ctp-border)]">
              <div className="text-[11px] font-medium text-[var(--ctp-text-muted)]">Total Overtime</div>
              <div
                className={`font-timer text-lg font-bold mt-1 ${
                  totalOvertime > 0 ? 'text-red-500' : 'text-emerald-500'
                }`}
              >
                {totalOvertime > 0 ? `+${formatDurationBadge(totalOvertime)}` : 'On Time'}
              </div>
            </div>
          </div>

          {/* Per-event Breakdown */}
          <div className="border border-[var(--ctp-border)] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--ctp-surface-alt)] border-b border-[var(--ctp-border)] text-[var(--ctp-text-muted)]">
                  <th className="py-2.5 px-3 font-medium">#</th>
                  <th className="py-2.5 px-3 font-medium">Event</th>
                  <th className="py-2.5 px-3 font-medium whitespace-nowrap">Scheduled</th>
                  <th className="py-2.5 px-3 font-medium text-right whitespace-nowrap">Planned</th>
                  <th className="py-2.5 px-3 font-medium text-right whitespace-nowrap">Adj.</th>
                  <th className="py-2.5 px-3 font-medium text-right whitespace-nowrap">Actual</th>
                  <th className="py-2.5 px-3 font-medium text-right whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ctp-border-soft)]">
                {rows.map((r, idx) => {
                  const tf = formatEventTimeframe(r);
                  const notRun = r.actualElapsedSeconds === 0 && !r.startedAtMs;
                  const statusText = notRun
                    ? 'Not run'
                    : r.overtimeSeconds > 0
                      ? `+${formatDurationBadge(r.overtimeSeconds)} over`
                      : r.actualElapsedSeconds < r.effectiveDurationSeconds
                        ? `${formatDurationBadge(r.effectiveDurationSeconds - r.actualElapsedSeconds)} under`
                        : 'On time';
                  const statusClass = notRun
                    ? 'text-[var(--ctp-text-muted)]'
                    : r.overtimeSeconds > 0
                      ? 'text-red-500 font-semibold'
                      : 'text-emerald-500 font-medium';

                  return (
                    <tr key={r.eventId} className="hover:bg-[var(--ctp-surface-hover)]">
                      <td className="py-2.5 px-3 font-timer text-[var(--ctp-text-muted)]">{idx + 1}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[var(--ctp-text)]">{r.title}</div>
                        {r.speaker && (
                          <div className="text-[11px] text-[var(--ctp-text-muted)]">{r.speaker}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-timer text-[var(--ctp-text-muted)] whitespace-nowrap">
                        {tf || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-timer text-right whitespace-nowrap">
                        {formatDurationBadge(r.plannedDurationSeconds)}
                      </td>
                      <td className="py-2.5 px-3 font-timer text-right whitespace-nowrap">
                        {r.adjustedSeconds !== 0 ? (
                          <span className={r.adjustedSeconds > 0 ? 'text-amber-500 font-semibold' : 'text-sky-500 font-semibold'}>
                            {formatAdjustmentBadge(r.adjustedSeconds)}
                          </span>
                        ) : (
                          <span className="text-[var(--ctp-text-muted)]">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-timer text-right font-semibold whitespace-nowrap">
                        {formatDurationBadge(r.actualElapsedSeconds)}
                      </td>
                      <td className={`py-2.5 px-3 text-right whitespace-nowrap ${statusClass}`}>
                        {statusText}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-hover)] cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied Summary' : 'Copy Summary'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-hover)] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-hover)] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[var(--ctp-accent)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
