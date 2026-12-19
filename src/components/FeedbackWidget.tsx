import React, { useCallback, useEffect, useRef, useState } from 'react';
import { domToPng } from 'modern-screenshot';
import {
  Bug,
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  ImagePlus,
  Lightbulb,
  Mail,
  MessageSquare,
  MessageSquarePlus,
  Trash2,
  X,
} from 'lucide-react';
import type { FeedbackCategory, FeedbackDeliveryStatus, FeedbackEntry } from '../types/feedback';

interface FeedbackWidgetProps {
  sessionId: string;
  consoleTheme: string;
  stageTheme: string;
}

const BUILDER_EMAIL = 'thedavidadeleke@gmail.com';
const BUILDER_GITHUB_REPO = 'thedavidadeleke/Church-Timer-Pro';
const LOCAL_FALLBACK_KEY = 'church-timer-pro:feedback-log:v1';

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const mimeMatch = /^data:([^;]+);base64$/.exec(parts[0]);
    const mime = mimeMatch?.[1] || 'image/png';
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

function buildMailtoHref(entry: FeedbackEntry): string {
  const label =
    entry.category === 'issue'
      ? 'Issue Report'
      : entry.category === 'feature'
        ? 'Feature Idea'
        : 'Feedback';
  const subject = `[Church Timer Pro ${label}] ${entry.message.split('\n')[0].slice(0, 60)}`;
  const body = [
    `Category: ${label}`,
    entry.reporterName ? `From: ${entry.reporterName}` : null,
    entry.appContext ? `Context: ${entry.appContext}` : null,
    `Time: ${entry.createdAtIso}`,
    '',
    entry.message,
    entry.screenshotDataUrl
      ? '\n(Note: Download the PNG screenshot in Church Timer Pro and attach it to this email.)'
      : null,
  ]
    .filter(Boolean)
    .join('\n');
  return `mailto:${BUILDER_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function buildGitHubIssueHref(entry: FeedbackEntry): string {
  const label =
    entry.category === 'issue'
      ? 'Bug / Issue'
      : entry.category === 'feature'
        ? 'Feature Request'
        : 'Feedback';
  const title = `[${label}] ${entry.message.split('\n')[0].slice(0, 72)}`;
  const body = [
    `**Category:** ${label}`,
    entry.reporterName ? `**Reporter:** ${entry.reporterName}` : null,
    entry.appContext ? `**Context:** ${entry.appContext}` : null,
    `**Logged At:** ${entry.createdAtIso}`,
    '',
    '### Details',
    entry.message,
    entry.screenshotDataUrl
      ? '\n*(Tip: Drag your downloaded PNG screenshot here to attach it to the GitHub issue.)*'
      : null,
  ]
    .filter(Boolean)
    .join('\n');
  return `https://github.com/${BUILDER_GITHUB_REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}

function readLocalFallback(): FeedbackEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FeedbackEntry[]) : [];
  } catch {
    return [];
  }
}

function writeLocalFallback(entries: FeedbackEntry[]) {
  try {
    localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(entries.slice(0, 50)));
  } catch {
    // Ignore localStorage quota overflow from large screenshots
  }
}

const CATEGORY_OPTIONS: {
  id: FeedbackCategory;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'issue', label: 'Report Issue', icon: Bug },
  { id: 'feature', label: 'Feature Idea', icon: Lightbulb },
  { id: 'general', label: 'General Note', icon: MessageSquare },
];

export const FeedbackWidget: React.FC<FeedbackWidgetProps> = ({
  sessionId,
  consoleTheme,
  stageTheme,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'new' | 'logs'>('new');
  const [entries, setEntries] = useState<FeedbackEntry[]>(() => readLocalFallback());

  // Form state
  const [category, setCategory] = useState<FeedbackCategory>('issue');
  const [reporterName, setReporterName] = useState('');
  const [message, setMessage] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedShotId, setExpandedShotId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchServerLogs = useCallback(async () => {
    try {
      const res = await fetch('/api/feedback');
      if (!res.ok) return;
      const data = (await res.json()) as { entries?: FeedbackEntry[] };
      if (Array.isArray(data.entries)) {
        setEntries(data.entries);
        writeLocalFallback(data.entries);
      }
    } catch {
      // Keep local fallback entries when offline
    }
  }, []);

  useEffect(() => {
    void fetchServerLogs();
  }, [fetchServerLogs]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const handleOpen = () => {
    setIsOpen(true);
    setErrorMsg(null);
    setStatusBanner(null);
    void fetchServerLogs();
  };

  const handleTakeScreenshot = async () => {
    setErrorMsg(null);
    setIsCapturing(true);

    try {
      // Allow React to hide the feedback UI before capturing the screen underneath
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => window.setTimeout(resolve, 60)),
      );

      const bgColor =
        getComputedStyle(document.body).backgroundColor || '#F8FAFC';

      const dataUrl = await domToPng(document.body, {
        scale: 1,
        backgroundColor: bgColor,
        filter: (node) =>
          !(node instanceof HTMLElement && node.dataset?.feedbackUi === 'true'),
      });

      setScreenshotDataUrl(dataUrl);
    } catch {
      setErrorMsg(
        'Could not capture automatically in this browser. Use Upload Image or paste a screenshot (Ctrl+V / Cmd+V).',
      );
    } finally {
      setIsCapturing(false);
    }
  };

  const readImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please attach a valid PNG, JPG, or WebP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setScreenshotDataUrl(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          readImageFile(file);
          break;
        }
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) {
      setErrorMsg('Please enter feedback details or describe the issue.');
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);

    const appContext = `Room ${sessionId} · Console ${consoleTheme} · Stage ${stageTheme} · ${window.innerWidth}×${window.innerHeight}`;

    let savedEntry: FeedbackEntry = {
      id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      category,
      message: trimmed,
      ...(reporterName.trim() ? { reporterName: reporterName.trim() } : {}),
      ...(screenshotDataUrl ? { screenshotDataUrl } : {}),
      appContext,
      createdAtIso: new Date().toISOString(),
      deliveryStatus: 'local',
    };

    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          message: trimmed,
          reporterName: reporterName.trim() || undefined,
          screenshotDataUrl,
          appContext,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as { entry?: FeedbackEntry };
        if (data.entry) {
          savedEntry = data.entry;
        }
      }
    } catch {
      // Offline / server unavailable; keep local fallback entry
    }

    let bannerMessage =
      'Saved locally. Use Email or GitHub Issue below if you want to send manually.';

    if (savedEntry.deliveryStatus === 'github') {
      bannerMessage = savedEntry.deliveryDetail || 'Sent to GitHub Issues.';
    } else if (savedEntry.deliveryStatus === 'emailed') {
      bannerMessage = savedEntry.deliveryDetail || `Sent to ${BUILDER_EMAIL}.`;
    } else {
      // Forward via zero-secret FormSubmit endpoint straight to builder email (with screenshot attachment)
      try {
        const formData = new FormData();
        formData.append(
          '_subject',
          `[Church Timer Pro ${category}] ${trimmed.split('\n')[0].slice(0, 60)}`,
        );
        formData.append('_template', 'table');
        formData.append('_captcha', 'false');
        formData.append('category', category);
        formData.append('reporter', reporterName.trim() || 'Anonymous Console User');
        formData.append('message', trimmed);
        formData.append('context', appContext);
        if (screenshotDataUrl) {
          const blob = dataUrlToBlob(screenshotDataUrl);
          if (blob) {
            formData.append('attachment', blob, `${savedEntry.id}.png`);
          }
        }

        const mailRes = await fetch(`https://formsubmit.co/ajax/${BUILDER_EMAIL}`, {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: formData,
        });
        const mailJson = (await mailRes.json().catch(() => ({}))) as {
          success?: boolean | string;
          message?: string;
        };

        const rawMsg = (mailJson.message || '').toLowerCase();
        let nextStatus: FeedbackDeliveryStatus = 'local';
        let nextDetail = 'Saved locally';

        if (rawMsg.includes('activate') || rawMsg.includes('confirm')) {
          nextStatus = 'activation_pending';
          nextDetail = `Check ${BUILDER_EMAIL} once to click FormSubmit activation link`;
          bannerMessage = `Sent! Check ${BUILDER_EMAIL} once to click FormSubmit's activation email so future reports deliver automatically.`;
        } else if (mailRes.ok && (mailJson.success === true || mailJson.success === 'true')) {
          nextStatus = 'emailed';
          nextDetail = `Sent directly to ${BUILDER_EMAIL}`;
          bannerMessage = `Sent directly to ${BUILDER_EMAIL}!`;
        }

        savedEntry = {
          ...savedEntry,
          deliveryStatus: nextStatus,
          deliveryDetail: nextDetail,
        };

        void fetch(`/api/feedback/${encodeURIComponent(savedEntry.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deliveryStatus: nextStatus,
            deliveryDetail: nextDetail,
          }),
        }).catch(() => {});
      } catch {
        // Offline church booth — local entry still saved safely
      }
    }

    const next = [savedEntry, ...entries];
    setEntries(next);
    writeLocalFallback(next);
    setIsSubmitting(false);

    setMessage('');
    setScreenshotDataUrl(null);
    setStatusBanner(bannerMessage);
    setActiveTab('logs');
  };

  const handleDeleteEntry = async (id: string) => {
    const next = entries.filter((item) => item.id !== id);
    setEntries(next);
    writeLocalFallback(next);
    try {
      await fetch(`/api/feedback/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch {
      // Ignore network error on delete
    }
  };

  const handleExportLogs = () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        app: 'Church Timer Pro',
        entries,
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `church-timer-pro-feedback-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadScreenshot = (dataUrl: string, id: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `church-timer-pro-${id}.png`;
    a.click();
  };

  return (
    <>
      {/* Bottom-Right Floating Feedback Trigger */}
      {!isCapturing && (
        <button
          type="button"
          onClick={handleOpen}
          data-feedback-ui="true"
          data-testid="feedback-corner-btn"
          aria-label="Open Feedback and Issue Log"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--ctp-surface)] hover:bg-[var(--ctp-surface-hover)] text-[var(--ctp-text)] border border-[var(--ctp-border)] shadow-lg text-sm font-medium transition-all cursor-pointer whitespace-nowrap"
        >
          <MessageSquarePlus className="w-4 h-4 text-[var(--ctp-accent)]" />
          <span>Feedback</span>
          {entries.length > 0 && (
            <span className="font-timer text-xs font-semibold px-1.5 py-0.5 rounded-md bg-[var(--ctp-accent-soft)] text-[var(--ctp-accent-soft-text)]">
              {entries.length}
            </span>
          )}
        </button>
      )}

      {/* Feedback & Issue Logger Modal */}
      {isOpen && !isCapturing && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          data-feedback-ui="true"
          data-testid="feedback-modal"
          onPaste={handlePaste}
        >
          <div className="bg-[var(--ctp-surface)] text-[var(--ctp-text)] rounded-2xl border border-[var(--ctp-border)] shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-6 py-4 border-b border-[var(--ctp-border)] flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold">
                  Feedback &amp; Issue Log
                </h2>
                <p className="text-xs text-[var(--ctp-text-muted)]">
                  Reports are saved locally and sent to {BUILDER_EMAIL} or GitHub Issues.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close feedback"
                className="p-2 rounded-lg text-[var(--ctp-text-muted)] hover:text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="px-6 pt-3 border-b border-[var(--ctp-border-soft)] flex items-center gap-2 bg-[var(--ctp-surface-alt)]">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('new');
                  setStatusBanner(null);
                }}
                className={`px-4 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'new'
                    ? 'border-[var(--ctp-accent)] text-[var(--ctp-text)] bg-[var(--ctp-surface)]'
                    : 'border-transparent text-[var(--ctp-text-muted)] hover:text-[var(--ctp-text)]'
                }`}
              >
                Log Feedback
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('logs')}
                className={`px-4 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'logs'
                    ? 'border-[var(--ctp-accent)] text-[var(--ctp-text)] bg-[var(--ctp-surface)]'
                    : 'border-transparent text-[var(--ctp-text-muted)] hover:text-[var(--ctp-text)]'
                }`}
              >
                Logged Items ({entries.length})
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto flex-1">
              {activeTab === 'new' ? (
                <form id="feedback-log-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
                  {/* Category */}
                  <div className="grid grid-cols-3 gap-2">
                    {CATEGORY_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const selected = category === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCategory(opt.id)}
                          className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                            selected
                              ? 'border-[var(--ctp-accent)] bg-[var(--ctp-accent-soft)] text-[var(--ctp-accent-soft-text)]'
                              : 'border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-hover)]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Reporter */}
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="feedback-reporter"
                      className="text-xs font-medium text-[var(--ctp-text-muted)]"
                    >
                      Your Name / Role (optional)
                    </label>
                    <input
                      id="feedback-reporter"
                      type="text"
                      value={reporterName}
                      onChange={(e) => setReporterName(e.target.value)}
                      placeholder="e.g. Media Booth / Pastor Sam"
                      className="px-3 py-2 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-input-bg)] text-sm text-[var(--ctp-text)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  {/* Message */}
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="feedback-message"
                      className="text-xs font-medium text-[var(--ctp-text-muted)]"
                    >
                      Details
                    </label>
                    <textarea
                      id="feedback-message"
                      rows={3}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Describe what happened, steps to reproduce, or your suggestion..."
                      className="px-3 py-2.5 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-input-bg)] text-sm text-[var(--ctp-text)] focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
                    />
                  </div>

                  {/* Screenshot Capture & Upload */}
                  <div className="p-4 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[var(--ctp-text)]">
                          Screenshot (optional)
                        </p>
                        <p className="text-[11px] text-[var(--ctp-text-muted)]">
                          Capture the current screen, upload an image, or press Ctrl+V / Cmd+V to paste.
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleTakeScreenshot}
                          data-testid="feedback-take-screenshot"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--ctp-accent)] hover:bg-[var(--ctp-accent-hover)] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>{screenshotDataUrl ? 'Retake Screenshot' : 'Take Screenshot'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface)] hover:bg-[var(--ctp-surface-hover)] text-xs font-medium text-[var(--ctp-text)] cursor-pointer whitespace-nowrap"
                        >
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>Upload</span>
                        </button>

                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) readImageFile(f);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </div>
                    </div>

                    {screenshotDataUrl && (
                      <div className="relative rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface)] p-2 flex flex-col gap-2">
                        <img
                          src={screenshotDataUrl}
                          alt="Captured issue screenshot preview"
                          data-testid="feedback-screenshot-preview"
                          className="w-full max-h-40 object-contain rounded-lg bg-slate-950/5"
                        />
                        <div className="flex items-center justify-between text-[11px] text-[var(--ctp-text-muted)] px-1">
                          <span>Screenshot attached</span>
                          <button
                            type="button"
                            onClick={() => setScreenshotDataUrl(null)}
                            className="inline-flex items-center gap-1 text-red-500 hover:underline cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {errorMsg && <p className="text-xs text-red-500">{errorMsg}</p>}
                </form>
              ) : (
                <div className="flex flex-col gap-4">
                  {statusBanner && (
                    <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{statusBanner}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-[var(--ctp-text-muted)]">
                      {entries.length === 0
                        ? 'No feedback entries logged yet.'
                        : `${entries.length} logged item(s)`}
                    </p>
                    {entries.length > 0 && (
                      <button
                        type="button"
                        onClick={handleExportLogs}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] hover:bg-[var(--ctp-surface-hover)] text-xs font-medium text-[var(--ctp-text)] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export JSON</span>
                      </button>
                    )}
                  </div>

                  {entries.length === 0 ? (
                    <div className="py-10 text-center border border-dashed border-[var(--ctp-border)] rounded-xl text-xs text-[var(--ctp-text-muted)]">
                      Switch to <strong>Log Feedback</strong> to record an issue or suggestion.
                    </div>
                  ) : (
                    <ul className="flex flex-col gap-3">
                      {entries.map((item) => {
                        const categoryLabel =
                          item.category === 'issue'
                            ? 'Issue'
                            : item.category === 'feature'
                              ? 'Feature Idea'
                              : 'Note';
                        const isExpanded = expandedShotId === item.id;
                        return (
                          <li
                            key={item.id}
                            className="p-4 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] flex flex-col gap-2.5"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-semibold text-[var(--ctp-accent-soft-text)]">
                                  {categoryLabel}
                                </span>
                                {item.reporterName && (
                                  <>
                                    <span className="opacity-40">·</span>
                                    <span className="font-medium text-[var(--ctp-text)]">
                                      {item.reporterName}
                                    </span>
                                  </>
                                )}
                                <span className="opacity-40">·</span>
                                <span className="font-timer text-[11px] text-[var(--ctp-text-muted)]">
                                  {new Date(item.createdAtIso).toLocaleString()}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDeleteEntry(item.id)}
                                aria-label="Delete feedback entry"
                                className="p-1.5 rounded-lg text-[var(--ctp-text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <p className="text-sm text-[var(--ctp-text)] whitespace-pre-wrap">
                              {item.message}
                            </p>

                            {item.appContext && (
                              <p className="text-[11px] font-timer text-[var(--ctp-text-muted)]">
                                {item.appContext}
                              </p>
                            )}

                            {/* Direct Delivery Actions (Email & GitHub Issue) */}
                            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                              {item.deliveryDetail && (
                                <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                  {item.deliveryDetail}
                                </span>
                              )}
                              <a
                                href={buildMailtoHref(item)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-[var(--ctp-accent)] hover:underline"
                              >
                                <Mail className="w-3 h-3" />
                                <span>Email {BUILDER_EMAIL}</span>
                              </a>
                              <a
                                href={item.githubIssueUrl || buildGitHubIssueHref(item)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-[var(--ctp-accent)] hover:underline"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>
                                  {item.githubIssueUrl ? 'View GitHub Issue' : 'Open GitHub Issue'}
                                </span>
                              </a>
                            </div>

                            {item.screenshotDataUrl && (
                              <div className="pt-1 flex flex-col gap-2">
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedShotId(isExpanded ? null : item.id)
                                    }
                                    className="text-xs font-medium text-[var(--ctp-accent)] hover:underline cursor-pointer"
                                  >
                                    {isExpanded ? 'Hide Screenshot' : 'View Screenshot'}
                                  </button>
                                  <span className="text-[var(--ctp-text-muted)] opacity-40">·</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDownloadScreenshot(item.screenshotDataUrl!, item.id)
                                    }
                                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ctp-text-muted)] hover:text-[var(--ctp-text)] cursor-pointer"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>Download PNG</span>
                                  </button>
                                </div>

                                {isExpanded && (
                                  <img
                                    src={item.screenshotDataUrl}
                                    alt="Logged issue screenshot"
                                    className="w-full max-h-72 object-contain rounded-lg border border-[var(--ctp-border)] bg-slate-950/5"
                                  />
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {activeTab === 'new' && (
              <div className="px-6 py-4 border-t border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text-muted)] hover:text-[var(--ctp-text)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="feedback-log-form"
                  disabled={isSubmitting}
                  data-testid="feedback-submit-btn"
                  className="px-5 py-2 rounded-xl bg-[var(--ctp-accent)] hover:bg-[var(--ctp-accent-hover)] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Submit Feedback'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
