import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTimerAction,
  computeTimerReadout,
  createInitialTimerState,
  formatClockDate,
  formatClockTime,
  formatCountdown,
  formatElapsedOvertime,
  parseDurationInput,
  parseProgramImport,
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

test('time adjustment nudges (+1m, -1m, +30s, -30s) work and recover from overtime', () => {
  const t0 = 2_000_000;
  let state = createInitialTimerState('TEST', t0);
  state = applyTimerAction(
    state,
    { type: 'SET_EVENTS', events: [{ id: 'e1', title: 'Test', durationSeconds: 60 }] },
    t0,
  );
  state = applyTimerAction(state, { type: 'ADJUST_TIME', deltaSeconds: 60 }, t0);
  assert.equal(state.activeDurationSeconds, 120);

  state = applyTimerAction(state, { type: 'ADJUST_TIME', deltaSeconds: -30 }, t0);
  assert.equal(state.activeDurationSeconds, 90);

  // Run into overtime (+10s past 90s)
  state = applyTimerAction(state, { type: 'PLAY' }, t0);
  const overtimeReadout = computeTimerReadout(state, t0 + 100_000);
  assert.equal(overtimeReadout.isOvertime, true);

  // Add +30s while in overtime -> immediately resumes countdown at 30s remaining
  state = applyTimerAction(state, { type: 'ADJUST_TIME', deltaSeconds: 30 }, t0 + 100_000);
  const recovered = computeTimerReadout(state, t0 + 100_000);
  assert.equal(recovered.isOvertime, false);
  assert.equal(formatCountdown(recovered.remainingSeconds), '00:30');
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

  // Off (default): even if running, clicking Next leaves timer paused until Start is clicked
  state = applyTimerAction(state, { type: 'PLAY' }, t0);
  assert.notEqual(state.startedAtMs, null);
  state = applyTimerAction(state, { type: 'NEXT_EVENT' }, t0 + 1000);
  assert.equal(state.currentIndex, 1);
  assert.equal(state.startedAtMs, null);

  // On: clicking Next starts the next event immediately
  state = applyTimerAction(
    state,
    { type: 'UPDATE_SETTINGS', patch: { startTimerOnNext: true } },
    t0 + 2000,
  );
  state = applyTimerAction(state, { type: 'PREV_EVENT' }, t0 + 3000);
  assert.equal(state.currentIndex, 0);
  assert.equal(state.startedAtMs, t0 + 3000);
});

test('parseDurationInput and parseProgramImport support JSON, CSV, and plain text', () => {
  assert.equal(parseDurationInput('15:00'), 900);
  assert.equal(parseDurationInput('1:05:00'), 3900);
  assert.equal(parseDurationInput('20m'), 1200);
  assert.equal(parseDurationInput('45s'), 45);

  const jsonResult = parseProgramImport(
    JSON.stringify({
      churchName: 'City Hope Church',
      events: [
        { title: 'Opening Worship', duration: '12:00', speaker: 'Choir' },
        { title: 'Sermon', durationSeconds: 1800, speaker: 'Pastor Mike' },
      ],
    }),
  );
  assert.equal(jsonResult.detectedFormat, 'json');
  assert.equal(jsonResult.churchName, 'City Hope Church');
  assert.equal(jsonResult.events.length, 2);
  assert.equal(jsonResult.events[0].durationSeconds, 720);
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
