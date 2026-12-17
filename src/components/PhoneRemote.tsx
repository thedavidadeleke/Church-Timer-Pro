import React from 'react';
import {
  Flag,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { ComputedTimerReadout, TimerAction, TimerState } from '../types/timer';
import {
  formatCountdown,
  formatDurationBadge,
  formatElapsedOvertime,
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
  const currentEvent = state.events[state.currentIndex] || null;
  const nextEvent =
    !state.isFinished && state.currentIndex + 1 < state.events.length
      ? state.events[state.currentIndex + 1]
      : null;

  return (
    <div
      className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col max-w-md mx-auto border-x border-slate-200/70"
      data-testid="phone-remote"
    >
      {/* Mobile Header */}
      <header className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <ChurchTimerLogo size={26} />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-slate-900 truncate">
              Church Timer Pro
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              Room {state.sessionId}
            </div>
          </div>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 text-xs font-medium shrink-0 ${
            wsConnected ? 'text-emerald-700' : 'text-amber-600'
          }`}
        >
          {wsConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
          <span>{wsConnected ? 'Synced' : 'Reconnecting'}</span>
        </div>
      </header>

      {/* Live Readout Card */}
      <main className="p-4 flex flex-col gap-4 flex-1">
        <section className="bg-white border border-slate-200 rounded-2xl p-5 text-center">
          <div className="text-xs font-medium text-slate-500 truncate">
            {state.isFinished
              ? 'Service Complete'
              : currentEvent
                ? currentEvent.title
                : 'No active event'}
          </div>

          {state.isFinished ? (
            <div className="my-4 font-display text-2xl font-bold text-slate-900">
              {state.settings.thankYouTitle}
            </div>
          ) : readout.isOvertime ? (
            <div className="my-3 flex flex-col items-center">
              <div className="font-display text-4xl font-bold text-red-600 animate-times-up">
                TIME&apos;S UP
              </div>
              <div className="mt-1 font-timer text-xl font-bold text-red-600">
                {formatElapsedOvertime(readout.overtimeSeconds)}
              </div>
            </div>
          ) : (
            <div className="my-2 font-timer text-7xl font-bold tracking-tight text-slate-950">
              {formatCountdown(readout.remainingSeconds)}
            </div>
          )}

          {!state.isFinished && (
            <div className="text-xs text-slate-500 truncate">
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
              className="min-h-[48px] rounded-xl bg-white border border-slate-200 text-slate-800 text-sm font-medium inline-flex items-center justify-center gap-1.5 active:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
              <span>Prev</span>
            </button>

            <button
              type="button"
              onClick={() => dispatch({ type: 'RESET' })}
              disabled={state.events.length === 0}
              className="min-h-[48px] rounded-xl bg-white border border-slate-200 text-slate-800 text-sm font-medium inline-flex items-center justify-center gap-1.5 active:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={() => dispatch({ type: 'NEXT_EVENT' })}
              disabled={state.events.length === 0 || state.isFinished}
              className="min-h-[48px] rounded-xl bg-white border border-slate-200 text-slate-800 text-sm font-medium inline-flex items-center justify-center gap-1.5 active:bg-slate-100 disabled:opacity-40 cursor-pointer"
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
                className="min-h-[48px] rounded-xl bg-white border border-slate-200 font-timer text-sm font-semibold text-slate-800 active:bg-slate-100 disabled:opacity-40 cursor-pointer"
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
            className="min-h-[46px] rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 active:bg-slate-100 cursor-pointer"
          >
            <Flag className="w-4 h-4" />
            <span>{state.isFinished ? 'Return to Program' : 'Show Thank You Screen'}</span>
          </button>
        </section>

        {/* Quick Cue Queue */}
        <section className="bg-white border border-slate-200 rounded-2xl p-4">
          <h2 className="font-display text-sm font-semibold text-slate-900 mb-3">
            Tap to Cue Event
          </h2>
          <div className="flex flex-col divide-y divide-slate-100">
            {state.events.map((evt, idx) => {
              const active = !state.isFinished && idx === state.currentIndex;
              return (
                <button
                  key={evt.id}
                  type="button"
                  onClick={() => dispatch({ type: 'SELECT_EVENT', index: idx })}
                  className={`py-3 px-2.5 text-left flex items-center justify-between gap-3 rounded-lg transition-colors cursor-pointer ${
                    active ? 'bg-blue-50 text-blue-950 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="text-sm truncate">
                    {idx + 1}. {evt.title}
                  </span>
                  <span className="font-timer text-xs text-slate-500 shrink-0">
                    {formatDurationBadge(evt.durationSeconds)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
};
