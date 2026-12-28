// Ambientes de sonido hechos con WebAudio (sin archivos) y música que sube el DM.
// Todos oyen lo mismo porque lo que suena vive en el estado de la campaña; el volumen general es de cada uno.
import type { SoundFile } from '../../shared/types.ts';

export const PRESETS: { id: string; name: string; icon: string }[] = [
  { id: 'lluvia', name: 'Lluvia', icon: '🌧' },
  { id: 'tormenta', name: 'Tormenta', icon: '⛈' },
  { id: 'viento', name: 'Viento', icon: '🌬' },
  { id: 'bosque', name: 'Bosque', icon: '🌲' },
  { id: 'hoguera', name: 'Hoguera', icon: '🔥' },
  { id: 'mar', name: 'Mar', icon: '🌊' },
  { id: 'mazmorra', name: 'Mazmorra', icon: '🕯' },
  { id: 'taberna', name: 'Taberna', icon: '🍺' },
  { id: 'combate', name: 'Tambores', icon: '🥁' },
  { id: 'musica-calma', name: 'Viaje tranquilo', icon: '🎵' },
  { id: 'musica-misterio', name: 'Misterio', icon: '🎵' },
  { id: 'musica-epica', name: 'Batalla épica', icon: '🎵' },
  { id: 'musica-triste', name: 'Lamento', icon: '🎵' },
];

const PREFS = 'forjamesa.ambiente';
export function readPrefs(): { volume: number; muted: boolean } {
  try {
    return { volume: 0.7, muted: false, ...JSON.parse(localStorage.getItem(PREFS) ?? '{}') };
  } catch {
    return { volume: 0.7, muted: false };
  }
}
export function savePrefs(p: { volume: number; muted: boolean }) {
  try {
    localStorage.setItem(PREFS, JSON.stringify(p));
  } catch {
    /* sin almacenamiento */
  }
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const audioCtx = () => {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
    // Los navegadores no dejan sonar nada hasta que la persona toca la página
    const wake = () => ctx?.state === 'suspended' && ctx.resume();
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
  }
  return ctx;
};

function noiseBuffer(c: AudioContext, kind: 'white' | 'brown' | 'pink') {
  const len = c.sampleRate * 4;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'white') d[i] = w * 0.5;
    else if (kind === 'brown') {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    } else {
      b0 = 0.99765 * b0 + w * 0.099;
      b1 = 0.963 * b1 + w * 0.2965;
      b2 = 0.57 * b2 + w * 1.0527;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12;
    }
  }
  return buf;
}

interface Voice {
  gain: GainNode;
  stop: () => void;
}

/** Arma un ambiente: devuelve su salida y cómo pararlo. */
function build(c: AudioContext, id: string, out: GainNode): () => void {
  const nodes: AudioScheduledSourceNode[] = [];
  const timers: number[] = [];
  const loop = (kind: 'white' | 'brown' | 'pink') => {
    const s = c.createBufferSource();
    s.buffer = noiseBuffer(c, kind);
    s.loop = true;
    s.start();
    nodes.push(s);
    return s;
  };
  const filter = (type: BiquadFilterType, freq: number, q = 0.7) => {
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  };
  const gain = (v: number) => {
    const g = c.createGain();
    g.gain.value = v;
    return g;
  };
  const lfo = (rate: number, depth: number, target: AudioParam) => {
    const o = c.createOscillator();
    o.frequency.value = rate;
    const g = gain(depth);
    o.connect(g).connect(target);
    o.start();
    nodes.push(o);
  };
  /** Repite un sonido corto a intervalos al azar. */
  const every = (min: number, max: number, fn: (t: number) => void) => {
    const tick = () => {
      fn(c.currentTime + 0.05);
      timers.push(window.setTimeout(tick, min + Math.random() * (max - min)));
    };
    timers.push(window.setTimeout(tick, Math.random() * max));
  };
  const blip = (t: number, f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine') => {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = gain(0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  };
  const burst = (t: number, dur: number, vol: number, f: BiquadFilterNode) => {
    const s = c.createBufferSource();
    s.buffer = noiseBuffer(c, 'white');
    const g = gain(0);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 3, dur + 0.1);
  };
  const rain = (vol: number) => {
    loop('pink').connect(filter('highpass', 600)).connect(filter('lowpass', 7000)).connect(gain(vol)).connect(out);
    every(40, 160, (t) => blip(t, 2500 + Math.random() * 2500, 900, 0.03, 0.05 * vol));
  };
  const wind = (vol: number) => {
    const bp = filter('bandpass', 500, 1.2);
    const g = gain(vol);
    loop('brown').connect(bp).connect(g).connect(out);
    lfo(0.07, 280, bp.frequency);
    lfo(0.11, vol * 0.5, g.gain);
  };
  /** Música que se compone sola: acordes largos y notas sueltas de la misma escala. */
  const music = (o: { bar: number; chords: number[][]; notes: number; wave: OscillatorType; bright: number; drums?: boolean }) => {
    const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
    const soft = filter('lowpass', o.bright);
    soft.connect(out);
    const voice = (t: number, n: number, dur: number, vol: number, attack: number, wave: OscillatorType) => {
      const osc = c.createOscillator();
      osc.type = wave;
      osc.frequency.value = hz(n);
      osc.detune.value = Math.random() * 10 - 5;
      const g = gain(0);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + attack);
      g.gain.setValueAtTime(vol, t + Math.max(attack, dur * 0.6));
      g.gain.linearRampToValueAtTime(0, t + dur);
      osc.connect(g).connect(soft);
      osc.start(t);
      osc.stop(t + dur + 0.1);
    };
    let n = 0;
    let at = c.currentTime + 0.1;
    const tick = () => {
      // Con la pestaña de fondo el reloj se atrasa: se retoma sin amontonar compases
      if (at < c.currentTime) at = c.currentTime + 0.1;
      const chord = o.chords[n++ % o.chords.length];
      chord.forEach((k) => voice(at, k, o.bar * 1.15, 0.09, o.bar * 0.25, o.wave));
      voice(at, chord[0] - 12, o.bar * 1.1, 0.16, 0.2, 'sine');
      for (let i = 0; i < o.notes; i++)
        if (Math.random() < 0.7) voice(at + (o.bar / o.notes) * i, chord[Math.floor(Math.random() * chord.length)] + (Math.random() < 0.4 ? 24 : 12), o.bar / 3, 0.09, 0.02, 'triangle');
      if (o.drums)
        for (let i = 0; i < 8; i++) {
          if (i % 4 === 0 || i === 3) blip(at + (o.bar / 8) * i, 115, 42, 0.4, 0.55);
          if (i === 2 || i === 6) burst(at + (o.bar / 8) * i, 0.12, 0.16, filter('highpass', 2200));
        }
      at += o.bar;
      timers.push(window.setTimeout(tick, Math.max(50, (at - c.currentTime - 0.3) * 1000)));
    };
    tick();
  };
  switch (id) {
    case 'musica-calma':
      music({ bar: 4.8, chords: [[48, 55, 60, 64], [45, 52, 57, 60], [41, 53, 57, 60], [43, 50, 55, 59]], notes: 6, wave: 'triangle', bright: 1600 });
      break;
    case 'musica-misterio':
      music({ bar: 7, chords: [[45, 52, 56, 60], [44, 51, 56, 59], [45, 51, 57, 60], [41, 48, 56, 59]], notes: 3, wave: 'sine', bright: 900 });
      break;
    case 'musica-epica':
      music({ bar: 2.4, chords: [[45, 52, 57, 60], [41, 48, 53, 57], [48, 55, 60, 64], [43, 50, 55, 59]], notes: 8, wave: 'sawtooth', bright: 1300, drums: true });
      break;
    case 'musica-triste':
      music({ bar: 5.6, chords: [[45, 52, 57, 60], [50, 53, 57, 62], [40, 52, 55, 59], [45, 52, 57, 64]], notes: 4, wave: 'triangle', bright: 1200 });
      break;
    case 'lluvia':
      rain(0.6);
      break;
    case 'tormenta':
      rain(0.75);
      wind(0.5);
      every(9000, 22000, (t) => {
        const s = c.createBufferSource();
        s.buffer = noiseBuffer(c, 'brown');
        const g = gain(0);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(1.6, t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, t + 4.5);
        s.connect(filter('lowpass', 260)).connect(g).connect(out);
        s.start(t, 0, 5);
      });
      break;
    case 'viento':
      wind(0.9);
      break;
    case 'bosque':
      wind(0.25);
      every(1500, 6000, (t) => {
        const f = 2200 + Math.random() * 1800;
        const n = 1 + Math.floor(Math.random() * 4);
        for (let i = 0; i < n; i++) blip(t + i * 0.13, f, f * (1.2 + Math.random() * 0.4), 0.09, 0.06);
      });
      break;
    case 'hoguera':
      loop('brown').connect(filter('lowpass', 420)).connect(gain(0.55)).connect(out);
      every(60, 420, (t) => burst(t, 0.02 + Math.random() * 0.05, 0.25 + Math.random() * 0.4, filter('highpass', 1800)));
      break;
    case 'mar': {
      const g = gain(0.5);
      loop('brown').connect(filter('lowpass', 900)).connect(g).connect(out);
      lfo(0.09, 0.45, g.gain);
      break;
    }
    case 'mazmorra': {
      for (const f of [55, 82.5, 110.6]) {
        const o = c.createOscillator();
        o.frequency.value = f;
        o.connect(gain(0.05)).connect(out);
        o.start();
        nodes.push(o);
      }
      loop('brown').connect(filter('lowpass', 200)).connect(gain(0.25)).connect(out);
      every(2500, 7000, (t) => {
        blip(t, 1400, 450, 0.12, 0.12);
        blip(t + 0.35, 1100, 380, 0.1, 0.04);
      });
      break;
    }
    case 'taberna': {
      const bp = filter('bandpass', 550, 0.8);
      const g = gain(0.45);
      loop('pink').connect(bp).connect(g).connect(out);
      lfo(3.1, 0.12, g.gain);
      lfo(0.5, 180, bp.frequency);
      every(1800, 5500, (t) => blip(t, 3200 + Math.random() * 1500, 3000, 0.25, 0.05, 'triangle'));
      break;
    }
    case 'combate': {
      const beat = 60 / 104;
      let n = 0;
      const tick = () => {
        const t = c.currentTime + 0.05;
        const step = n++ % 8;
        if (step === 0 || step === 3 || step === 4) blip(t, 120, 45, 0.45, 0.7);
        if (step === 2 || step === 6) blip(t, 220, 90, 0.25, 0.35, 'triangle');
        if (step === 7) burst(t, 0.15, 0.25, filter('highpass', 3000));
        timers.push(window.setTimeout(tick, (beat / 2) * 1000));
      };
      tick();
      break;
    }
  }
  return () => {
    timers.forEach((t) => window.clearTimeout(t));
    nodes.forEach((n) => {
      try {
        n.stop();
      } catch {
        /* ya parado */
      }
    });
  };
}

const voices = new Map<string, Voice>();
const files = new Map<string, HTMLAudioElement>();

/** Deja sonando exactamente lo que dice la campaña. */
export function syncAmbience(tracks: { id: string; volume: number }[], sounds: SoundFile[], prefs: { volume: number; muted: boolean }) {
  const want = new Map(tracks.map((t) => [t.id, t.volume]));
  const level = prefs.muted ? 0 : prefs.volume;
  for (const [id, v] of voices)
    if (!want.has(id)) {
      v.gain.gain.setTargetAtTime(0, ctx!.currentTime, 0.4);
      window.setTimeout(v.stop, 1500);
      voices.delete(id);
    }
  for (const [id, a] of files)
    if (!want.has(id)) {
      a.pause();
      files.delete(id);
    }
  for (const [id, vol] of want) {
    const file = sounds.find((s) => s.id === id);
    if (file) {
      let a = files.get(id);
      if (!a) {
        a = new Audio(file.url);
        a.loop = true;
        files.set(id, a);
        const el = a;
        const play = () => el.play().catch(() => window.addEventListener('pointerdown', () => files.get(id) === el && el.play().catch(() => {}), { once: true }));
        play();
      }
      a.volume = Math.max(0, Math.min(1, vol * level));
      continue;
    }
    if (!PRESETS.some((p) => p.id === id)) continue;
    const c = audioCtx();
    let v = voices.get(id);
    if (!v) {
      const g = c.createGain();
      g.gain.value = 0;
      g.connect(master!);
      v = { gain: g, stop: build(c, id, g) };
      voices.set(id, v);
    }
    v.gain.gain.setTargetAtTime(vol * level, c.currentTime, 0.4);
  }
}
