// Arte vetorial original (heróis, monstros, cenários, partículas e dado 3D).
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const circ = (c, x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
  const oval = (c, x, y, rx, ry, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); };
  const poly = (c, pts, f) => { c.fillStyle = f; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill(); };
  const line = (c, pts, s, w) => { c.strokeStyle = s; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); };
  const eyes = (c, y, dx, col, r = 2.4) => { circ(c, -dx, y, r, col); circ(c, dx, y, r, col); };

  // Corpo humanoide genérico, centrado em (0,0), altura ~64px.
  function humanoid(c, body, skin, dark) {
    line(c, [[-8, 14], [-10, 28]], dark, 8); line(c, [[8, 14], [10, 28]], dark, 8);
    poly(c, [[-15, -8], [15, -8], [13, 18], [-13, 18]], body);
    line(c, [[-13, -4], [-21, 10]], body, 8); line(c, [[13, -4], [21, 10]], body, 8);
    circ(c, -21, 11, 4, skin); circ(c, 21, 11, 4, skin);
    line(c, [[-13, 8], [13, 8]], dark, 4);
    circ(c, 0, -18, 11, skin);
  }

  const DRAW = {
    guerreiro(c) {
      poly(c, [[-14, -8], [14, -8], [19, 24], [-19, 24]], '#7d1f1f');
      humanoid(c, '#8e99a8', '#e7b48c', '#3b414d');
      poly(c, [[-12, -20], [0, -33], [12, -20], [10, -17], [-10, -17]], '#b9c3d0');
      line(c, [[0, -33], [0, -40]], '#d9534f', 5);
      eyes(c, -16, 4, '#222');
      line(c, [[23, 12], [27, -26]], '#e8eef5', 5); line(c, [[18, 4], [30, 6]], '#caa64b', 4);
      poly(c, [[-32, -4], [-14, -4], [-16, 16], [-23, 22], [-30, 16]], '#a93232');
      circ(c, -23, 6, 4, '#e8c45a');
    },
    mago(c) {
      poly(c, [[-14, -8], [14, -8], [22, 28], [-22, 28]], '#2f3b9e');
      humanoid(c, '#3f4cc0', '#f0c6a0', '#1d2466');
      poly(c, [[-13, -12], [0, 14], [13, -12], [0, -8]], '#e9e9f2');
      poly(c, [[-19, -24], [19, -24], [6, -28], [10, -48], [-8, -28]], '#2f3b9e');
      line(c, [[-12, -26], [12, -26]], '#e8c45a', 3);
      eyes(c, -18, 4, '#222');
      line(c, [[23, 26], [23, -24]], '#8a5a33', 4);
      c.shadowColor = '#7fd4ff'; c.shadowBlur = 14; circ(c, 23, -28, 6, '#bdefff'); c.shadowBlur = 0;
    },
    ladino(c) {
      poly(c, [[-15, -10], [15, -10], [17, 22], [-17, 22]], '#2a2038');
      humanoid(c, '#4a3566', '#d9a47c', '#1c1628');
      poly(c, [[-15, -12], [-12, -30], [0, -35], [12, -30], [15, -12], [10, -22], [-10, -22]], '#33254a');
      poly(c, [[-10, -15], [10, -15], [6, -8], [-6, -8]], '#1c1628');
      eyes(c, -19, 4, '#c9ffdc', 2);
      line(c, [[21, 11], [33, -3]], '#dfe6ee', 3); line(c, [[-21, 11], [-33, -3]], '#dfe6ee', 3);
    },
    clerigo(c) {
      humanoid(c, '#e9e2cf', '#b9825c', '#8c7a4c');
      poly(c, [[-6, -8], [6, -8], [8, 24], [-8, 24]], '#d6a738');
      line(c, [[0, -4], [0, 12]], '#fff6d8', 3); line(c, [[-5, 2], [5, 2]], '#fff6d8', 3);
      c.strokeStyle = '#ffdf73'; c.lineWidth = 2.5; c.beginPath(); c.ellipse(0, -33, 11, 3.5, 0, 0, TAU); c.stroke();
      poly(c, [[-11, -20], [-9, -30], [9, -30], [11, -20], [0, -25]], '#5a3b20');
      eyes(c, -17, 4, '#222');
      line(c, [[22, 14], [26, -14]], '#8a5a33', 4); circ(c, 27, -18, 7, '#aab4c2');
    },
    patrulheiro(c) {
      poly(c, [[-15, -10], [15, -10], [20, 26], [-20, 26]], '#1f4a35');
      humanoid(c, '#3c7a55', '#c99169', '#4b3420');
      poly(c, [[-14, -14], [-9, -31], [4, -33], [14, -18], [0, -26]], '#2b5e41');
      eyes(c, -17, 4, '#222');
      c.strokeStyle = '#9a6a3a'; c.lineWidth = 4; c.beginPath(); c.arc(16, 2, 24, -1.15, 1.15); c.stroke();
      line(c, [[26, -20], [26, 24]], '#eee', 1);
      line(c, [[-12, -8], [-22, -30]], '#8a5a33', 5); line(c, [[-22, -30], [-25, -36]], '#d9534f', 3);
    },
    morcego(c) {
      for (const k of [-1, 1]) poly(c, [[0, -6], [34 * k, -24], [28 * k, 2], [16 * k, -4], [8 * k, 10]], '#5a3a6a');
      circ(c, 0, -4, 13, '#3a2448'); poly(c, [[-10, -12], [-8, -26], [-2, -15]], '#4a3058'); poly(c, [[10, -12], [8, -26], [2, -15]], '#4a3058'); eyes(c, -6, 4, '#ff3030');
    },
    harpia(c) {
      for (const k of [-1, 1]) poly(c, [[4 * k, -4], [34 * k, -22], [30 * k, 8], [14 * k, 6]], '#8a6a4a');
      humanoid(c, '#6a4a8a', '#d8a888', '#c8a040'); eyes(c, -17, 4, '#ffd23f');
    },
    gargula(c) {
      for (const k of [-1, 1]) poly(c, [[6 * k, -8], [36 * k, -30], [32 * k, 10], [16 * k, 4]], '#5a5f6c');
      humanoid(c, '#8a8f9c', '#8a8f9c', '#6a6f7c'); eyes(c, -17, 4, '#ffb030');
    },
    goblin(c) {
      c.scale(0.85, 0.85);
      humanoid(c, '#6b4a2b', '#7fb04a', '#3d2a18');
      poly(c, [[-10, -22], [-27, -28], [-10, -13]], '#7fb04a'); poly(c, [[10, -22], [27, -28], [10, -13]], '#7fb04a');
      eyes(c, -20, 4, '#ffdd33', 3); line(c, [[-5, -12], [5, -12]], '#2b1d10', 2);
      line(c, [[21, 11], [32, -8]], '#b9c0c8', 5);
    },
    arqueiro(c) {
      DRAW.goblin(c);
      c.strokeStyle = '#8a5a33'; c.lineWidth = 3; c.beginPath(); c.arc(-14, 4, 20, 2, 4.3); c.stroke();
      poly(c, [[-12, -24], [0, -34], [12, -24]], '#8a2f2f');
    },
    lobo(c) {
      line(c, [[18, 2], [32, -12]], '#55555f', 8);
      for (const x of [-14, -6, 8, 17]) line(c, [[x, 10], [x - 1, 27]], '#4a4a54', 6);
      oval(c, 3, 7, 22, 13, '#6c6c78');
      circ(c, -17, -5, 12, '#7b7b88');
      poly(c, [[-26, -12], [-24, -28], [-16, -15]], '#55555f'); poly(c, [[-14, -15], [-7, -27], [-7, -10]], '#55555f');
      poly(c, [[-26, -6], [-37, 2], [-22, 6]], '#8d8d9a');
      eyes(c, -8, 5, '#ff5a3c'); circ(c, -35, 1, 2.5, '#111');
    },
    aranha(c, t) {
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
        const w = Math.sin(t / 180 + i) * 2;
        line(c, [[s * 8, i * 5 - 4], [s * 25, i * 9 - 18 + w], [s * 31, i * 9 + 2 + w]], '#2b2233', 3.5);
      }
      oval(c, 0, 10, 16, 15, '#3b2d47'); poly(c, [[-6, 6], [6, 6], [-6, 18], [6, 18]], '#c23b3b');
      circ(c, 0, -8, 11, '#4a3a58');
      eyes(c, -10, 4, '#ff4040', 3); eyes(c, -15, 8, '#ff4040', 1.8);
      line(c, [[-4, 0], [-6, 7]], '#eee', 2); line(c, [[4, 0], [6, 7]], '#eee', 2);
    },
    esqueleto(c) {
      const b = '#e6e0c9';
      line(c, [[-6, 12], [-9, 28]], b, 4); line(c, [[6, 12], [9, 28]], b, 4);
      line(c, [[0, -8], [0, 12]], b, 4);
      for (const y of [-6, 0, 6]) line(c, [[-10, y], [10, y]], b, 3);
      line(c, [[-10, -6], [-20, 10]], b, 3.5); line(c, [[10, -6], [20, 10]], b, 3.5);
      circ(c, 0, -19, 12, b); poly(c, [[-6, -11], [6, -11], [4, -6], [-4, -6]], b);
      eyes(c, -20, 4.5, '#1a1420', 3.5); eyes(c, -20, 4.5, '#66e0ff', 1.3);
      line(c, [[21, 10], [29, -18]], '#9a7a5a', 4);
    },
    zumbi(c) {
      humanoid(c, '#5a6150', '#8fae8a', '#343a2e');
      line(c, [[13, -4], [31, -8]], '#8fae8a', 7); line(c, [[-13, -4], [-30, -10]], '#8fae8a', 7);
      circ(c, -4, -20, 3.4, '#fff3a0'); circ(c, 5, -18, 2, '#222');
      line(c, [[-5, -12], [6, -11]], '#3a2020', 2.5);
      line(c, [[-8, 2], [-2, 12]], '#7a2b2b', 3);
    },
    cultista(c) {
      poly(c, [[-14, -8], [14, -8], [22, 28], [-22, 28]], '#4a1220');
      humanoid(c, '#641a2b', '#caa08a', '#2a0a12');
      poly(c, [[-16, -10], [0, -36], [16, -10], [8, -24], [-8, -24]], '#641a2b');
      oval(c, 0, -17, 8, 9, '#140608'); eyes(c, -18, 3.5, '#ff7a2a', 2);
      c.shadowColor = '#c04bff'; c.shadowBlur = 14; circ(c, 24, 6, 5, '#e2b0ff'); c.shadowBlur = 0;
    },
    ogro(c) {
      humanoid(c, '#8a6a44', '#b59a6a', '#4a3622');
      oval(c, 0, 8, 19, 15, '#b59a6a'); line(c, [[-16, 16], [16, 16]], '#4a3622', 7);
      eyes(c, -20, 4, '#3a0d0d'); poly(c, [[-6, -12], [-3, -18], [-1, -12]], '#fff'); poly(c, [[2, -12], [4, -18], [6, -12]], '#fff');
      line(c, [[22, 14], [31, -20]], '#6d4526', 9); circ(c, 32, -23, 10, '#6d4526'); circ(c, 36, -27, 2.5, '#ccc');
    },
    necro(c, t) {
      poly(c, [[-15, -8], [15, -8], [26, 30], [-26, 30]], '#1d1030');
      humanoid(c, '#34195a', '#d8d0e8', '#160a28');
      poly(c, [[-13, -20], [-18, -40], [-7, -28], [0, -44], [7, -28], [18, -40], [13, -20]], '#8b5cf6');
      eyes(c, -18, 4, '#5dffb0', 2.6);
      line(c, [[24, 28], [24, -20]], '#6b6b6b', 4); circ(c, 24, -25, 7, '#e6e0c9'); eyes(c, -26, 0, '#000', 0);
      for (let i = 0; i < 3; i++) { const a = t / 500 + i * TAU / 3; c.shadowColor = '#5dffb0'; c.shadowBlur = 10; circ(c, Math.cos(a) * 30, -6 + Math.sin(a) * 12, 3, '#8dffcc'); c.shadowBlur = 0; }
    },
    dragao(c, t) {
      const f = Math.sin(t / 320) * 6;
      for (const s of [-1, 1]) {
        poly(c, [[s * 10, -6], [s * 44, -34 - f], [s * 40, -10 - f / 2], [s * 46, 4], [s * 30, 0], [s * 30, 16], [s * 14, 8]], '#7a1d14');
        line(c, [[s * 10, -6], [s * 44, -34 - f]], '#3f0d09', 3);
      }
      line(c, [[10, 20], [30, 28], [38, 16]], '#9c2b1c', 9);
      oval(c, 0, 12, 18, 18, '#b53a22'); oval(c, 0, 15, 10, 13, '#e8a14c');
      for (const x of [-13, 13]) line(c, [[x, 22], [x * 1.3, 31]], '#8c2818', 8);
      poly(c, [[-10, -2], [10, -2], [8, -18], [-8, -18]], '#b53a22');
      poly(c, [[-14, -26], [0, -34], [14, -26], [8, -10], [0, -6], [-8, -10]], '#c4442a');
      poly(c, [[-11, -28], [-22, -44], [-4, -32]], '#e8d8b0'); poly(c, [[11, -28], [22, -44], [4, -32]], '#e8d8b0');
      c.shadowColor = '#ffb020'; c.shadowBlur = 12; eyes(c, -24, 6, '#ffd54a', 3); c.shadowBlur = 0;
      eyes(c, -12, 3, '#3a0d06', 1.6);
    },
  };

  function sprite(c, kind, x, y, size, t, opts = {}) {
    c.save();
    c.translate(x, y);
    c.scale(size / 80, size / 80);
    oval(c, 0, 30, 24, 7, 'rgba(0,0,0,.45)');
    if (opts.down) { c.rotate(Math.PI / 2); c.globalAlpha = 0.5; }
    else c.translate(0, Math.sin(t / 420 + (opts.phase || 0)) * 2);
    if (opts.flip) c.scale(-1, 1);
    const m = window.DATA && window.DATA.MONSTERS[kind];
    const c2 = window.DATA && window.DATA.CLASSES[kind];
    (DRAW[(m && m.look) || (c2 && c2.kin) || kind] || DRAW.goblin)(c, t);
    c.restore();
  }

  // ---------- cenários ----------
  const SKY = { tavern: ['#2a1408', '#6b3a18'], forest: ['#0b2030', '#1f5040'], camp: ['#060a1e', '#2a2050'], crypt: ['#07070f', '#232337'], mountain: ['#140b1c', '#7a2f22'], lair: ['#120404', '#671a0a'], victory: ['#1b2a5e', '#e8a94a'] };
  const hash = i => { const v = Math.sin(i * 91.17) * 4375.85; return v - Math.floor(v); };

  function scene(c, theme, t, w, h) {
    const sky = SKY[theme] || SKY.forest, g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const flame = (x, y, s) => {
      const r = c.createRadialGradient(x, y, 0, x, y, s * 9);
      r.addColorStop(0, 'rgba(255,170,60,.45)'); r.addColorStop(1, 'rgba(255,120,20,0)');
      c.fillStyle = r; c.fillRect(x - s * 9, y - s * 9, s * 18, s * 18);
      for (let i = 0; i < 3; i++) { const k = Math.sin(t / 90 + i * 2 + x) * s * 0.3; poly(c, [[x - s + i * 3, y], [x + k, y - s * (3 - i * 0.6)], [x + s - i * 3, y]], ['#e2461f', '#ff9a2b', '#ffe27a'][i]); }
    };
    if (['camp', 'victory', 'forest', 'mountain'].includes(theme)) {
      for (let i = 0; i < 90; i++) circ(c, hash(i) * w, hash(i + 7) * h * 0.55, hash(i + 3) * 1.6, `rgba(255,255,255,${0.35 + 0.35 * Math.sin(t / 600 + i)})`);
      circ(c, w * 0.8, h * 0.18, 42, theme === 'mountain' ? '#ff9b6a' : '#f4f0d8');
    }
    if (theme === 'tavern') {
      for (let x = 0; x < w; x += 90) line(c, [[x, 0], [x, h]], 'rgba(0,0,0,.35)', 4);
      c.fillStyle = '#20100a'; c.fillRect(w * 0.36, h * 0.32, w * 0.28, h * 0.4); c.fillStyle = '#0d0604'; c.fillRect(w * 0.41, h * 0.45, w * 0.18, h * 0.27);
      flame(w * 0.5, h * 0.71, 22); flame(w * 0.12, h * 0.34, 8); flame(w * 0.88, h * 0.34, 8);
      c.fillStyle = '#3d2010'; c.fillRect(0, h * 0.74, w, h * 0.26);
      for (const x of [0.18, 0.72]) { c.fillStyle = '#5a3116'; c.fillRect(w * x, h * 0.72, 140, 18); c.fillRect(w * x + 20, h * 0.72, 14, 80); c.fillRect(w * x + 106, h * 0.72, 14, 80); }
    } else if (theme === 'forest' || theme === 'camp') {
      for (let l = 0; l < 3; l++) for (let i = 0; i < 14; i++) {
        const x = (hash(i + l * 30) * 1.2 - 0.1) * w, base = h * (0.66 + l * 0.12), s = 40 + l * 25 + hash(i) * 30;
        const sway = Math.sin(t / 900 + i) * 3;
        poly(c, [[x - s * 0.55, base], [x + sway, base - s * 2.4], [x + s * 0.55, base]], ['#123328', '#0c251d', '#071813'][l]);
      }
      c.fillStyle = '#06130e'; c.fillRect(0, h * 0.88, w, h * 0.12);
      if (theme === 'camp') { flame(w * 0.5, h * 0.86, 20); poly(c, [[w * 0.2, h * 0.9], [w * 0.29, h * 0.68], [w * 0.38, h * 0.9]], '#6b4a2b'); }
      else for (let i = 0; i < 25; i++) circ(c, hash(i + 50) * w + Math.sin(t / 700 + i) * 20, h * 0.5 + hash(i + 80) * h * 0.4 + Math.cos(t / 900 + i) * 14, 2, `rgba(210,255,130,${0.4 + 0.4 * Math.sin(t / 300 + i * 3)})`);
    } else if (theme === 'crypt') {
      for (let i = 0; i < 5; i++) { const x = w * (0.08 + i * 0.21); c.fillStyle = '#1b1b2b'; c.fillRect(x - 26, h * 0.18, 52, h * 0.62); c.fillStyle = '#2b2b42'; c.fillRect(x - 36, h * 0.16, 72, 22); c.fillRect(x - 36, h * 0.77, 72, 22); }
      for (const x of [0.185, 0.605, 0.815]) flame(w * x, h * 0.4, 9);
      c.fillStyle = '#10101a'; c.fillRect(0, h * 0.8, w, h * 0.2);
      for (let i = 0; i < 18; i++) oval(c, hash(i) * w, h * 0.86 + hash(i + 4) * h * 0.1, 9, 6, '#8d8874');
    } else {
      for (let l = 0; l < 2; l++) { const pts = [[0, h]]; for (let i = 0; i <= 8; i++) pts.push([i * w / 8, h * (0.45 + l * 0.2) + (hash(i + l * 9) - 0.5) * h * 0.4]); pts.push([w, h]); poly(c, pts, l ? '#120a10' : '#2d1620'); }
      if (theme === 'lair') { sprite(c, 'dragao', w * 0.5, h * 0.42, 260, t); for (let i = 0; i < 30; i++) circ(c, hash(i + 20) * w, h * 0.9 + hash(i) * 40, 5, '#d9a62e'); flame(w * 0.1, h * 0.85, 18); flame(w * 0.9, h * 0.85, 18); }
      if (theme === 'victory') { c.fillStyle = '#ffd54a'; poly(c, [[w / 2 - 80, h * 0.5], [w / 2 - 90, h * 0.3], [w / 2 - 40, h * 0.4], [w / 2, h * 0.25], [w / 2 + 40, h * 0.4], [w / 2 + 90, h * 0.3], [w / 2 + 80, h * 0.5]], '#ffd54a'); for (let i = 0; i < 80; i++) { c.fillStyle = `hsl(${i * 47},90%,65%)`; c.fillRect(hash(i) * w, (hash(i + 2) * h + t / (6 + i % 7)) % h, 6, 10); } }
    }
    const ash = theme === 'lair' || theme === 'mountain' || theme === 'crypt';
    for (let i = 0; i < 40; i++) {
      const y = h - ((hash(i + 11) * h + t * (0.01 + hash(i) * 0.02)) % h);
      circ(c, hash(i + 5) * w + Math.sin(t / 800 + i) * 12, ash ? y : h - y, ash ? 1.8 : 1, ash ? 'rgba(255,150,70,.6)' : 'rgba(255,255,255,.18)');
    }
  }

  const FLOOR = { forest: ['#2f4a2c', '#294226'], crypt: ['#34343f', '#2b2b35'], mountain: ['#4a3b38', '#41322f'], lair: ['#3f2420', '#361d1a'] };
  function board(c, combat, t, cell, W, H) {
    const f = FLOOR[combat.theme] || FLOOR.forest;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      c.fillStyle = f[(x + y) % 2]; c.fillRect(x * cell, y * cell, cell, cell);
      for (let i = 0; i < 4; i++) { const k = x * 13 + y * 57 + i; circ(c, x * cell + hash(k) * cell, y * cell + hash(k + 1) * cell, 1 + hash(k + 2) * 2.5, 'rgba(0,0,0,.18)'); }
      c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 1; c.strokeRect(x * cell + 0.5, y * cell + 0.5, cell, cell);
    }
    for (const [x, y] of combat.blocks) {
      const px = x * cell + cell / 2, py = y * cell + cell / 2;
      oval(c, px, py + 24, 30, 9, 'rgba(0,0,0,.4)');
      if (combat.theme === 'forest') { c.fillStyle = '#4a2e1a'; c.fillRect(px - 5, py + 4, 10, 22); circ(c, px, py - 6, 24, '#1d4a22'); circ(c, px - 12, py + 4, 16, '#245a2a'); circ(c, px + 13, py + 2, 17, '#2c6a31'); }
      else if (combat.theme === 'crypt') { c.fillStyle = '#6a6a7c'; c.fillRect(px - 15, py - 28, 30, 52); c.fillStyle = '#85859a'; c.fillRect(px - 21, py - 32, 42, 9); c.fillRect(px - 21, py + 18, 42, 9); }
      else { poly(c, [[px - 30, py + 24], [px - 18, py - 12], [px + 2, py - 24], [px + 24, py - 4], [px + 31, py + 24]], '#6b5650'); poly(c, [[px - 18, py - 12], [px + 2, py - 24], [px + 4, py + 6]], '#85706a'); if (combat.theme === 'lair') line(c, [[px - 14, py + 20], [px, py + 4], [px + 12, py + 16]], `rgba(255,120,30,${0.6 + 0.4 * Math.sin(t / 300 + x)})`, 3); }
    }
    const v = c.createRadialGradient(W * cell / 2, H * cell / 2, cell * 2, W * cell / 2, H * cell / 2, W * cell * 0.65);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)');
    c.fillStyle = v; c.fillRect(0, 0, W * cell, H * cell);
  }

  // ---------- partículas e efeitos ----------
  const FX = {
    list: [], texts: [], shake: 0, flash: null,
    add(p) { this.list.push(Object.assign({ vx: 0, vy: 0, g: 0, age: 0, life: 700, r: 4, color: '#fff', shape: 'dot' }, p)); },
    burst(x, y, colors, n = 30, speed = 4, extra = {}) {
      for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = Math.random() * speed; this.add(Object.assign({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: colors[i % colors.length], r: 2 + Math.random() * 4, life: 400 + Math.random() * 500 }, extra)); }
    },
    text(x, y, str, color, size = 26) { this.texts.push({ x, y, str, color, size, age: 0 }); },
    draw(c, dt) {
      const k = dt / 16.7;
      c.save();
      c.globalCompositeOperation = 'lighter';
      this.list = this.list.filter(p => (p.age += dt) < p.life);
      for (const p of this.list) {
        if (p.age < 0) continue;
        p.x += p.vx * k; p.y += p.vy * k; p.vy += p.g * k;
        const a = 1 - p.age / p.life;
        c.globalAlpha = a;
        if (p.shape === 'ring') { c.strokeStyle = p.color; c.lineWidth = 6 * a; c.beginPath(); c.arc(p.x, p.y, p.r + (1 - a) * p.grow, 0, TAU); c.stroke(); }
        else if (p.shape === 'slash') { c.strokeStyle = p.color; c.lineWidth = 7 * a; c.beginPath(); c.arc(p.x, p.y, 30, p.rot + (1 - a) * 3, p.rot + 1.8 + (1 - a) * 3); c.stroke(); }
        else if (p.shape === 'line') line(c, [[p.x, p.y], [p.x - p.vx * 4, p.y - p.vy * 4]], p.color, p.r);
        else circ(c, p.x, p.y, p.r * (0.4 + a * 0.6), p.color);
      }
      c.restore();
      this.texts = this.texts.filter(q => (q.age += dt) < 1200);
      for (const q of this.texts) {
        c.globalAlpha = Math.min(1, (1200 - q.age) / 400);
        c.font = `900 ${q.size * Math.min(1.35, 0.6 + q.age / 150)}px Georgia`; c.textAlign = 'center';
        c.lineWidth = 5; c.strokeStyle = '#000'; c.strokeText(q.str, q.x, q.y - q.age / 25);
        c.fillStyle = q.color; c.fillText(q.str, q.x, q.y - q.age / 25);
      }
      c.globalAlpha = 1;
    },
  };

  // ---------- d20 em 3D ----------
  const P = (1 + Math.sqrt(5)) / 2;
  const V = [[-1, P, 0], [1, P, 0], [-1, -P, 0], [1, -P, 0], [0, -1, P], [0, 1, P], [0, -1, -P], [0, 1, -P], [P, 0, -1], [P, 0, 1], [-P, 0, -1], [-P, 0, 1]];
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  // p: 0..1 (progresso da rolagem). O dado gira e para com a face `value` voltada para a câmera.
  const unit3 = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); };
  const rot = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), dp = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c); return [v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * dp, v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * dp, v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * dp]; };
  const centers = F.map(f => unit3([0, 1, 2].map(i => V[f[0]][i] + V[f[1]][i] + V[f[2]][i])));
  function d20(c, size, p, value, color) {
    c.clearRect(0, 0, size, size);
    const n = centers[value - 1], axis = unit3([n[1], -n[0], 0]), align = Math.acos(Math.max(-1, Math.min(1, n[2])));
    const k = Math.abs(n[2]) > 0.999 ? [1, 0, 0] : axis;
    const left = Math.pow(1 - Math.min(1, p / 0.8), 2) * 16, spin = unit3([0.7, 0.55, 0.45]);
    const turn = v => rot(rot(v, k, align), spin, left);
    const s = size * 0.24, mid = size / 2;
    const pts = V.map(v => { const q = turn(v), f = 1 + q[2] * 0.07; return [mid + q[0] * s * f, mid - q[1] * s * f]; });
    const light = unit3([-0.4, 0.7, 0.6]);
    F.map((f, i) => ({ f, i, n: turn(centers[i]) })).filter(q => q.n[2] > 0).sort((a, b) => a.n[2] - b.n[2]).forEach(q => {
      const l = Math.max(0, q.n[0] * light[0] + q.n[1] * light[1] + q.n[2] * light[2]);
      c.beginPath(); q.f.forEach((i, m) => (m ? c.lineTo(...pts[i]) : c.moveTo(...pts[i]))); c.closePath();
      c.fillStyle = `hsl(${color},72%,${18 + l * 45}%)`; c.fill();
      c.strokeStyle = '#ffe9a8'; c.lineWidth = size / 130; c.lineJoin = 'round'; c.stroke();
      const x = (pts[q.f[0]][0] + pts[q.f[1]][0] + pts[q.f[2]][0]) / 3, y = (pts[q.f[0]][1] + pts[q.f[1]][1] + pts[q.f[2]][1]) / 3;
      const top = pts[q.f[0]];
      c.save(); c.translate(x, y); c.rotate(Math.atan2(top[0] - x, -(top[1] - y)) * (q.i === value - 1 ? Math.max(0, 1 - p * 1.25) : 1)); c.scale(1, 0.5 + q.n[2] * 0.5);
      c.font = `900 ${size * (q.i === value - 1 ? 0.13 : 0.09)}px Georgia`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = q.i === value - 1 && p > 0.8 ? '#ffffff' : '#ffedb8'; c.shadowColor = '#000'; c.shadowBlur = 3; c.fillText(q.i + 1, 0, 0);
      c.restore();
    });
  }

  window.Art = { sprite, scene, board, FX, d20 };
})();

// ---------- ícones SVG: nenhum emoji chega à tela ----------
(function () {
  'use strict';
  // desenhos em viewBox 24x24
  const P = {
    sword: 'M20 3l1 1-10 11-2-2L19 3zM7 12l5 5M8 16l-4 4M3 19l2 2', greatsword: 'M18 2h4v4L11 17l-4-4zM6 11l7 7M8 16l-5 5',
    axe: 'M14 4c4-2 7 1 7 5-3 0-5 1-6 3l-4-4c2-1 3-2 3-4zM13 10L4 20', staff: 'M5 21L15 9M17 3a4 4 0 100 8 4 4 0 000-8z',
    dagger: 'M14 4h6v6l-8 6-4-4zM7 11l6 6M9 15l-5 5', mace: 'M15 3a6 6 0 100 12 6 6 0 000-12zM11 13l-7 8M15 1v3M21 9h2M19 5l2-2',
    hammer: 'M9 3h10l2 3-2 5H9zM13 11L5 21', bow: 'M6 3c9 1 15 7 15 15M6 3l15 15M4 20L15 9M12 8h4v4M4 16v4h4',
    crossbow: 'M4 9c4-6 12-6 16 0M4 9h16M12 3v18M9 18h6', spear: 'M15 3h6v6l-4 1-3-3zM16 8L4 20', knives: 'M4 4l8 8M12 4l5 10M20 4l-2 12M3 20h18',
    shield: 'M12 2l8 3v6c0 6-4 9-8 11-4-2-8-5-8-11V5z', armor: 'M7 3l5 3 5-3 4 5-3 2v11H6V10L3 8z', robe: 'M9 3h6l2 6 3 12H4L7 9zM12 6v15',
    ring: 'M12 8a7 7 0 100 14 7 7 0 000-14zM9 5l3-3 3 3-3 4z', gem: 'M6 3h12l4 6-10 12L2 9zM2 9h20M9 3l-2 6 5 12 5-12-2-6', boot: 'M7 3h7v10l7 3v5H6zM6 17h15',
    amulet: 'M4 2c1 8 5 11 8 11s7-3 8-11M12 13a4 4 0 100 8 4 4 0 000-8z', glove: 'M7 21v-8L4 8l2-1 3 4V3h2v7h1V2h2v8h1V4h2v11l-2 6z',
    crown: 'M3 18l-1-11 6 5 4-8 4 8 6-5-1 11zM4 21h16', clover: 'M12 12C6 12 5 4 10 4c2 0 2 2 2 2s0-2 2-2c5 0 4 8-2 8 6 0 7 8 2 8-2 0-2-2-2-2s0 2-2 2c-5 0-4-8 2-8z',
    potion: 'M9 2h6M10 2v6L5 17c-1 2 0 5 3 5h8c3 0 4-3 3-5l-5-9V2M7 15h10', bomb: 'M10 8a7 7 0 100 14 7 7 0 000-14zM13 9l3-4M16 5c2-3 4-1 5 1',
    fire: 'M12 2c1 5 7 7 7 13a7 7 0 11-14 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4 1-7 2-10z', bolt: 'M13 2L4 14h6l-1 8 10-13h-7z', ice: 'M12 2v20M3 7l18 10M3 17L21 7M9 3l3 3 3-3M9 21l3-3 3 3',
    swirl: 'M12 12a2 2 0 112 2c-3 1-6-1-5-4s5-4 8-2 3 7 0 10-9 3-12-1', star: 'M12 2l3 7 7 .5-5.5 4.5L18 21l-6-4-6 4 1.5-7L2 9.500 9 9z',
    spark: 'M12 2l2 8 8 2-8 2-2 8-2-8-8-2 8-2z', heart: 'M12 21C-4 11 5-2 12 6c7-8 16 5 0 15z', plus: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
    skull: 'M12 2a9 8 0 00-9 8c0 3 2 5 4 6v5h10v-5c2-1 4-3 4-6a9 8 0 00-9-8zM8 10h2M14 10h2M11 15h2', paw: 'M12 12c-4 0-7 5-5 8 2 2 3 0 5 0s3 2 5 0c2-3-1-8-5-8zM5 7v3M10 3v3M14 3v3M19 7v3',
    wing: 'M3 20C3 8 11 3 22 3c-1 4-3 5-6 6 2 0 3 1 4 1-2 3-4 4-7 4 1 1 2 1 3 1-3 4-8 5-13 5z', feather: 'M20 3C10 4 5 10 5 19l-2 2M5 19c8 1 14-6 15-16M8 14h6M10 10h6',
    note: 'M9 18V4l11-2v14M9 18a3 3 0 11-3-3 3 3 0 013 3zM20 16a3 3 0 11-3-3 3 3 0 013 3z', leaf: 'M4 20C3 9 10 3 21 3c0 11-6 18-17 17zM4 20L15 9',
    sun: 'M12 7a5 5 0 100 10 5 5 0 000-10zM12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M20 4l-2 2M6 18l-2 2', moon: 'M20 14A9 9 0 1110 3a7 7 0 0010 11z',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z', book: 'M12 6C9 3 5 3 3 4v15c3-1 6-1 9 2 3-3 6-3 9-2V4c-2-1-6-1-9 2zM12 6v15',
    scroll: 'M7 3h12v14a4 4 0 01-4 4H5c3-1 3-3 3-4V5a2 2 0 10-4 0v3h4M11 8h5M11 12h5', bag: 'M8 8V6a4 4 0 018 0v2M5 8h14l1 13H4zM9 13h6',
    cart: 'M2 3h3l3 12h11l3-9H6M9 20h1M17 20h1', coin: 'M12 3a9 9 0 100 18 9 9 0 000-18zM15 9c-1-2-6-2-6 0s6 2 6 5-5 3-6 1M12 6v12',
    die: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10', gift: 'M4 11h16v10H4zM2 7h20v4H2zM12 7v14M12 7C7 7 6 2 9 2s3 5 3 5 0-5 3-5 2 5-3 5z',
    trophy: 'M7 3h10v6a5 5 0 01-10 0zM7 5H3c0 4 2 5 4 5M17 5h4c0 4-2 5-4 5M12 14v4M8 21h8l-1-3H9z', check: 'M4 13l5 5L20 6', cross: 'M5 5l14 14M19 5L5 19',
    warn: 'M12 3l10 18H2zM12 10v5M12 18v.5', play: 'M6 4l14 8-14 8z', next: 'M4 12h15M13 5l7 7-7 7', up: 'M12 20V5M5 11l7-7 7 7', redo: 'M20 11a8 8 0 10-2 7M20 4v7h-7',
    people: 'M9 4a4 4 0 100 8 4 4 0 000-8zM2 21c0-9 14-9 14 0M16 5a3 3 0 010 7M18 15c3 1 4 3 4 6', globe: 'M12 2a10 10 0 100 20 10 10 0 000-20zM2 12h20M12 2c-7 6-7 14 0 20 7-6 7-14 0-20',
    gear: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3', bot: 'M5 8h14v12H5zM12 8V4M9 13h.5M15 13h.5M9 17h6M2 12v4M22 12v4',
    pad: 'M7 7h10c5 0 7 11 3 11-2 0-3-3-5-3H9c-2 0-3 3-5 3-4 0-2-11 3-11zM7 10v4M5 12h4M16 11h.5M18 13h.5', save: 'M4 3h13l4 4v14H4zM8 3v6h8V3M8 21v-7h8v7',
    menu: 'M4 6h16M4 12h16M4 18h16', lock: 'M6 11h12v10H6zM8 11V7a4 4 0 018 0v4', sound: 'M4 9h4l6-5v16l-6-5H4zM17 9c2 2 2 4 0 6M20 6c3 4 3 8 0 12', mute: 'M4 9h4l6-5v16l-6-5H4zM17 9l5 6M22 9l-5 6',
    fist: 'M5 11V7a2 2 0 014 0 2 2 0 014 0 2 2 0 014 0 2 2 0 013 2v7l-4 5H9l-5-6 2-3zM9 7v5M13 7v5M17 8v4', horn: 'M3 13l14-9v16L3 15zM17 9c4 0 4 6 0 6M6 16l2 5h3l-2-5',
    mountain: 'M2 20L9 6l4 7 3-4 6 11z', flag: 'M5 22V3h13l-3 5 3 5H5', tree: 'M12 2l7 9h-4l5 7H4l5-7H5zM12 18v4', tent: 'M12 3L2 21h20zM12 11l-4 10M12 11l4 10', pick: 'M4 9c5-6 11-6 16 0M12 6L5 21', wind: 'M2 9h13a3 3 0 10-3-3M2 14h18a3 3 0 11-3 3M2 19h8', drop: 'M12 2c5 7 7 10 7 13a7 7 0 01-14 0c0-3 2-6 7-13z', mask: 'M3 6c6-3 12-3 18 0 0 9-4 15-9 15S3 15 3 6zM7 11h3M14 11h3M9 16c2 2 4 2 6 0', web: 'M12 2v20M2 12h20M5 5l14 14M19 5L5 19M8 8l8 0 0 8-8 0z',
  };
  const gold = '#ffd25a', red = '#ff6a5a', blue = '#6cb8ff', green = '#7ddc7a', purple = '#c48aff', steel = '#d8e2f2', orange = '#ff9a3c', ice = '#a8ecff';
  const MAP = {};
  const add = (chars, glyph, color) => { for (const c of Array.from(chars)) if (c !== '️') MAP[c] = [glyph, color]; };
  add('⚔', 'sword', steel); add('🗡', 'dagger', steel); add('🔪', 'knives', steel); add('🪓', 'axe', orange); add('🏹', 'bow', green); add('🔨⚒', 'hammer', steel); add('🔱', 'spear', blue); add('🤺', 'sword', gold); add('🪄', 'staff', purple);
  add('🛡', 'shield', blue); add('🦺⛓🏰', 'armor', steel); add('🧥🧙🥷', 'robe', purple); add('💍', 'ring', gold); add('💎♦🔷', 'gem', blue); add('👢', 'boot', orange); add('📿', 'amulet', gold); add('🧤', 'glove', orange); add('👑', 'crown', gold); add('🍀', 'clover', green);
  add('🧪', 'potion', green); add('🍷', 'potion', red); add('💣', 'bomb', orange); add('🔥🌋', 'fire', orange); add('⚡⛈', 'bolt', gold); add('❄🧊🌨', 'ice', ice); add('🌀🌪', 'swirl', ice); add('💨', 'wind', steel);
  add('🌟★⭐🌠☄', 'star', gold); add('✨💥🎇💫', 'spark', gold); add('💚❤💖💞💔🩸', 'heart', red); add('🩹', 'plus', green); add('☠💀', 'skull', steel); add('👣🐺🐂🦁🐻🦘', 'paw', orange);
  add('👼🕊🪽🦅', 'wing', ice); add('🪶', 'feather', ice); add('🎵🎶🎼', 'note', purple); add('🎺📯📣', 'horn', gold); add('🌿🌵🌱🍃', 'leaf', green); add('🌳', 'tree', green); add('🍄', 'potion', purple); add('🌅☀', 'sun', gold); add('🌙🌌🌑🕳', 'moon', purple);
  add('👁👀🔮', 'eye', purple); add('📖📕', 'book', blue); add('📜', 'scroll', gold); add('🎒', 'bag', orange); add('🛒', 'cart', gold); add('💰', 'coin', gold); add('🎲', 'die', red); add('🎁', 'gift', red); add('🏆🏅', 'trophy', gold); add('✅', 'check', green); add('✖✕❌', 'cross', red); add('⚠❗', 'warn', gold);
  add('▶', 'play', green); add('➜➤⏭🏃', 'next', gold); add('⤴', 'up', blue); add('🔁', 'redo', blue); add('🤸', 'redo', gold); add('👥🤝', 'people', blue); add('🌐', 'globe', blue); add('⚙', 'gear', steel); add('🤖', 'bot', steel); add('🎮', 'pad', blue); add('💾', 'save', blue); add('☰', 'menu', steel); add('🔒', 'lock', steel); add('🔊', 'sound', steel); add('🔇', 'mute', steel);
  add('💪🏋🤛', 'fist', orange); add('🎉', 'flag', gold); add('👹👧🗣🧓', 'mask', orange); add('🕯', 'fire', ice); add('🍺', 'potion', gold); add('🐉🐲', 'wing', red); add('🦇', 'wing', purple); add('⏳', 'redo', gold); add('⚖', 'shield', gold); add('🗿', 'mountain', steel); add('😡', 'mask', red); add('🗺', 'scroll', green); add('🧗', 'mountain', orange); add('🎣', 'drop', blue); add('⛏', 'pick', steel); add('🎯', 'eye', red); add('🙏', 'sun', gold);

  const svg = (glyph, color, glow) => `<svg class="ic${glow ? ' glow' : ''}" viewBox="0 0 24 24" fill="${color}" fill-opacity=".22" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${P[glyph] || P.spark}"/></svg>`;

  // cada item tem ícone próprio: forma pelo tipo, cor pelo material
  const D = window.DATA, byRar = [steel, steel, blue, purple, gold];
  for (const id in D.ITEMS) {
    const it = D.ITEMS[id], m = MAP[Array.from(it.icon)[0]] || ['spark', gold];
    const glyph = it.type && P[it.type] ? it.type : m[0];
    const color = (it.look && it.look.c) || it.tint || (it.slot === 'use' ? m[1] : byRar[it.rar] || m[1]);
    it.icon = svg(glyph, color, it.rar >= 3);
  }

  const RX = /(?:[\u{1F000}-\u{1FAFF}\u2300-\u27BF\u2B00-\u2BFF\u2934\u2935\u25B6\u2630])️?/gu;
  function clean(node) {
    const text = node.nodeValue, parent = node.parentNode;
    RX.lastIndex = 0;
    if (!parent || !RX.test(text) || /^(SCRIPT|STYLE|TEXTAREA)$/.test(parent.nodeName)) return;
    if (parent.nodeName === 'OPTION' || parent.nodeName === 'TITLE') { node.nodeValue = text.replace(RX, '').trim(); return; }
    const frag = document.createDocumentFragment();
    let last = 0;
    text.replace(RX, (m, at) => {
      const hit = MAP[Array.from(m)[0]];
      frag.append(text.slice(last, at));
      const span = document.createElement('span');
      span.innerHTML = hit ? svg(hit[0], hit[1]) : '';
      if (hit) frag.append(span.firstChild);
      last = at + m.length;
    });
    frag.append(text.slice(last));
    parent.replaceChild(frag, node);
  }
  function sweep(root) {
    if (root.nodeType === 3) return clean(root);
    if (root.nodeType !== 1 || root.namespaceURI !== 'http://www.w3.org/1999/xhtml') return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
    while (walker.nextNode()) list.push(walker.currentNode);
    list.forEach(clean);
  }
  new MutationObserver(records => {
    for (const r of records) { if (r.type === 'characterData') clean(r.target); else r.addedNodes.forEach(sweep); }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  sweep(document.body);
})();
