// Procedural sounds, synthesized with WebAudio: no audio files, no network.
// Every effect is a few oscillators or a burst of filtered noise, kept short.
export function createAudio() {
  let context = null;
  let muted = false;
  let crackleTimer = null;

  function ensure() {
    if (context === null) {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const audio = ensure();
    if (audio === null || muted) return;
    const osc = audio.createOscillator();
    const amp = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audio.currentTime);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), audio.currentTime + dur);
    amp.gain.setValueAtTime(gain, audio.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    osc.connect(amp).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + dur);
  }

  function noise(dur, gain, freq) {
    const audio = ensure();
    if (audio === null || muted) return;
    const len = Math.max(1, Math.floor(audio.sampleRate * dur));
    const buffer = audio.createBuffer(1, len, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const amp = audio.createGain();
    amp.gain.value = gain;
    source.connect(filter).connect(amp).connect(audio.destination);
    source.start();
  }

  return {
    /** Call once from a user gesture so the browser unlocks audio. */
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    chop() { noise(0.09, 0.25, 900); tone(140, 0.08, 'triangle', 0.2, 70); },
    pickup() { tone(660, 0.09, 'sine', 0.18, 990); },
    craft() { tone(523, 0.12, 'sine', 0.2); setTimeout(() => tone(784, 0.16, 'sine', 0.2), 90); },
    build() { noise(0.16, 0.2, 500); tone(220, 0.14, 'triangle', 0.18, 160); },
    swing() { noise(0.12, 0.16, 2400); },
    hit() { tone(180, 0.12, 'sawtooth', 0.22, 60); noise(0.1, 0.2, 700); },
    hurt() { tone(110, 0.25, 'sawtooth', 0.3, 55); },
    wolfDie() { tone(220, 0.4, 'sawtooth', 0.2, 50); },
    growl() { tone(70, 0.7, 'sawtooth', 0.16, 55); },
    eat() { tone(300, 0.08, 'sine', 0.2, 200); setTimeout(() => tone(280, 0.08, 'sine', 0.18, 180), 110); },
    heal() { tone(440, 0.2, 'sine', 0.18, 660); },
    night() { tone(196, 0.8, 'triangle', 0.16, 130); tone(147, 0.8, 'sine', 0.12, 98); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.22), i * 140)); },
    lose() { [330, 262, 196, 131].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.2), i * 180)); },
    startCrackle() {
      if (crackleTimer !== null) return;
      crackleTimer = setInterval(() => {
        if (!muted) noise(0.05, 0.05, 1800);
      }, 260);
    },
    stopCrackle() {
      if (crackleTimer !== null) {
        clearInterval(crackleTimer);
        crackleTimer = null;
      }
    },
  };
}
