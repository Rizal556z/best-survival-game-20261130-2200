// Tiny synthesised sounds, no audio files: a WebAudio oscillator blip per event, created
// only after the player's first gesture (browsers refuse sound before one). Silent when the
// context cannot start; the game never depends on it.

export function createSound() {
  let context = null;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function blip(frequency, duration, type, gain) {
    const ctx = ensure();
    if (ctx === null || ctx.state === 'suspended') return;
    try {
      const oscillator = ctx.createOscillator();
      const amp = ctx.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      amp.gain.setValueAtTime(gain, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      oscillator.connect(amp);
      amp.connect(ctx.destination);
      oscillator.start();
      oscillator.stop(ctx.currentTime + duration);
    } catch {
      // Sound is garnish: a failure here never stops the game.
    }
  }

  return {
    unlock() {
      ensure();
    },
    gather() {
      blip(520, 0.09, 'triangle', 0.12);
    },
    craft() {
      blip(330, 0.14, 'sine', 0.14);
      setTimeout(() => blip(495, 0.16, 'sine', 0.12), 90);
    },
    eat() {
      blip(280, 0.12, 'sine', 0.12);
    },
    hit() {
      blip(140, 0.18, 'sawtooth', 0.16);
    },
    wolfDown() {
      blip(220, 0.2, 'square', 0.1);
      setTimeout(() => blip(160, 0.25, 'square', 0.1), 120);
    },
    dawn() {
      blip(392, 0.3, 'sine', 0.1);
      setTimeout(() => blip(523, 0.35, 'sine', 0.1), 160);
    },
    night() {
      blip(196, 0.4, 'sine', 0.1);
    },
    win() {
      [523, 659, 784].forEach((note, index) => {
        setTimeout(() => blip(note, 0.35, 'triangle', 0.12), index * 150);
      });
    },
  };
}
