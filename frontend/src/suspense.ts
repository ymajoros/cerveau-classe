// Synthesised suspense music for the classroom reveal: no audio files, no rights to clear.
const soundKey = 'cerveau.sound';
let context: AudioContext | undefined;

export function soundEnabled() {
  try { return localStorage.getItem(soundKey) !== 'off'; } catch { return true; }
}

export function setSoundEnabled(on: boolean) {
  try { localStorage.setItem(soundKey, on ? 'on' : 'off'); } catch { /* the toggle still works for this page */ }
}

function audio() {
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  return context;
}

function noise(ctx: AudioContext, seconds: number) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Drum roll, low timpani and a rising dissonant chord. Resolves when the answer should appear. */
export function playSuspense(seconds = 3.4): Promise<void> {
  if (!soundEnabled()) return new Promise(resolve => setTimeout(resolve, 1200));
  const ctx = audio();
  const start = ctx.currentTime + 0.05;
  const end = start + seconds;
  const master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);

  // Snare roll: short noise bursts, faster and louder towards the end.
  const snare = noise(ctx, 0.08);
  for (let t = start; t < end; ) {
    const progress = (t - start) / seconds;
    const hit = ctx.createBufferSource();
    hit.buffer = snare;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1800;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.05 + 0.35 * progress * progress, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    hit.connect(band).connect(gain).connect(master);
    hit.start(t);
    t += 0.075 - 0.035 * progress;
  }

  // Timpani: low thuds every half beat, swelling.
  for (let t = start; t < end; t += 0.42) {
    const progress = (t - start) / seconds;
    const drum = ctx.createOscillator();
    drum.type = 'sine';
    drum.frequency.setValueAtTime(98, t);
    drum.frequency.exponentialRampToValueAtTime(55, t + 0.35);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.25 + 0.5 * progress, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    drum.connect(gain).connect(master);
    drum.start(t);
    drum.stop(t + 0.42);
  }

  // Strings: a minor second that slowly climbs, with tremolo and an opening filter.
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(300, start);
  filter.frequency.exponentialRampToValueAtTime(2600, end);
  const strings = ctx.createGain();
  strings.gain.setValueAtTime(0.0001, start);
  strings.gain.exponentialRampToValueAtTime(0.16, end);
  const tremolo = ctx.createOscillator();
  tremolo.frequency.value = 9;
  const depth = ctx.createGain();
  depth.gain.value = 0.05;
  tremolo.connect(depth).connect(strings.gain);
  filter.connect(strings).connect(master);
  for (const base of [110, 116.54, 164.81]) {
    const voice = ctx.createOscillator();
    voice.type = 'sawtooth';
    voice.frequency.setValueAtTime(base, start);
    voice.frequency.exponentialRampToValueAtTime(base * 1.5, end);
    voice.connect(filter);
    voice.start(start);
    voice.stop(end);
  }
  tremolo.start(start);
  tremolo.stop(end);

  return new Promise(resolve => setTimeout(resolve, (end - ctx.currentTime) * 1000));
}

/** Cymbal crash and a bright major chord when the answer appears. */
export function playReveal() {
  if (!soundEnabled()) return;
  const ctx = audio();
  const t = ctx.currentTime + 0.01;
  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);

  const crash = ctx.createBufferSource();
  crash.buffer = noise(ctx, 1.6);
  const high = ctx.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 5000;
  const crashGain = ctx.createGain();
  crashGain.gain.setValueAtTime(0.5, t);
  crashGain.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
  crash.connect(high).connect(crashGain).connect(master);
  crash.start(t);

  const brass = ctx.createBiquadFilter();
  brass.type = 'lowpass';
  brass.frequency.setValueAtTime(3000, t);
  brass.frequency.exponentialRampToValueAtTime(800, t + 1.2);
  const chord = ctx.createGain();
  chord.gain.setValueAtTime(0.22, t);
  chord.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
  brass.connect(chord).connect(master);
  for (const frequency of [261.63, 329.63, 392, 523.25]) {
    const voice = ctx.createOscillator();
    voice.type = 'sawtooth';
    voice.frequency.value = frequency;
    voice.connect(brass);
    voice.start(t);
    voice.stop(t + 1.4);
  }
}

// Short brass notes, played one after the other.
function brassNotes(ctx: AudioContext, master: AudioNode, notes: [number, number, number][], vibratoLast = false) {
  notes.forEach(([frequency, start, length], index) => {
    const t = ctx.currentTime + 0.01 + start;
    const voice = ctx.createOscillator();
    voice.type = 'sawtooth';
    voice.frequency.value = frequency;
    if (vibratoLast && index === notes.length - 1) {
      const wobble = ctx.createOscillator();
      const depth = ctx.createGain();
      wobble.frequency.value = 6;
      depth.gain.value = frequency * 0.03;
      wobble.connect(depth).connect(voice.frequency);
      wobble.start(t);
      wobble.stop(t + length);
    }
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 1800;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.03);
    gain.gain.setValueAtTime(0.25, t + length * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    voice.connect(tone).connect(gain).connect(master);
    voice.start(t);
    voice.stop(t + length);
  });
}

/** Reveal when the robot reads the drawing correctly: a rising fanfare. */
export function playSuccess() {
  if (!soundEnabled()) return;
  const ctx = audio();
  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  brassNotes(ctx, master, [[392, 0, 0.14], [523.25, 0.14, 0.14], [659.25, 0.28, 0.14], [783.99, 0.42, 0.9]]);
  const t = ctx.currentTime + 0.43;
  const crash = ctx.createBufferSource();
  crash.buffer = noise(ctx, 1.2);
  const high = ctx.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 6000;
  const crashGain = ctx.createGain();
  crashGain.gain.setValueAtTime(0.35, t);
  crashGain.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
  crash.connect(high).connect(crashGain).connect(master);
  crash.start(t);
}

/** Reveal when the robot is wrong: a sad descending trombone. */
export function playFailure() {
  if (!soundEnabled()) return;
  const ctx = audio();
  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  brassNotes(ctx, master, [[233.08, 0, 0.35], [220, 0.38, 0.35], [207.65, 0.76, 0.35], [196, 1.14, 1.1]], true);
}
