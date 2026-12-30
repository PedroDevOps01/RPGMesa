// Trilha e efeitos sintetizados em tempo real (WebAudio), sem arquivos.
(function () {
  'use strict';
  let ac, master, music, timer, theme = 'tavern', step = 0;
  let muted = false;
  try { muted = localStorage.getItem('cc-mute') === '1'; } catch (e) { /* sem armazenamento */ }

  const SONGS = {
    tavern: { bpm: 108, root: 220, mel: [0, 4, 7, 9, 7, 4, 2, 4, 0, 4, 7, 12, 9, 7, 4, 2], bass: [0, 0, 5, 7], wave: 'triangle' },
    forest: { bpm: 72, root: 196, mel: [0, -1, 7, -1, 3, -1, 10, 7, 5, -1, 3, -1, 2, -1, -1, -1], bass: [0, -4, 3, -2], wave: 'sine' },
    crypt: { bpm: 56, root: 146.8, mel: [0, -1, -1, 1, -1, -1, 6, -1, 3, -1, -1, -1, 1, -1, -1, -1], bass: [0, 1, 0, -5], wave: 'sine' },
    battle: { bpm: 140, root: 164.8, mel: [0, 0, 7, 0, 8, 7, 3, 5, 0, 0, 7, 0, 10, 8, 7, 3], bass: [0, 0, -4, -2], wave: 'sawtooth' },
    victory: { bpm: 100, root: 261.6, mel: [0, 4, 7, 12, -1, 7, 12, 16, 14, 12, 9, 12, 7, -1, -1, -1], bass: [0, 5, 7, 0], wave: 'triangle' },
    town: { bpm: 96, root: 246.9, mel: [0, 4, 7, 4, 9, 7, 4, -1, 5, 9, 12, 9, 7, 4, 2, -1], bass: [0, 5, -3, 7], wave: 'triangle' },
    swamp: { bpm: 64, root: 138.6, mel: [0, -1, 3, -1, 6, -1, 5, 3, -1, -1, 1, -1, 0, -1, -1, -1], bass: [0, -2, 1, -4], wave: 'sine' },
    snow: { bpm: 68, root: 293.7, mel: [7, -1, 12, -1, 11, -1, 7, -1, 4, -1, 5, -1, 2, -1, -1, -1], bass: [0, -5, -3, -7], wave: 'sine' },
    battle2: { bpm: 152, root: 174.6, mel: [0, 3, 0, 5, 0, 6, 5, 3, 0, 3, 0, 8, 7, 5, 3, 2], bass: [0, -2, -4, -5], wave: 'sawtooth' },
    battle3: { bpm: 132, root: 146.8, mel: [0, 12, 0, 10, 0, 8, 7, 8, 0, 12, 0, 15, 14, 10, 8, 7], bass: [0, 3, -2, -5], wave: 'square' },
    boss: { bpm: 168, root: 130.8, mel: [0, 0, 1, 0, 6, 0, 1, 0, 0, 0, 8, 7, 6, 3, 1, -1], bass: [0, 1, 0, 6], wave: 'sawtooth' },
  };
  const alias = { camp: 'forest', mountain: 'crypt', lair: 'crypt' };

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    ac = new C();
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.6; master.connect(ac.destination);
    music = ac.createGain(); music.gain.value = 0.22; music.connect(master);
    play();
  }

  function tone(freq, dur, type, vol, out, when = 0, slide) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + when;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, freq, when = 0) {
    const n = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(master); s.start(ac.currentTime + when);
  }

  function play() {
    clearInterval(timer);
    const s = SONGS[theme], beat = 60 / s.bpm / 2;
    const hz = n => s.root * Math.pow(2, n / 12);
    timer = setInterval(() => {
      if (muted || ac.state !== 'running') return;
      const note = s.mel[step % s.mel.length];
      if (note !== -1) tone(hz(note), beat * 1.8, s.wave, s.wave === 'sawtooth' ? 0.12 : 0.35, music);
      if (step % 8 === 0) { const b = s.bass[Math.floor(step / 8) % s.bass.length]; tone(hz(b) / 2, beat * 7.5, 'triangle', 0.5, music); tone(hz(b + 7) / 2, beat * 7.5, 'sine', 0.2, music); }
      if (theme.startsWith('battle') || theme === 'boss') { if (step % 4 === 0) tone(110, 0.18, 'sine', 0.9, music, 0, 40); if (step % 4 === 2) noise(0.08, 0.08, 4000); }
      step++;
    }, beat * 1000);
  }

  const SFX = {
    pickup: () => [784, 1175, 1568].forEach((f, i) => tone(f, 0.18, 'square', 0.1, master, i * 0.05)),
    revive: () => [262, 392, 523, 784].forEach((f, i) => tone(f, 0.6, 'sine', 0.2, master, i * 0.1)),
    click: () => tone(520, 0.07, 'triangle', 0.2, master),
    dice: () => { for (let i = 0; i < 9; i++) noise(0.04, 0.35, 2500 + Math.random() * 2000, i * 0.07 + i * i * 0.004); },
    slash: () => { noise(0.2, 0.5, 5000); tone(900, 0.15, 'sawtooth', 0.1, master, 0, 200); },
    arrow: () => { noise(0.25, 0.25, 7000); noise(0.1, 0.5, 900, 0.25); },
    fire: () => { noise(0.7, 0.6, 900); tone(160, 0.5, 'sawtooth', 0.15, master, 0, 60); },
    meteor: () => { tone(600, 0.45, 'sawtooth', 0.15, master, 0, 80); noise(1.2, 1, 500, 0.4); },
    ice: () => [1400, 1900, 2500].forEach((f, i) => tone(f, 0.4, 'sine', 0.15, master, i * 0.07)),
    arcane: () => [500, 750, 1000].forEach((f, i) => tone(f, 0.35, 'square', 0.07, master, i * 0.09, f * 2)),
    holy: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.8, 'sine', 0.18, master, i * 0.06)),
    heal: () => [392, 523, 659, 880].forEach((f, i) => tone(f, 0.45, 'triangle', 0.2, master, i * 0.09)),
    shadow: () => tone(300, 0.6, 'sawtooth', 0.15, master, 0, 50),
    poison: () => { for (let i = 0; i < 5; i++) tone(200 + Math.random() * 300, 0.12, 'sine', 0.2, master, i * 0.06, 600); },
    whirl: () => { for (let i = 0; i < 3; i++) noise(0.18, 0.45, 4000, i * 0.11); },
    volley: () => { for (let i = 0; i < 8; i++) noise(0.1, 0.35, 6000, i * 0.06); },
    buff: () => tone(300, 0.5, 'triangle', 0.3, master, 0, 900),
    hit: () => { noise(0.15, 0.7, 700); tone(130, 0.2, 'square', 0.15, master, 0, 50); },
    crit: () => { noise(0.4, 1, 1500); tone(880, 0.5, 'square', 0.2, master, 0, 220); },
    miss: () => noise(0.18, 0.15, 3000),
    warn: () => { tone(740, 0.09, 'square', 0.16, master); tone(988, 0.12, 'square', 0.16, master, 0.09); },
    parry: () => { tone(1760, 0.35, 'triangle', 0.3, master); tone(2637, 0.45, 'sine', 0.2, master, 0.02); noise(0.12, 0.6, 6000); },
    die: () => tone(220, 0.7, 'sawtooth', 0.2, master, 0, 40),
    level: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.5, 'square', 0.12, master, i * 0.11)),
    coin: () => { tone(988, 0.1, 'square', 0.12, master); tone(1318, 0.3, 'square', 0.12, master, 0.08); },
    win: () => [523, 523, 523, 698, 880].forEach((f, i) => tone(f, i > 2 ? 0.6 : 0.15, 'triangle', 0.3, master, i * 0.15)),
    defeat: () => [330, 294, 262, 196].forEach((f, i) => tone(f, 0.7, 'sawtooth', 0.14, master, i * 0.35)),
    turn: () => { tone(660, 0.12, 'sine', 0.2, master); tone(990, 0.18, 'sine', 0.2, master, 0.1); },
  };

  window.Sound = {
    init,
    sfx(n) { if (ac && !muted && SFX[n]) SFX[n](); },
    music(n) { n = alias[n] || n; if (n === theme || !SONGS[n]) return; theme = n; step = 0; if (ac) play(); },
    toggle() { muted = !muted; try { localStorage.setItem('cc-mute', muted ? '1' : '0'); } catch (e) { /* ignore */ } if (master) master.gain.value = muted ? 0 : 0.6; return muted; },
    get muted() { return muted; },
  };
})();
