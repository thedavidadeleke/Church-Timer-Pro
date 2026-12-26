import fs from 'node:fs';

// Warm, joyful modern Nigerian Afro-worship instrumental bed (96 BPM, 72.0s)
// Engineered with clean mid-range headroom so a spoken Nigerian voiceover sits on top effortlessly.
const SAMPLE_RATE = 48000;
const DURATION = 72.0;
const NUM_SAMPLES = Math.floor(SAMPLE_RATE * DURATION);
const BPM = 96;
const BEAT = 60 / BPM; // 0.625s per beat
const BAR = BEAT * 4;  // 2.5s per bar (28.8 bars total)

const left = new Float32Array(NUM_SAMPLES);
const right = new Float32Array(NUM_SAMPLES);

// Classic warm gospel/Afro-worship progression in F major: Fmaj9 -> G6 -> Em7 -> Am9
const CHORDS = [
  { bass: 87.31,  pad: [174.61, 220.00, 261.63, 329.63, 392.00], arp: [349.23, 440.00, 523.25, 659.25] }, // Fmaj9
  { bass: 98.00,  pad: [196.00, 246.94, 293.66, 329.63],         arp: [392.00, 493.88, 587.33, 659.25] }, // G6
  { bass: 82.41,  pad: [164.81, 196.00, 246.94, 293.66, 392.00], arp: [329.63, 392.00, 493.88, 587.33] }, // Em7
  { bass: 110.00, pad: [220.00, 261.63, 329.63, 392.00, 493.88], arp: [440.00, 523.25, 659.25, 783.99] }, // Am9
];

function getSectionIntensity(t) {
  if (t < 7.0) return 0.52;           // Opening hook (warm Rhodes + shimmer)
  if (t < 15.0) return 0.72;          // Dashboard (light groove enters)
  if (t < 27.0) return 0.85;          // Order of Service & Import
  if (t < 39.0) return 0.96;          // Pulpit View lift
  if (t < 51.0) return 0.92;          // Phone Remote sync groove
  if (t < 59.0) return 0.78;          // Report reflection
  if (t < 66.0) return 0.68;          // Feedback gentle break
  return 0.88;                        // Warm Finale resolution
}

// 1. Warm Rhodes-style electric piano pad swells + subtle stereo chorus
const barCount = Math.ceil(DURATION / BAR);
for (let b = 0; b < barCount; b++) {
  const chord = b >= barCount - 2 ? CHORDS[0] : CHORDS[b % CHORDS.length];
  const barStart = b * BAR;
  const barEnd = Math.min(DURATION, barStart + BAR + 0.55);
  const s0 = Math.floor(barStart * SAMPLE_RATE);
  const s1 = Math.min(NUM_SAMPLES, Math.floor(barEnd * SAMPLE_RATE));

  for (let i = s0; i < s1; i++) {
    const t = i / SAMPLE_RATE;
    const dt = t - barStart;
    const dur = barEnd - barStart;
    const attack = Math.min(1, dt / 0.18);
    const decay = Math.exp(-dt * 0.68);
    const release = Math.min(1, Math.max(0, (dur - dt) / 0.55));
    const env = attack * (0.45 + 0.55 * decay) * release;
    const inten = getSectionIntensity(t);

    let l = 0;
    let r = 0;
    const n = chord.pad.length;
    for (let k = 0; k < n; k++) {
      const f = chord.pad[k];
      const trem = 1 + 0.08 * Math.sin(2 * Math.PI * (2.6 + k * 0.1) * t);
      const pL = 2 * Math.PI * f * (1 - 0.0022) * t;
      const pR = 2 * Math.PI * f * (1 + 0.0022) * t;
      // Soft Rhodes tine (fundamental + gentle decaying 2nd harmonic)
      const tineEnv = Math.exp(-dt * 2.2);
      const wL = (Math.sin(pL) * 0.78 + Math.sin(pL * 2) * 0.16 * tineEnv) * trem;
      const wR = (Math.sin(pR) * 0.78 + Math.sin(pR * 2) * 0.16 * tineEnv) * trem;
      const pan = 0.5 + 0.4 * ((k / Math.max(1, n - 1)) * 2 - 1);
      l += wL * (1 - pan * 0.4);
      r += wR * (0.6 + pan * 0.4);
    }
    const g = (0.145 / Math.sqrt(n)) * inten;
    left[i] += l * env * g;
    right[i] += r * env * g;
  }

  // 2. Warm mellow bass groove (enters at 7s)
  if (barStart >= 6.8 && barStart < 69.5) {
    const bassHits = [0, BEAT * 1.5, BEAT * 2.5];
    for (let h = 0; h < bassHits.length; h++) {
      const hitStart = barStart + bassHits[h];
      if (hitStart >= 69.5) break;
      const freq = h === 2 && b % 2 === 1 ? chord.bass * 1.122 : chord.bass;
      const hs0 = Math.floor(hitStart * SAMPLE_RATE);
      const hs1 = Math.min(NUM_SAMPLES, Math.floor((hitStart + BEAT * 1.15) * SAMPLE_RATE));
      for (let i = hs0; i < hs1; i++) {
        const dt = (i - hs0) / SAMPLE_RATE;
        const env = Math.min(1, dt / 0.015) * Math.exp(-dt * 2.8);
        const inten = getSectionIntensity(i / SAMPLE_RATE);
        const sig = (Math.sin(2 * Math.PI * freq * dt) * 0.85 + Math.sin(2 * Math.PI * freq * 2 * dt) * 0.12) * env * 0.15 * inten;
        left[i] += sig;
        right[i] += sig;
      }
    }
  }

  // 3. Soft acoustic guitar-like plucked arpeggio (syncopated Afro-worship feel)
  if (barStart >= 4.5 && barStart < 70.0) {
    const steps = [0, 0.75, 1.5, 2.0, 2.75, 3.5];
    for (let s = 0; s < steps.length; s++) {
      const pStart = barStart + steps[s] * BEAT;
      if (pStart >= 70.0) break;
      const noteFreq = chord.arp[(s + b) % chord.arp.length];
      const ps0 = Math.floor(pStart * SAMPLE_RATE);
      const ps1 = Math.min(NUM_SAMPLES, Math.floor((pStart + 0.95) * SAMPLE_RATE));
      const pan = (s % 2 === 0) ? 0.35 : 0.65;
      for (let i = ps0; i < ps1; i++) {
        const dt = (i - ps0) / SAMPLE_RATE;
        const env = Math.min(1, dt / 0.008) * Math.exp(-dt * 3.8);
        const inten = getSectionIntensity(i / SAMPLE_RATE);
        const pluck = (Math.sin(2 * Math.PI * noteFreq * dt) * 0.72 + Math.sin(2 * Math.PI * noteFreq * 2 * dt) * 0.20 * Math.exp(-dt * 6.0)) * env * 0.055 * inten;
        left[i] += pluck * (1 - pan * 0.4);
        right[i] += pluck * (0.6 + pan * 0.4);
      }
    }
  }
}

// 4. Gentle muted Afro-shaker / cabasa groove (enters at 7.0s, fades out at 66.0s)
let noiseSeed = 13379;
function rand() {
  noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
  return (noiseSeed / 4294967296) * 2 - 1;
}

const sixteenth = BEAT / 4;
let lastLp = 0;
for (let t = 7.0; t < 66.0; t += sixteenth) {
  const stepInBar = Math.round(((t % BAR) / sixteenth)) % 16;
  // Classic subtle Nigerian praise/worship shaker accent pattern
  const accent =
    stepInBar === 0 || stepInBar === 6 || stepInBar === 10 ? 1.0 :
    stepInBar % 4 === 2 ? 0.68 :
    stepInBar % 2 === 0 ? 0.38 : 0.22;
  const s0 = Math.floor(t * SAMPLE_RATE);
  const len = Math.floor(0.055 * SAMPLE_RATE);
  const pan = stepInBar % 2 === 0 ? 0.62 : 0.38;
  for (let i = 0; i < len && s0 + i < NUM_SAMPLES; i++) {
    const dt = i / SAMPLE_RATE;
    const env = Math.sin(Math.min(1, dt / 0.009) * Math.PI * 0.5) * Math.exp(-dt * 52);
    const n = rand();
    // Simple high-pass feel so shaker is airy, never harsh
    const hp = n - lastLp;
    lastLp = n * 0.65 + lastLp * 0.35;
    const inten = getSectionIntensity(t);
    const sig = hp * env * accent * 0.028 * inten;
    left[s0 + i] += sig * (1 - pan * 0.35);
    right[s0 + i] += sig * (0.65 + pan * 0.35);
  }
}

// 5. Soft warm muted kick pulse on beat 1 & 2.5 (subtle heartbeat during core walkthrough)
for (let b = 0; b < barCount; b++) {
  const barStart = b * BAR;
  if (barStart < 15.0 || barStart >= 59.0) continue;
  for (const offset of [0, BEAT * 2.5]) {
    const ks0 = Math.floor((barStart + offset) * SAMPLE_RATE);
    const kLen = Math.floor(0.18 * SAMPLE_RATE);
    for (let i = 0; i < kLen && ks0 + i < NUM_SAMPLES; i++) {
      const dt = i / SAMPLE_RATE;
      const f = 52 + 88 * Math.exp(-dt * 34);
      const env = Math.exp(-dt * 19);
      const sig = Math.sin(2 * Math.PI * f * dt) * env * 0.14;
      left[ks0 + i] += sig;
      right[ks0 + i] += sig;
    }
  }
}

// 6. Crystalline chime cues synced to exact walkthrough scene transitions
function addChime(startTime, freq, amp = 0.095, decay = 2.4, pan = 0.5) {
  const s0 = Math.floor(startTime * SAMPLE_RATE);
  const s1 = Math.min(NUM_SAMPLES, Math.floor((startTime + decay * 2.0) * SAMPLE_RATE));
  for (let i = s0; i < s1; i++) {
    const dt = (i - s0) / SAMPLE_RATE;
    const env = Math.min(1, dt / 0.012) * Math.exp(-dt / (decay * 0.42));
    const overtone =
      Math.sin(2 * Math.PI * freq * dt) * 0.68 +
      Math.sin(2 * Math.PI * freq * 2.0 * dt) * 0.22 * Math.exp(-dt * 2.2) +
      Math.sin(2 * Math.PI * freq * 3.0 * dt) * 0.10 * Math.exp(-dt * 4.5);
    left[i] += overtone * env * amp * (1 - pan * 0.35);
    right[i] += overtone * env * amp * (0.65 + pan * 0.35);
  }
}

addChime(0.45, 523.25, 0.11, 2.2, 0.4);  // Hook logo reveal
addChime(0.65, 659.25, 0.10, 2.4, 0.6);
addChime(7.1,  587.33, 0.08, 2.0, 0.35); // Dashboard reveal
addChime(15.1, 659.25, 0.08, 2.0, 0.65); // Order of Service & Import
addChime(27.1, 440.00, 0.10, 2.5, 0.45); // Dramatic Pulpit View reveal
addChime(27.28, 659.25, 0.09, 2.5, 0.65);
addChime(39.1, 523.25, 0.09, 2.2, 0.4);  // Phone Remote sync
addChime(51.1, 587.33, 0.09, 2.2, 0.6);  // Service Report
addChime(59.1, 659.25, 0.08, 2.0, 0.45); // Feedback
addChime(66.2, 523.25, 0.12, 3.0, 0.38); // Grand Finale triple shimmer
addChime(66.38, 659.25, 0.11, 3.0, 0.62);
addChime(66.56, 1046.5, 0.08, 3.4, 0.5);

// Master smooth fade-in / fade-out + soft limiter for overdub-friendly headroom
let peak = 0;
for (let i = 0; i < NUM_SAMPLES; i++) {
  const t = i / SAMPLE_RATE;
  const fadeIn = Math.min(1, t / 0.8);
  const fadeOut = Math.min(1, Math.max(0, (DURATION - t) / 2.8));
  const master = fadeIn * fadeOut * fadeOut;
  left[i] = Math.tanh(left[i] * 1.25) * master;
  right[i] = Math.tanh(right[i] * 1.25) * master;
  peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
}

const norm = peak > 0 ? 0.72 / peak : 1; // Leave clean headroom for voiceover overdub!

const dataSize = NUM_SAMPLES * 4;
const wav = Buffer.alloc(44 + dataSize);
wav.write('RIFF', 0);
wav.writeUInt32LE(36 + dataSize, 4);
wav.write('WAVE', 8);
wav.write('fmt ', 12);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(2, 22);
wav.writeUInt32LE(SAMPLE_RATE, 24);
wav.writeUInt32LE(SAMPLE_RATE * 4, 28);
wav.writeUInt16LE(4, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(dataSize, 40);

for (let i = 0; i < NUM_SAMPLES; i++) {
  const l = Math.max(-1, Math.min(1, left[i] * norm));
  const r = Math.max(-1, Math.min(1, right[i] * norm));
  wav.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
  wav.writeInt16LE(Math.round(r * 32767), 44 + i * 4 + 2);
}

fs.writeFileSync('.playwright-cli/walkthrough-ng-audio.wav', wav);
console.log(`Wrote .playwright-cli/walkthrough-ng-audio.wav (${wav.length} bytes, ${DURATION}s, 96 BPM)`);
