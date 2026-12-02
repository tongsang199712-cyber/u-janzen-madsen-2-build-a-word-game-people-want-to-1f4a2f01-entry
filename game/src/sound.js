// Sound, synthesized live with WebAudio: no audio files, no network, nothing
// to load. A tiny blip for picking a tile, a little arpeggio for a word, a
// low buzz for a rejected word, and a fanfare for clearing a level.

export function createSound() {
  let context = null;
  let muted = false;

  function ensure() {
    if (!context) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = null;
      }
    }
    if (context && context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }

  /** One short tone: frequency in Hz, seconds long, 'sine'|'triangle'|'square'. */
  function tone(freq, seconds, type, gainValue, when = 0) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const start = ctx.currentTime + when;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainValue, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  return {
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    /** Unlock audio on the first user gesture (browsers require one). */
    unlock() {
      ensure();
    },
    pick(step) {
      tone(520 + step * 40, 0.07, 'sine', 0.12);
    },
    word(multiplier) {
      const notes = [523, 659, 784, 1047];
      const count = Math.min(2 + multiplier, notes.length);
      for (let i = 0; i < count; i += 1) tone(notes[i], 0.12, 'triangle', 0.14, i * 0.05);
    },
    bad() {
      tone(160, 0.18, 'square', 0.08);
      tone(120, 0.22, 'square', 0.08, 0.08);
    },
    level() {
      [523, 659, 784, 1047, 1319].forEach((freq, i) => tone(freq, 0.16, 'triangle', 0.14, i * 0.07));
    },
    over(won) {
      if (won) [523, 659, 784, 1047].forEach((freq, i) => tone(freq, 0.25, 'triangle', 0.14, i * 0.12));
      else [392, 330, 262].forEach((freq, i) => tone(freq, 0.25, 'triangle', 0.12, i * 0.12));
    },
  };
}
