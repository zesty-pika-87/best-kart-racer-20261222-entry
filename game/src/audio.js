// Tiny WebAudio synth: engine hum, pickup chime, boost whoosh, spin wobble.
// Everything is generated in code, so the game ships no audio files.
export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engine = ctx.createOscillator();
      engine.type = "sawtooth";
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 640;
      engine.connect(filter).connect(engineGain).connect(ctx.destination);
      engine.start();
      return true;
    } catch {
      return false;
    }
  }

  function blip(freq, dur, type = "sine", vol = 0.16, slide = 0) {
    if (!ensure()) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  return {
    unlock() { if (ensure() && ctx.state === "suspended") ctx.resume(); },
    engine(speedRatio, boosting) {
      if (!ctx || !engine) return;
      engine.frequency.value = 58 + speedRatio * 150 + (boosting ? 42 : 0);
      engineGain.gain.value = 0.018 + speedRatio * 0.03;
    },
    pickup() { blip(880, 0.14, "sine", 0.18, 520); },
    boost() { blip(320, 0.42, "sawtooth", 0.12, 760); },
    spin() { blip(620, 0.55, "triangle", 0.2, -470); },
    count(final) { blip(final ? 1046 : 523, final ? 0.5 : 0.22, "square", 0.14); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.34, "triangle", 0.2), i * 130)); },
  };
}
