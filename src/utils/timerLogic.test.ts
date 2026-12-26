import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTimerAction,
  buildServiceReportRows,
  computeTimerReadout,
  createInitialTimerState,
  findDueScheduledEvent,
  formatAdjustmentBadge,
  formatClockDate,
  formatClockTime,
  formatCountdown,
  formatElapsedOvertime,
  formatEventTimeframe,
  formatTimeAmPm,
  generatePrivateRoomCode,
  LEGACY_SHARED_SESSION_ID,
  parseClockTimeTo24h,
  parseDurationInput,
  parseProgramImport,
  resolveInitialSessionId,
  sanitizeSessionCode,
} from './timerLogic';
import { shouldTriggerZeroChime } from './chimeAudio';

test('formatCountdown and formatElapsedOvertime format seconds accurately', () => {
  assert.equal(formatCountdown(0), '00:00');
  assert.equal(formatCountdown(65), '01:05');
  assert.equal(formatCountdown(3661), '1:01:01');
  assert.equal(formatElapsedOvertime(0), '+00:00');
  assert.equal(formatElapsedOvertime(84), '+01:24');
  assert.equal(formatElapsedOvertime(3665), '+1:01:05');
});

test('formatClockTime and formatClockDate honor selected formats', () => {
  const sample = new Date(2026, 11, 17, 14, 5, 9); // Thu Dec 17 2026, 14:05:09
  assert.equal(formatClockTime(sample, '12h-sec'), '2:05:09 PM');
  assert.equal(formatClockTime(sample, '12h'), '2:05 PM');
  assert.equal(formatClockTime(sample, '24h-sec'), '14:05:09');
  assert.equal(formatClockTime(sample, '24h'), '14:05');

  assert.equal(formatClockDate(sample, 'iso'), '2026-12-17');
  assert.equal(formatClockDate(sample, 'numeric-us'), '12/17/2026');
  assert.equal(formatClockDate(sample, 'numeric-uk'), '17/12/2026');
  assert.equal(formatClockDate(sample, 'medium'), 'Dec 17, 2026');
  assert.equal(formatClockDate(sample, 'full'), 'Thursday, December 17, 2026');
});

test('AM/PM clock parsing and timeframe formatting work accurately', () => {
  assert.equal(parseClockTimeTo24h('9:00 AM'), '09:00');
  assert.equal(parseClockTimeTo24h('9:18am'), '09:18');
  assert.equal(parseClockTimeTo24h('12:00 AM'), '00:00');
  assert.equal(parseClockTimeTo24h('12:30 PM'), '12:30');
  assert.equal(parseClockTimeTo24h('1:45pm'), '13:45');
  assert.equal(formatTimeAmPm('09:00'), '9:00 AM');
  assert.equal(formatTimeAmPm('13:45'), '1:45 PM');
  assert.equal(
    formatEventTimeframe({ scheduledStartTime: '09:00', scheduledEndTime: '09:15' }),
    '9:00 AM – 9:15 AM',
  );
  assert.equal(formatAdjustmentBadge(120), '+2:00 ext');
  assert.equal(formatAdjustmentBadge(-30), '-0:30');
});

test('computeTimerReadout transitions cleanly to TIME IS UP and counts overtime only after zero', () => {
  const t0 = 1_000_000;
  let state = createInitialTimerState('TEST', t0);
  state = applyTimerAction(
    state,
    {
      type: 'SET_EVENTS',
      events: [
        { id: 'e1', title: 'Opening Prayer', durationSeconds: 10 },
        { id: 'e2', title: 'Worship', durationSeconds: 300 },
      ],
    },
    t0,
  );
  state = applyTimerAction(state, { type: 'PLAY' }, t0);

  const mid = computeTimerReadout(state, t0 + 4000);
  assert.equal(mid.isOvertime, false);
  assert.equal(mid.overtimeSeconds, 0);
  assert.equal(formatCountdown(mid.remainingSeconds), '00:06');

  const exactZero = computeTimerReadout(state, t0 + 10_000);
  assert.equal(exactZero.isOvertime, true);
  assert.equal(exactZero.overtimeSeconds, 0);

  const over = computeTimerReadout(state, t0 + 25_000);
  assert.equal(over.isOvertime, true);
  assert.equal(over.overtimeSeconds, 15);
  assert.equal(formatElapsedOvertime(over.overtimeSeconds), '+00:15');
});

test('time adjustment nudges track addedSeconds on the program event and recover from overtime', () => {
  const t0 = 2_000_000;
  let state = createInitialTimerState('TEST', t0);
  state = applyTimerAction(
    state,
    { type: 'SET_EVENTS', events: [{ id: 'e1', title: 'Test', durationSeconds: 60 }] },
    t0,
  );
  state = applyTimerAction(state, { type: 'ADJUST_TIME', deltaSeconds: 60 }, t0);
  assert.equal(state.activeDurationSeconds, 120);
  assert.equal(state.events[0].addedSeconds, 60);

  state = applyTimerAction(state, { type: 'ADJUST_TIME', deltaSeconds: -30 }, t0);
  assert.equal(state.activeDurationSeconds, 90);
  assert.equal(state.events[0].addedSeconds, 30);

  // Run into overtime (+10s past 90s)
  state = applyTimerAction(state, { type: 'PLAY' }, t0);
  const overtimeReadout = computeTimerReadout(state, t0 + 100_000);
  assert.equal(overtimeReadout.isOvertime, true);

  // Add +30s while in overtime -> immediately resumes countdown at 30s remaining
  state = applyTimerAction(state, { type: 'ADJUST_TIME', deltaSeconds: 30 }, t0 + 100_000);
  const recovered = computeTimerReadout(state, t0 + 100_000);
  assert.equal(recovered.isOvertime, false);
  assert.equal(formatCountdown(recovered.remainingSeconds), '00:30');
  assert.equal(state.events[0].addedSeconds, 70);
});

test('service event logs record actual elapsed time, extensions, and overtime for end-of-service report', () => {
  const t0 = 5_000_000;
  let state = createInitialTimerState('TEST', t0);
  state = applyTimerAction(
    state,
    {
      type: 'SET_EVENTS',
      events: [
        { id: 'e1', title: 'Prayer', durationSeconds: 60, scheduledStartTime: '09:00' },
        { id: 'e2', title: 'Sermon', durationSeconds: 120, scheduledStartTime: '09:01' },
      ],
    },
    t0,
  );
  state = applyTimerAction(state, { type: 'PLAY' }, t0);
  state = applyTimerAction(state, { type: 'ADJUST_TIME', deltaSeconds: 30 }, t0 + 20_000);
  // Advance after 100s on Prayer (planned 60s, extended +30s = effective 90s, overtime 10s)
  state = applyTimerAction(state, { type: 'NEXT_EVENT', forceStart: true }, t0 + 100_000);
  // Finish after 80s on Sermon (planned 120s, under by 40s)
  state = applyTimerAction(state, { type: 'FINISH_SERVICE' }, t0 + 180_000);

  const report = buildServiceReportRows(state, t0 + 180_000);
  assert.equal(report.length, 2);
  assert.equal(report[0].plannedDurationSeconds, 60);
  assert.equal(report[0].adjustedSeconds, 30);
  assert.equal(report[0].effectiveDurationSeconds, 90);
  assert.equal(report[0].actualElapsedSeconds, 100);
  assert.equal(report[0].overtimeSeconds, 10);
  assert.equal(report[1].plannedDurationSeconds, 120);
  assert.equal(report[1].actualElapsedSeconds, 80);
  assert.equal(report[1].overtimeSeconds, 0);
});

test('findDueScheduledEvent auto-triggers once inside the scheduled minute when startOnTime is enabled', () => {
  const scheduled = new Date(2026, 11, 20, 9, 30, 5).getTime();
  let state = createInitialTimerState('TEST', scheduled);
  state = applyTimerAction(
    state,
    {
      type: 'SET_EVENTS',
      events: [
        { id: 'a', title: 'Intro', durationSeconds: 300, scheduledStartTime: '09:00' },
        { id: 'b', title: 'Worship', durationSeconds: 600, scheduledStartTime: '09:30' },
      ],
    },
    scheduled,
  );
  // Disabled by default
  assert.equal(findDueScheduledEvent(state, scheduled), null);

  state = applyTimerAction(
    state,
    { type: 'UPDATE_SETTINGS', patch: { startOnTime: true } },
    scheduled,
  );
  const due = findDueScheduledEvent(state, scheduled);
  assert.ok(due);
  assert.equal(due.index, 1);

  state = applyTimerAction(
    state,
    { type: 'SELECT_EVENT', index: due.index, forceStart: true, autoTriggerKey: due.triggerKey },
    scheduled,
  );
  assert.equal(state.currentIndex, 1);
  assert.equal(state.startedAtMs, scheduled);
  // Must not re-trigger for the same minute key
  assert.equal(findDueScheduledEvent(state, scheduled + 10_000), null);
});

test('NEXT_EVENT advances through queue and ends on Thank You for Coming screen after last event', () => {
  const t0 = 3_000_000;
  let state = createInitialTimerState('TEST', t0);
  state = applyTimerAction(
    state,
    {
      type: 'SET_EVENTS',
      events: [
        { id: '1', title: 'First', durationSeconds: 60 },
        { id: '2', title: 'Last', durationSeconds: 120 },
      ],
    },
    t0,
  );

  assert.equal(state.currentIndex, 0);
  assert.equal(state.isFinished, false);

  state = applyTimerAction(state, { type: 'NEXT_EVENT' }, t0 + 1000);
  assert.equal(state.currentIndex, 1);
  assert.equal(state.activeDurationSeconds, 120);
  assert.equal(state.isFinished, false);

  state = applyTimerAction(state, { type: 'NEXT_EVENT' }, t0 + 2000);
  assert.equal(state.isFinished, true);
  assert.equal(state.startedAtMs, null);
});

test('startTimerOnNext controls whether clicking Next starts the timer or waits for Start', () => {
  const t0 = 4_000_000;
  let state = createInitialTimerState('TEST', t0);
  state = applyTimerAction(
    state,
    {
      type: 'SET_EVENTS',
      events: [
        { id: '1', title: 'First', durationSeconds: 60 },
        { id: '2', title: 'Second', durationSeconds: 120 },
      ],
    },
    t0,
  );

  state = applyTimerAction(state, { type: 'PLAY' }, t0);
  assert.notEqual(state.startedAtMs, null);
  state = applyTimerAction(state, { type: 'NEXT_EVENT' }, t0 + 1000);
  assert.equal(state.currentIndex, 1);
  assert.equal(state.startedAtMs, null);

  state = applyTimerAction(
    state,
    { type: 'UPDATE_SETTINGS', patch: { startTimerOnNext: true } },
    t0 + 2000,
  );
  state = applyTimerAction(state, { type: 'PREV_EVENT' }, t0 + 3000);
  assert.equal(state.currentIndex, 0);
  assert.equal(state.startedAtMs, t0 + 3000);
});

test('parseDurationInput and parseProgramImport support JSON, CSV, plain text, and AM/PM timeframes', () => {
  assert.equal(parseDurationInput('15:00'), 900);
  assert.equal(parseDurationInput('1:05:00'), 3900);
  assert.equal(parseDurationInput('20m'), 1200);
  assert.equal(parseDurationInput('45s'), 45);
  assert.equal(parseDurationInput('9:00 AM'), null);

  const jsonResult = parseProgramImport(
    JSON.stringify({
      churchName: 'City Hope Church',
      events: [
        { title: 'Opening Worship', duration: '12:00', speaker: 'Choir', startTime: '9:00 AM' },
        { title: 'Sermon', durationSeconds: 1800, speaker: 'Pastor Mike' },
      ],
    }),
  );
  assert.equal(jsonResult.detectedFormat, 'json');
  assert.equal(jsonResult.churchName, 'City Hope Church');
  assert.equal(jsonResult.events.length, 2);
  assert.equal(jsonResult.events[0].durationSeconds, 720);
  assert.equal(jsonResult.events[0].scheduledStartTime, '09:00');
  assert.equal(jsonResult.events[1].durationSeconds, 1800);

  const csvResult = parseProgramImport(
    'Title,Duration,Speaker\nCall to Worship,5:00,Elder Grace\nCommunion,10m,Pastor Paul',
  );
  assert.equal(csvResult.detectedFormat, 'csv');
  assert.equal(csvResult.events.length, 2);
  assert.equal(csvResult.events[0].durationSeconds, 300);
  assert.equal(csvResult.events[1].durationSeconds, 600);

  const textResult = parseProgramImport(
    '1. Opening Prayer - 5:00\n2. Praise & Worship (20m) - Band\n3. Sermon | 35:00 | Lead Pastor',
  );
  assert.equal(textResult.detectedFormat, 'text');
  assert.equal(textResult.events.length, 3);
  assert.equal(textResult.events[0].title, 'Opening Prayer');
  assert.equal(textResult.events[1].speaker, 'Band');
  assert.equal(textResult.events[2].durationSeconds, 2100);

  const outlineResult = parseProgramImport(
    'Prayer Session: *Sis Tessy Paul* (9:18am - 9:28am)\nThe Word: Pastor Sam 11:00am - 11:35am',
  );
  assert.equal(outlineResult.detectedFormat, 'text');
  assert.equal(outlineResult.events.length, 2);
  assert.equal(outlineResult.events[0].title, 'Prayer Session');
  assert.equal(outlineResult.events[0].speaker, 'Sis Tessy Paul');
  assert.equal(outlineResult.events[0].scheduledStartTime, '09:18');
  assert.equal(outlineResult.events[0].scheduledEndTime, '09:28');
  assert.equal(outlineResult.events[0].durationSeconds, 600);
  assert.equal(outlineResult.events[1].durationSeconds, 2100);
});

test('shouldTriggerZeroChime alerts once when running timer hits 00:00', () => {
  assert.equal(
    shouldTriggerZeroChime({
      isOvertime: false,
      isRunning: true,
      isFinished: false,
      alreadyTriggered: false,
    }),
    false,
  );
  assert.equal(
    shouldTriggerZeroChime({
      isOvertime: true,
      isRunning: false,
      isFinished: false,
      alreadyTriggered: false,
    }),
    false,
  );
  assert.equal(
    shouldTriggerZeroChime({
      isOvertime: true,
      isRunning: true,
      isFinished: false,
      alreadyTriggered: false,
    }),
    true,
  );
  assert.equal(
    shouldTriggerZeroChime({
      isOvertime: true,
      isRunning: true,
      isFinished: false,
      alreadyTriggered: true,
    }),
    false,
  );
});

test('generatePrivateRoomCode creates unique unambiguous CTP codes and never SUNDAY-MAIN', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 50; i += 1) {
    const code = generatePrivateRoomCode();
    assert.match(code, /^CTP-[A-HJ-NP-Z2-9]{8}$/);
    assert.notEqual(code, LEGACY_SHARED_SESSION_ID);
    assert.equal(seen.has(code), false);
    seen.add(code);
  }
  assert.equal(sanitizeSessionCode('  ctp-ab12!@#  '), 'CTP-AB12');
  assert.equal(sanitizeSessionCode(''), '');
});

test('resolveInitialSessionId isolates visitors, migrates legacy room, and protects console room from remote links', () => {
  let seq = 0;
  const makeId = () => `CTP-TEST000${++seq}`;

  // New visitor with no URL or storage -> fresh private room, persisted
  const fresh = resolveInitialSessionId({
    urlSession: null,
    storedSession: null,
    role: 'console',
    generateId: makeId,
  });
  assert.deepEqual(fresh, {
    sessionId: 'CTP-TEST0001',
    shouldPersist: true,
    shouldMigrateLegacy: false,
  });

  // Second new visitor -> different private room
  const second = resolveInitialSessionId({
    urlSession: null,
    storedSession: null,
    role: 'console',
    generateId: makeId,
  });
  assert.notEqual(second.sessionId, fresh.sessionId);

  // Returning visitor with custom stored room -> reuses it
  const returning = resolveInitialSessionId({
    urlSession: null,
    storedSession: 'CTP-SAVED123',
    role: 'console',
    generateId: makeId,
  });
  assert.deepEqual(returning, {
    sessionId: 'CTP-SAVED123',
    shouldPersist: false,
    shouldMigrateLegacy: false,
  });

  // Legacy SUNDAY-MAIN stored -> migrates to fresh private room
  const legacy = resolveInitialSessionId({
    urlSession: null,
    storedSession: 'SUNDAY-MAIN',
    role: 'console',
    generateId: makeId,
  });
  assert.deepEqual(legacy, {
    sessionId: 'CTP-TEST0003',
    shouldPersist: true,
    shouldMigrateLegacy: true,
  });

  // Opening a friend's remote/stage link -> joins friend's room WITHOUT overwriting saved console room
  const remoteLink = resolveInitialSessionId({
    urlSession: 'friend-room',
    storedSession: 'CTP-SAVED123',
    role: 'remote',
    generateId: makeId,
  });
  assert.deepEqual(remoteLink, {
    sessionId: 'FRIEND-ROOM',
    shouldPersist: false,
    shouldMigrateLegacy: false,
  });

  const stageLink = resolveInitialSessionId({
    urlSession: 'friend-stage',
    storedSession: 'CTP-SAVED123',
    role: 'stage',
    generateId: makeId,
  });
  assert.deepEqual(stageLink, {
    sessionId: 'FRIEND-STAGE',
    shouldPersist: false,
    shouldMigrateLegacy: false,
  });

  // Opening explicit ?session= on console -> adopts and persists it
  const consoleLink = resolveInitialSessionId({
    urlSession: 'my-second-laptop',
    storedSession: null,
    role: 'console',
    generateId: makeId,
  });
  assert.deepEqual(consoleLink, {
    sessionId: 'MY-SECOND-LAPTOP',
    shouldPersist: true,
    shouldMigrateLegacy: false,
  });
});

