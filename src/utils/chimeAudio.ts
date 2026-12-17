// Web Audio API synthesizer for the Console 00:00 double-chime alert (played 3 times)

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioContext) {
    sharedAudioContext = new Ctx();
  }
  return sharedAudioContext;
}

/**
 * Call on user gesture (e.g., clicking Start Timer / Next) so browsers allow
 * scheduled Web Audio chime playback when the countdown reaches 00:00.
 */
export function unlockChimeAudio(): void {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  } catch {
    // Ignore audio context errors in restricted environments
  }
}

function scheduleBellTone(
  ctx: AudioContext,
  startTime: number,
  frequencyHz: number,
  peakGain = 0.2,
  durationSec = 0.42,
): void {
  const osc = ctx.createOscillator();
  const harmonic = ctx.createOscillator();
  const gainNode = ctx.createGain();
  const harmonicGain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequencyHz, startTime);

  harmonic.type = 'triangle';
  harmonic.frequency.setValueAtTime(frequencyHz * 2, startTime);

  gainNode.gain.setValueAtTime(0.0001, startTime);
  gainNode.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.012);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  harmonicGain.gain.setValueAtTime(0.0001, startTime);
  harmonicGain.gain.exponentialRampToValueAtTime(peakGain * 0.22, startTime + 0.01);
  harmonicGain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec * 0.65);

  osc.connect(gainNode);
  harmonic.connect(harmonicGain);
  harmonicGain.connect(gainNode);
  gainNode.connect(ctx.destination);

  osc.start(startTime);
  harmonic.start(startTime);
  osc.stop(startTime + durationSec + 0.02);
  harmonic.stop(startTime + durationSec + 0.02);
}

/**
 * Plays a crisp double chime (G5 -> C6) repeated three times at the 00:00 mark
 * to alert the console operator.
 */
export function playTripleDoubleChime(): boolean {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;

    const scheduleAll = () => {
      if (ctx.state !== 'running') return;
      const base = ctx.currentTime + 0.02;
      const cycleGapSec = 0.72;
      const secondNoteOffsetSec = 0.16;

      for (let repeat = 0; repeat < 3; repeat++) {
        const cycleStart = base + repeat * cycleGapSec;
        scheduleBellTone(ctx, cycleStart, 783.99, 0.22, 0.36); // G5
        scheduleBellTone(ctx, cycleStart + secondNoteOffsetSec, 1046.5, 0.24, 0.48); // C6
      }
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(scheduleAll).catch(() => {});
      return true;
    }

    scheduleAll();
    return true;
  } catch {
    return false;
  }
}

export function shouldTriggerZeroChime(params: {
  isOvertime: boolean;
  isRunning: boolean;
  isFinished: boolean;
  alreadyTriggered: boolean;
}): boolean {
  return params.isOvertime && params.isRunning && !params.isFinished && !params.alreadyTriggered;
}
