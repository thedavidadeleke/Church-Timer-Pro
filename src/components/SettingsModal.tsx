import React, { useRef, useState } from 'react';
import { ImagePlus, Sparkles, Trash2, X } from 'lucide-react';
import type {
  ConsoleTheme,
  DateFormatOption,
  TimeFormatOption,
  TimerFontOption,
  TimerSettings,
} from '../types/timer';
import { formatClockDate, formatClockTime } from '../utils/timerLogic';

interface SettingsModalProps {
  isOpen: boolean;
  settings: TimerSettings;
  nowMs: number;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<TimerSettings>) => void;
  onReplaySplash: () => void;
}

const TIME_FORMAT_OPTIONS: { value: TimeFormatOption; label: string }[] = [
  { value: '12h-sec', label: '12-Hour with Seconds' },
  { value: '12h', label: '12-Hour (HH:MM AM/PM)' },
  { value: '24h-sec', label: '24-Hour with Seconds' },
  { value: '24h', label: '24-Hour (HH:MM)' },
];

const DATE_FORMAT_OPTIONS: { value: DateFormatOption; label: string }[] = [
  { value: 'full', label: 'Full Day & Month' },
  { value: 'medium', label: 'Medium (Dec 17, 2026)' },
  { value: 'numeric-us', label: 'Numeric MM/DD/YYYY' },
  { value: 'numeric-uk', label: 'Numeric DD/MM/YYYY' },
  { value: 'iso', label: 'ISO YYYY-MM-DD' },
];

const CONSOLE_THEME_OPTIONS: {
  value: ConsoleTheme;
  label: string;
  swatch: string;
}[] = [
  { value: 'light', label: 'Light Studio', swatch: '#F8FAFC' },
  { value: 'dark', label: 'Midnight Dark', swatch: '#090D16' },
  { value: 'monochrome', label: 'Black & Gray', swatch: '#09090B' },
  { value: 'indigo', label: 'Sanctuary Indigo', swatch: '#131932' },
  { value: 'emerald', label: 'Deep Emerald', swatch: '#0B211B' },
  { value: 'warm', label: 'Warm Linen', swatch: '#F6F2EB' },
];

const TIMER_FONT_OPTIONS: {
  value: TimerFontOption;
  label: string;
  previewFont: string;
}[] = [
  {
    value: 'jetbrains',
    label: 'JetBrains Mono (Precision)',
    previewFont: "'JetBrains Mono', monospace",
  },
  {
    value: 'ibm-plex',
    label: 'IBM Plex Mono (Broadcast)',
    previewFont: "'IBM Plex Mono', monospace",
  },
  {
    value: 'outfit',
    label: 'Outfit (Clean Modern)',
    previewFont: "'Outfit', sans-serif",
  },
  {
    value: 'space-grotesk',
    label: 'Space Grotesk (Geometric)',
    previewFont: "'Space Grotesk', sans-serif",
  },
  {
    value: 'oswald',
    label: 'Oswald (Tall Stage Bold)',
    previewFont: "'Oswald', sans-serif",
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  nowMs,
  onClose,
  onUpdateSettings,
  onReplaySplash,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);

  if (!isOpen) return null;

  const nowDate = new Date(nowMs);
  const activeConsoleTheme = settings.consoleTheme || 'light';
  const activeTimerFont = settings.timerFont || 'jetbrains';
  const activeTimerFontMeta =
    TIMER_FONT_OPTIONS.find((opt) => opt.value === activeTimerFont) || TIMER_FONT_OPTIONS[0];

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoError(null);

    if (!file.type.startsWith('image/')) {
      setLogoError('Please choose a PNG, SVG, or image file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') return;

      if (file.type === 'image/svg+xml' || result.length < 180_000) {
        onUpdateSettings({ churchLogoDataUrl: result });
        return;
      }

      const img = new Image();
      img.onload = () => {
        const maxDim = 420;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          onUpdateSettings({ churchLogoDataUrl: canvas.toDataURL('image/png') });
        } else {
          onUpdateSettings({ churchLogoDataUrl: result });
        }
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="bg-[var(--ctp-surface)] text-[var(--ctp-text)] border border-[var(--ctp-border)] rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-[var(--ctp-border)] flex items-center justify-between gap-4">
          <div>
            <h2 id="settings-modal-title" className="font-display text-lg font-bold">
              Settings
            </h2>
            <p className="text-xs text-[var(--ctp-text-muted)] mt-0.5">
              Customize your church identity, console color theme, date/time formats, and timer behavior.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-lg text-[var(--ctp-text-muted)] hover:text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-6">
          {/* Console Appearance & Color Themes */}
          <section className="flex flex-col gap-3">
            <h3 className="font-display text-sm font-semibold">
              Console Color Theme
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {CONSOLE_THEME_OPTIONS.map((opt) => {
                const selected = activeConsoleTheme === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateSettings({ consoleTheme: opt.value })}
                    aria-pressed={selected}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--ctp-accent)] bg-[var(--ctp-accent-soft)]'
                        : 'border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] hover:bg-[var(--ctp-surface-hover)]'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full border border-white/20 ring-1 ring-black/15 shrink-0"
                      style={{ backgroundColor: opt.swatch }}
                    />
                    <span className="text-xs font-medium leading-tight">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <hr className="border-[var(--ctp-border-soft)]" />

          {/* Church Identity & PNG Logo */}
          <section className="flex flex-col gap-3">
            <h3 className="font-display text-sm font-semibold">
              Church Name &amp; PNG Logo
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="settings-church-name" className="text-xs font-medium text-[var(--ctp-text-muted)]">
                  Church Name
                </label>
                <input
                  id="settings-church-name"
                  type="text"
                  value={settings.churchName}
                  onChange={(e) => onUpdateSettings({ churchName: e.target.value })}
                  placeholder="Living Impact Christian Centre"
                  className="px-3 py-2 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-input-bg)] text-sm text-[var(--ctp-text)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <label className="mt-2 inline-flex items-center gap-2 text-xs text-[var(--ctp-text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showSplashOnLaunch}
                    onChange={(e) => onUpdateSettings({ showSplashOnLaunch: e.target.checked })}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Show opening cinematic intro on startup</span>
                </label>
              </div>

              <div className="p-4 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] flex flex-col items-center gap-3">
                {settings.churchLogoDataUrl ? (
                  <img
                    src={settings.churchLogoDataUrl}
                    alt="Uploaded church logo"
                    className="max-h-16 max-w-[180px] object-contain"
                  />
                ) : (
                  <div className="flex items-center gap-2 text-xs text-[var(--ctp-text-muted)]">
                    <ImagePlus className="w-4 h-4" />
                    <span>No PNG church logo uploaded</span>
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/svg+xml,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-[var(--ctp-accent)] text-white text-xs font-medium hover:opacity-90 cursor-pointer"
                  >
                    {settings.churchLogoDataUrl ? 'Replace PNG' : 'Upload PNG Logo'}
                  </button>
                  {settings.churchLogoDataUrl && (
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ churchLogoDataUrl: null })}
                      aria-label="Remove church logo"
                      className="p-1.5 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-[var(--ctp-text-muted)] hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {logoError && <p className="text-xs text-red-500">{logoError}</p>}
              </div>
            </div>
          </section>

          <hr className="border-[var(--ctp-border-soft)]" />

          {/* Date & Time Formats */}
          <section className="flex flex-col gap-3">
            <h3 className="font-display text-sm font-semibold">
              Top-Corner Time &amp; Date Formats
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="settings-time-format" className="text-xs font-medium text-[var(--ctp-text-muted)]">
                  Top-Left Time Format
                </label>
                <select
                  id="settings-time-format"
                  value={settings.timeFormat}
                  onChange={(e) =>
                    onUpdateSettings({ timeFormat: e.target.value as TimeFormatOption })
                  }
                  className="px-3 py-2 rounded-xl border border-[var(--ctp-border)] text-sm text-[var(--ctp-text)] bg-[var(--ctp-input-bg)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {TIME_FORMAT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <div className="text-xs text-[var(--ctp-text-muted)] font-timer">
                  Preview: {formatClockTime(nowDate, settings.timeFormat)}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="settings-date-format" className="text-xs font-medium text-[var(--ctp-text-muted)]">
                  Top-Right Date Format
                </label>
                <select
                  id="settings-date-format"
                  value={settings.dateFormat}
                  onChange={(e) =>
                    onUpdateSettings({ dateFormat: e.target.value as DateFormatOption })
                  }
                  className="px-3 py-2 rounded-xl border border-[var(--ctp-border)] text-sm text-[var(--ctp-text)] bg-[var(--ctp-input-bg)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {DATE_FORMAT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <div className="text-xs text-[var(--ctp-text-muted)]">
                  Preview: {formatClockDate(nowDate, settings.dateFormat)}
                </div>
              </div>
            </div>
          </section>

          <hr className="border-[var(--ctp-border-soft)]" />

          {/* Pulpit Display, Next Behavior & Closing Screen */}
          <section className="flex flex-col gap-3">
            <h3 className="font-display text-sm font-semibold">
              Pulpit Display &amp; Playback Behavior
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="settings-stage-theme" className="text-xs font-medium text-[var(--ctp-text-muted)]">
                  Pulpit Screen Theme
                </label>
                <select
                  id="settings-stage-theme"
                  value={settings.stageTheme}
                  onChange={(e) =>
                    onUpdateSettings({ stageTheme: e.target.value as 'light' | 'dark' })
                  }
                  className="px-3 py-2 rounded-xl border border-[var(--ctp-border)] text-sm text-[var(--ctp-text)] bg-[var(--ctp-input-bg)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="light">Clean White</option>
                  <option value="dark">True Black High-Contrast</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="settings-timer-font" className="text-xs font-medium text-[var(--ctp-text-muted)]">
                  Timer Countdown Font
                </label>
                <select
                  id="settings-timer-font"
                  value={activeTimerFont}
                  onChange={(e) =>
                    onUpdateSettings({ timerFont: e.target.value as TimerFontOption })
                  }
                  className="px-3 py-2 rounded-xl border border-[var(--ctp-border)] text-sm text-[var(--ctp-text)] bg-[var(--ctp-input-bg)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {TIMER_FONT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <div className="text-xs text-[var(--ctp-text-muted)] flex items-center gap-1.5">
                  <span>Preview:</span>
                  <span
                    className="font-bold text-sm text-[var(--ctp-text)] tabular-nums"
                    style={{ fontFamily: activeTimerFontMeta.previewFont }}
                  >
                    12:34
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="settings-warning-sec" className="text-xs font-medium text-[var(--ctp-text-muted)]">
                  Amber Warning Threshold
                </label>
                <select
                  id="settings-warning-sec"
                  value={settings.warningThresholdSeconds}
                  onChange={(e) =>
                    onUpdateSettings({ warningThresholdSeconds: Number(e.target.value) })
                  }
                  className="px-3 py-2 rounded-xl border border-[var(--ctp-border)] text-sm text-[var(--ctp-text)] bg-[var(--ctp-input-bg)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value={30}>30 seconds remaining</option>
                  <option value={60}>1 minute remaining</option>
                  <option value={120}>2 minutes remaining</option>
                  <option value={300}>5 minutes remaining</option>
                  <option value={0}>Disabled</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 mt-1">
              <label className="inline-flex items-center gap-2 text-xs text-[var(--ctp-text)] cursor-pointer">
                <input
                  id="settings-start-on-next"
                  type="checkbox"
                  checked={Boolean(settings.startTimerOnNext)}
                  onChange={(e) => onUpdateSettings({ startTimerOnNext: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>
                  Start Timer on Next (when unchecked, clicking Next waits until you click Start)
                </span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs text-[var(--ctp-text)] cursor-pointer">
                <input
                  id="settings-auto-advance"
                  type="checkbox"
                  checked={settings.autoAdvance}
                  onChange={(e) => onUpdateSettings({ autoAdvance: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>
                  Auto-advance to next event at 00:00 (leave unchecked to hold on red &quot;TIME&apos;S UP&quot; with elapsed time)
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 mt-1">
              <div className="flex flex-col gap-1">
                <label htmlFor="settings-thankyou-title" className="text-xs font-medium text-[var(--ctp-text-muted)]">
                  End-of-Service Headline
                </label>
                <input
                  id="settings-thankyou-title"
                  type="text"
                  value={settings.thankYouTitle}
                  onChange={(e) => onUpdateSettings({ thankYouTitle: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-input-bg)] text-sm text-[var(--ctp-text)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="settings-thankyou-subtitle" className="text-xs font-medium text-[var(--ctp-text-muted)]">
                  End-of-Service Subtitle
                </label>
                <input
                  id="settings-thankyou-subtitle"
                  type="text"
                  value={settings.thankYouSubtitle}
                  onChange={(e) => onUpdateSettings({ thankYouSubtitle: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-input-bg)] text-sm text-[var(--ctp-text)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </section>

          <hr className="border-[var(--ctp-border-soft)]" />

          {/* Builder Credit & Support */}
          <section className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--ctp-text-muted)]">
            <span>Built by David A. Adeleke</span>
            <div className="flex items-center gap-4">
              <a
                href="https://www.instagram.com/thedavidadeleke/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[var(--ctp-text)] hover:underline"
              >
                Follow @thedavidadeleke
              </a>
              <a
                href="https://flutterwave.com/donate/ze6tj57ds85t"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[var(--ctp-text)] hover:underline"
              >
                Donate to Builder
              </a>
            </div>
          </section>
        </div>

        <div className="px-6 py-4 border-t border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onReplaySplash();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-hover)] cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Preview Opening Intro</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[var(--ctp-accent)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
