export type TimeFormatOption = '12h-sec' | '12h' | '24h-sec' | '24h';

export type DateFormatOption =
  | 'full'
  | 'medium'
  | 'numeric-us'
  | 'numeric-uk'
  | 'iso';

export type StageTheme = 'light' | 'dark';

export type RemoteTheme = 'light' | 'dark';

export type ConsoleTheme = 'light' | 'dark' | 'indigo' | 'emerald' | 'warm' | 'monochrome';

export type TimerFontOption = 'jetbrains' | 'ibm-plex' | 'outfit' | 'space-grotesk' | 'oswald';

export interface ProgramEvent {
  id: string;
  title: string;
  durationSeconds: number;
  speaker?: string;
  notes?: string;
  /** Optional scheduled wall-clock start time in 24-hour HH:MM format (displayed as AM/PM) */
  scheduledStartTime?: string;
  /** Optional scheduled wall-clock end time in 24-hour HH:MM format (displayed as AM/PM) */
  scheduledEndTime?: string;
  /** Cumulative net seconds added or removed via live time adjustments (+1m, -30s, etc.) */
  addedSeconds?: number;
}

export interface ServiceEventLog {
  eventId: string;
  title: string;
  speaker?: string;
  scheduledStartTime?: string;
  scheduledEndTime?: string;
  plannedDurationSeconds: number;
  adjustedSeconds: number;
  effectiveDurationSeconds: number;
  actualElapsedSeconds: number;
  overtimeSeconds: number;
  startedAtMs: number | null;
  endedAtMs: number;
}

export interface TimerSettings {
  churchName: string;
  churchLogoDataUrl: string | null;
  timeFormat: TimeFormatOption;
  dateFormat: DateFormatOption;
  stageTheme: StageTheme;
  remoteTheme: RemoteTheme;
  consoleTheme: ConsoleTheme;
  timerFont: TimerFontOption;
  warningThresholdSeconds: number;
  autoAdvance: boolean;
  startTimerOnNext: boolean;
  startOnTime: boolean;
  thankYouTitle: string;
  thankYouSubtitle: string;
  showSplashOnLaunch: boolean;
}

export interface TimerState {
  sessionId: string;
  events: ProgramEvent[];
  currentIndex: number;
  /** Total configured duration for the active event (can be nudged with +1m/-1m/+30s/-30s) */
  activeDurationSeconds: number;
  /** Elapsed milliseconds accumulated before the latest play timestamp */
  accumulatedElapsedMs: number;
  /** Epoch ms when timer was last started, or null if paused */
  startedAtMs: number | null;
  /** Epoch ms when the current event was first started */
  currentEventStartedAtMs: number | null;
  /** Last scheduled auto-trigger key so each scheduled event starts once per day */
  lastAutoTriggeredKey: string | null;
  /** Per-event actual time spent logs for end-of-service reporting */
  eventLogs: ServiceEventLog[];
  /** True when the last event has finished and the "Thank You for Coming" screen is shown */
  isFinished: boolean;
  /** True when stage display is intentionally cleared/blacked out */
  isBlackout: boolean;
  settings: TimerSettings;
  updatedAtMs: number;
}

export interface ComputedTimerReadout {
  totalDurationSeconds: number;
  elapsedSeconds: number;
  remainingSeconds: number;
  isOvertime: boolean;
  overtimeSeconds: number;
  isWarning: boolean;
  progressRatio: number;
}

export type TimerAction =
  | { type: 'PLAY' }
  | { type: 'PAUSE' }
  | { type: 'TOGGLE_PLAY' }
  | { type: 'RESET' }
  | { type: 'NEXT_EVENT'; forceStart?: boolean }
  | { type: 'PREV_EVENT' }
  | { type: 'SELECT_EVENT'; index: number; forceStart?: boolean; autoTriggerKey?: string }
  | { type: 'ADJUST_TIME'; deltaSeconds: number }
  | { type: 'ADD_EVENT'; event: Omit<ProgramEvent, 'id'> & { id?: string } }
  | { type: 'UPDATE_EVENT'; id: string; patch: Partial<Omit<ProgramEvent, 'id'>> }
  | { type: 'DELETE_EVENT'; id: string }
  | { type: 'REORDER_EVENT'; fromIndex: number; toIndex: number }
  | { type: 'SET_EVENTS'; events: ProgramEvent[] }
  | { type: 'FINISH_SERVICE' }
  | { type: 'RESTART_SERVICE' }
  | { type: 'TOGGLE_BLACKOUT' }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<TimerSettings> };
