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

let noise: AudioBuffer | null = null;
function noiseBuffer(ac: AudioContext) {
  if (!noise) {
    noise = ac.createBuffer(1, ac.sampleRate * 0.25, ac.sampleRate);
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
  src.connect(band).connect(gain).connect(ac.destination);
  src.start(at, Math.random() * 0.15, 0.12);
  // Cuerpo grave del golpe (madera)
  const osc = ac.createOscillator();
  const og = ac.createGain();
  osc.type = 'triangle';
  osc.frequency.value = 180 + Math.random() * 120;
  og.gain.setValueAtTime(0.0001, at);
  og.gain.exponentialRampToValueAtTime(0.18 * strength, at + 0.004);
  og.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
  osc.connect(og).connect(ac.destination);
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
