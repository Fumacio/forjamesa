// Efectos de sonido sintetizados con Web Audio (sin archivos).

let ctx: AudioContext | null = null;
function audio() {
  if (!ctx) {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctx();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// Volumen propio de los efectos (dados, golpes, conjuros), aparte del de la música
const KEY = 'forjamesa.efectos';
let level = (() => {
  try {
    const n = Number(localStorage.getItem(KEY) ?? 0.8);
    return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.8;
  } catch {
    return 0.8;
  }
})();
export const sfxVolume = () => level;
export function setSfxVolume(v: number) {
  level = v;
  if (bus) bus.gain.value = v;
  try {
    localStorage.setItem(KEY, String(v));
  } catch {
    /* sin almacenamiento */
  }
}
let bus: GainNode | null = null;
/** Salida común, con un freno para que varios efectos juntos no saturen. */
function output(ac: AudioContext) {
  if (!bus) {
    bus = ac.createGain();
    bus.gain.value = level;
    bus.connect(ac.createDynamicsCompressor()).connect(ac.destination);
  }
  return bus;
}

let noise: AudioBuffer | null = null;
function noiseBuffer(ac: AudioContext) {
  if (!noise) {
    noise = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noise;
}

/** Golpe seco de un dado contra la mesa. */
function clack(ac: AudioContext, at: number, strength: number) {
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac);
  const band = ac.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1800 + Math.random() * 2600;
  band.Q.value = 6 + Math.random() * 6;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.5 * strength, at + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.05 + Math.random() * 0.04);
  src.connect(band).connect(gain).connect(output(ac));
  src.start(at, Math.random() * 0.15, 0.12);
  // Cuerpo grave del golpe (madera)
  const osc = ac.createOscillator();
  const og = ac.createGain();
  osc.type = 'triangle';
  osc.frequency.value = 180 + Math.random() * 120;
  og.gain.setValueAtTime(0.0001, at);
  og.gain.exponentialRampToValueAtTime(0.18 * strength, at + 0.004);
  og.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
  osc.connect(og).connect(output(ac));
  osc.start(at);
  osc.stop(at + 0.08);
}

/** Ruido de dados rodando sobre la mesa (más dados, más traqueteo). */
export function playDice(count = 1) {
  try {
    const ac = audio();
    const n = Math.min(4, Math.max(1, count));
    let t = ac.currentTime + 0.02;
    for (let d = 0; d < n; d++) {
      let at = t + d * 0.04;
      let gap = 0.05;
      let strength = 1;
      for (let i = 0; i < 9; i++) {
        clack(ac, at, strength);
        at += gap + Math.random() * 0.03;
        gap *= 1.28; // los rebotes se espacian
        strength *= 0.78;
      }
    }
  } catch {
    /* audio no disponible */
  }
}

export type Sfx =
  | 'tajo' | 'espada' | 'golpe' | 'flecha' | 'critico' | 'falla' | 'cura' | 'abrir' | 'cerrar' | 'trampa'
  | 'fuego' | 'hielo' | 'rayo' | 'trueno' | 'acido' | 'sombra' | 'luz' | 'arcano' | 'invocar';

/** Reproduce un efecto. `delay` en segundos, para que el impacto llegue después del vuelo. */
export function playSfx(kind: Sfx, delay = 0) {
  if (!level || document.hidden) return;
  try {
    const ac = audio();
    const t0 = ac.currentTime + 0.02 + delay;
    const env = (at: number, vol: number, attack: number, dur: number) => {
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(vol, at + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      g.connect(output(ac));
      return g;
    };
    /** Ruido filtrado que barre de una frecuencia a otra: aire, fuego, metal que roza. */
    const air = (type: BiquadFilterType, from: number, to: number, dur: number, vol: number, q = 1, at = 0, attack = 0.01) => {
      const src = ac.createBufferSource();
      src.buffer = noiseBuffer(ac);
      src.loop = true;
      const f = ac.createBiquadFilter();
      f.type = type;
      f.Q.value = q;
      f.frequency.setValueAtTime(from, t0 + at);
      f.frequency.exponentialRampToValueAtTime(to, t0 + at + dur);
      src.connect(f).connect(env(t0 + at, vol, attack, dur));
      src.start(t0 + at, Math.random());
      src.stop(t0 + at + dur + 0.05);
    };
    const tone = (wave: OscillatorType, from: number, to: number, dur: number, vol: number, at = 0, attack = 0.005) => {
      const o = ac.createOscillator();
      o.type = wave;
      o.frequency.setValueAtTime(from, t0 + at);
      o.frequency.exponentialRampToValueAtTime(to, t0 + at + dur);
      o.connect(env(t0 + at, vol, attack, dur));
      o.start(t0 + at);
      o.stop(t0 + at + dur + 0.05);
    };
    const thud = (vol: number, at = 0) => {
      tone('sine', 150, 48, 0.2, vol, at);
      air('lowpass', 1100, 220, 0.12, vol * 0.7, 0.7, at);
    };
    const ring = (base: number, vol: number, dur: number, at = 0) => [1, 2.76, 5.4].forEach((k, i) => tone('triangle', base * k, base * k * 0.995, dur / (i + 1), vol / (i + 1.5), at));
    switch (kind) {
      case 'tajo':
        return air('bandpass', 700, 3400, 0.2, 1.1, 1.6, 0, 0.06);
      case 'flecha':
        tone('triangle', 190, 90, 0.12, 0.35);
        return air('bandpass', 3800, 1300, 0.28, 0.8, 3, 0.03);
      case 'espada':
        thud(0.45);
        return ring(1150, 0.14, 0.35);
      case 'golpe':
        return thud(0.75);
      case 'critico':
        thud(1);
        ring(880, 0.22, 0.8, 0.02);
        return tone('sine', 70, 34, 0.6, 0.7, 0.03);
      case 'falla':
        return air('bandpass', 1500, 500, 0.22, 0.7, 1.2, 0, 0.07);
      case 'cura':
        return [523, 659, 784, 1047].forEach((f, i) => tone('sine', f, f, 0.55, 0.16, i * 0.08, 0.03));
      case 'luz':
        [784, 1175, 1568].forEach((f, i) => tone('sine', f, f * 1.01, 0.8, 0.12, i * 0.05, 0.05));
        return air('highpass', 5000, 8000, 0.6, 0.05, 0.7, 0, 0.2);
      case 'fuego':
        air('lowpass', 500, 2600, 0.35, 0.7, 0.8, 0, 0.12);
        air('lowpass', 1800, 200, 0.8, 0.8, 0.7, 0.28);
        return tone('sine', 110, 38, 0.6, 0.6, 0.28);
      case 'hielo':
        [2100, 2900, 3700, 4600].forEach((f) => tone('triangle', f, f * 0.98, 0.35, 0.08, Math.random() * 0.18));
        return air('highpass', 3000, 7000, 0.4, 0.22);
      case 'rayo':
        for (let i = 0; i < 6; i++) air('bandpass', 1200 + Math.random() * 4500, 700, 0.06, 0.7, 2, i * 0.045 + Math.random() * 0.02, 0.003);
        return tone('sawtooth', 130, 60, 0.35, 0.14);
      case 'trueno':
        air('lowpass', 900, 70, 1.2, 1, 0.7);
        return tone('sine', 80, 28, 1, 0.8);
      case 'acido':
        air('bandpass', 2600, 1500, 0.7, 0.28, 1.4, 0, 0.05);
        for (let i = 0; i < 6; i++) tone('sine', 240 + Math.random() * 300, 620 + Math.random() * 400, 0.07, 0.14, 0.08 + i * 0.08);
        return;
      case 'sombra':
        tone('sawtooth', 96, 55, 0.9, 0.12, 0, 0.2);
        tone('sine', 101, 57, 0.9, 0.35, 0, 0.2);
        return air('bandpass', 350, 900, 0.8, 0.22, 4, 0, 0.3);
      case 'arcano':
        tone('triangle', 420, 1250, 0.3, 0.22, 0, 0.04);
        tone('sine', 640, 1880, 0.35, 0.14, 0.05, 0.04);
        return tone('sine', 1500, 520, 0.4, 0.14, 0.28);
      case 'invocar':
        [196, 247, 294, 392].forEach((f, i) => tone('triangle', f, f * 1.5, 0.7, 0.12, i * 0.09, 0.12));
        return air('bandpass', 500, 2500, 0.9, 0.18, 2, 0, 0.4);
      case 'abrir':
        for (let i = 0; i < 5; i++) tone('sawtooth', 150 + Math.random() * 60, 210 + Math.random() * 70, 0.12, 0.05, i * 0.09, 0.03);
        return thud(0.25, 0.5);
      case 'cerrar':
        thud(0.7);
        return tone('square', 900, 500, 0.04, 0.08, 0.09);
      case 'trampa':
        tone('square', 1500, 700, 0.05, 0.14);
        ring(700, 0.16, 0.3, 0.05);
        return thud(0.7, 0.12);
    }
  } catch {
    /* audio no disponible */
  }
}
