import React, { useState } from 'react';
import {
  Flag,
  Moon,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sun,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { ComputedTimerReadout, ProgramEvent, TimerAction, TimerState } from '../types/timer';
import {
  formatAdjustmentBadge,
  formatCountdown,
  formatDurationBadge,
  formatElapsedOvertime,
  formatEventTimeframe,
  parseDurationInput,
} from '../utils/timerLogic';
import { ChurchTimerLogo } from './ChurchTimerLogo';

interface PhoneRemoteProps {
  state: TimerState;
  readout: ComputedTimerReadout;
  wsConnected: boolean;
  dispatch: (action: TimerAction) => void;
}

export const PhoneRemote: React.FC<PhoneRemoteProps> = ({
  state,
  readout,
  wsConnected,
  dispatch,
}) => {
  const isRunning = state.startedAtMs !== null;
  const isDark = state.settings.remoteTheme === 'dark';
  const currentEvent = state.events[state.currentIndex] || null;
  const nextEvent =
    !state.isFinished && state.currentIndex + 1 < state.events.length
      ? state.events[state.currentIndex + 1]
      : null;

  // Add Event drawer state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDuration, setNewDuration] = useState('10:00');
  const [newSpeaker, setNewSpeaker] = useState('');
  const [newStartTime, setNewStartTime] = useState('');
  const [newEndTime, setNewEndTime] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  // Edit Event inline state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDuration, setEditDuration] = useState('');
  const [editSpeaker, setEditSpeaker] = useState('');
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');

  const handleToggleRemoteTheme = () => {
    dispatch({
      type: 'UPDATE_SETTINGS',
      patch: { remoteTheme: isDark ? 'light' : 'dark' },
    });
  };

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    const dur = parseDurationInput(newDuration);
    if (!title) {
      setAddError('Enter an event title.');
      return;
    }
    if (!dur) {
      setAddError('Enter duration like 10:00 or 15m.');
      return;
    }
    setAddError(null);
    dispatch({
      type: 'ADD_EVENT',
      event: {
        title,
        durationSeconds: dur,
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
    setShowAddForm(false);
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
    const dur = parseDurationInput(editDuration);
    if (!editTitle.trim() || !dur) return;
    dispatch({
      type: 'UPDATE_EVENT',
      id,
      patch: {
        title: editTitle.trim(),
        durationSeconds: dur,
        speaker: editSpeaker.trim() || undefined,
        scheduledStartTime: editStartTime,
        scheduledEndTime: editEndTime,
      },
    });
    setEditingId(null);
  };

  const shellClass = isDark
    ? 'bg-neutral-950 text-neutral-100 border-neutral-800'
    : 'bg-[#F8FAFC] text-slate-900 border-slate-200/70';
  const cardClass = isDark
    ? 'bg-neutral-900 border-neutral-800'
    : 'bg-white border-slate-200';
  const mutedText = isDark ? 'text-neutral-400' : 'text-slate-500';
  const subtleBtn = isDark
    ? 'bg-neutral-900 border-neutral-700 text-neutral-100 active:bg-neutral-800'
    : 'bg-white border-slate-200 text-slate-800 active:bg-slate-100';
  const inputClass = isDark
    ? 'bg-neutral-950 border-neutral-700 text-neutral-100 placeholder:text-neutral-500'
    : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400';

  return (
    <div
      className={`min-h-screen flex flex-col max-w-md mx-auto border-x transition-colors duration-200 ${shellClass}`}
      data-testid="phone-remote"
      data-remote-theme={isDark ? 'dark' : 'light'}
    >
      {/* Mobile Header */}
      <header className={`border-b px-4 py-3 flex items-center justify-between gap-2 ${cardClass}`}>
        <div className="flex items-center gap-2 min-w-0">
          <ChurchTimerLogo size={26} />
          <div className="min-w-0">
            <div className={`font-display text-sm font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Church Timer Pro
            </div>
            <div className={`text-[11px] truncate ${mutedText}`}>
              Room {state.sessionId}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleRemoteTheme}
            aria-label={isDark ? 'Switch remote to light theme' : 'Switch remote to dark theme'}
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${subtleBtn}`}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <div
            className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${
              wsConnected
                ? isDark
                  ? 'text-emerald-400'
                  : 'text-emerald-700'
                : 'text-amber-500'
            }`}
          >
            {wsConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span>{wsConnected ? 'Synced' : 'Offline'}</span>
          </div>
        </div>
      </header>

      {/* Live Readout Card */}
      <main className="p-4 flex flex-col gap-4 flex-1">
        <section className={`border rounded-2xl p-5 text-center ${cardClass}`}>
          <div className={`text-xs font-medium truncate ${mutedText}`}>
            {state.isFinished
              ? 'Service Complete'
              : currentEvent
                ? currentEvent.title
                : 'No active event'}
          </div>

          {state.isFinished ? (
            <div className={`my-4 font-display text-2xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {state.settings.thankYouTitle}
            </div>
          ) : readout.isOvertime ? (
            <div className="my-3 flex flex-col items-center">
              <div className="font-display text-4xl font-bold text-red-500 animate-times-up whitespace-nowrap">
                TIME&apos;S UP
              </div>
              <div className="mt-1 font-timer text-xl font-bold text-red-500">
                {formatElapsedOvertime(readout.overtimeSeconds)}
              </div>
            </div>
          ) : (
            <div className={`my-2 font-timer text-7xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-950'}`}>
              {formatCountdown(readout.remainingSeconds)}
            </div>
          )}

          {!state.isFinished && (
            <div className={`text-xs truncate ${mutedText}`}>
              Up Next: {nextEvent ? `${nextEvent.title} (${formatDurationBadge(nextEvent.durationSeconds)})` : 'End of Service'}
            </div>
          )}
        </section>

        {/* Primary Touch Controls (>=48px tap targets) */}
        <section className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => dispatch({ type: 'TOGGLE_PLAY' })}
            disabled={state.events.length === 0}
            className={`w-full min-h-[54px] rounded-2xl font-semibold text-base text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-40 ${
              isRunning ? 'bg-amber-600 active:bg-amber-700' : 'bg-blue-600 active:bg-blue-700'
            }`}
          >
            {isRunning ? (
              <>
                <Pause className="w-5 h-5" />
                <span>Pause Timer</span>
              </>
            ) : (
              <>
                <Play className="w-5 h-5" />
                <span>{state.isFinished ? 'Restart Service' : 'Start Timer'}</span>
              </>
            )}
          </button>

          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => dispatch({ type: 'PREV_EVENT' })}
              disabled={state.events.length === 0 || (state.currentIndex === 0 && !state.isFinished)}
              className={`min-h-[48px] rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer ${subtleBtn}`}
            >
              <SkipBack className="w-4 h-4" />
              <span>Prev</span>
            </button>

            <button
              type="button"
              onClick={() => dispatch({ type: 'RESET' })}
              disabled={state.events.length === 0}
              className={`min-h-[48px] rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer ${subtleBtn}`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={() => dispatch({ type: 'NEXT_EVENT' })}
              disabled={state.events.length === 0 || state.isFinished}
              className={`min-h-[48px] rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer ${subtleBtn}`}
            >
              <span>Next</span>
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          {/* Time Nudges */}
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: '-1m', delta: -60 },
              { label: '-30s', delta: -30 },
              { label: '+30s', delta: 30 },
              { label: '+1m', delta: 60 },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => dispatch({ type: 'ADJUST_TIME', deltaSeconds: item.delta })}
                disabled={state.isFinished || state.events.length === 0}
                className={`min-h-[48px] rounded-xl border font-timer text-sm font-semibold disabled:opacity-40 cursor-pointer ${subtleBtn}`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              dispatch({ type: state.isFinished ? 'RESTART_SERVICE' : 'FINISH_SERVICE' })
            }
            className={`min-h-[46px] rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${subtleBtn}`}
          >
            <Flag className="w-4 h-4" />
            <span>{state.isFinished ? 'Return to Program' : 'Show Thank You Screen'}</span>
          </button>
        </section>

        {/* Quick Cue Queue with Add & Edit Event */}
        <section className={`border rounded-2xl p-4 ${cardClass}`}>
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className={`font-display text-sm font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Order of Service
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium cursor-pointer"
            >
              {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{showAddForm ? 'Close' : 'Add Event'}</span>
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleAddEvent}
              className={`mb-3 p-3 rounded-xl border flex flex-col gap-2 ${
                isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Event title"
                aria-label="New event title"
                className={`w-full px-3 py-2 rounded-lg border text-sm ${inputClass}`}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newDuration}
                  onChange={(e) => setNewDuration(e.target.value)}
                  placeholder="Duration (10:00)"
                  aria-label="New event duration"
                  className={`px-3 py-2 rounded-lg border text-xs font-timer ${inputClass}`}
                />
                <input
                  type="text"
                  value={newSpeaker}
                  onChange={(e) => setNewSpeaker(e.target.value)}
                  placeholder="Speaker (optional)"
                  aria-label="New event speaker"
                  className={`px-3 py-2 rounded-lg border text-xs ${inputClass}`}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className={`text-[10px] ${mutedText}`}>Start time (optional)</span>
                  <input
                    type="time"
                    value={newStartTime}
                    onChange={(e) => setNewStartTime(e.target.value)}
                    className={`px-2 py-1.5 rounded-lg border text-xs font-timer ${inputClass}`}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className={`text-[10px] ${mutedText}`}>End time (optional)</span>
                  <input
                    type="time"
                    value={newEndTime}
                    onChange={(e) => setNewEndTime(e.target.value)}
                    className={`px-2 py-1.5 rounded-lg border text-xs font-timer ${inputClass}`}
                  />
                </label>
              </div>
              {addError && <p className="text-xs text-red-500">{addError}</p>}
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save New Event
              </button>
            </form>
          )}

          <div className={`flex flex-col divide-y ${isDark ? 'divide-neutral-800' : 'divide-slate-100'}`}>
            {state.events.map((evt, idx) => {
              const active = !state.isFinished && idx === state.currentIndex;
              const isEditing = editingId === evt.id;
              const timeframe = formatEventTimeframe(evt);
              const adjBadge = evt.addedSeconds ? formatAdjustmentBadge(evt.addedSeconds) : '';

              if (isEditing) {
                return (
                  <div
                    key={evt.id}
                    className={`py-3 px-2 rounded-lg flex flex-col gap-2 ${
                      isDark ? 'bg-neutral-800/60' : 'bg-blue-50/70'
                    }`}
                  >
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      aria-label="Edit event title"
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-sm ${inputClass}`}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editDuration}
                        onChange={(e) => setEditDuration(e.target.value)}
                        aria-label="Edit event duration"
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-timer ${inputClass}`}
                      />
                      <input
                        type="text"
                        value={editSpeaker}
                        onChange={(e) => setEditSpeaker(e.target.value)}
                        aria-label="Edit event speaker"
                        placeholder="Speaker"
                        className={`px-2.5 py-1.5 rounded-lg border text-xs ${inputClass}`}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="time"
                        value={editStartTime}
                        onChange={(e) => setEditStartTime(e.target.value)}
                        aria-label="Edit start time"
                        className={`px-2 py-1.5 rounded-lg border text-xs font-timer ${inputClass}`}
                      />
                      <input
                        type="time"
                        value={editEndTime}
                        onChange={(e) => setEditEndTime(e.target.value)}
                        aria-label="Edit end time"
                        className={`px-2 py-1.5 rounded-lg border text-xs font-timer ${inputClass}`}
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className={`px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${subtleBtn}`}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(evt.id)}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={evt.id}
                  className={`py-2.5 px-2 flex items-center justify-between gap-2 rounded-lg transition-colors ${
                    active
                      ? isDark
                        ? 'bg-blue-950/60 text-blue-100 font-semibold'
                        : 'bg-blue-50 text-blue-950 font-semibold'
                      : isDark
                        ? 'text-neutral-200 hover:bg-neutral-800/60'
                        : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'SELECT_EVENT', index: idx })}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="text-sm truncate">
                      {idx + 1}. {evt.title}
                    </div>
                    {(timeframe || evt.speaker || adjBadge) && (
                      <div className={`text-[11px] flex flex-wrap items-center gap-1.5 mt-0.5 ${mutedText}`}>
                        {timeframe && <span className="font-timer">{timeframe}</span>}
                        {evt.speaker && <span className="truncate">{evt.speaker}</span>}
                        {adjBadge && (
                          <span className={`font-timer font-semibold ${evt.addedSeconds && evt.addedSeconds > 0 ? 'text-amber-500' : 'text-sky-500'}`}>
                            {adjBadge}
                          </span>
                        )}
                      </div>
                    )}
                  </button>

                  <div className="flex flex-col items-end shrink-0">
                    <span className={`font-timer text-xs font-semibold ${mutedText}`}>
                      {formatDurationBadge(evt.durationSeconds + (evt.addedSeconds ?? 0))}
                    </span>
                    {Boolean(evt.addedSeconds) && (
                      <span className={`font-timer text-[10px] opacity-65 line-through ${mutedText}`}>
                        {formatDurationBadge(evt.durationSeconds)}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => startEdit(evt)}
                    aria-label={`Edit ${evt.title}`}
                    className={`p-1.5 rounded-lg cursor-pointer ${mutedText} hover:opacity-100`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
};
