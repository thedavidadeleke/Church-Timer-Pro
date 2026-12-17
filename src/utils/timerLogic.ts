import type {
  ComputedTimerReadout,
  DateFormatOption,
  ProgramEvent,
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
  consoleTheme: 'light',
  timerFont: 'jetbrains',
  warningThresholdSeconds: 60,
  autoAdvance: false,
  startTimerOnNext: false,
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
  return merged;
}

export const SAMPLE_EVENTS: ProgramEvent[] = [
  {
    id: 'evt-welcome',
    title: 'Welcome & Opening Prayer',
    durationSeconds: 300,
    speaker: 'Pastor Daniel Brooks',
    notes: 'Greet guests and online congregation',
  },
  {
    id: 'evt-worship',
    title: 'Praise & Worship',
    durationSeconds: 1200,
    speaker: 'Worship Ministry',
    notes: '3 songs + congregational chorus',
  },
  {
    id: 'evt-announcements',
    title: 'Church Announcements & Giving',
    durationSeconds: 420,
    speaker: 'Deacon Hannah Cole',
    notes: 'Midweek prayer & youth retreat signups',
  },
  {
    id: 'evt-sermon',
    title: 'The Word — Main Sermon',
    durationSeconds: 2400,
    speaker: 'Lead Pastor Samuel Adeyemi',
    notes: 'Scripture reading + message',
  },
  {
    id: 'evt-benediction',
    title: 'Altar Call & Benediction',
    durationSeconds: 480,
    speaker: 'Lead Pastor Samuel Adeyemi',
    notes: 'Closing prayer & dismissal',
  },
];

export function createInitialTimerState(
  sessionId = 'SUNDAY-MAIN',
  nowMs: number = Date.now(),
): TimerState {
  return {
    sessionId,
    events: SAMPLE_EVENTS.map((e) => ({ ...e })),
    currentIndex: 0,
    activeDurationSeconds: SAMPLE_EVENTS[0].durationSeconds,
    accumulatedElapsedMs: 0,
    startedAtMs: null,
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

export function applyTimerAction(
  state: TimerState,
  action: TimerAction,
  nowMs: number = Date.now(),
): TimerState {
  switch (action.type) {
    case 'PLAY': {
      if (state.events.length === 0) return state;
      if (state.isFinished) {
        const firstDuration = state.events[0]?.durationSeconds ?? 300;
        return {
          ...state,
          currentIndex: 0,
          activeDurationSeconds: firstDuration,
          accumulatedElapsedMs: 0,
          startedAtMs: nowMs,
          isFinished: false,
          isBlackout: false,
          updatedAtMs: nowMs,
        };
      }
      if (state.startedAtMs !== null) return state;
      return {
        ...state,
        startedAtMs: nowMs,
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
        activeDurationSeconds: currentEvent ? currentEvent.durationSeconds : 0,
        accumulatedElapsedMs: 0,
        startedAtMs: null,
        isFinished: false,
        updatedAtMs: nowMs,
      };
    }

    case 'NEXT_EVENT': {
      if (state.events.length === 0) {
        return { ...state, isFinished: true, startedAtMs: null, updatedAtMs: nowMs };
      }
      if (state.isFinished) return state;
      const nextIndex = state.currentIndex + 1;
      if (nextIndex >= state.events.length) {
        return {
          ...state,
          startedAtMs: null,
          accumulatedElapsedMs: 0,
          isFinished: true,
          updatedAtMs: nowMs,
        };
      }
      const nextEvent = state.events[nextIndex];
      const shouldStartNext = action.forceStart ?? state.settings.startTimerOnNext;
      return {
        ...state,
        currentIndex: nextIndex,
        activeDurationSeconds: nextEvent.durationSeconds,
        accumulatedElapsedMs: 0,
        startedAtMs: shouldStartNext ? nowMs : null,
        isFinished: false,
        updatedAtMs: nowMs,
      };
    }

    case 'PREV_EVENT': {
      if (state.events.length === 0) return state;
      if (state.isFinished) {
        const lastIndex = state.events.length - 1;
        return {
          ...state,
          currentIndex: lastIndex,
          activeDurationSeconds: state.events[lastIndex].durationSeconds,
          accumulatedElapsedMs: 0,
          startedAtMs: state.settings.startTimerOnNext ? nowMs : null,
          isFinished: false,
          updatedAtMs: nowMs,
        };
      }
      const prevIndex = Math.max(0, state.currentIndex - 1);
      const prevEvent = state.events[prevIndex];
      return {
        ...state,
        currentIndex: prevIndex,
        activeDurationSeconds: prevEvent.durationSeconds,
        accumulatedElapsedMs: 0,
        startedAtMs: state.settings.startTimerOnNext ? nowMs : null,
        isFinished: false,
        updatedAtMs: nowMs,
      };
    }

    case 'SELECT_EVENT': {
      if (action.index < 0 || action.index >= state.events.length) return state;
      const selected = state.events[action.index];
      return {
        ...state,
        currentIndex: action.index,
        activeDurationSeconds: selected.durationSeconds,
        accumulatedElapsedMs: 0,
        startedAtMs: state.settings.startTimerOnNext ? nowMs : null,
        isFinished: false,
        updatedAtMs: nowMs,
      };
    }

    case 'ADJUST_TIME': {
      if (state.isFinished || state.events.length === 0) return state;
      const elapsedMs = getElapsedMs(state, nowMs);
      const elapsedSeconds = elapsedMs / 1000;
      const currentRemaining = state.activeDurationSeconds - elapsedSeconds;

      if (action.deltaSeconds > 0 && currentRemaining <= 0) {
        // Recovering from overtime: set remaining cleanly to deltaSeconds
        return {
          ...state,
          activeDurationSeconds: Math.ceil(elapsedSeconds) + action.deltaSeconds,
          accumulatedElapsedMs: elapsedMs,
          startedAtMs: state.startedAtMs !== null ? nowMs : null,
          updatedAtMs: nowMs,
        };
      }

      const nextDuration = Math.max(0, state.activeDurationSeconds + action.deltaSeconds);
      return {
        ...state,
        activeDurationSeconds: nextDuration,
        updatedAtMs: nowMs,
      };
    }

    case 'ADD_EVENT': {
      const title = action.event.title.trim();
      if (!title || action.event.durationSeconds <= 0) return state;
      const newEvent: ProgramEvent = {
        id: action.event.id || generateEventId(),
        title,
        durationSeconds: Math.max(5, Math.round(action.event.durationSeconds)),
        speaker: action.event.speaker?.trim() || undefined,
        notes: action.event.notes?.trim() || undefined,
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
      const updated: ProgramEvent = {
        ...prev,
        ...action.patch,
        title: action.patch.title !== undefined ? action.patch.title.trim() || prev.title : prev.title,
        durationSeconds:
          action.patch.durationSeconds !== undefined
            ? Math.max(5, Math.round(action.patch.durationSeconds))
            : prev.durationSeconds,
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
          ? events[nextCurrentIndex].durationSeconds
          : state.activeDurationSeconds,
        accumulatedElapsedMs: resetTimer ? 0 : state.accumulatedElapsedMs,
        startedAtMs: resetTimer ? null : state.startedAtMs,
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
        }));
      return {
        ...state,
        events: valid,
        currentIndex: 0,
        activeDurationSeconds: valid[0]?.durationSeconds ?? 0,
        accumulatedElapsedMs: 0,
        startedAtMs: null,
        isFinished: false,
        updatedAtMs: nowMs,
      };
    }

    case 'FINISH_SERVICE': {
      return {
        ...state,
        startedAtMs: null,
        isFinished: true,
        updatedAtMs: nowMs,
      };
    }

    case 'RESTART_SERVICE': {
      const first = state.events[0];
      return {
        ...state,
        currentIndex: 0,
        activeDurationSeconds: first ? first.durationSeconds : 0,
        accumulatedElapsedMs: 0,
        startedAtMs: null,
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

function coerceJsonItem(item: Record<string, unknown>, index: number): ProgramEvent | null {
  const titleVal =
    item.title ?? item.name ?? item.event ?? item.label ?? item.segment ?? item.item;
  if (typeof titleVal !== 'string' || !titleVal.trim()) return null;

  let durationSeconds: number | null = null;
  if (typeof item.durationSeconds === 'number') {
    durationSeconds = Math.round(item.durationSeconds);
  } else if (typeof item.seconds === 'number') {
    durationSeconds = Math.round(item.seconds);
  } else if (typeof item.minutes === 'number') {
    durationSeconds = Math.round(item.minutes * 60);
  } else if (typeof item.duration === 'number') {
    // Heuristic: if >= 60 or explicitly small? Usually JSON durations in minutes if <= 120, or seconds if > 120?
    // Wait: if someone writes duration: 300 in seconds vs duration: 15 in minutes:
    // Better check explicit keys first; for generic `duration`, numbers <= 90 are likely minutes unless `unit: 'seconds'`, wait—let's check!
    // Actually if duration is a string ("15:00" or "15m"), parseDurationInput handles it. If numeric `duration`, treat <= 90 as minutes? No, wait: 45 seconds could be 45. Standard convention in JSON APIs for timers is seconds if > 60 or minutes if durationMinutes. Let's support `durationMinutes` and treat numeric `duration` as seconds if >= 60 else seconds? Wait: if someone exports JSON from our app, our app uses `durationSeconds`. If someone writes `{ "title": "Sermon", "duration": "35:00" }`, string works cleanly. If numeric `duration`, let's check `durationMinutes` first, then `duration` (if integer >= 30? Let's treat `duration` number as seconds if >= 60 or if `durationSeconds` isn't present—wait: what if someone writes `{ "title": "Prayer", "duration": 5 }` intending 5 minutes? Let's check unit hint or document clearly in the Importer placeholder!).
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

  if (!durationSeconds || durationSeconds <= 0) return null;

  const speakerVal = item.speaker ?? item.leader ?? item.lead ?? item.presenter;
  const notesVal = item.notes ?? item.description;

  return {
    id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `imp-${index}-${Date.now().toString(36)}`,
    title: titleVal.trim(),
    durationSeconds,
    speaker: typeof speakerVal === 'string' && speakerVal.trim() ? speakerVal.trim() : undefined,
    notes: typeof notesVal === 'string' && notesVal.trim() ? notesVal.trim() : undefined,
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
    return { events: [], detectedFormat: 'text', errors: ['Paste or upload a program first.'] };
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
          errors: ['Valid JSON was detected, but no events with a title and duration were found.'],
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
        /duration|time|min/i.test(cols[1] || '')
      ) {
        return; // header row
      }
      const title = cols[0];
      const dur = parseDurationInput(cols[1] || '');
      if (title && dur) {
        events.push({
          id: `csv-${idx}-${Date.now().toString(36)}`,
          title,
          durationSeconds: dur,
          speaker: cols[2] || undefined,
          notes: cols[3] || undefined,
        });
      } else {
        errors.push(`Line ${idx + 1}: Could not read "${line}"`);
      }
    });

    if (events.length > 0) {
      return { events, detectedFormat: 'csv', errors };
    }
  }

  // 3. Flexible plain text / pipe / dash / parenthetical lines
  // Examples:
  // "Welcome & Prayer - 5:00"
  // "Worship | 20m | Worship Team"
  // "09:00 Sermon (35m) - Pastor John"
  const events: ProgramEvent[] = [];
  const errors: string[] = [];

  lines.forEach((rawLine, idx) => {
    const line = rawLine.replace(/^[-*•\d.)]+\s*/, '').trim();
    if (!line) return;

    // Pipe-delimited: Title | Duration | Speaker
    if (line.includes('|')) {
      const parts = line.split('|').map((p) => p.trim());
      const title = parts[0];
      const dur = parseDurationInput(parts[1] || '');
      if (title && dur) {
        events.push({
          id: `txt-${idx}-${Date.now().toString(36)}`,
          title,
          durationSeconds: dur,
          speaker: parts[2] || undefined,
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
          title: parenMatch[1].trim(),
          durationSeconds: dur,
          speaker: parenMatch[3]?.trim() || undefined,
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
          title: dashMatch[1].trim(),
          durationSeconds: dur,
          speaker: dashMatch[3]?.trim() || undefined,
        });
        return;
      }
      // Or "09:00 - Opening Prayer - 5m"
      const durLast = dashMatch[3] ? parseDurationInput(dashMatch[3]) : null;
      if (durLast) {
        events.push({
          id: `txt-${idx}-${Date.now().toString(36)}`,
          title: dashMatch[2].trim(),
          durationSeconds: durLast,
        });
        return;
      }
    }

    // Trailing duration token: "Sermon 35m" or "Worship 15:00"
    const trailingMatch = line.match(/^(.+?)\s+(\d{1,3}:\d{2}(?::\d{2})?|\d+\s*(?:h|hr|hrs|m|min|mins|s|sec|secs))$/i);
    if (trailingMatch) {
      const dur = parseDurationInput(trailingMatch[2]);
      if (dur) {
        events.push({
          id: `txt-${idx}-${Date.now().toString(36)}`,
          title: trailingMatch[1].trim(),
          durationSeconds: dur,
        });
        return;
      }
    }

    errors.push(`Line ${idx + 1}: Could not find a duration in "${rawLine}"`);
  });

  return {
    events,
    detectedFormat: 'text',
    errors: events.length === 0 && errors.length === 0 ? ['No valid events found.'] : errors,
  };
}
