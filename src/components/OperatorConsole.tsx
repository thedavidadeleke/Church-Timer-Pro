import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  BarChart3,
  Bell,
  Cast,
  Check,
  Copy,
  Download,
  EyeOff,
  ExternalLink,
  Flag,
  GripVertical,
  Heart,
  Maximize2,
  Moon,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SkipBack,
  SkipForward,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type { PresenceInfo } from '../hooks/useTimerSync';
import type { ComputedTimerReadout, ProgramEvent, TimerAction, TimerState } from '../types/timer';
import {
  playTripleDoubleChime,
  shouldTriggerZeroChime,
  unlockChimeAudio,
} from '../utils/chimeAudio';
import {
  computeDurationFromTimeframe,
  formatAdjustmentBadge,
  formatCountdown,
  formatDurationBadge,
  formatElapsedOvertime,
  formatEventTimeframe,
  parseDurationInput,
  SAMPLE_EVENTS,
} from '../utils/timerLogic';
import { ChurchTimerLogo } from './ChurchTimerLogo';
import { StageDisplay } from './StageDisplay';

interface OperatorConsoleProps {
  state: TimerState;
  readout: ComputedTimerReadout;
  nowMs: number;
  wsConnected: boolean;
  presence: PresenceInfo;
  dispatch: (action: TimerAction) => void;
  onEnterStageView: () => void;
  onOpenImport: () => void;
  onOpenReport: () => void;
  onOpenSettings: () => void;
  onChangeSessionId: (nextSessionId: string) => void;
}

export const OperatorConsole: React.FC<OperatorConsoleProps> = ({
  state,
  readout,
  nowMs,
  wsConnected,
  presence,
  dispatch,
  onEnterStageView,
  onOpenImport,
  onOpenReport,
  onOpenSettings,
  onChangeSessionId,
}) => {
  const isRunning = state.startedAtMs !== null;
  const currentEvent = state.events[state.currentIndex] || null;

  // Quick Add Event form state
  const [newTitle, setNewTitle] = useState('');
  const [newDuration, setNewDuration] = useState('10:00');
  const [newSpeaker, setNewSpeaker] = useState('');
  const [newStartTime, setNewStartTime] = useState('');
  const [newEndTime, setNewEndTime] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Inline Edit Event state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDuration, setEditDuration] = useState('');
  const [editSpeaker, setEditSpeaker] = useState('');
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');

  // Drag-and-drop reorder state
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Phone QR & Copy feedback
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedTarget, setCopiedTarget] = useState<'stage' | 'remote' | null>(null);
  const [castMessage, setCastMessage] = useState<string | null>(null);
  const [customSessionInput, setCustomSessionInput] = useState(state.sessionId);
  const [lanOrigin, setLanOrigin] = useState<string | null>(null);

  useEffect(() => {
    setCustomSessionInput(state.sessionId);
  }, [state.sessionId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const host = window.location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1') return;

    let active = true;
    fetch('/api/network-info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { lanOrigin?: string | null } | null) => {
        if (active && data?.lanOrigin) {
          setLanOrigin(data.lanOrigin);
        }
      })
      .catch(() => {
        // Ignore network-info fallback failures
      });
    return () => {
      active = false;
    };
  }, []);

  // Unlock browser Web Audio on console user gesture so the 00:00 chime always plays reliably
  useEffect(() => {
    const handleUnlock = () => unlockChimeAudio();
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  // Play double-chime 3 times at the 00:00 mark on the Console to alert the operator
  const chimeTriggeredForCurrentZeroRef = useRef(false);
  useEffect(() => {
    if (!readout.isOvertime || state.isFinished) {
      chimeTriggeredForCurrentZeroRef.current = false;
      return;
    }
    if (
      shouldTriggerZeroChime({
        isOvertime: readout.isOvertime,
        isRunning,
        isFinished: state.isFinished,
        alreadyTriggered: chimeTriggeredForCurrentZeroRef.current,
      })
    ) {
      chimeTriggeredForCurrentZeroRef.current = true;
      playTripleDoubleChime();
    }
  }, [readout.isOvertime, isRunning, state.isFinished, state.currentIndex]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const remoteOrigin = lanOrigin || origin;
  const stageUrl = `${origin}/?view=stage&session=${encodeURIComponent(state.sessionId)}`;
  const remoteUrl = `${remoteOrigin}/?view=remote&session=${encodeURIComponent(state.sessionId)}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(remoteUrl, {
      width: 180,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [remoteUrl]);

  const handleCopy = async (text: string, target: 'stage' | 'remote') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => setCopiedTarget(null), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleCastScreen = async () => {
    setCastMessage(null);
    const nav = window as unknown as {
      PresentationRequest?: new (urls: string[]) => {
        start: () => Promise<unknown>;
      };
    };

    if (typeof nav.PresentationRequest === 'function') {
      try {
        const req = new nav.PresentationRequest([stageUrl]);
        await req.start();
        setCastMessage('Connected to wireless cast display.');
        return;
      } catch {
        setCastMessage(
          'Wireless cast dialog closed. Use "Open External Display" and drag the tab to your extended screen, or use AirPlay / Chromecast browser Cast.',
        );
        return;
      }
    }

    setCastMessage(
      'To extend to a secondary monitor or TV, click "Open External Display" and move that tab to your extended screen (HDMI / AirPlay / Chromecast), then press Fullscreen.',
    );
  };

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = newTitle.trim();
    const computedFromRange = computeDurationFromTimeframe(newStartTime, newEndTime);
    const parsedSeconds = parseDurationInput(newDuration) ?? computedFromRange;
    if (!trimmedTitle) {
      setFormError('Enter an event title.');
      return;
    }
    if (!parsedSeconds) {
      setFormError('Enter a valid duration like 10:00, 15m, or a start/end time.');
      return;
    }
    setFormError(null);
    dispatch({
      type: 'ADD_EVENT',
      event: {
        title: trimmedTitle,
        durationSeconds: parsedSeconds,
        speaker: newSpeaker.trim() || undefined,
        scheduledStartTime: newStartTime || undefined,
        scheduledEndTime: newEndTime || undefined,
      },
    });
    setNewTitle('');
    setNewDuration('10:00');
    setNewSpeaker('');
    setNewStartTime('');
    setNewEndTime('');
  };

  const startEdit = (evt: ProgramEvent) => {
    setEditingId(evt.id);
    setEditTitle(evt.title);
    setEditDuration(formatCountdown(evt.durationSeconds));
    setEditSpeaker(evt.speaker || '');
    setEditStartTime(evt.scheduledStartTime || '');
    setEditEndTime(evt.scheduledEndTime || '');
  };

  const saveEdit = (id: string) => {
    const parsed = parseDurationInput(editDuration);
    if (!editTitle.trim() || !parsed) return;
    dispatch({
      type: 'UPDATE_EVENT',
      id,
      patch: {
        title: editTitle.trim(),
        durationSeconds: parsed,
        speaker: editSpeaker.trim() || undefined,
        scheduledStartTime: editStartTime,
        scheduledEndTime: editEndTime,
      },
    });
    setEditingId(null);
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(
      {
        churchName: state.settings.churchName,
        exportedAt: new Date().toISOString(),
        events: state.events.map(
          ({ title, durationSeconds, speaker, notes, scheduledStartTime, scheduledEndTime }) => ({
            title,
            durationSeconds,
            ...(speaker ? { speaker } : {}),
            ...(notes ? { notes } : {}),
            ...(scheduledStartTime ? { scheduledStartTime } : {}),
            ...(scheduledEndTime ? { scheduledEndTime } : {}),
          }),
        ),
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${state.settings.churchName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-program.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalProgramSeconds = state.events.reduce(
    (acc, ev) => acc + Math.max(0, ev.durationSeconds + (ev.addedSeconds ?? 0)),
    0,
  );

  const statusLabel = state.isFinished
    ? 'Service Complete'
    : readout.isOvertime
      ? "Time's Up"
      : isRunning
        ? 'Live'
        : 'Ready';

  return (
    <div className="min-h-screen bg-[var(--ctp-bg)] text-[var(--ctp-text)] flex flex-col transition-colors duration-200">
      {/* Strict 3-Zone Top Bar */}
      <header className="bg-[var(--ctp-surface)] border-b border-[var(--ctp-border)] px-6 py-3.5">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="/"
            aria-label="Church Timer Pro Home"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 hover:opacity-80 transition-opacity cursor-pointer"
          >
            <ChurchTimerLogo size={32} />
            <span className="font-display text-lg font-bold tracking-tight text-[var(--ctp-text)]">
              Church Timer Pro
            </span>
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--ctp-text-muted)]">
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="text-[var(--ctp-text)] font-semibold underline decoration-[var(--ctp-accent)] decoration-2 underline-offset-8 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={onEnterStageView}
              className="hover:text-[var(--ctp-text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Pulpit View
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="hover:text-[var(--ctp-text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Settings
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <a
              href={stageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--ctp-accent)] hover:bg-[var(--ctp-accent-hover)] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-4 h-4" />
              <span>External Screen</span>
            </a>
          </div>
        </div>
      </header>

      {/* Mobile Secondary Quick Nav */}
      <div className="flex md:hidden items-center justify-center gap-4 px-4 py-2 bg-[var(--ctp-surface)] border-b border-[var(--ctp-border)] overflow-x-auto">
        <button
          type="button"
          onClick={onEnterStageView}
          className="px-3 py-1.5 text-xs font-medium text-[var(--ctp-text-muted)] hover:text-[var(--ctp-text)] whitespace-nowrap shrink-0"
        >
          Pulpit View
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="px-3 py-1.5 text-xs font-medium text-[var(--ctp-text-muted)] hover:text-[var(--ctp-text)] whitespace-nowrap shrink-0"
        >
          Settings
        </button>
      </div>

      {/* Main Operator Workspace */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Columns: Live Pulpit Monitor, Transport Deck, External Display & Phone Link */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          {/* Live Pulpit Stage Preview */}
          <section className="bg-[var(--ctp-surface)] border border-[var(--ctp-border)] rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5 text-sm">
                <h2 className="font-display font-semibold text-[var(--ctp-text)]">
                  Live Pulpit Output
                </h2>
                <span className="text-[var(--ctp-text-muted)] opacity-50" aria-hidden="true">
                  ·
                </span>
                <span
                  className={`font-medium ${
                    readout.isOvertime
                      ? 'text-red-500'
                      : isRunning
                        ? 'text-emerald-500'
                        : 'text-[var(--ctp-text-muted)]'
                  }`}
                >
                  {statusLabel}
                </span>
                <span className="text-[var(--ctp-text-muted)] opacity-50" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs text-[var(--ctp-text-muted)]">
                  {state.events.length > 0
                    ? `Item ${Math.min(state.currentIndex + 1, state.events.length)} of ${state.events.length}`
                    : 'Empty'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    dispatch({
                      type: 'UPDATE_SETTINGS',
                      patch: {
                        stageTheme: state.settings.stageTheme === 'light' ? 'dark' : 'light',
                      },
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {state.settings.stageTheme === 'dark' ? (
                    <>
                      <Sun className="w-3.5 h-3.5" />
                      <span>Light Stage</span>
                    </>
                  ) : (
                    <>
                      <Moon className="w-3.5 h-3.5" />
                      <span>Dark Stage</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => dispatch({ type: 'TOGGLE_BLACKOUT' })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    state.isBlackout
                      ? 'bg-red-600 text-white border-red-600'
                      : 'border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)]'
                  }`}
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>{state.isBlackout ? 'Resume Screen' : 'Clear Screen'}</span>
                </button>

                <button
                  type="button"
                  onClick={onEnterStageView}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Full Pulpit</span>
                </button>
              </div>
            </div>

            <StageDisplay state={state} readout={readout} nowMs={nowMs} compact />
          </section>

          {/* Transport & Time Adjustment Controls */}
          <section className="bg-[var(--ctp-surface)] border border-[var(--ctp-border)] rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-display font-semibold text-[var(--ctp-text)] text-base">
                  Timer Controls
                </h2>
                <p className="text-xs text-[var(--ctp-text-muted)] mt-0.5">
                  {state.isFinished
                    ? 'Showing "Thank You for Coming" on pulpit'
                    : currentEvent
                      ? `Controlling: ${currentEvent.title}`
                      : 'Add or import an event to begin'}
                </p>
              </div>

              <div className="font-timer text-lg font-bold text-[var(--ctp-text)]">
                {state.isFinished
                  ? 'COMPLETE'
                  : readout.isOvertime
                    ? `TIME'S UP (${formatElapsedOvertime(readout.overtimeSeconds)})`
                    : formatCountdown(readout.remainingSeconds)}
              </div>
            </div>

            {/* Primary Transport Row */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <button
                type="button"
                onClick={() => dispatch({ type: 'TOGGLE_PLAY' })}
                disabled={state.events.length === 0}
                className={`col-span-2 sm:col-span-2 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                  isRunning
                    ? 'bg-amber-600 hover:bg-amber-700 text-white'
                    : 'bg-[var(--ctp-accent)] hover:bg-[var(--ctp-accent-hover)] text-white'
                }`}
              >
                {isRunning ? (
                  <>
                    <Pause className="w-4 h-4" />
                    <span>Pause Timer</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    <span>{state.isFinished ? 'Restart Service' : 'Start Timer'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => dispatch({ type: 'PREV_EVENT' })}
                disabled={state.events.length === 0 || (state.currentIndex === 0 && !state.isFinished)}
                className="inline-flex items-center justify-center gap-1.5 py-3 px-3 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-[var(--ctp-text)] text-sm font-medium hover:bg-[var(--ctp-surface-alt)] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <SkipBack className="w-4 h-4" />
                <span>Previous</span>
              </button>

              <button
                type="button"
                onClick={() => dispatch({ type: 'NEXT_EVENT' })}
                disabled={state.events.length === 0 || state.isFinished}
                className="inline-flex items-center justify-center gap-1.5 py-3 px-3 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-[var(--ctp-text)] text-sm font-medium hover:bg-[var(--ctp-surface-alt)] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <span>Next</span>
                <SkipForward className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => dispatch({ type: 'RESET' })}
                disabled={state.events.length === 0}
                className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 py-3 px-3 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-[var(--ctp-text)] text-sm font-medium hover:bg-[var(--ctp-surface-alt)] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset</span>
              </button>
            </div>

            {/* Live Time Adjustments (+1m, -1m, +30s, -30s) + End Service */}
            <div className="mt-4 pt-4 border-t border-[var(--ctp-border-soft)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[var(--ctp-text-muted)] mr-1">Adjust Time:</span>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'ADJUST_TIME', deltaSeconds: -60 })}
                  disabled={state.isFinished || state.events.length === 0}
                  className="px-3 py-2 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] hover:bg-[var(--ctp-surface-hover)] text-xs font-timer font-semibold text-[var(--ctp-text)] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  -1 min
                </button>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'ADJUST_TIME', deltaSeconds: -30 })}
                  disabled={state.isFinished || state.events.length === 0}
                  className="px-3 py-2 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] hover:bg-[var(--ctp-surface-hover)] text-xs font-timer font-semibold text-[var(--ctp-text)] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  -30 sec
                </button>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'ADJUST_TIME', deltaSeconds: 30 })}
                  disabled={state.isFinished || state.events.length === 0}
                  className="px-3 py-2 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] hover:bg-[var(--ctp-surface-hover)] text-xs font-timer font-semibold text-[var(--ctp-text)] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  +30 sec
                </button>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'ADJUST_TIME', deltaSeconds: 60 })}
                  disabled={state.isFinished || state.events.length === 0}
                  className="px-3 py-2 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] hover:bg-[var(--ctp-surface-hover)] text-xs font-timer font-semibold text-[var(--ctp-text)] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  +1 min
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  dispatch({ type: state.isFinished ? 'RESTART_SERVICE' : 'FINISH_SERVICE' })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>{state.isFinished ? 'Back to Service' : 'Show Thank You Screen'}</span>
              </button>
            </div>

            {/* Timer Controls Options: Start Timer on Next + Start on Time + Alert Chime Test */}
            <div className="mt-3 pt-3 border-t border-[var(--ctp-border-soft)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-5">
                <label
                  htmlFor="console-start-timer-on-next"
                  className="inline-flex items-center gap-2 text-xs font-medium text-[var(--ctp-text)] cursor-pointer select-none"
                >
                  <input
                    id="console-start-timer-on-next"
                    type="checkbox"
                    checked={Boolean(state.settings.startTimerOnNext)}
                    onChange={(e) =>
                      dispatch({
                        type: 'UPDATE_SETTINGS',
                        patch: { startTimerOnNext: e.target.checked },
                      })
                    }
                    className="w-4 h-4 rounded border-[var(--ctp-border)] text-[var(--ctp-accent)] focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  />
                  <span>Start Timer on Next</span>
                </label>

                <label
                  htmlFor="console-start-on-time"
                  className="inline-flex items-center gap-2 text-xs font-medium text-[var(--ctp-text)] cursor-pointer select-none"
                >
                  <input
                    id="console-start-on-time"
                    type="checkbox"
                    checked={Boolean(state.settings.startOnTime)}
                    onChange={(e) =>
                      dispatch({
                        type: 'UPDATE_SETTINGS',
                        patch: { startOnTime: e.target.checked },
                      })
                    }
                    className="w-4 h-4 rounded border-[var(--ctp-border)] text-[var(--ctp-accent)] focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  />
                  <span>Start on Time</span>
                </label>
              </div>

              <button
                type="button"
                onClick={() => {
                  unlockChimeAudio();
                  playTripleDoubleChime();
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] text-xs font-medium text-[var(--ctp-text-muted)] hover:text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-hover)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Test 00:00 Chime (3×)</span>
              </button>
            </div>
          </section>

          {/* External Screen / Cast + Phone Link */}
          <section className="bg-[var(--ctp-surface)] border border-[var(--ctp-border)] rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Extend & Cast Screen */}
            <div className="flex flex-col justify-between gap-4">
              <div>
                <h2 className="font-display font-semibold text-[var(--ctp-text)] text-base">
                  Extend &amp; Cast Display
                </h2>
                <p className="text-xs text-[var(--ctp-text-muted)] mt-1 leading-relaxed">
                  Send the clean countdown view to a pulpit monitor, projector, or wireless Chromecast / AirPlay screen while controlling everything here.
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <a
                  href={stageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--ctp-accent)] hover:bg-[var(--ctp-accent-hover)] text-white text-sm font-medium transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Open External Display</span>
                </a>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCastScreen}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Cast className="w-3.5 h-3.5" />
                    <span>Cast Screen</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopy(stageUrl, 'stage')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copiedTarget === 'stage' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Stage URL</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {castMessage && (
                <p className="text-xs text-[var(--ctp-text-muted)] bg-[var(--ctp-surface-alt)] border border-[var(--ctp-border)] rounded-xl p-3 leading-relaxed">
                  {castMessage}
                </p>
              )}
            </div>

            {/* Phone Remote Link */}
            <div className="flex flex-col justify-between gap-4 md:border-l md:border-[var(--ctp-border-soft)] md:pl-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display font-semibold text-[var(--ctp-text)] text-base flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-[var(--ctp-accent)]" />
                    <span>Phone Remote Link</span>
                  </h2>
                  <p className="text-xs text-[var(--ctp-text-muted)] mt-1">
                    {wsConnected
                      ? `Live sync active · ${presence.remotes} phone(s), ${presence.stages} stage(s)`
                      : 'Connecting live sync...'}
                  </p>
                  {lanOrigin && (
                    <p className="text-[11px] font-timer text-[var(--ctp-text-muted)] mt-0.5 truncate">
                      Wi-Fi: {lanOrigin}
                    </p>
                  )}
                  <button
                    type="button"
                    data-testid="remote-theme-toggle"
                    onClick={() =>
                      dispatch({
                        type: 'UPDATE_SETTINGS',
                        patch: {
                          remoteTheme: state.settings.remoteTheme === 'dark' ? 'light' : 'dark',
                        },
                      })
                    }
                    className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface-alt)] text-[11px] font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-hover)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {state.settings.remoteTheme === 'dark' ? (
                      <>
                        <Sun className="w-3.5 h-3.5 text-amber-400" />
                        <span>Remote: Dark Theme</span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-3.5 h-3.5" />
                        <span>Remote: Light Theme</span>
                      </>
                    )}
                  </button>
                </div>

                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt="QR code to open Church Timer Pro Phone Remote"
                    className="w-20 h-20 rounded-lg border border-[var(--ctp-border)] shrink-0 bg-white p-1"
                  />
                )}
              </div>

              <div className="flex flex-col gap-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (customSessionInput.trim()) {
                      onChangeSessionId(customSessionInput.trim());
                    }
                  }}
                  className="flex items-center gap-2"
                >
                  <label htmlFor="session-code-input" className="sr-only">
                    Room Pairing Code
                  </label>
                  <input
                    id="session-code-input"
                    type="text"
                    value={customSessionInput}
                    onChange={(e) => setCustomSessionInput(e.target.value.toUpperCase())}
                    className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-input-bg)] text-xs font-timer text-[var(--ctp-text)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="SUNDAY-MAIN"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Set Room
                  </button>
                </form>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={remoteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] transition-colors whitespace-nowrap"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Open Remote</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => handleCopy(remoteUrl, 'remote')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copiedTarget === 'remote' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Phone Link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right 5 Columns: Order of Service Queue + Quick Type-In Event Form */}
        <aside className="lg:col-span-5 bg-[var(--ctp-surface)] border border-[var(--ctp-border)] rounded-2xl p-5 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-[var(--ctp-text)] text-base">
                Order of Service
              </h2>
              <div className="flex items-center gap-2 text-xs text-[var(--ctp-text-muted)] mt-0.5">
                <span>{state.events.length} events</span>
                <span aria-hidden="true">·</span>
                <span className="font-timer">{formatDurationBadge(totalProgramSeconds)} total</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenReport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Report</span>
              </button>
              <button
                type="button"
                onClick={onOpenImport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import</span>
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                disabled={state.events.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs font-medium text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export JSON</span>
              </button>
            </div>
          </div>

          {state.isFinished && (
            <div className="p-3 rounded-xl bg-[var(--ctp-accent-soft)] border border-[var(--ctp-accent)]/30 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-[var(--ctp-text)]">
                Service complete — review how time was spent across events.
              </span>
              <button
                type="button"
                onClick={onOpenReport}
                className="px-3 py-1.5 rounded-lg bg-[var(--ctp-accent)] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                View Report
              </button>
            </div>
          )}

          {/* Type in a New Event */}
          <form
            onSubmit={handleAddEvent}
            className="p-3.5 rounded-xl bg-[var(--ctp-surface-alt)] border border-[var(--ctp-border)] flex flex-col gap-2.5"
          >
            <div className="grid grid-cols-12 gap-2">
              <div className="col-span-8">
                <label htmlFor="new-event-title" className="sr-only">
                  New event title
                </label>
                <input
                  id="new-event-title"
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Type new event (e.g. Communion)"
                  className="w-full px-3 py-2 rounded-lg bg-[var(--ctp-input-bg)] border border-[var(--ctp-border)] text-sm text-[var(--ctp-text)] placeholder:text-[var(--ctp-text-muted)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="col-span-4">
                <label htmlFor="new-event-duration" className="sr-only">
                  Duration (e.g. 10:00 or 15m)
                </label>
                <input
                  id="new-event-duration"
                  type="text"
                  value={newDuration}
                  onChange={(e) => setNewDuration(e.target.value)}
                  placeholder="10:00"
                  className="w-full px-3 py-2 rounded-lg bg-[var(--ctp-input-bg)] border border-[var(--ctp-border)] text-sm font-timer text-[var(--ctp-text)] placeholder:text-[var(--ctp-text-muted)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-[var(--ctp-text-muted)]">
                  Start Time (AM/PM)
                </span>
                <input
                  id="new-event-start-time"
                  type="time"
                  value={newStartTime}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setNewStartTime(nextStart);
                    const computed = computeDurationFromTimeframe(nextStart, newEndTime);
                    if (computed) setNewDuration(formatCountdown(computed));
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--ctp-input-bg)] border border-[var(--ctp-border)] text-xs font-timer text-[var(--ctp-text)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-[var(--ctp-text-muted)]">
                  End Time (optional)
                </span>
                <input
                  id="new-event-end-time"
                  type="time"
                  value={newEndTime}
                  onChange={(e) => {
                    const nextEnd = e.target.value;
                    setNewEndTime(nextEnd);
                    const computed = computeDurationFromTimeframe(newStartTime, nextEnd);
                    if (computed) setNewDuration(formatCountdown(computed));
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--ctp-input-bg)] border border-[var(--ctp-border)] text-xs font-timer text-[var(--ctp-text)] focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="new-event-speaker" className="sr-only">
                Speaker or ministry lead (optional)
              </label>
              <input
                id="new-event-speaker"
                type="text"
                value={newSpeaker}
                onChange={(e) => setNewSpeaker(e.target.value)}
                placeholder="Speaker / Lead (optional)"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[var(--ctp-input-bg)] border border-[var(--ctp-border)] text-xs text-[var(--ctp-text)] placeholder:text-[var(--ctp-text-muted)] focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--ctp-accent)] hover:bg-[var(--ctp-accent-hover)] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Event</span>
              </button>
            </div>

            {formError && <p className="text-xs text-red-500">{formError}</p>}
          </form>

          {/* Event Queue List */}
          {state.events.length === 0 ? (
            <div className="py-10 text-center flex flex-col items-center gap-3 border border-dashed border-[var(--ctp-border)] rounded-xl px-4">
              <p className="text-sm text-[var(--ctp-text-muted)]">
                Your Order of Service is empty. Add an event above or import a program.
              </p>
              <button
                type="button"
                onClick={() => dispatch({ type: 'SET_EVENTS', events: SAMPLE_EVENTS })}
                className="px-4 py-2 rounded-xl bg-[var(--ctp-accent)] text-white text-xs font-medium hover:opacity-90 cursor-pointer"
              >
                Load Sample Sunday Service
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--ctp-border-soft)] border border-[var(--ctp-border)] rounded-xl overflow-hidden">
              {state.events.map((evt, idx) => {
                const isActive = !state.isFinished && idx === state.currentIndex;
                const isEditing = editingId === evt.id;

                if (isEditing) {
                  return (
                    <li key={evt.id} className="p-3 bg-[var(--ctp-accent-soft)] flex flex-col gap-2">
                      <div className="grid grid-cols-12 gap-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          aria-label="Edit event title"
                          className="col-span-8 px-2.5 py-1.5 rounded-lg bg-[var(--ctp-input-bg)] border border-[var(--ctp-border)] text-sm text-[var(--ctp-text)]"
                        />
                        <input
                          type="text"
                          value={editDuration}
                          onChange={(e) => setEditDuration(e.target.value)}
                          aria-label="Edit event duration"
                          className="col-span-4 px-2.5 py-1.5 rounded-lg bg-[var(--ctp-input-bg)] border border-[var(--ctp-border)] text-sm font-timer text-[var(--ctp-text)]"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex flex-col gap-0.5">
                          <span className="text-[10px] text-[var(--ctp-text-muted)]">Start (AM/PM)</span>
                          <input
                            type="time"
                            value={editStartTime}
                            onChange={(e) => {
                              const nextStart = e.target.value;
                              setEditStartTime(nextStart);
                              const computed = computeDurationFromTimeframe(nextStart, editEndTime);
                              if (computed) setEditDuration(formatCountdown(computed));
                            }}
                            aria-label="Edit event start time"
                            className="px-2 py-1 rounded-lg bg-[var(--ctp-input-bg)] border border-[var(--ctp-border)] text-xs font-timer text-[var(--ctp-text)]"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5">
                          <span className="text-[10px] text-[var(--ctp-text-muted)]">End (optional)</span>
                          <input
                            type="time"
                            value={editEndTime}
                            onChange={(e) => {
                              const nextEnd = e.target.value;
                              setEditEndTime(nextEnd);
                              const computed = computeDurationFromTimeframe(editStartTime, nextEnd);
                              if (computed) setEditDuration(formatCountdown(computed));
                            }}
                            aria-label="Edit event end time"
                            className="px-2 py-1 rounded-lg bg-[var(--ctp-input-bg)] border border-[var(--ctp-border)] text-xs font-timer text-[var(--ctp-text)]"
                          />
                        </label>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editSpeaker}
                          onChange={(e) => setEditSpeaker(e.target.value)}
                          aria-label="Edit event speaker"
                          placeholder="Speaker (optional)"
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--ctp-input-bg)] border border-[var(--ctp-border)] text-xs text-[var(--ctp-text)]"
                        />
                        <button
                          type="button"
                          onClick={() => saveEdit(evt.id)}
                          className="px-3 py-1.5 rounded-lg bg-[var(--ctp-accent)] text-white text-xs font-medium cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--ctp-border)] bg-[var(--ctp-surface)] text-xs text-[var(--ctp-text-muted)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </li>
                  );
                }

                const isDragging = draggedIndex === idx;
                const isDropTarget =
                  dragOverIndex === idx && draggedIndex !== null && draggedIndex !== idx;
                const dropIndicatorClass = isDropTarget
                  ? draggedIndex > idx
                    ? 'border-t-2 border-t-[var(--ctp-accent)] bg-[var(--ctp-accent-soft)]/50'
                    : 'border-b-2 border-b-[var(--ctp-accent)] bg-[var(--ctp-accent-soft)]/50'
                  : '';

                return (
                  <li
                    key={evt.id}
                    draggable
                    data-testid={`service-event-row-${idx}`}
                    data-event-id={evt.id}
                    onDragStart={(e) => {
                      setDraggedIndex(idx);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', String(idx));
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverIndex !== idx) {
                        setDragOverIndex(idx);
                      }
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        setDragOverIndex((prev) => (prev === idx ? null : prev));
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const fromRaw = e.dataTransfer.getData('text/plain');
                      const fromIndex =
                        draggedIndex !== null ? draggedIndex : Number.parseInt(fromRaw, 10);
                      if (!Number.isNaN(fromIndex) && fromIndex !== idx) {
                        dispatch({ type: 'REORDER_EVENT', fromIndex, toIndex: idx });
                      }
                      setDraggedIndex(null);
                      setDragOverIndex(null);
                    }}
                    onDragEnd={() => {
                      setDraggedIndex(null);
                      setDragOverIndex(null);
                    }}
                    className={`flex items-center justify-between gap-2 px-3 py-3 transition-colors select-none ${
                      isDragging ? 'opacity-45' : ''
                    } ${dropIndicatorClass} ${
                      !isDropTarget
                        ? isActive
                          ? 'bg-[var(--ctp-accent-soft)]'
                          : 'bg-[var(--ctp-surface)] hover:bg-[var(--ctp-surface-hover)]'
                        : ''
                    }`}
                  >
                    <span
                      title="Drag to reorder"
                      aria-hidden="true"
                      className="text-[var(--ctp-text-muted)] hover:text-[var(--ctp-text)] cursor-grab active:cursor-grabbing p-0.5 shrink-0"
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>
                    <button
                      type="button"
                      onClick={() => dispatch({ type: 'SELECT_EVENT', index: idx })}
                      className="flex-1 min-w-0 text-left flex items-center gap-3 cursor-pointer"
                    >
                      <span
                        className={`w-6 h-6 rounded-full text-xs font-timer font-semibold flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-[var(--ctp-accent)] text-white'
                            : 'bg-[var(--ctp-surface-alt)] text-[var(--ctp-text-muted)]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-sm truncate ${
                              isActive
                                ? 'font-semibold text-[var(--ctp-accent-soft-text)]'
                                : 'font-medium text-[var(--ctp-text)]'
                            }`}
                          >
                            {evt.title}
                          </span>
                        </div>
                        {(evt.speaker || evt.scheduledStartTime || evt.scheduledEndTime || evt.addedSeconds) && (
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--ctp-text-muted)] mt-0.5">
                            {(evt.scheduledStartTime || evt.scheduledEndTime) && (
                              <span className="font-timer text-[var(--ctp-text)] opacity-80">
                                {formatEventTimeframe(evt)}
                              </span>
                            )}
                            {evt.speaker && <span className="truncate">{evt.speaker}</span>}
                            {Boolean(evt.addedSeconds) && (
                              <span
                                data-testid={`event-ext-badge-${idx}`}
                                className={`font-timer font-semibold ${
                                  (evt.addedSeconds ?? 0) > 0
                                    ? 'text-amber-500'
                                    : 'text-sky-500'
                                }`}
                              >
                                {formatAdjustmentBadge(evt.addedSeconds ?? 0)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col items-end shrink-0">
                        <span className="font-timer text-xs font-semibold text-[var(--ctp-text-muted)]">
                          {formatDurationBadge(evt.durationSeconds + (evt.addedSeconds ?? 0))}
                        </span>
                        {Boolean(evt.addedSeconds) && (
                          <span className="font-timer text-[10px] text-[var(--ctp-text-muted)] opacity-70 line-through">
                            {formatDurationBadge(evt.durationSeconds)}
                          </span>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(evt)}
                        aria-label={`Edit ${evt.title}`}
                        className="p-1.5 rounded-lg text-[var(--ctp-text-muted)] hover:text-[var(--ctp-text)] hover:bg-[var(--ctp-surface-alt)] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => dispatch({ type: 'DELETE_EVENT', id: evt.id })}
                        aria-label={`Delete ${evt.title}`}
                        className="p-1.5 rounded-lg text-[var(--ctp-text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </main>

      {/* Quiet Attribution Footer */}
      <footer className="border-t border-[var(--ctp-border)] bg-[var(--ctp-surface)] px-6 pt-3.5 pb-16 sm:pb-3.5 text-xs text-[var(--ctp-text-muted)]">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3 sm:pr-36">
          <a
            href="/"
            aria-label="Church Timer Pro Home"
            className="hover:text-[var(--ctp-text)] hover:underline transition-colors cursor-pointer"
          >
            Church Timer Pro
          </a>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="https://flutterwave.com/donate/ze6tj57ds85t"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-[var(--ctp-text)] hover:text-rose-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Heart className="w-3.5 h-3.5 text-rose-500" />
              <span>Donate</span>
            </a>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <span>
              Built by David A. Adeleke ·{' '}
              <a
                href="https://www.instagram.com/thedavidadeleke/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[var(--ctp-text)] hover:underline"
              >
                Follow @thedavidadeleke
              </a>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
