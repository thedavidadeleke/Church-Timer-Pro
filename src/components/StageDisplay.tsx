import React from 'react';
import { ArrowLeft, Maximize2, Minimize2, Moon, Sun } from 'lucide-react';
import type { ComputedTimerReadout, TimerState } from '../types/timer';
import {
  formatClockDate,
  formatClockTime,
  formatCountdown,
  formatDurationBadge,
  formatElapsedOvertime,
} from '../utils/timerLogic';
import { ChurchTimerLogo } from './ChurchTimerLogo';

interface StageDisplayProps {
  state: TimerState;
  readout: ComputedTimerReadout;
  nowMs: number;
  compact?: boolean;
  onExitStage?: () => void;
  onToggleTheme?: () => void;
}

export const StageDisplay: React.FC<StageDisplayProps> = ({
  state,
  readout,
  nowMs,
  compact = false,
  onExitStage,
  onToggleTheme,
}) => {
  const nowDate = new Date(nowMs);
  const { settings, events, currentIndex, isFinished, isBlackout } = state;
  const isDark = settings.stageTheme === 'dark';

  const currentEvent = events[currentIndex] || null;
  const nextEvent = !isFinished && currentIndex + 1 < events.length ? events[currentIndex + 1] : null;

  const timeString = formatClockTime(nowDate, settings.timeFormat);
  const dateString = formatClockDate(nowDate, settings.dateFormat);

  const [isBrowserFullscreen, setIsBrowserFullscreen] = React.useState(false);

  React.useEffect(() => {
    if (compact) return;
    const handleFsChange = () => {
      setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, [compact]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if fullscreen is blocked in sandboxed iframe
    }
  };

  if (isBlackout) {
    return (
      <div
        className={`relative w-full h-full flex flex-col items-center justify-center bg-black text-white select-none ${
          compact ? 'rounded-xl aspect-video' : 'min-h-screen'
        }`}
        data-testid="stage-display"
        data-stage-state="blackout"
      >
        {!compact && (
          <div className="absolute bottom-6 right-6 flex items-center gap-2 opacity-40 hover:opacity-100 transition-opacity">
            {onExitStage && (
              <button
                type="button"
                onClick={onExitStage}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-white text-xs font-medium hover:bg-white/20 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Dashboard</span>
              </button>
            )}
          </div>
        )}
        <span className="text-xs tracking-widest uppercase text-neutral-700">
          Screen Cleared
        </span>
      </div>
    );
  }

  const surfaceClass = isDark
    ? 'bg-[#000000] text-white'
    : 'bg-[#FFFFFF] text-[#111827]';

  const mutedTextClass = isDark ? 'text-neutral-400' : 'text-slate-500';
  const dividerClass = isDark ? 'border-neutral-800' : 'border-slate-200/80';

  return (
    <div
      className={`relative w-full flex flex-col justify-between overflow-hidden select-none transition-colors duration-200 ${surfaceClass} ${
        compact ? 'aspect-video rounded-xl border p-4 sm:p-5 ' + dividerClass : 'min-h-screen px-8 py-5 sm:px-14 lg:px-20 sm:py-8'
      }`}
      data-testid="stage-display"
      data-stage-state={
        isFinished ? 'finished' : readout.isOvertime ? 'overtime' : state.startedAtMs ? 'running' : 'paused'
      }
    >
      {/* Top Row: Top-Left Time, Center Church Logo / Name, Top-Right Date */}
      <header
        className={`relative z-10 flex items-center justify-between w-full ${
          compact ? 'gap-2' : 'gap-4 lg:gap-6'
        }`}
      >
        {/* Top-Left Corner: Live Current Time */}
        <div
          className={`font-timer font-semibold tracking-tight whitespace-nowrap shrink-0 ${
            compact ? 'text-[11px] sm:text-xs' : 'text-lg sm:text-2xl lg:text-3xl'
          }`}
          data-testid="stage-top-left-time"
        >
          {timeString}
        </div>

        {/* Center Church Identity — generous flexible space for longer church names */}
        <div
          className={`hidden sm:flex flex-1 items-center justify-center min-w-0 ${
            compact ? 'gap-1.5 px-1' : 'gap-3 px-2 lg:px-4'
          }`}
        >
          {settings.churchLogoDataUrl ? (
            <img
              src={settings.churchLogoDataUrl}
              alt={`${settings.churchName} logo`}
              referrerPolicy="no-referrer"
              className={`${
                compact ? 'h-5 max-w-[56px]' : 'h-9 sm:h-11 max-w-[140px]'
              } shrink-0 object-contain`}
            />
          ) : (
            <ChurchTimerLogo size={compact ? 18 : 28} />
          )}
          <span
            className={`font-medium leading-tight text-center line-clamp-2 ${mutedTextClass} ${
              compact ? 'text-[11px] sm:text-xs' : 'text-sm sm:text-base lg:text-xl'
            }`}
            data-testid="stage-church-name"
          >
            {settings.churchName}
          </span>
        </div>

        {/* Top-Right Corner: Live Current Date */}
        <div
          className={`font-medium text-right whitespace-nowrap shrink-0 ${mutedTextClass} ${
            compact ? 'text-[11px] sm:text-xs' : 'text-base sm:text-xl lg:text-2xl'
          }`}
          data-testid="stage-top-right-date"
        >
          {dateString}
        </div>
      </header>

      {/* Center Stage Area */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-2 my-auto">
        {isFinished ? (
          /* End of Last Event: Google-crafted Thank You for Coming Screen */
          <div
            className={`flex flex-col items-center justify-center max-w-3xl mx-auto ${
              compact ? 'gap-2' : 'gap-5 sm:gap-7'
            }`}
            data-testid="stage-thank-you"
          >
            {settings.churchLogoDataUrl ? (
              <img
                src={settings.churchLogoDataUrl}
                alt={`${settings.churchName} logo`}
                referrerPolicy="no-referrer"
                className={`${compact ? 'h-10' : 'h-20 sm:h-24'} object-contain`}
              />
            ) : (
              <ChurchTimerLogo size={compact ? 36 : 76} />
            )}

            <div
              className={`${compact ? 'w-16 h-0.5' : 'w-32 h-1'} rounded-full`}
              style={{
                background:
                  'linear-gradient(90deg, #4285F4 0%, #8B5CF6 35%, #EC4899 70%, #FBBC04 100%)',
              }}
            />

            <h1
              className={`font-display font-bold tracking-tight text-balance ${
                compact
                  ? 'text-xl sm:text-2xl'
                  : 'text-4xl sm:text-6xl lg:text-7xl'
              }`}
            >
              {settings.thankYouTitle || 'Thank You for Coming'}
            </h1>

            <p
              className={`max-w-xl text-balance ${mutedTextClass} ${
                compact ? 'text-xs line-clamp-2' : 'text-base sm:text-xl lg:text-2xl leading-relaxed'
              }`}
            >
              {settings.thankYouSubtitle}
            </p>
          </div>
        ) : currentEvent ? (
          /* Active Pulpit Countdown Display */
          <div className={`flex flex-col items-center justify-center w-full ${compact ? 'gap-1.5' : 'gap-4 sm:gap-6'}`}>
            {/* Active Event Label */}
            <div className="flex flex-col items-center w-full">
              <div
                className={`font-display font-semibold tracking-tight text-balance ${
                  compact
                    ? 'text-sm sm:text-base max-w-[92%] truncate'
                    : 'text-2xl sm:text-4xl lg:text-5xl max-w-4xl'
                }`}
                data-testid="stage-active-event-title"
              >
                {currentEvent.title}
              </div>
              {currentEvent.speaker && (
                <div
                  className={`${mutedTextClass} ${
                    compact ? 'text-[11px] truncate max-w-[200px]' : 'text-base sm:text-xl mt-1'
                  }`}
                >
                  {currentEvent.speaker}
                </div>
              )}
            </div>

            {/* Big Center Countdown OR Red "TIME'S UP" + Elapsed Time */}
            {readout.isOvertime ? (
              <div className="flex flex-col items-center w-full" data-testid="stage-times-up-block">
                <div
                  className={`font-display font-bold tracking-tight text-red-600 dark:text-red-500 animate-times-up leading-[0.95] whitespace-nowrap max-w-full ${
                    compact
                      ? 'text-4xl sm:text-5xl my-1'
                      : 'text-[clamp(4.25rem,14.5vw,15rem)] my-2'
                  }`}
                  data-testid="stage-times-up-text"
                >
                  TIME&apos;S UP
                </div>
                {/* Elapsed Time appears ONLY when time is up */}
                <div
                  className={`font-timer font-bold text-red-600 dark:text-red-400 leading-none ${
                    compact
                      ? 'text-xl sm:text-2xl mt-1.5'
                      : 'text-[clamp(3.25rem,10vw,9rem)] mt-4'
                  }`}
                  data-testid="stage-overtime-elapsed"
                >
                  {formatElapsedOvertime(readout.overtimeSeconds)}
                </div>
              </div>
            ) : (
              (() => {
                const formatted = formatCountdown(readout.remainingSeconds);
                const isLongHours = formatted.length > 5;
                return (
                  <div
                    className={`font-timer font-bold transition-colors duration-200 max-w-full ${
                      readout.isWarning
                        ? 'text-amber-600 dark:text-amber-400'
                        : isDark
                          ? 'text-white'
                          : 'text-slate-950'
                    } ${
                      compact
                        ? isLongHours
                          ? 'text-5xl sm:text-6xl leading-none tracking-tight my-0.5'
                          : 'text-7xl sm:text-8xl leading-[0.9] tracking-[-0.03em] my-0.5'
                        : isLongHours
                          ? 'text-[clamp(5rem,20vw,21rem)] leading-[0.88] tracking-[-0.03em] my-1'
                          : 'text-[clamp(7.5rem,30vw,32rem)] leading-[0.86] tracking-[-0.04em] my-1'
                    }`}
                    data-testid="stage-countdown-clock"
                  >
                    {formatted}
                  </div>
                );
              })()
            )}

            {/* Clean progress bar (hidden during TIME'S UP so overtime readout stands cleanly) */}
            {!readout.isOvertime && (
              <div
                className={`w-full overflow-hidden rounded-full ${
                  isDark ? 'bg-neutral-800' : 'bg-slate-200'
                } ${compact ? 'max-w-[220px] h-1 mt-1' : 'max-w-xl h-2 mt-2'}`}
              >
                <div
                  className={`h-full transition-all duration-200 rounded-full ${
                    readout.isWarning ? 'bg-amber-500' : 'bg-blue-600'
                  }`}
                  style={{ width: `${Math.round(readout.progressRatio * 100)}%` }}
                />
              </div>
            )}
          </div>
        ) : (
          <div className={`${mutedTextClass} ${compact ? 'text-sm' : 'text-2xl'}`}>
            No events in the Order of Service yet
          </div>
        )}
      </main>

      {/* Bottom Row: Next Event Coming Up + Subtle Fullscreen Controls */}
      <footer
        className={`relative z-10 flex items-center justify-between gap-4 pt-3 border-t ${dividerClass}`}
      >
        <div className="flex-1 flex items-center justify-center min-w-0">
          {!isFinished && (
            <div
              className={`flex items-center gap-2 truncate ${
                compact ? 'text-xs' : 'text-lg sm:text-2xl lg:text-3xl'
              }`}
              data-testid="stage-up-next"
            >
              <span className={`font-medium shrink-0 ${mutedTextClass}`}>Up Next:</span>
              {nextEvent ? (
                <>
                  <span className="font-semibold truncate">{nextEvent.title}</span>
                  <span className={mutedTextClass} aria-hidden="true">
                    ·
                  </span>
                  <span className={`font-timer shrink-0 ${mutedTextClass}`}>
                    {formatDurationBadge(nextEvent.durationSeconds)}
                  </span>
                </>
              ) : (
                <span className={`font-medium ${mutedTextClass}`}>End of Service</span>
              )}
            </div>
          )}
        </div>

        {/* Interactive Stage Chrome (hidden in compact preview) */}
        {!compact && (
          <div className="flex items-center gap-2 shrink-0">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? 'Switch stage to light theme' : 'Switch stage to dark theme'}
                className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
                  isDark
                    ? 'border-neutral-800 text-neutral-300 hover:bg-neutral-900'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isBrowserFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
                isDark
                  ? 'border-neutral-800 text-neutral-300 hover:bg-neutral-900'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {isBrowserFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
            {onExitStage && (
              <button
                type="button"
                onClick={onExitStage}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isDark
                    ? 'border-neutral-800 text-neutral-200 hover:bg-neutral-900'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Dashboard</span>
              </button>
            )}
          </div>
        )}
      </footer>
    </div>
  );
};
