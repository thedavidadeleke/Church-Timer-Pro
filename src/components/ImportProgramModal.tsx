import React, { useMemo, useRef, useState } from 'react';
import { ClipboardPaste, FileUp, X } from 'lucide-react';
import type { ProgramEvent } from '../types/timer';
import {
  formatDurationBadge,
  formatEventTimeframe,
  parseProgramImport,
} from '../utils/timerLogic';

interface ImportProgramModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportEvents: (events: ProgramEvent[], mode: 'replace' | 'append', churchName?: string) => void;
}

export const ImportProgramModal: React.FC<ImportProgramModalProps> = ({
  isOpen,
  onClose,
  onImportEvents,
}) => {
  const [rawText, setRawText] = useState('');
  const [mode, setMode] = useState<'replace' | 'append'>('replace');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [clipboardNotice, setClipboardNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parsed = useMemo(() => parseProgramImport(rawText), [rawText]);

  if (!isOpen) return null;

  const readFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    readFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handlePasteFromClipboard = async () => {
    setClipboardNotice(null);
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setRawText(text);
      } else {
        setClipboardNotice('Clipboard is empty.');
      }
    } catch {
      setClipboardNotice('Press Ctrl+V / Cmd+V directly inside the box below.');
    }
  };

  const handleApply = () => {
    if (parsed.events.length === 0) return;
    onImportEvents(parsed.events, mode, parsed.churchName);
    setRawText('');
    onClose();
  };

  const formatLabel = rawText.trim() ? parsed.detectedFormat.toUpperCase() : 'Auto-detect';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="bg-[var(--ctp-surface)] text-[var(--ctp-text)] border border-[var(--ctp-border)] rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-[var(--ctp-border)] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="import-modal-title" className="font-display text-lg font-bold">
              Import Order of Service
            </h2>
            <p className="text-xs text-[var(--ctp-text-muted)] mt-0.5">
              Drop a file, paste from clipboard, or type — JSON, CSV, and plain text (including AM/PM times) are detected automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="p-2 rounded-lg text-[var(--ctp-text-muted)] hover:text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-4">
          {/* Quick Actions: 1-Click Paste & Drop/Upload File */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFile(false);
              readFile(e.dataTransfer.files?.[0]);
            }}
            className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-dashed transition-colors ${
              isDraggingFile
                ? 'border-[var(--ctp-accent)] bg-[var(--ctp-accent-soft)]'
                : 'border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)]'
            }`}
          >
            <div className="text-xs text-[var(--ctp-text-muted)]">
              Drag &amp; drop a <span className="font-medium text-[var(--ctp-text)]">.json</span>,{' '}
              <span className="font-medium text-[var(--ctp-text)]">.csv</span>, or{' '}
              <span className="font-medium text-[var(--ctp-text)]">.txt</span> file here, or paste directly.
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handlePasteFromClipboard}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--ctp-accent)] hover:bg-[var(--ctp-accent-hover)] text-white text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Paste Clipboard</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.csv,.txt,.md"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--ctp-surface)] border border-[var(--ctp-border)] text-[var(--ctp-text)] text-xs font-medium hover:bg-[var(--ctp-surface-hover)] cursor-pointer whitespace-nowrap"
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>Choose File</span>
              </button>
            </div>
          </div>

          {clipboardNotice && (
            <p className="text-xs text-[var(--ctp-text-muted)]">{clipboardNotice}</p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="import-program-textarea" className="text-xs font-medium text-[var(--ctp-text)]">
                  Paste Order of service. JSON, CSV, or Plain Text
                </label>
                {rawText.trim() && (
                  <button
                    type="button"
                    onClick={() => setRawText('')}
                    className="text-[11px] text-[var(--ctp-text-muted)] hover:text-[var(--ctp-text)] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <textarea
                id="import-program-textarea"
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                rows={11}
                className="w-full p-3 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-input-bg)] font-timer text-xs text-[var(--ctp-text)] placeholder:text-[var(--ctp-text-muted)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder={`Paste anything here — format is detected automatically:\n\nOpening Prayer: Min Tomi (9:00 AM - 9:10 AM)\nPraise & Worship - 20m - Worship Team\nSermon | 35:00 | Lead Pastor`}
              />
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--ctp-text)]">Parsed Preview</span>
                <span className="text-[var(--ctp-text-muted)]" data-testid="import-detected-format">
                  Format: {formatLabel} · {parsed.events.length} item(s)
                </span>
              </div>

              <div className="border border-[var(--ctp-border)] rounded-xl bg-[var(--ctp-input-bg)] flex-1 max-h-[246px] overflow-y-auto divide-y divide-[var(--ctp-border-soft)]">
                {parsed.events.length === 0 ? (
                  <div className="p-4 text-xs text-[var(--ctp-text-muted)] leading-relaxed">
                    Paste your order of service on the left or drop a file above. We automatically detect JSON, CSV, or plain text lines with durations (e.g. 15m, 15:00) or AM/PM timeframes (e.g. 9:00 AM - 9:15 AM).
                  </div>
                ) : (
                  parsed.events.map((ev, i) => {
                    const timeframe = formatEventTimeframe(ev);
                    return (
                      <div key={`${ev.id}-${i}`} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">
                            {i + 1}. {ev.title}
                          </div>
                          {(ev.speaker || timeframe) && (
                            <div className="text-[11px] text-[var(--ctp-text-muted)] truncate">
                              {[timeframe, ev.speaker].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </div>
                        <span className="font-timer text-xs text-[var(--ctp-text-muted)] shrink-0">
                          {formatDurationBadge(ev.durationSeconds)}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              {parsed.errors.length > 0 && (
                <div className="text-xs text-red-500 bg-red-500/10 border border-red-500/25 rounded-lg p-2.5">
                  {parsed.errors[0]}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-[var(--ctp-bg)] border border-[var(--ctp-border)] rounded-lg">
            <button
              type="button"
              onClick={() => setMode('replace')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                mode === 'replace'
                  ? 'bg-[var(--ctp-surface)] text-[var(--ctp-text)] shadow-sm'
                  : 'text-[var(--ctp-text-muted)]'
              }`}
            >
              Replace Queue
            </button>
            <button
              type="button"
              onClick={() => setMode('append')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                mode === 'append'
                  ? 'bg-[var(--ctp-surface)] text-[var(--ctp-text)] shadow-sm'
                  : 'text-[var(--ctp-text-muted)]'
              }`}
            >
              Append to Queue
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-hover)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={parsed.events.length === 0}
              className="px-4 py-2 rounded-xl bg-[var(--ctp-accent)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              Import {parsed.events.length} Event(s)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
