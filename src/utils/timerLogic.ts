import type {
  ComputedTimerReadout,
  DateFormatOption,
  ProgramEvent,
  ServiceEventLog,
  TimeFormatOption,
  TimerAction,
  TimerSettings,
  TimerState,
} from '../types/timer';

export const DEFAULT_CHURCH_NAME = 'Living Impact Christian Centre';
export const DEFAULT_CHURCH_LOGO_URL = '/assets/aistudio/LICC_LOGO_2ec7370d.png';

export const DEFAULT_SETTINGS: TimerSettings = {
  churchName: DEFAULT_CHURCH_NAME,
  churchLogoDataUrl: DEFAULT_CHURCH_LOGO_URL,
  timeFormat: '12h-sec',
  dateFormat: 'full',
  stageTheme: 'light',
  remoteTheme: 'light',
  consoleTheme: 'light',
  timerFont: 'jetbrains',
  warningThresholdSeconds: 60,
  autoAdvance: false,
  startTimerOnNext: false,
  startOnTime: false,
  thankYouTitle: 'Thank You for Coming',
  thankYouSubtitle: 'We are grateful you worshipped with us today. Have a blessed week.',
  showSplashOnLaunch: true,
};

export function normalizeLegacyChurchSettings(
  settings: Partial<TimerSettings> | undefined,
): TimerSettings {
  const merged: TimerSettings = {
    ...DEFAULT_SETTINGS,
    ...(settings || {}),
  };
  if (merged.churchName === 'Grace Fellowship') {
    merged.churchName = DEFAULT_CHURCH_NAME;
    if (!settings?.churchLogoDataUrl) {
      merged.churchLogoDataUrl = DEFAULT_CHURCH_LOGO_URL;
    }
  }
  merged.remoteTheme = merged.remoteTheme === 'dark' ? 'dark' : 'light';
  merged.startOnTime = Boolean(merged.startOnTime);
  return merged;
}

export function normalizeTimerState(raw: TimerState): TimerState {
  return {
    ...raw,
    eventLogs: Array.isArray(raw.eventLogs) ? raw.eventLogs : [],
    currentEventStartedAtMs:
      typeof raw.currentEventStartedAtMs === 'number' ? raw.currentEventStartedAtMs : null,
    lastAutoTriggeredKey:
      typeof raw.lastAutoTriggeredKey === 'string' ? raw.lastAutoTriggeredKey : null,
    settings: normalizeLegacyChurchSettings(raw.settings),
  };
}

export const SAMPLE_EVENTS: ProgramEvent[] = [
  {
    id: 'evt-welcome',
    title: 'Welcome & Opening Prayer',
    durationSeconds: 300,
    speaker: 'Pastor Daniel Brooks',
    notes: 'Greet guests and online congregation',
    scheduledStartTime: '09:00',
    scheduledEndTime: '09:05',
  },
  {
    id: 'evt-worship',
    title: 'Praise & Worship',
    durationSeconds: 1200,
    speaker: 'Worship Ministry',
    notes: '3 songs + congregational chorus',
    scheduledStartTime: '09:05',
    scheduledEndTime: '09:25',
  },
  {
    id: 'evt-announcements',
    title: 'Church Announcements & Giving',
    durationSeconds: 420,
    speaker: 'Deacon Hannah Cole',
    notes: 'Midweek prayer & youth retreat signups',
    scheduledStartTime: '09:25',
    scheduledEndTime: '09:32',
  },
  {
    id: 'evt-sermon',
    title: 'The Word — Main Sermon',
    durationSeconds: 2400,
    speaker: 'Lead Pastor Samuel Adeyemi',
    notes: 'Scripture reading + message',
    scheduledStartTime: '09:32',
    scheduledEndTime: '10:12',
  },
  {
    id: 'evt-benediction',
    title: 'Altar Call & Benediction',
    durationSeconds: 480,
    speaker: 'Lead Pastor Samuel Adeyemi',
    notes: 'Closing prayer & dismissal',
    scheduledStartTime: '10:12',
    scheduledEndTime: '10:20',
  },
];

export const LEGACY_SHARED_SESSION_ID = 'SUNDAY-MAIN';
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function sanitizeSessionCode(raw: string | null | undefined): string {
  return (raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

export function generatePrivateRoomCode(length = 8): string {
  const bytes = new Uint8Array(length);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < length; i += 1) {
    suffix += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return `CTP-${suffix}`;
}

export interface SessionResolutionInput {
  urlSession?: string | null;
  storedSession?: string | null;
  role: 'console' | 'stage' | 'remote';
  generateId?: () => string;
}

export interface SessionResolutionResult {
  sessionId: string;
  shouldPersist: boolean;
  shouldMigrateLegacy: boolean;
}

export function resolveInitialSessionId(
  input: SessionResolutionInput,
): SessionResolutionResult {
  const generateId = input.generateId ?? (() => generatePrivateRoomCode());
  const urlSession = sanitizeSessionCode(input.urlSession);
  if (urlSession) {
    return {
      sessionId: urlSession,
      shouldPersist: input.role === 'console',
      shouldMigrateLegacy: false,
    };
  }

  const storedSession = sanitizeSessionCode(input.storedSession);
  if (storedSession && storedSession !== LEGACY_SHARED_SESSION_ID) {
    return {
      sessionId: storedSession,
      shouldPersist: false,
      shouldMigrateLegacy: false,
    };
  }

  return {
    sessionId: generateId(),
    shouldPersist: input.role === 'console',
    shouldMigrateLegacy: input.role === 'console' && storedSession === LEGACY_SHARED_SESSION_ID,
  };
}

export function createInitialTimerState(
  sessionId: string = generatePrivateRoomCode(),
  nowMs: number = Date.now(),
): TimerState {
  return {
    sessionId,
    events: SAMPLE_EVENTS.map((e) => ({ ...e })),
    currentIndex: 0,
    activeDurationSeconds: SAMPLE_EVENTS[0].durationSeconds,
    accumulatedElapsedMs: 0,
    startedAtMs: null,
    currentEventStartedAtMs: null,
    lastAutoTriggeredKey: null,
    eventLogs: [],
    isFinished: false,
    isBlackout: false,
    settings: { ...DEFAULT_SETTINGS },
    updatedAtMs: nowMs,
  };
}

export function pad2(n: number): string {
  return Math.max(0, Math.floor(n)).toString().padStart(2, '0');
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}:${pad2(mins)}:${pad2(secs)}`;
  }
  return `${pad2(mins)}:${pad2(secs)}`;
}

export function formatDurationBadge(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}h ${pad2(mins)}m`;
  }
  return `${pad2(mins)}:${pad2(secs)}`;
}

export function formatAdjustmentBadge(addedSeconds: number): string {
  if (!addedSeconds) return '';
  const sign = addedSeconds > 0 ? '+' : '-';
  const abs = Math.abs(Math.round(addedSeconds));
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  return `${sign}${mins}:${pad2(secs)}${addedSeconds > 0 ? ' ext' : ''}`;
}

export function formatElapsedOvertime(overtimeSeconds: number): string {
  const safe = Math.max(0, Math.floor(overtimeSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `+${hours}:${pad2(mins)}:${pad2(secs)}`;
  }
  return `+${pad2(mins)}:${pad2(secs)}`;
}

export function parseClockTimeTo24h(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;

  const match = trimmed.match(/^(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?|am|pm)?$/i);
  if (!match) return null;

  let hours = Number.parseInt(match[1], 10);
  const mins = match[2] ? Number.parseInt(match[2], 10) : 0;
  const meridiemRaw = match[3]?.replace(/\./g, '').toLowerCase();

  if (Number.isNaN(hours) || Number.isNaN(mins) || mins < 0 || mins > 59) return null;

  if (meridiemRaw) {
    if (hours < 1 || hours > 12) return null;
    if (meridiemRaw === 'am') {
      hours = hours === 12 ? 0 : hours;
    } else {
      hours = hours === 12 ? 12 : hours + 12;
    }
  } else {
    if (hours < 0 || hours > 23) return null;
  }

  return `${pad2(hours)}:${pad2(mins)}`;
}

export function formatTimeAmPm(hhmm: string | undefined | null): string {
  if (!hhmm) return '';
  const parsed24 = parseClockTimeTo24h(hhmm);
  if (!parsed24) return hhmm;
  const [hStr, mStr] = parsed24.split(':');
  const h24 = Number.parseInt(hStr, 10);
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mStr} ${period}`;
}

export function formatEventTimeframe(
  event: Pick<ProgramEvent, 'scheduledStartTime' | 'scheduledEndTime'>,
): string {
  const start = formatTimeAmPm(event.scheduledStartTime);
  const end = formatTimeAmPm(event.scheduledEndTime);
  if (start && end) return `${start} – ${end}`;
  return start || end || '';
}

function clockTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((x) => Number.parseInt(x, 10));
  return h * 60 + m;
}

export function computeDurationFromTimeframe(
  startHhmm: string | undefined,
  endHhmm: string | undefined,
): number | null {
  if (!startHhmm || !endHhmm) return null;
  const s = parseClockTimeTo24h(startHhmm);
  const e = parseClockTimeTo24h(endHhmm);
  if (!s || !e) return null;
  const diffMins = clockTimeToMinutes(e) - clockTimeToMinutes(s);
  if (diffMins <= 0 || diffMins > 360) return null;
  return diffMins * 60;
}

export function computeScheduledStartEpochMs(hhmm: string, nowMs: number): number | null {
  const parsed = parseClockTimeTo24h(hhmm);
  if (!parsed) return null;
  const [h, m] = parsed.split(':').map((x) => Number.parseInt(x, 10));
  const d = new Date(nowMs);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

export interface ScheduledTriggerMatch {
  index: number;
  triggerKey: string;
}

/**
 * Returns the event index to auto-start when `startOnTime` is enabled and
 * the current wall-clock time falls within the 60-second start window.
 */
export function findDueScheduledEvent(
  state: TimerState,
  nowMs: number,
): ScheduledTriggerMatch | null {
  if (!state.settings.startOnTime || state.isFinished || state.events.length === 0) {
    return null;
  }
  const d = new Date(nowMs);
  const dayKey = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

  for (let i = 0; i < state.events.length; i += 1) {
    const evt = state.events[i];
    if (!evt.scheduledStartTime) continue;
    const startEpoch = computeScheduledStartEpochMs(evt.scheduledStartTime, nowMs);
    if (startEpoch === null) continue;
    const delta = nowMs - startEpoch;
    if (delta >= 0 && delta < 60_000) {
      const triggerKey = `${dayKey}:${evt.id}:${evt.scheduledStartTime}`;
      if (state.lastAutoTriggeredKey === triggerKey) {
        return null;
      }
      if (state.currentIndex === i && state.startedAtMs !== null) {
        return null;
      }
      return { index: i, triggerKey };
    }
  }
  return null;
}

export function formatClockTime(date: Date, format: TimeFormatOption): string {
  const hours24 = date.getHours();
  const mins = pad2(date.getMinutes());
  const secs = pad2(date.getSeconds());

  if (format === '24h') {
    return `${pad2(hours24)}:${mins}`;
  }
  if (format === '24h-sec') {
    return `${pad2(hours24)}:${mins}:${secs}`;
  }
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  if (format === '12h') {
    return `${hours12}:${mins} ${period}`;
  }
  return `${hours12}:${mins}:${secs} ${period}`;
}

export function formatClockDate(date: Date, format: DateFormatOption): string {
  const monthsShort = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const monthsLong = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  const weekdaysLong = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];

  const year = date.getFullYear();
  const monthIdx = date.getMonth();
  const day = date.getDate();
  const weekday = weekdaysLong[date.getDay()];

  switch (format) {
    case 'iso':
      return `${year}-${pad2(monthIdx + 1)}-${pad2(day)}`;
    case 'numeric-us':
      return `${pad2(monthIdx + 1)}/${pad2(day)}/${year}`;
    case 'numeric-uk':
      return `${pad2(day)}/${pad2(monthIdx + 1)}/${year}`;
    case 'medium':
      return `${monthsShort[monthIdx]} ${day}, ${year}`;
    case 'full':
    default:
      return `${weekday}, ${monthsLong[monthIdx]} ${day}, ${year}`;
  }
}

export function getElapsedMs(state: TimerState, nowMs: number): number {
  if (state.startedAtMs === null) {
    return state.accumulatedElapsedMs;
  }
  return Math.max(0, state.accumulatedElapsedMs + (nowMs - state.startedAtMs));
}

export function computeTimerReadout(
  state: TimerState,
  nowMs: number = Date.now(),
): ComputedTimerReadout {
  const totalDurationSeconds = Math.max(0, state.activeDurationSeconds);
  const elapsedMs = getElapsedMs(state, nowMs);
  const elapsedSeconds = elapsedMs / 1000;
  const rawRemaining = totalDurationSeconds - elapsedSeconds;
  const isOvertime = rawRemaining <= 0 && !state.isFinished && state.events.length > 0;
  const remainingSeconds = Math.max(0, rawRemaining);
  const overtimeSeconds = isOvertime ? Math.max(0, Math.floor(elapsedSeconds - totalDurationSeconds)) : 0;
  const warningThreshold = Math.max(0, state.settings.warningThresholdSeconds);
  const isWarning =
    !isOvertime &&
    remainingSeconds > 0 &&
    remainingSeconds <= warningThreshold &&
    totalDurationSeconds > 0;
  const progressRatio =
    totalDurationSeconds > 0 ? Math.min(1, Math.max(0, elapsedSeconds / totalDurationSeconds)) : 1;

  return {
    totalDurationSeconds,
    elapsedSeconds,
    remainingSeconds,
    isOvertime,
    overtimeSeconds,
    isWarning,
    progressRatio,
  };
}

function generateEventId(): string {
  return `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function recordActiveEventLog(state: TimerState, nowMs: number): ServiceEventLog[] {
  const existingLogs = Array.isArray(state.eventLogs) ? state.eventLogs : [];
  if (state.isFinished || state.events.length === 0) return existingLogs;

  const evt = state.events[state.currentIndex];
  if (!evt) return existingLogs;

  const elapsedMs = getElapsedMs(state, nowMs);
  const elapsedSeconds = Math.round(elapsedMs / 1000);
  if (elapsedSeconds <= 0 && state.startedAtMs === null && state.currentEventStartedAtMs === null) {
    return existingLogs;
  }

  const adjustedSeconds = evt.addedSeconds ?? 0;
  const effectiveDurationSeconds = Math.max(0, evt.durationSeconds + adjustedSeconds);
  const existingIdx = existingLogs.findIndex((l) => l.eventId === evt.id);

  if (existingIdx >= 0) {
    const prev = existingLogs[existingIdx];
    const totalActual = prev.actualElapsedSeconds + elapsedSeconds;
    const updated: ServiceEventLog = {
      ...prev,
      title: evt.title,
      speaker: evt.speaker,
      scheduledStartTime: evt.scheduledStartTime,
      scheduledEndTime: evt.scheduledEndTime,
      plannedDurationSeconds: evt.durationSeconds,
      adjustedSeconds,
      effectiveDurationSeconds,
      actualElapsedSeconds: totalActual,
      overtimeSeconds: Math.max(0, totalActual - effectiveDurationSeconds),
      startedAtMs: prev.startedAtMs ?? state.currentEventStartedAtMs ?? state.startedAtMs,
      endedAtMs: nowMs,
    };
    return existingLogs.map((item, i) => (i === existingIdx ? updated : item));
  }

  const entry: ServiceEventLog = {
    eventId: evt.id,
    title: evt.title,
    speaker: evt.speaker,
    scheduledStartTime: evt.scheduledStartTime,
    scheduledEndTime: evt.scheduledEndTime,
    plannedDurationSeconds: evt.durationSeconds,
    adjustedSeconds,
    effectiveDurationSeconds,
    actualElapsedSeconds: elapsedSeconds,
    overtimeSeconds: Math.max(0, elapsedSeconds - effectiveDurationSeconds),
    startedAtMs: state.currentEventStartedAtMs ?? state.startedAtMs ?? null,
    endedAtMs: nowMs,
  };
  return [...existingLogs, entry];
}

export function buildServiceReportRows(
  state: TimerState,
  nowMs: number = Date.now(),
): ServiceEventLog[] {
  const withActive = recordActiveEventLog(state, nowMs);
  const byId = new Map(withActive.map((l) => [l.eventId, l]));

  return state.events.map((evt) => {
    const logged = byId.get(evt.id);
    if (logged) {
      const adjustedSeconds = evt.addedSeconds ?? logged.adjustedSeconds;
      const effectiveDurationSeconds = Math.max(0, evt.durationSeconds + adjustedSeconds);
      return {
        ...logged,
        title: evt.title,
        speaker: evt.speaker,
        scheduledStartTime: evt.scheduledStartTime,
        scheduledEndTime: evt.scheduledEndTime,
        plannedDurationSeconds: evt.durationSeconds,
        adjustedSeconds,
        effectiveDurationSeconds,
        overtimeSeconds: Math.max(0, logged.actualElapsedSeconds - effectiveDurationSeconds),
      };
    }
    const adjustedSeconds = evt.addedSeconds ?? 0;
    const effectiveDurationSeconds = Math.max(0, evt.durationSeconds + adjustedSeconds);
    return {
      eventId: evt.id,
      title: evt.title,
      speaker: evt.speaker,
      scheduledStartTime: evt.scheduledStartTime,
      scheduledEndTime: evt.scheduledEndTime,
      plannedDurationSeconds: evt.durationSeconds,
      adjustedSeconds,
      effectiveDurationSeconds,
      actualElapsedSeconds: 0,
      overtimeSeconds: 0,
      startedAtMs: null,
      endedAtMs: 0,
    };
  });
}

function effectiveDurationForEvent(evt: ProgramEvent | undefined): number {
  if (!evt) return 0;
  return Math.max(5, evt.durationSeconds + (evt.addedSeconds ?? 0));
}

export function applyTimerAction(
  state: TimerState,
  action: TimerAction,
  nowMs: number = Date.now(),
): TimerState {
  switch (action.type) {
    case 'PLAY': {
      if (state.events.length === 0) return state;
      if (state.isFinished) {
        const cleanedEvents = state.events.map((e) => ({ ...e, addedSeconds: undefined }));
        const firstDuration = cleanedEvents[0]?.durationSeconds ?? 300;
        return {
          ...state,
          events: cleanedEvents,
          currentIndex: 0,
          activeDurationSeconds: firstDuration,
          accumulatedElapsedMs: 0,
          startedAtMs: nowMs,
          currentEventStartedAtMs: nowMs,
          lastAutoTriggeredKey: null,
          eventLogs: [],
          isFinished: false,
          isBlackout: false,
          updatedAtMs: nowMs,
        };
      }
      if (state.startedAtMs !== null) return state;
      return {
        ...state,
        startedAtMs: nowMs,
        currentEventStartedAtMs: state.currentEventStartedAtMs ?? nowMs,
        isBlackout: false,
        updatedAtMs: nowMs,
      };
    }

    case 'PAUSE': {
      if (state.startedAtMs === null) return state;
      return {
        ...state,
        accumulatedElapsedMs: getElapsedMs(state, nowMs),
        startedAtMs: null,
        updatedAtMs: nowMs,
      };
    }

    case 'TOGGLE_PLAY': {
      return state.startedAtMs !== null
        ? applyTimerAction(state, { type: 'PAUSE' }, nowMs)
        : applyTimerAction(state, { type: 'PLAY' }, nowMs);
    }

    case 'RESET': {
      const currentEvent = state.events[state.currentIndex];
      return {
        ...state,
        activeDurationSeconds: effectiveDurationForEvent(currentEvent),
        accumulatedElapsedMs: 0,
        startedAtMs: null,
        currentEventStartedAtMs: null,
        isFinished: false,
        updatedAtMs: nowMs,
      };
    }

    case 'NEXT_EVENT': {
      if (state.events.length === 0) {
        return {
          ...state,
          isFinished: true,
          startedAtMs: null,
          currentEventStartedAtMs: null,
          updatedAtMs: nowMs,
        };
      }
      if (state.isFinished) return state;
      const eventLogs = recordActiveEventLog(state, nowMs);
      const nextIndex = state.currentIndex + 1;
      if (nextIndex >= state.events.length) {
        return {
          ...state,
          startedAtMs: null,
          accumulatedElapsedMs: 0,
          currentEventStartedAtMs: null,
          eventLogs,
          isFinished: true,
          updatedAtMs: nowMs,
        };
      }
      const nextEvent = state.events[nextIndex];
      const shouldStartNext = action.forceStart ?? state.settings.startTimerOnNext;
      return {
        ...state,
        currentIndex: nextIndex,
        activeDurationSeconds: effectiveDurationForEvent(nextEvent),
        accumulatedElapsedMs: 0,
        startedAtMs: shouldStartNext ? nowMs : null,
        currentEventStartedAtMs: shouldStartNext ? nowMs : null,
        eventLogs,
        isFinished: false,
        updatedAtMs: nowMs,
      };
    }

    case 'PREV_EVENT': {
      if (state.events.length === 0) return state;
      const eventLogs = recordActiveEventLog(state, nowMs);
      if (state.isFinished) {
        const lastIndex = state.events.length - 1;
        const shouldStart = state.settings.startTimerOnNext;
        return {
          ...state,
          currentIndex: lastIndex,
          activeDurationSeconds: effectiveDurationForEvent(state.events[lastIndex]),
          accumulatedElapsedMs: 0,
          startedAtMs: shouldStart ? nowMs : null,
          currentEventStartedAtMs: shouldStart ? nowMs : null,
          eventLogs,
          isFinished: false,
          updatedAtMs: nowMs,
        };
      }
      const prevIndex = Math.max(0, state.currentIndex - 1);
      const prevEvent = state.events[prevIndex];
      const shouldStart = state.settings.startTimerOnNext;
      return {
        ...state,
        currentIndex: prevIndex,
        activeDurationSeconds: effectiveDurationForEvent(prevEvent),
        accumulatedElapsedMs: 0,
        startedAtMs: shouldStart ? nowMs : null,
        currentEventStartedAtMs: shouldStart ? nowMs : null,
        eventLogs,
        isFinished: false,
        updatedAtMs: nowMs,
      };
    }

    case 'SELECT_EVENT': {
      if (action.index < 0 || action.index >= state.events.length) return state;
      const eventLogs = recordActiveEventLog(state, nowMs);
      const selected = state.events[action.index];
      const shouldStart = action.forceStart ?? state.settings.startTimerOnNext;
      return {
        ...state,
        currentIndex: action.index,
        activeDurationSeconds: effectiveDurationForEvent(selected),
        accumulatedElapsedMs: 0,
        startedAtMs: shouldStart ? nowMs : null,
        currentEventStartedAtMs: shouldStart ? nowMs : null,
        lastAutoTriggeredKey: action.autoTriggerKey ?? state.lastAutoTriggeredKey,
        eventLogs,
        isFinished: false,
        isBlackout: action.forceStart ? false : state.isBlackout,
        updatedAtMs: nowMs,
      };
    }

    case 'ADJUST_TIME': {
      if (state.isFinished || state.events.length === 0) return state;
      const elapsedMs = getElapsedMs(state, nowMs);
      const elapsedSeconds = elapsedMs / 1000;
      const currentRemaining = state.activeDurationSeconds - elapsedSeconds;

      let nextDuration: number;
      let nextAccumulated = state.accumulatedElapsedMs;
      let nextStartedAt = state.startedAtMs;

      if (action.deltaSeconds > 0 && currentRemaining <= 0) {
        // Recovering from overtime: set remaining cleanly to deltaSeconds
        nextDuration = Math.ceil(elapsedSeconds) + action.deltaSeconds;
        nextAccumulated = elapsedMs;
        nextStartedAt = state.startedAtMs !== null ? nowMs : null;
      } else {
        nextDuration = Math.max(0, state.activeDurationSeconds + action.deltaSeconds);
      }

      const appliedDelta = nextDuration - state.activeDurationSeconds;
      const events = state.events.map((evt, i) => {
        if (i !== state.currentIndex) return evt;
        const nextAdded = (evt.addedSeconds ?? 0) + appliedDelta;
        return {
          ...evt,
          addedSeconds: nextAdded === 0 ? undefined : nextAdded,
        };
      });

      return {
        ...state,
        events,
        activeDurationSeconds: nextDuration,
        accumulatedElapsedMs: nextAccumulated,
        startedAtMs: nextStartedAt,
        updatedAtMs: nowMs,
      };
    }

    case 'ADD_EVENT': {
      const title = action.event.title.trim();
      if (!title || action.event.durationSeconds <= 0) return state;
      const start24 = parseClockTimeTo24h(action.event.scheduledStartTime) ?? undefined;
      const end24 = parseClockTimeTo24h(action.event.scheduledEndTime) ?? undefined;
      const newEvent: ProgramEvent = {
        id: action.event.id || generateEventId(),
        title,
        durationSeconds: Math.max(5, Math.round(action.event.durationSeconds)),
        speaker: action.event.speaker?.trim() || undefined,
        notes: action.event.notes?.trim() || undefined,
        scheduledStartTime: start24,
        scheduledEndTime: end24,
      };
      const events = [...state.events, newEvent];
      const wasEmpty = state.events.length === 0;
      return {
        ...state,
        events,
        currentIndex: wasEmpty ? 0 : state.currentIndex,
        activeDurationSeconds: wasEmpty ? newEvent.durationSeconds : state.activeDurationSeconds,
        isFinished: wasEmpty ? false : state.isFinished,
        updatedAtMs: nowMs,
      };
    }

    case 'UPDATE_EVENT': {
      const idx = state.events.findIndex((e) => e.id === action.id);
      if (idx === -1) return state;
      const prev = state.events[idx];
      const nextDuration =
        action.patch.durationSeconds !== undefined
          ? Math.max(5, Math.round(action.patch.durationSeconds))
          : prev.durationSeconds;
      const nextStart =
        action.patch.scheduledStartTime !== undefined
          ? parseClockTimeTo24h(action.patch.scheduledStartTime) ?? undefined
          : prev.scheduledStartTime;
      const nextEnd =
        action.patch.scheduledEndTime !== undefined
          ? parseClockTimeTo24h(action.patch.scheduledEndTime) ?? undefined
          : prev.scheduledEndTime;

      const updated: ProgramEvent = {
        ...prev,
        ...action.patch,
        title: action.patch.title !== undefined ? action.patch.title.trim() || prev.title : prev.title,
        durationSeconds: nextDuration,
        scheduledStartTime: nextStart,
        scheduledEndTime: nextEnd,
        addedSeconds:
          action.patch.durationSeconds !== undefined ? undefined : prev.addedSeconds,
      };
      const events = state.events.map((e, i) => (i === idx ? updated : e));
      const isCurrent = idx === state.currentIndex;
      return {
        ...state,
        events,
        activeDurationSeconds:
          isCurrent && action.patch.durationSeconds !== undefined
            ? updated.durationSeconds
            : state.activeDurationSeconds,
        updatedAtMs: nowMs,
      };
    }

    case 'DELETE_EVENT': {
      const idx = state.events.findIndex((e) => e.id === action.id);
      if (idx === -1) return state;
      const events = state.events.filter((e) => e.id !== action.id);
      if (events.length === 0) {
        return {
          ...state,
          events: [],
          currentIndex: 0,
          activeDurationSeconds: 0,
          accumulatedElapsedMs: 0,
          startedAtMs: null,
          currentEventStartedAtMs: null,
          isFinished: false,
          updatedAtMs: nowMs,
        };
      }
      let nextCurrentIndex = state.currentIndex;
      let resetTimer = false;
      if (idx < state.currentIndex) {
        nextCurrentIndex = state.currentIndex - 1;
      } else if (idx === state.currentIndex) {
        nextCurrentIndex = Math.min(state.currentIndex, events.length - 1);
        resetTimer = true;
      }
      return {
        ...state,
        events,
        currentIndex: nextCurrentIndex,
        activeDurationSeconds: resetTimer
          ? effectiveDurationForEvent(events[nextCurrentIndex])
          : state.activeDurationSeconds,
        accumulatedElapsedMs: resetTimer ? 0 : state.accumulatedElapsedMs,
        startedAtMs: resetTimer ? null : state.startedAtMs,
        currentEventStartedAtMs: resetTimer ? null : state.currentEventStartedAtMs,
        updatedAtMs: nowMs,
      };
    }

    case 'REORDER_EVENT': {
      const { fromIndex, toIndex } = action;
      if (
        fromIndex < 0 ||
        fromIndex >= state.events.length ||
        toIndex < 0 ||
        toIndex >= state.events.length ||
        fromIndex === toIndex
      ) {
        return state;
      }
      const events = [...state.events];
      const [moved] = events.splice(fromIndex, 1);
      events.splice(toIndex, 0, moved);

      let nextCurrentIndex = state.currentIndex;
      if (state.currentIndex === fromIndex) {
        nextCurrentIndex = toIndex;
      } else if (fromIndex < state.currentIndex && toIndex >= state.currentIndex) {
        nextCurrentIndex = state.currentIndex - 1;
      } else if (fromIndex > state.currentIndex && toIndex <= state.currentIndex) {
        nextCurrentIndex = state.currentIndex + 1;
      }

      return {
        ...state,
        events,
        currentIndex: nextCurrentIndex,
        updatedAtMs: nowMs,
      };
    }

    case 'SET_EVENTS': {
      const valid = action.events
        .filter((e) => e.title.trim().length > 0 && e.durationSeconds > 0)
        .map((e) => ({
          ...e,
          id: e.id || generateEventId(),
          title: e.title.trim(),
          durationSeconds: Math.max(5, Math.round(e.durationSeconds)),
          scheduledStartTime: parseClockTimeTo24h(e.scheduledStartTime) ?? undefined,
          scheduledEndTime: parseClockTimeTo24h(e.scheduledEndTime) ?? undefined,
          addedSeconds: undefined,
        }));
      return {
        ...state,
        events: valid,
        currentIndex: 0,
        activeDurationSeconds: valid[0]?.durationSeconds ?? 0,
        accumulatedElapsedMs: 0,
        startedAtMs: null,
        currentEventStartedAtMs: null,
        lastAutoTriggeredKey: null,
        eventLogs: [],
        isFinished: false,
        updatedAtMs: nowMs,
      };
    }

    case 'FINISH_SERVICE': {
      const eventLogs = recordActiveEventLog(state, nowMs);
      return {
        ...state,
        startedAtMs: null,
        accumulatedElapsedMs: 0,
        currentEventStartedAtMs: null,
        eventLogs,
        isFinished: true,
        updatedAtMs: nowMs,
      };
    }

    case 'RESTART_SERVICE': {
      const cleanedEvents = state.events.map((e) => ({ ...e, addedSeconds: undefined }));
      const first = cleanedEvents[0];
      return {
        ...state,
        events: cleanedEvents,
        currentIndex: 0,
        activeDurationSeconds: first ? first.durationSeconds : 0,
        accumulatedElapsedMs: 0,
        startedAtMs: null,
        currentEventStartedAtMs: null,
        lastAutoTriggeredKey: null,
        eventLogs: [],
        isFinished: false,
        isBlackout: false,
        updatedAtMs: nowMs,
      };
    }

    case 'TOGGLE_BLACKOUT': {
      return {
        ...state,
        isBlackout: !state.isBlackout,
        updatedAtMs: nowMs,
      };
    }

    case 'UPDATE_SETTINGS': {
      return {
        ...state,
        settings: {
          ...state.settings,
          ...action.patch,
        },
        updatedAtMs: nowMs,
      };
    }

    default:
      return state;
  }
}

/**
 * Parses flexible duration strings:
 * "15:00" -> 900
 * "1:05:30" -> 3930
 * "15m" or "15 min" -> 900
 * "45s" or "45 sec" -> 45
 * "1h 10m" -> 4200
 * "15" (plain number) -> 900 (15 minutes)
 */
export function parseDurationInput(raw: string | number): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    return Math.round(raw);
  }

  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;

  // Reject AM/PM clock timestamps — those are wall-clock times, not durations
  if (/\b(am|pm|a\.m\.|p\.m\.)\b/i.test(trimmed)) return null;

  // HH:MM:SS or MM:SS
  if (/^\d{1,3}:\d{1,2}(:\d{1,2})?$/.test(trimmed)) {
    const parts = trimmed.split(':').map(Number);
    if (parts.some((p) => Number.isNaN(p))) return null;
    if (parts.length === 2) {
      const total = parts[0] * 60 + parts[1];
      return total > 0 ? total : null;
    }
    if (parts.length === 3) {
      const total = parts[0] * 3600 + parts[1] * 60 + parts[2];
      return total > 0 ? total : null;
    }
  }

  // Compound "1h 15m 30s"
  const unitRegex = /(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|second|seconds)\b/g;
  let total = 0;
  let matched = false;
  let match: RegExpExecArray | null;
  while ((match = unitRegex.exec(trimmed)) !== null) {
    matched = true;
    const val = parseFloat(match[1]);
    const unit = match[2];
    if (unit.startsWith('h')) total += val * 3600;
    else if (unit.startsWith('m')) total += val * 60;
    else total += val;
  }
  if (matched) {
    const rounded = Math.round(total);
    return rounded > 0 ? rounded : null;
  }

  // Plain numeric -> interpret as minutes
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const mins = parseFloat(trimmed);
    const rounded = Math.round(mins * 60);
    return rounded > 0 ? rounded : null;
  }

  return null;
}

function cleanMarkup(text: string): string {
  return text.replace(/\*+/g, '').replace(/_+/g, '').replace(/\s+/g, ' ').trim();
}

const TIME_RANGE_REGEX =
  /(\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.))\s*[-–—to]+\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.))/i;
const SINGLE_TIME_REGEX = /(\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.))/i;

function extractTimeframe(line: string): {
  start24?: string;
  end24?: string;
  cleanedLine: string;
} {
  const rangeMatch = line.match(TIME_RANGE_REGEX);
  if (rangeMatch) {
    const start24 = parseClockTimeTo24h(rangeMatch[1]) ?? undefined;
    const end24 = parseClockTimeTo24h(rangeMatch[2]) ?? undefined;
    const cleanedLine = line
      .replace(rangeMatch[0], ' ')
      .replace(/\(\s*\)/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .replace(/^[-–—|,:]+\s*|\s*[-–—|,:]+$/g, '')
      .trim();
    return { start24, end24, cleanedLine };
  }
  const singleMatch = line.match(SINGLE_TIME_REGEX);
  if (singleMatch) {
    const start24 = parseClockTimeTo24h(singleMatch[1]) ?? undefined;
    const cleanedLine = line
      .replace(singleMatch[0], ' ')
      .replace(/\(\s*\)/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .replace(/^[-–—|,:]+\s*|\s*[-–—|,:]+$/g, '')
      .trim();
    return { start24, cleanedLine };
  }
  return { cleanedLine: line };
}

function splitTitleAndSpeaker(text: string): { title: string; speaker?: string } {
  const cleaned = cleanMarkup(text);
  const colonIdx = cleaned.indexOf(':');
  if (colonIdx > 1 && colonIdx < cleaned.length - 1) {
    return {
      title: cleaned.slice(0, colonIdx).trim(),
      speaker: cleaned.slice(colonIdx + 1).trim() || undefined,
    };
  }
  return { title: cleaned };
}

function coerceJsonItem(item: Record<string, unknown>, index: number): ProgramEvent | null {
  const titleVal =
    item.title ?? item.name ?? item.event ?? item.label ?? item.segment ?? item.item;
  if (typeof titleVal !== 'string' || !titleVal.trim()) return null;

  let start24 =
    parseClockTimeTo24h(
      String(item.scheduledStartTime ?? item.startTime ?? item.start ?? ''),
    ) ?? undefined;
  let end24 =
    parseClockTimeTo24h(
      String(item.scheduledEndTime ?? item.endTime ?? item.end ?? ''),
    ) ?? undefined;

  if (typeof item.timeframe === 'string') {
    const tf = extractTimeframe(item.timeframe);
    start24 = start24 ?? tf.start24;
    end24 = end24 ?? tf.end24;
  }

  let durationSeconds: number | null = null;
  if (typeof item.durationSeconds === 'number') {
    durationSeconds = Math.round(item.durationSeconds);
  } else if (typeof item.seconds === 'number') {
    durationSeconds = Math.round(item.seconds);
  } else if (typeof item.minutes === 'number') {
    durationSeconds = Math.round(item.minutes * 60);
  } else if (typeof item.duration === 'number') {
    durationSeconds = item.duration > 180 ? Math.round(item.duration) : Math.round(item.duration * 60);
  } else if (typeof item.durationMinutes === 'number') {
    durationSeconds = Math.round(item.durationMinutes * 60);
  } else if (typeof item.length === 'number') {
    durationSeconds = Math.round(item.length * 60);
  } else if (typeof item.duration === 'string') {
    durationSeconds = parseDurationInput(item.duration);
  } else if (typeof item.time === 'string') {
    durationSeconds = parseDurationInput(item.time);
  } else if (typeof item.length === 'string') {
    durationSeconds = parseDurationInput(item.length);
  }

  if (!durationSeconds && start24 && end24) {
    durationSeconds = computeDurationFromTimeframe(start24, end24);
  }
  if (!durationSeconds && start24) {
    durationSeconds = 300;
  }
  if (!durationSeconds || durationSeconds <= 0) return null;

  const speakerVal = item.speaker ?? item.leader ?? item.lead ?? item.presenter;
  const notesVal = item.notes ?? item.description;

  return {
    id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `imp-${index}-${Date.now().toString(36)}`,
    title: cleanMarkup(titleVal),
    durationSeconds,
    speaker: typeof speakerVal === 'string' && speakerVal.trim() ? cleanMarkup(speakerVal) : undefined,
    notes: typeof notesVal === 'string' && notesVal.trim() ? notesVal.trim() : undefined,
    scheduledStartTime: start24,
    scheduledEndTime: end24,
  };
}

export interface ImportParseResult {
  events: ProgramEvent[];
  detectedFormat: 'json' | 'csv' | 'text';
  churchName?: string;
  errors: string[];
}

export function parseProgramImport(rawText: string): ImportParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { events: [], detectedFormat: 'text', errors: [] };
  }

  // 1. Try JSON first
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      let rawArray: unknown[] = [];
      let churchName: string | undefined;

      if (Array.isArray(parsed)) {
        rawArray = parsed;
      } else if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (typeof obj.churchName === 'string' && obj.churchName.trim()) {
          churchName = obj.churchName.trim();
        }
        const candidate = obj.events ?? obj.program ?? obj.items ?? obj.schedule ?? obj.order;
        if (Array.isArray(candidate)) {
          rawArray = candidate;
        }
      }

      const events = rawArray
        .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
        .map((item, idx) => coerceJsonItem(item, idx))
        .filter((x): x is ProgramEvent => x !== null);

      if (events.length === 0) {
        return {
          events: [],
          detectedFormat: 'json',
          errors: ['Valid JSON was detected, but no events with a title and duration or time were found.'],
        };
      }
      return { events, detectedFormat: 'json', churchName, errors: [] };
    } catch {
      return {
        events: [],
        detectedFormat: 'json',
        errors: ['JSON syntax error — check brackets, quotes, and trailing commas.'],
      };
    }
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#') && !l.startsWith('//'));

  // 2. Check CSV (has commas in most lines and no pipes)
  const commaLines = lines.filter((l) => l.includes(',') && !l.includes('|'));
  if (commaLines.length >= Math.max(1, Math.floor(lines.length * 0.6))) {
    const events: ProgramEvent[] = [];
    const errors: string[] = [];

    lines.forEach((line, idx) => {
      const cols = line.split(',').map((c) => c.trim().replace(/^["']|["']$/g, ''));
      if (
        idx === 0 &&
        /title|event|segment|name/i.test(cols[0]) &&
        /duration|time|min|start/i.test(cols[1] || '')
      ) {
        return; // header row
      }
      const title = cleanMarkup(cols[0] || '');
      const col1 = cols[1] || '';
      const dur = parseDurationInput(col1);
      const tf = extractTimeframe(col1);
      const startCol = cols[3] ? extractTimeframe(cols[3]) : null;
      const start24 = tf.start24 ?? startCol?.start24;
      const end24 = tf.end24 ?? startCol?.end24;
      const computedDur =
        dur ??
        (start24 && end24 ? computeDurationFromTimeframe(start24, end24) : null) ??
        (start24 ? 300 : null);

      if (title && computedDur) {
        events.push({
          id: `csv-${idx}-${Date.now().toString(36)}`,
          title,
          durationSeconds: computedDur,
          speaker: cols[2] ? cleanMarkup(cols[2]) : undefined,
          notes: cols[4] || undefined,
          scheduledStartTime: start24,
          scheduledEndTime: end24,
        });
      } else {
        errors.push(`Line ${idx + 1}: Could not read "${line}"`);
      }
    });

    if (events.length > 0) {
      return { events, detectedFormat: 'csv', errors };
    }
  }

  // 3. Flexible plain text / pipe / dash / parenthetical / AM-PM church outline lines
  const events: ProgramEvent[] = [];
  const errors: string[] = [];

  lines.forEach((rawLine, idx) => {
    const line = rawLine.replace(/^[-*•\d.)]+\s*/, '').trim();
    if (!line) return;

    // Pipe-delimited: Title | Duration (or Timeframe) | Speaker | Optional Start Time
    if (line.includes('|')) {
      const parts = line.split('|').map((p) => p.trim());
      const title = cleanMarkup(parts[0] || '');
      const durDirect = parseDurationInput(parts[1] || '');
      const tf = extractTimeframe(parts[1] || '');
      const extraTf = parts[3] ? extractTimeframe(parts[3]) : null;
      const start24 = tf.start24 ?? extraTf?.start24;
      const end24 = tf.end24 ?? extraTf?.end24;
      const computedDur =
        durDirect ??
        (start24 && end24 ? computeDurationFromTimeframe(start24, end24) : null) ??
        (start24 ? 300 : null);

      if (title && computedDur) {
        events.push({
          id: `txt-${idx}-${Date.now().toString(36)}`,
          title,
          durationSeconds: computedDur,
          speaker: parts[2] ? cleanMarkup(parts[2]) : undefined,
          scheduledStartTime: start24,
          scheduledEndTime: end24,
        });
        return;
      }
    }

    // Check for AM/PM timeframe anywhere in the line
    const tfInfo = extractTimeframe(line);
    if (tfInfo.start24) {
      let remaining = tfInfo.cleanedLine;
      let dur = tfInfo.end24 ? computeDurationFromTimeframe(tfInfo.start24, tfInfo.end24) : null;

      // Also check if an explicit duration like (15m) or - 15:00 exists in the rest of the line
      const parenDurMatch = remaining.match(/\(([^)]+)\)/);
      if (parenDurMatch) {
        const maybeDur = parseDurationInput(parenDurMatch[1]);
        if (maybeDur) {
          dur = maybeDur;
          remaining = remaining.replace(parenDurMatch[0], ' ').trim();
        }
      }

      const dashParts = remaining.split(/\s+[-–—]\s+/).map((p) => p.trim()).filter(Boolean);
      let title = remaining;
      let speaker: string | undefined;

      if (dashParts.length >= 2) {
        const maybeDur = parseDurationInput(dashParts[dashParts.length - 1]);
        if (maybeDur) {
          dur = maybeDur;
          dashParts.pop();
        }
        const split = splitTitleAndSpeaker(dashParts[0]);
        title = split.title;
        speaker = dashParts[1] ? cleanMarkup(dashParts[1]) : split.speaker;
      } else {
        const split = splitTitleAndSpeaker(remaining);
        title = split.title;
        speaker = split.speaker;
      }

      if (title) {
        events.push({
          id: `txt-${idx}-${Date.now().toString(36)}`,
          title,
          durationSeconds: dur ?? 300,
          speaker,
          scheduledStartTime: tfInfo.start24,
          scheduledEndTime: tfInfo.end24,
        });
        return;
      }
    }

    // Parenthetical duration at end: "Opening Prayer (5m)" or "Praise & Worship (15:00)"
    const parenMatch = line.match(/^(.+?)\s*\(([^)]+)\)(?:\s*[-–—]\s*(.+))?$/);
    if (parenMatch) {
      const dur = parseDurationInput(parenMatch[2]);
      if (dur) {
        events.push({
          id: `txt-${idx}-${Date.now().toString(36)}`,
          title: cleanMarkup(parenMatch[1]),
          durationSeconds: dur,
          speaker: parenMatch[3] ? cleanMarkup(parenMatch[3]) : undefined,
        });
        return;
      }
    }

    // Dash-separated: "Opening Prayer - 5:00" or "Worship — 20m"
    const dashMatch = line.match(/^(.+?)\s+[-–—]\s+([^-–—]+?)(?:\s+[-–—]\s+(.+))?$/);
    if (dashMatch) {
      const dur = parseDurationInput(dashMatch[2]);
      if (dur) {
        events.push({
          id: `txt-${idx}-${Date.now().toString(36)}`,
          title: cleanMarkup(dashMatch[1]),
          durationSeconds: dur,
          speaker: dashMatch[3] ? cleanMarkup(dashMatch[3]) : undefined,
        });
        return;
      }
      const durLast = dashMatch[3] ? parseDurationInput(dashMatch[3]) : null;
      if (durLast) {
        events.push({
          id: `txt-${idx}-${Date.now().toString(36)}`,
          title: cleanMarkup(dashMatch[2]),
          durationSeconds: durLast,
        });
        return;
      }
    }

    // Trailing duration token: "Sermon 35m" or "Worship 15:00"
    const trailingMatch = line.match(
      /^(.+?)\s+(\d{1,3}:\d{2}(?::\d{2})?|\d+\s*(?:h|hr|hrs|m|min|mins|s|sec|secs))$/i,
    );
    if (trailingMatch) {
      const dur = parseDurationInput(trailingMatch[2]);
      if (dur) {
        const split = splitTitleAndSpeaker(trailingMatch[1]);
        events.push({
          id: `txt-${idx}-${Date.now().toString(36)}`,
          title: split.title,
          durationSeconds: dur,
          speaker: split.speaker,
        });
        return;
      }
    }

    errors.push(`Line ${idx + 1}: Could not find a duration or time in "${rawLine}"`);
  });

  // Fill in missing durations from the next event's start time when consecutive start times exist
  for (let i = 0; i < events.length - 1; i += 1) {
    const cur = events[i];
    const nxt = events[i + 1];
    if (cur.scheduledStartTime && !cur.scheduledEndTime && nxt.scheduledStartTime) {
      const inferred = computeDurationFromTimeframe(cur.scheduledStartTime, nxt.scheduledStartTime);
      if (inferred && inferred > 0) {
        cur.durationSeconds = inferred;
        cur.scheduledEndTime = nxt.scheduledStartTime;
      }
    }
  }

  return {
    events,
    detectedFormat: 'text',
    errors: events.length === 0 && errors.length === 0 ? ['No valid events found.'] : errors,
  };
}
