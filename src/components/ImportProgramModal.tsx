import React, { useMemo, useRef, useState } from 'react';
import { FileUp, X } from 'lucide-react';
import type { ProgramEvent } from '../types/timer';
import { formatDurationBadge, parseProgramImport } from '../utils/timerLogic';

interface ImportProgramModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportEvents: (events: ProgramEvent[], mode: 'replace' | 'append', churchName?: string) => void;
}

const SAMPLE_JSON = `{
  "churchName": "Living Impact Christian Centre",
  "events": [
    { "title": "Opening Prayer", "duration": "5:00", "speaker": "Elder Mark" },
    { "title": "Praise & Worship", "duration": "18:00", "speaker": "Worship Team" },
    { "title": "Announcements & Offering", "duration": "7:00", "speaker": "Deacon Sarah" },
    { "title": "Main Sermon", "duration": "35:00", "speaker": "Pastor Daniel" },
    { "title": "Closing Blessing", "duration": "5:00", "speaker": "Pastor Daniel" }
  ]
}`;

const SAMPLE_CSV = `Title,Duration,Speaker
Call to Worship,5:00,Elder Grace
Congregational Hymns,15:00,Choir
Scripture Reading,4:00,Youth Lead
Sermon Message,35:00,Lead Pastor
Benediction,3:00,Lead Pastor`;

const SAMPLE_TEXT = `1. Opening Prayer - 5:00 - Elder Mark
2. Praise & Worship (20m) - Worship Ministry
3. Announcements | 6m | Church Office
4. Main Message - 35:00 - Pastor Samuel
5. Altar Call & Dismissal (5m)`;

export const ImportProgramModal: React.FC<ImportProgramModalProps> = ({
  isOpen,
  onClose,
  onImportEvents,
}) => {
  const [rawText, setRawText] = useState(SAMPLE_JSON);
  const [mode, setMode] = useState<'replace' | 'append'>('replace');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parsed = useMemo(() => parseProgramImport(rawText), [rawText]);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleApply = () => {
    if (parsed.events.length === 0) return;
    onImportEvents(parsed.events, mode, parsed.churchName);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="bg-[var(--ctp-surface)] text-[var(--ctp-text)] border border-[var(--ctp-border)] rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-[var(--ctp-border)] flex items-center justify-between gap-4">
          <div>
            <h2 id="import-modal-title" className="font-display text-lg font-bold">
              Import Order of Service
            </h2>
            <p className="text-xs text-[var(--ctp-text-muted)] mt-0.5">
              Supports JSON, CSV, or plain text service outlines.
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

        <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-5">
          {/* Format Presets & File Upload */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[var(--ctp-text-muted)]">Load sample:</span>
              <button
                type="button"
                onClick={() => setRawText(SAMPLE_JSON)}
                className="px-3 py-1.5 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] cursor-pointer"
              >
                JSON
              </button>
              <button
                type="button"
                onClick={() => setRawText(SAMPLE_CSV)}
                className="px-3 py-1.5 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] cursor-pointer"
              >
                CSV
              </button>
              <button
                type="button"
                onClick={() => setRawText(SAMPLE_TEXT)}
                className="px-3 py-1.5 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] cursor-pointer"
              >
                Plain Text
              </button>
            </div>

            <div>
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
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--ctp-surface-alt)] border border-[var(--ctp-border)] text-[var(--ctp-text)] text-xs font-medium hover:bg-[var(--ctp-surface-hover)] cursor-pointer"
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>Upload File (.json / .csv / .txt)</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <label htmlFor="import-program-textarea" className="text-xs font-medium text-[var(--ctp-text)]">
                Program Data
              </label>
              <textarea
                id="import-program-textarea"
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                rows={11}
                className="w-full p-3 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-input-bg)] font-timer text-xs text-[var(--ctp-text)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Paste JSON, CSV, or plain lines like: Worship - 15:00"
              />
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--ctp-text)]">Parsed Preview</span>
                <span className="text-[var(--ctp-text-muted)]">
                  Format: {parsed.detectedFormat.toUpperCase()} · {parsed.events.length} item(s)
                </span>
              </div>

              <div className="border border-[var(--ctp-border)] rounded-xl bg-[var(--ctp-input-bg)] flex-1 max-h-[246px] overflow-y-auto divide-y divide-[var(--ctp-border-soft)]">
                {parsed.events.length === 0 ? (
                  <div className="p-4 text-xs text-[var(--ctp-text-muted)]">
                    No valid events parsed yet. Each item needs a title and duration (e.g. 15:00 or 15m).
                  </div>
                ) : (
                  parsed.events.map((ev, i) => (
                    <div key={`${ev.id}-${i}`} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">
                          {i + 1}. {ev.title}
                        </div>
                        {ev.speaker && (
                          <div className="text-[11px] text-[var(--ctp-text-muted)] truncate">{ev.speaker}</div>
                        )}
                      </div>
                      <span className="font-timer text-xs text-[var(--ctp-text-muted)] shrink-0">
                        {formatDurationBadge(ev.durationSeconds)}
                      </span>
                    </div>
                  ))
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

        <div className="px-6 py-4 border-t border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] flex flex-wrap items-center justify-between gap-3">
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
