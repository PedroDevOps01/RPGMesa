// Arena 3D em blocos (WebGL puro), controles e HUD do modo Ação.
(function () {
  'use strict';
  const { CLASSES, MONSTERS, ITEMS } = window.DATA;
  const E = window.Engine, Wd = window.World, S = window.Sound;
  const { W, H, T } = Wd;
  const $ = q => document.querySelector(q);

  const root = $('#arena'), cv = $('#gl'), hud = $('#hud2d'), hc = hud.getContext('2d');
  const gl = cv.getContext('webgl', { antialias: true });

  const Gfx = window.Gfx, Art = window.Art;
  const { box, ball, cyl, dot, mul, tr, rx, ry, rz, sc, color, MODEL, THEME } = Gfx;
  let U = null;

  // ---------- partículas ----------
  let parts = [], texts = [], shake = 0, dice = null;
  // pausa de impacto: a imagem congela por um instante no golpe forte (só aqui na tela; a luta segue igual)
  let stop = 0, stopWait = 0, clock = 0;
  const impact = time => { if (prefs.impact && state && state.duel && stopWait <= 0) { stop = time; stopWait = time + 0.3; } };
  const rival = u => u.side === 'h' && !!state.duel && !(opts.local.length === 1 && opts.local.includes(u.id));
  const dieCanvas = document.createElement('canvas'); dieCanvas.width = dieCanvas.height = 120;
  const PAL = { fire: ['#ff4b1f', '#ff9a2b', '#ffe27a'], meteor: ['#ff3b0f', '#ff8a1f', '#fff0a0'], ice: ['#7fdcff', '#e8fbff'], arcane: ['#b66bff', '#6bd0ff', '#ffffff'], holy: ['#ffe27a', '#ffffff'], heal: ['#6dffa0', '#e4ffe9'], shadow: ['#8b5cf6', '#3b1a66'], poison: ['#8ee83f', '#3d7a1a'], arrow: ['#f3e1b0'], volley: ['#f3e1b0', '#ffffff'], slash: ['#ffffff', '#cfe6ff'], whirl: ['#ffffff', '#ffd27a'], buff: ['#ffd23f'] };
  const pal = fx => PAL[fx] || PAL.slash;
  function burst(x, y, z, cols, n, speed, size = 0.22, g = 14) {
    for (let i = 0; i < Math.ceil(n * 0.55) && parts.length < 260; i++) {
      const a = Math.random() * 6.283, v = Math.random() * speed;
      parts.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.random() * speed, vz: Math.sin(a) * v, g, size: size * 0.7 * (0.5 + Math.random()), col: cols[i % cols.length], life: 0.4 + Math.random() * 0.5, age: 0 });
    }
  }
  const unit = id => state && state.combat && E.units(state).find(u => u.id === id);

  const plain = t => String(t).replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF]\uFE0F?/gu, '').trim();
  function events(list) {
    for (const ev of list) {
      if (ev.t === 'pickup' || ev.t === 'revive') S.sfx(ev.t);
      if (ev.t === 'banner' && opts.mood) opts.mood();
      if (ev.t === 'num') texts.push({ x: ev.x, z: ev.z, y: 3 + Math.random() * 0.6, text: ev.text, color: ev.color, big: ev.big, age: 0 });
      else if (ev.t === 'hit') { burst(ev.x, 1.4, ev.z, ['#e02a20', '#ff6040'], ev.crit ? 26 : 9, ev.crit ? 8 : 5); if (opts.local.includes(ev.id)) shake = 0.35; if (ev.crit) { shake = Math.max(shake, 0.25); if (!dice && !String(ev.id).startsWith('h')) { dice = { age: 0 }; S.sfx('dice'); } } S.sfx(ev.crit ? 'crit' : 'hit'); if (ev.crit || ev.k >= 0.05) impact(Math.min(0.12, 0.05 + (ev.k || 0) * 0.4 + (ev.crit ? 0.03 : 0))); }
      else if (ev.t === 'parry') { S.sfx('parry'); shake = Math.max(shake, 0.3); impact(0.12); }
      else if (ev.t === 'warn') { const u = unit(ev.id); if (u && rival(u)) { S.sfx('warn'); const v = shown.get(ev.id); if (v) Object.assign(v, { say: ev.name, sayT: 0.8 }); } }
      else if (ev.t === 'die') { burst(ev.x, 1.2, ev.z, ['#888888', '#bbbbbb', '#9b6cff'], 40, 7, 0.35); S.sfx('die'); }
      else if (ev.t === 'jump') S.sfx('click');
      else if (ev.t === 'banner') { texts.push({ x: W / 2, z: H / 2, y: 5, text: ev.text, color: '#ffd23f', big: true, age: -0.8 }); S.sfx('turn'); }
      else if (ev.t === 'cast') {
        S.sfx(ev.fx);
        const u = unit(ev.id);
        if (u && (ev.fx === 'slash' || ev.fx === 'whirl')) {
          const n = ev.fx === 'whirl' ? 30 : 10, arc = ev.fx === 'whirl' ? 6.283 : 2.2;
          for (let i = 0; i < n; i++) { const a = u.face - arc / 2 + arc * i / n; parts.push({ x: ev.x + Math.sin(a) * 2, y: 1.3, z: ev.z + Math.cos(a) * 2, vx: Math.sin(a) * 3, vy: 0, vz: Math.cos(a) * 3, g: 0, size: 0.24, col: i % 2 ? '#ffffff' : '#ffe0a0', life: 0.22, age: 0 }); }
        }
      } else if (ev.t === 'fx') {
        if (ev.r > 2) {
          shake = Math.max(shake, ev.fx === 'meteor' ? 0.7 : 0.3);
          for (let i = 0; i < 90; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * ev.r; parts.push({ x: ev.x + Math.cos(a) * r, y: Math.random() * 0.6, z: ev.z + Math.sin(a) * r, vx: 0, vy: 2 + Math.random() * 7, vz: 0, g: 6, size: 0.25 + Math.random() * 0.35, col: pal(ev.fx)[i % pal(ev.fx).length], life: 0.4 + Math.random() * 0.6, age: 0 }); }
        } else if (ev.fx === 'heal' || ev.fx === 'holy') { for (let i = 0; i < 18; i++) parts.push({ x: ev.x + Math.random() * 1.4 - 0.7, y: Math.random(), z: ev.z + Math.random() * 1.4 - 0.7, vx: 0, vy: 2 + Math.random() * 2, vz: 0, g: 0, size: 0.16, col: pal(ev.fx)[i % 2], life: 0.9, age: 0 }); }
        else burst(ev.x, 1.2, ev.z, pal(ev.fx), 22, 6);
      } else if (ev.t === 'level') S.sfx('level');
    }
  }

  // ---------- controles ----------
  // Teclado: e.code para não depender do layout.
  const keys = new Set(), press = [{}, {}];
  let camYaw = Math.PI / 2, zoom = 13, drag = null, joy = null, held = false, guardHeld = false;
  let mouse = null, camView = null, aimPoint = null, rmb = null;
  // preferências de câmera, lembradas entre partidas
  const prefs = { sens: 1, zoom: 13, pitch: 0.6, ahead: true, impact: true };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem('cc-cam') || '{}')); } catch (e) { /* padrão */ }
  zoom = prefs.zoom;
  const savePrefs = () => { try { localStorage.setItem('cc-cam', JSON.stringify(prefs)); } catch (e) { /* ignore */ } };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rotate = (dx, dy) => { camYaw -= dx * 0.007 * prefs.sens; prefs.pitch = clamp(prefs.pitch + dy * 0.004 * prefs.sens, 0.3, 1.1); };
  const P2 = { KeyK: 'attack', KeyL: 1, KeyO: 2, KeyP: 3, KeyJ: 'jump', KeyI: 'potion', KeyU: 'dodge', KeyH: 'guard', KeyN: 'sprint' };
  const ITEM_KEY = { potion: 'Q', gpotion: 'E', ether: 'R', bomb: 'T' };
  const command = (who, act) => { if (typeof act === 'number') press[who].skill = act; else if (ITEMS[act]) press[who].item = act; else press[who][act] = true; };
  let shiftAt = 0;
  // chefes novos reaproveitam um modelo, em tamanho maior
  const look = k => (MONSTERS[k] && MONSTERS[k].look) || k;
  const lookScale = (P, k) => (MONSTERS[k] && MONSTERS[k].scale ? Gfx.mul(P, Gfx.sc(MONSTERS[k].scale, MONSTERS[k].scale, MONSTERS[k].scale)) : P);
  function key(e, down) {
    if (e.code.startsWith('Shift') && state) {
      if (down && !e.repeat) shiftAt = performance.now();
      else if (!down && performance.now() - shiftAt < 250) press[0].dodge = true;
    }
    if (!state || root.hidden) return;
    if (down) keys.add(e.code); else keys.delete(e.code);
    if (e.code === 'Space') e.preventDefault();
    if (!down || e.repeat) return;
    const two = opts.local.length > 1;
    const who = two && e.code in P2 ? 1 : 0, act = who ? P2[e.code] : /^Digit[1-9]$/.test(e.code) ? +e.code.slice(5) - 1 : { KeyV: 'dodge', Space: 'jump', KeyQ: 'potion', KeyE: 'gpotion', KeyR: 'ether', KeyT: 'bomb', KeyG: 'ult', KeyJ: 'attack', KeyF: 'attack' }[e.code];
    if (act === undefined) return;
    command(who, act);
    e.preventDefault();
  }
  addEventListener('keydown', e => key(e, true));
  addEventListener('keyup', e => key(e, false));
  addEventListener('blur', () => { keys.clear(); held = false; });
  hud.addEventListener('contextmenu', e => e.preventDefault());
  // mouse: esquerdo ataca/tensiona, direito arrasta a câmera (clique curto rola), roda dá zoom
  hud.addEventListener('mousedown', e => {
    S.init(); mouse = { x: e.clientX, y: e.clientY };
    if (e.button === 0) { held = true; press[0].attack = true; }
    else { e.preventDefault(); rmb = { moved: 0, t: performance.now() }; }
  });
  addEventListener('mouseup', e => {
    if (e.button === 0) held = false;
    else if (rmb) { if (e.button === 2 && rmb.moved < 6 && performance.now() - rmb.t < 250 && state) press[0].dodge = true; rmb = null; savePrefs(); }
  });
  hud.addEventListener('mousemove', e => {
    mouse = { x: e.clientX, y: e.clientY };
    if (e.buttons & 6) { if (rmb) rmb.moved += Math.abs(e.movementX) + Math.abs(e.movementY); rotate(e.movementX, e.movementY); }
  });
  // toque: metade esquerda é o joystick, o resto gira a câmera
  hud.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    e.preventDefault(); S.init(); hud.setPointerCapture(e.pointerId); mouse = null;
    if (e.clientX < innerWidth * 0.45) joy = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, far: false };
    else drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  hud.addEventListener('pointermove', e => {
    if (joy && joy.id === e.pointerId) { const x = (e.clientX - joy.x) / 50, y = (e.clientY - joy.y) / 50; joy.far = Math.hypot(x, y) > 1.6; joy.dx = clamp(x, -1, 1); joy.dy = clamp(y, -1, 1); }
    else if (drag && drag.id === e.pointerId) { rotate(e.clientX - drag.x, e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; }
  });
  const up = e => { if (joy && joy.id === e.pointerId) joy = null; if (drag && drag.id === e.pointerId) { drag = null; savePrefs(); } };
  hud.addEventListener('pointerup', up); hud.addEventListener('pointercancel', up);
  hud.addEventListener('wheel', e => { e.preventDefault(); zoom = prefs.zoom = clamp(zoom + e.deltaY * 0.012, 7, 24); savePrefs(); }, { passive: false });

  // painel ⚙️ de controles
  const panel = $('#camprefs');
  $('#gear').addEventListener('click', () => { panel.hidden = !panel.hidden; $('#gear').blur(); });
  for (const el of panel.querySelectorAll('input')) {
    const k = el.dataset.k;
    if (el.type === 'checkbox') el.checked = prefs[k]; else el.value = prefs[k];
    el.addEventListener('input', () => { prefs[k] = el.type === 'checkbox' ? el.checked : +el.value; if (k === 'zoom') zoom = prefs.zoom; savePrefs(); });
    el.addEventListener('change', () => el.blur());
  }

  // ponto do chão sob o cursor
  function groundAt(mx, my) {
    if (!camView) return null;
    const v = camView, nx = mx / innerWidth * 2 - 1, ny = 1 - my / innerHeight * 2;
    const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), sp = Math.sin(v.pitch), cp = Math.cos(v.pitch);
    const f = [sy * cp, -sp, cy * cp], rt = [-cy, 0, sy], up = [sy * sp, cp, cy * sp];
    const dir = [0, 1, 2].map(i => f[i] + rt[i] * nx * v.tx + up[i] * ny * v.ty);
    if (dir[1] > -0.02) return null;
    const k = (1.2 - v.eye[1]) / dir[1];
    return { x: v.eye[0] + dir[0] * k, z: v.eye[2] + dir[2] * k };
  }

  function inputs() {
    const out = {};
    const two = opts.local.length > 1;
    opts.local.forEach((id, i) => {
      const has = c => (keys.has(c) ? 1 : 0);
      let f, r;
      if (i === 0) { f = has('KeyW') - has('KeyS') + (two ? 0 : has('ArrowUp') - has('ArrowDown')); r = has('KeyD') - has('KeyA') + (two ? 0 : has('ArrowRight') - has('ArrowLeft')); if (joy) { f -= joy.dy; r += joy.dx; } }
      else { f = has('ArrowUp') - has('ArrowDown'); r = has('ArrowRight') - has('ArrowLeft'); }
      const sn = Math.sin(camYaw), cs = Math.cos(camYaw);
      const attack = i === 0 ? held || (keys.has('KeyJ') && !two) || keys.has('KeyF') || !!press[0].attack : keys.has('KeyK') || !!press[1].attack;
      const sprint = i === 0 ? keys.has('ShiftLeft') || keys.has('ShiftRight') || !!(joy && joy.far) : keys.has('KeyN');
      const guard = i === 0 ? keys.has('KeyC') || guardHeld : keys.has('KeyH');
      aimPoint = i === 0 && mouse ? groundAt(mouse.x, mouse.y) : aimPoint;
      out[id] = Object.assign({ mx: sn * f - cs * r, mz: cs * f + sn * r }, press[i], { attack, sprint, guard, aim: i === 0 && mouse ? aimPoint : null });
      press[i] = {};
    });
    return out;
  }

  // ---------- HUD ----------
  let barKey = '';
  function skillBar(hero) {
    const list = Wd.skills(hero), stock = Object.keys(ITEM_KEY).filter(id => E.count(state, id) > 0), k = hero.id + list.length + stock.map(id => id + E.count(state, id));
    if (k !== barKey) {
      barKey = k;
      $('#skills').innerHTML = '';
      const add = (icon, name, label, act, id) => {
        const b = document.createElement('button');
        b.className = 'skill'; b.dataset.id = id || ''; b.title = name;
        b.innerHTML = `<i></i><em>${icon}</em><span>${name}</span><kbd>${label}</kbd>`;
        b.addEventListener('pointerdown', e => { e.preventDefault(); S.init(); if (act !== 'guard') command(0, act); });
        $('#skills').appendChild(b);
      };
      list.forEach((ab, i) => add(ab.icon, ab.name, i + 1, i, ab.id));
      for (const id of stock) add(ITEMS[id].icon, `${ITEMS[id].name} ×${E.count(state, id)}`, ITEM_KEY[id], id, id);
      add('🤸', 'Rolar', 'Shift', 'dodge', 'dodge');
      add('🌟', 'Golpe Supremo', 'G', 'ult', 'ult');
      add('⤴️', 'Pular', 'Espaço', 'jump');
      add('🛡️', 'Defender', 'C', 'guard', 'guard');
      const g = $('#skills').lastChild;
      for (const [type, on] of [['pointerdown', true], ['pointerup', false], ['pointerleave', false], ['pointercancel', false]]) g.addEventListener(type, () => (guardHeld = on));
    }
    for (const b of $('#skills').children) {
      const ab = list.find(a => a.id === b.dataset.id), left = (hero.cd && hero.cd[ITEMS[b.dataset.id] ? 'item' : b.dataset.id]) || 0;
      const max = ab ? Wd.cooldown(hero, ab) : b.dataset.id === 'dodge' ? 0.7 : 3;
      b.querySelector('i').style.height = Math.max(0, Math.min(1, left / max)) * 100 + '%';
      b.classList.toggle('off', !!(ab && ab.slot && hero.slots < ab.slot));
    }
  }
  // retrato 3D de um personagem desenhado em um canvas 2D comum
  function portrait(target, kind, gear, o = {}) {
    if (!gl || !root.hidden) return false;
    if (!U) U = Gfx.init(gl);
    if (cv.width !== target.width || cv.height !== target.height) { cv.width = target.width; cv.height = target.height; }
    const boss = kind === 'dragao' ? 2.4 : kind === 'ogro' ? 1.5 : kind === 'necro' ? 1.3 : 1;
    const dist = (o.head ? 4.2 : 8.6) * boss, cy = (o.head ? 1.95 : 1.55) * boss, f = 1 / Math.tan(0.23), asp = target.width / target.height, N = 0.5, F = 80;
    const proj = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (F + N) / (N - F), -1, 0, 0, 2 * F * N / (N - F), 0]);
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND); gl.depthMask(true);
    gl.uniformMatrix4fv(U.vp, false, mul(proj, mul(rx(0.1), tr(0, -cy - dist * 0.1, -dist))));
    gl.uniform3fv(U.fog, [0, 0, 0]); gl.uniform3fv(U.eye, [0, cy + dist * 0.1, dist]);
    Gfx.outline(o.head ? 0.022 : 0.035);
    Gfx.tint(MONSTERS[kind] && MONSTERS[kind].tint);
    (MODEL[look(kind)] || MODEL.goblin)(ry(o.yaw === undefined ? 0.35 : o.yaw), { t: o.t || 0, walk: false, anim: 0, wind: 0, gear, evoTint: o.evo && window.DATA.EVOS[o.evo].color });
    Gfx.tint(null);
    if (o.evo) Gfx.evolved(ry(o.yaw === undefined ? 0.35 : o.yaw), window.DATA.EVOS[o.evo].color, o.t || 0, false);
    if (MONSTERS[kind] && Gfx.DECOR[kind]) Gfx.DECOR[kind](ry(o.yaw === undefined ? 0.35 : o.yaw), { t: o.t || 0 });
    Gfx.outline(0);
    const c = target.getContext('2d');
    c.clearRect(0, 0, target.width, target.height);
    c.drawImage(cv, 0, 0);
    return true;
  }

  const mini = $('#minimap').getContext('2d');
  function minimap() {
    const c = state.combat, k = 10;
    mini.clearRect(0, 0, 360, 240);
    const spot = (x, z, r, col) => { mini.fillStyle = col; mini.beginPath(); mini.arc(x * k, z * k, r, 0, 7); mini.fill(); };
    mini.save(); // gira junto com a câmera: a frente fica para cima
    mini.translate(180, 120); mini.rotate(camYaw - Math.PI); mini.scale(0.82, 0.82); mini.translate(-180, -120);
    mini.strokeStyle = '#ffffff33'; mini.lineWidth = 3; mini.strokeRect(0, 0, W * k, H * k);
    for (const [x, y] of c.blocks) spot(x * T + T / 2, y * T + T / 2, 11, '#ffffff30');
    for (const b of c.barrels || []) spot(b.px, b.pz, 7, '#ff9a24');
    for (const o of c.orbs || []) spot(o.x, o.z, 5, '#3cff7a');
    for (const u of E.units(state)) if (u.px !== undefined && (u.hp > 0 || u.side === 'h')) spot(u.px, u.pz, look(u.kind) === 'dragao' ? 18 : opts.local.includes(u.id) ? 10 : 7, u.hp <= 0 ? '#777' : u.side === 'm' ? '#ff4a4a' : opts.local.includes(u.id) ? '#ffe070' : '#5fd0ff');
    mini.restore();
  }

  function status(hero) {
    $('#me .info').innerHTML = `<b></b><div>${hero.evo ? window.DATA.EVOS[hero.evo].name : CLASSES[hero.kind].name} · nível ${hero.level}</div><div class="bar"><i style="width:${100 * hero.hp / hero.max}%"></i><span>❤ ${hero.hp}/${hero.max}</span></div><div class="bar stamina"><i style="width:${Math.max(0, hero.st)}%"></i></div><div class="bar ult ${hero.ult >= 100 ? 'full' : ''}"><i style="width:${hero.ult || 0}%"></i><span>${hero.ult >= 100 ? (state.combat.town ? 'SUPREMO PRONTO (use na luta)' : '🌟 SUPREMO (G)') : ''}</span></div><div class="pips">${'◆'.repeat(hero.slots) + '◇'.repeat(Math.max(0, hero.maxSlots - hero.slots))}</div>`;
    $('#me b').textContent = hero.name;
    const others = state.heroes.filter(h => h.id !== hero.id);
    $('#vitals').innerHTML = others.map(h => `<div class="vital" style="--cc:${CLASSES[h.kind].color}"><b></b><div class="bar"><i style="width:${100 * h.hp / h.max}%"></i><span>${h.hp}/${h.max}</span></div><small>${'◆'.repeat(h.slots) + '◇'.repeat(Math.max(0, h.maxSlots - h.slots))}</small></div>`).join('');
    [...$('#vitals').querySelectorAll('b')].forEach((el, i) => (el.textContent = others[i].name));
    const boss = state.combat.mons.find(m => MONSTERS[m.kind].boss);
    $('#boss').hidden = !boss || boss.hp <= 0;
    if (boss) { $('#boss b').textContent = boss.name; $('#boss i').style.width = 100 * boss.hp / boss.max + '%'; }
    const left = state.combat.mons.filter(m => m.hp > 0).length;
    $('#goal').textContent = state.combat.duel ? state.combat.title : state.combat.town ? `${state.combat.title} — atravesse o portal para seguir` : `${state.combat.title} — ${left} inimigo${left === 1 ? '' : 's'}`;
  }

  // conversa com os moradores da vila
  const nearBtn = document.createElement('button');
  nearBtn.id = 'near'; nearBtn.hidden = true; root.appendChild(nearBtn);
  const nearHero = () => state && state.combat && state.combat.town && state.heroes.find(h => opts.local.includes(h.id) && h.near);
  const talkNow = () => { const h = nearHero(); if (h && opts.sheet) opts.sheet(h.near); };
  nearBtn.addEventListener('click', talkNow);
  addEventListener('keydown', e => { if (e.code === 'KeyB' && !root.hidden) talkNow(); });
  function talk() {
    const h = nearHero(), n = h && state.combat.npcs.find(q => q.tab === h.near);
    nearBtn.hidden = !n;
    if (n && nearBtn.dataset.tab !== n.tab) { nearBtn.dataset.tab = n.tab; nearBtn.textContent = 'B · Falar com ' + n.name; }
  }

  // ---------- laço ----------
  let state = null, opts = { local: [] }, last = 0, acc = 0, raf = 0, shown = new Map(), combatId = 0, cam = null, sendT = 0, hudT = 0;

  // no duelo em rede, cada um começa olhando para o rival
  function startYaw() {
    const me = state.duel && opts.local.length === 1 && state.heroes.find(h => h.id === opts.local[0]);
    return me && me.px > Wd.W / 2 ? -Math.PI / 2 : Math.PI / 2;
  }

  function open(s, o) {
    if (!gl) { alert('Este navegador não tem WebGL. Use o modo Mesa (turnos).'); return; }
    if (!U) U = Gfx.init(gl);
    state = s; opts = o;
    if (s.combat.id !== combatId) { combatId = s.combat.id; shown = new Map(); parts = []; texts = []; cam = null; camYaw = startYaw(); barKey = ''; }
    if (root.hidden) {
      const me = s.heroes.find(q => q.id === o.local[0]) || s.heroes[0];
      portrait($('#me canvas'), me.kind, me.gear, { head: true, evo: me.evo });
    }
    if (root.hidden) { root.hidden = false; keys.clear(); held = false; joy = drag = null; last = performance.now(); document.activeElement.blur(); raf = requestAnimationFrame(frame); }
  }
  function close() { if (root.hidden) return; root.hidden = true; cancelAnimationFrame(raf); state = null; }

  function frame(now) {
    if (!state || !state.combat) return;
    raf = requestAnimationFrame(frame);
    if (state.combat.id !== combatId) { combatId = state.combat.id; shown = new Map(); parts = []; texts = []; cam = null; camYaw = startYaw(); barKey = ''; if (opts.mood) opts.mood(); }
    talk();
    // o 1º quadro pode ter horário anterior à abertura: nunca andar para trás
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
    if (opts.net) {
      if ((sendT += dt) > 0.06 || Object.keys(press[0]).length) { sendT = 0; const mine = inputs()[opts.local[0]]; if (mine) opts.net(mine); }
    } else {
      // passo fixo, para o jogo ter a mesma velocidade em qualquer tela
      acc += dt;
      let inp = null;
      while (acc >= 1 / 60 && state.phase === 'combat') {
        const step = inp ? strip(inp) : (inp = inputs());
        events(Wd.tick(state, 1 / 60, step));
        acc -= 1 / 60;
      }
      if (state.phase !== 'combat') { const s = state; close(); return opts.done(s); }
    }
    const frozen = stop > 0;
    stop -= dt; stopWait -= dt;
    if (!frozen) clock += dt;
    render(frozen ? 0 : dt, clock);
  }
  const strip = inp => Object.fromEntries(Object.entries(inp).map(([k, v]) => [k, { mx: v.mx, mz: v.mz, attack: v.attack, sprint: v.sprint, guard: v.guard, aim: v.aim }]));

  function render(dt, t) {
    const c = state.combat;
    const ratio = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight;
    if (cv.width !== Math.round(w * ratio) || cv.height !== Math.round(h * ratio)) { cv.width = hud.width = Math.round(w * ratio); cv.height = hud.height = Math.round(h * ratio); }
    // posições suavizadas
    for (const u of E.units(state)) {
      if (u.px === undefined) continue;
      let v = shown.get(u.id);
      if (!v) shown.set(u.id, (v = { x: u.px, z: u.pz, y: 0, face: u.face || 0 }));
      const k = 1 - Math.pow(0.000001, dt);
      v.dead = u.hp > 0 ? 0 : (v.dead || 0) + dt;
      v.x += (u.px - v.x) * k; v.z += (u.pz - v.z) * k; v.y += ((u.air || 0) - v.y) * k;
      let a = (u.face || 0) - v.face; v.face += Math.atan2(Math.sin(a), Math.cos(a)) * k;
    }
    const mine = opts.local.map(id => state.heroes.find(q => q.id === id)).filter(Boolean);
    let focus = mine.length ? mine : [state.heroes[0]];
    // no desfecho a câmera enquadra também quem caiu por último
    const done = state.duel ? state.heroes.some(h => h.hp <= 0) : c.mons && !c.town && (!c.mons.some(m => m.hp > 0) || !state.heroes.some(h => h.hp > 0));
    if (done) {
      const last = E.units(state).filter(u => u.hp <= 0 && shown.get(u.id)).sort((p, q) => shown.get(p.id).dead - shown.get(q.id).dead)[0];
      if (last && !focus.includes(last)) focus = [focus[0], last];
    }
    const fx = focus.reduce((n, u) => n + (shown.get(u.id) || { x: 4 }).x, 0) / focus.length;
    const fz = focus.reduce((n, u) => n + (shown.get(u.id) || { z: H / 2 }).z, 0) / focus.length;
    const spread = focus.length > 1 && focus[1].px !== undefined ? Math.hypot(focus[0].px - focus[1].px, focus[0].pz - focus[1].pz) * 0.6 : 0;
    // Z / X giram a câmera pelo teclado
    camYaw += ((keys.has('KeyZ') ? 1 : 0) - (keys.has('KeyX') ? 1 : 0)) * 2.4 * prefs.sens * dt;
    let lx = 0, lz = 0;
    if (prefs.ahead && focus.length === 1 && mouse && aimPoint) { lx = clamp((aimPoint.x - fx) * 0.14, -3, 3); lz = clamp((aimPoint.z - fz) * 0.14, -3, 3); }
    if (!cam) cam = { x: fx, z: fz };
    const follow = 1 - Math.pow(0.00002, dt);
    cam.x += (fx + lx - cam.x) * follow; cam.z += (fz + lz - cam.z) * follow;

    const dist = zoom + spread, pitch = prefs.pitch, sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
    shake *= Math.pow(0.02, dt);
    const ex = cam.x - Math.sin(camYaw) * Math.cos(pitch) * dist, ey = Math.sin(pitch) * dist + 1, ez = cam.z - Math.cos(camYaw) * Math.cos(pitch) * dist;
    const f = 1 / Math.tan(0.5), aspect = w / h, near = 0.5, farZ = 120;
    const proj = new Float32Array([f / Math.max(1, aspect) * (aspect < 1 ? 1 / aspect * 0.8 : 1), 0, 0, 0, 0, f / Math.max(1, aspect) * (aspect < 1 ? 0.8 : aspect), 0, 0, 0, 0, (farZ + near) / (near - farZ), -1, 0, 0, 2 * farZ * near / (near - farZ), 0]);
    const view = mul(rx(pitch), mul(ry(Math.PI - camYaw), tr(-ex + sx, -ey + sy, -ez)));
    const vp = mul(proj, view);

    const th = THEME[c.theme] || THEME.forest, sky = color(th.sky);
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(sky[0], sky[1], sky[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(U.vp, false, vp);
    gl.uniform3fv(U.fog, sky);
    gl.disable(gl.BLEND); gl.depthMask(true);
    gl.uniform3fv(U.eye, [ex, ey, ez]);
    Gfx.outline(0);
    Gfx.scenery(c, t, W, H, T, { x: cam.x, z: cam.z, yaw: camYaw });
    Gfx.outline(0);
    for (const r of c.water || []) { // água e lava com margem
      const x = r.x + r.w / 2, z = r.z + r.h / 2, lava = r.k === 'lava';
      const bank = lava ? '#2a140e' : c.theme === 'snow' ? '#c8d8ec' : c.theme === 'crypt' ? '#4a485c' : c.theme === 'swamp' ? '#46422a' : '#c2a878';
      Gfx.water(x, z, r.w + 1.4, r.h + 1.4, 0.02, bank, bank, 5, t);
      const [deep, shallow] = lava ? ['#ffb020', '#c42c08'] : c.theme === 'swamp' || c.theme === 'crypt' ? ['#1e4a34', '#5c9a5a'] : c.theme === 'snow' ? ['#2a6ab0', '#a8e4f8'] : ['#0e52a8', '#46c4e0'];
      Gfx.water(x, z, r.w + 0.3, r.h + 0.3, 0.06, deep, shallow, lava ? 4 : 3, t);
      for (let i = 0; i < 6; i++) { const u = (i * 0.618) % 1, side = i % 2 ? 1 : -1, px = x + side * (r.w / 2 + 0.45), pz = r.z + u * r.h; Gfx.rock(tr(px, 0.12, pz), 0, 0, 0, 0.55 + u * 0.4, 0.4, 0.5, lava ? '#3a2018' : '#8a8880', i); }
    }
    Gfx.outline(0.035);
    for (const q of c.drops || []) { // saque no chão, com a cor da raridade
      const col = ['#d8e2f2', '#d8e2f2', '#6cb8ff', '#c48aff', '#ffd25a'][q.rar] || '#d8e2f2';
      const P = mul(tr(q.px, 0.7 + Math.sin(t * 3 + q.px) * 0.15, q.pz), ry(t * 2));
      box(mul(P, rz(0.785)), 0, 0, 0, 0.45, 0.45, 0.45, col, 1);
      for (let i = 1; i < 6; i++) dot(tr(q.px, 0.7 + i * 0.55, q.pz), 0, 0, 0, 0.12, 0.4, 0.12, col, 1, 0.6 - i * 0.09);
    }
    if (c.town) {
      for (const n of c.npcs) { // moradores, cada um com sua barraca
        const P = tr(n.px, 0, n.pz), back = n.pz < 12 ? -2.4 : 2.4;
        for (const sx2 of [-2, 2]) cyl(P, sx2, 1.4, back * 0.5, 0.25, 2.8, 0.25, '#7a4c2c');
        box(P, 0, 3, back * 0.5, 4.8, 0.3, 2.4, n.color); box(P, 0, 0.6, back * 0.5, 4, 1.2, 0.8, '#8a5a34');
        MODEL[n.id === 'smith' ? 'barbaro' : n.id === 'tavern' ? 'bardo' : n.id === 'shop' ? 'ladino' : 'druida'](mul(P, ry(n.pz < 12 ? 0 : Math.PI)), { t: t + n.px, walk: false, anim: 0, wind: 0 });
        dot(P, 0, 3.9 + Math.sin(t * 3) * 0.2, 0, 0.35, 0.35, 0.35, '#ffd23f', 1);
      }
      const g = tr(c.gate.px, 0, c.gate.pz);
      for (const z of [-2.2, 2.2]) box(g, 0, 2, z, 1, 4, 1, '#8a88a2');
      box(g, 0, 4.3, 0, 1.2, 0.8, 5.6, '#605e76');
      for (let i = 0; i < 24; i++) { const a = i * 2.4 + t * 2, rr = (i * 0.618) % 1; dot(g, 0, 2 + Math.sin(a) * rr * 1.8, Math.cos(a) * rr * 1.6, 0.3, 0.3, 0.3, i % 2 ? '#8ae0ff' : '#c48aff', 1, 0.9); }
      for (const [x, z, col] of [[2, 2, '#b04a3a'], [14, -1, '#4a6ab0'], [28, 1, '#b08a3a'], [2, 22, '#5a8a48'], [28, 23, '#8a4a8a']]) { const H = tr(x, 0, z); box(H, 0, 1.5, 0, 3.6, 3, 2.8, '#e8d8b8'); Gfx.cone(H, 0, 4.1, 0, 5, 2.4, 4.2, col); box(H, 0, 0.9, 1.42, 0.9, 1.8, 0.1, '#6a4420'); }
    }
    for (const u of E.units(state)) { // companheiros
      if (!u.pet || u.ppx === undefined || u.hp <= 0) continue;
      const P = tr(u.ppx, 0, u.ppz), face2 = ry(u.face);
      if (u.pet === 'lobo') MODEL.lobo(mul(P, mul(face2, sc(0.6, 0.6, 0.6))), { t, walk: u.walk, anim: 0, wind: 0 });
      else if (u.pet === 'dragao') MODEL.dragao(mul(tr(u.ppx, 1.2 + Math.sin(t * 4) * 0.2, u.ppz), mul(face2, sc(0.22, 0.22, 0.22))), { t: t * 2, walk: false, anim: 0, wind: 0 });
      else { const y = 2 + Math.sin(t * 5) * 0.25; ball(P, 0, y, 0, 0.35, 0.45, 0.35, '#fff2b0', 1); for (const k of [-1, 1]) dot(P, k * 0.3, y + 0.1, -0.1, 0.4, 0.55 + Math.sin(t * 20) * 0.2, 0.06, '#bff4ff', 1, 0.7); }
    }
    for (const b of c.barrels || []) {
      const P = tr(b.px, 0, b.pz);
      cyl(P, 0, 0.7, 0, 1.2, 1.4, 1.2, '#b03a28'); ball(P, 0, 0.7, 0, 1.34, 1, 1.34, '#c04430');
      for (const y of [0.2, 1.2]) cyl(P, 0, y, 0, 1.3, 0.12, 1.3, '#4a4a55');
      box(P, 0, 0.75, 0.7, 0.34, 0.34, 0.04, '#ffd23f', 1); Gfx.flame(tr(b.px, 1.4, b.pz), t, b.px, 0.45);
    }

    const cur = E.units(state);
    for (const u of cur) {
      const v = shown.get(u.id);
      if (!v || (u.side === 'm' && u.hp <= 0 && v.dead > 2.4)) continue; // o monstro morto cai e afunda
      const winged = u.side === 'm' ? MONSTERS[u.kind].flies : u.flies;
      const hover = winged && u.hp > 0 ? 0.9 + Math.sin(t * 4 + Number(u.id.slice(1))) * 0.18 : 0;
      let P = mul(tr(v.x, v.y + hover + (u.walk && !winged ? Math.abs(Math.sin(t * 11)) * 0.08 : 0), v.z), ry(v.face));
      if (u.hp <= 0) { // queda: salta para trás, deita e, se for monstro, afunda
        const k = Math.min(1, v.dead / 0.7), e = k * k, sink = u.side === 'm' ? Math.max(0, v.dead - 1.4) * 1.8 : 0;
        P = mul(tr(v.x, 0.3 * e + Math.sin(k * Math.PI) * 0.7 + (u.mount ? 0.8 * (1 - e) : 0) - sink, v.z), mul(ry(v.face), rx(-1.5 * e)));
      }
      if (u.roll > 0) P = mul(P, mul(tr(0, 1, 0), mul(rx((0.35 - u.roll) / 0.35 * 6.283), tr(0, -1, 0))));
      if (u.elite) { P = mul(P, sc(1.22, 1.22, 1.22)); for (let i = 0; i < 3; i++) dot(tr(v.x + Math.cos(t * 3 + i * 2.1) * 0.5, 3.9, v.z + Math.sin(t * 3 + i * 2.1) * 0.5), 0, 0, 0, 0.2, 0.2, 0.2, '#ffd23f', 1); }
      if (u.tier > 1) { const k = 1 + 0.09 * (u.tier - 1); P = mul(P, sc(k, k, k)); for (let i = 0; i < u.tier * 3; i++) { const a = t * 2 + i * 6.283 / (u.tier * 3); dot(tr(v.x + Math.cos(a) * 1.1, 0.5 + hover, v.z + Math.sin(a) * 1.1), 0, 0, 0, 0.18, 0.18, 0.18, u.tier > 2 ? '#ff40c0' : '#b060ff', 1); } }
      if (u.evo) for (let i = 0; i < 8; i++) { const a = -t * 2 + i * 0.785; dot(tr(v.x + Math.cos(a) * 0.95, 0.3 + (i % 3) * 0.45 + hover, v.z + Math.sin(a) * 0.95), 0, 0, 0, 0.14, 0.14, 0.14, window.DATA.EVOS[u.evo].color, 1); }
      if (u.side === 'h' && u.mount && u.hp > 0) {
        Gfx.outline(0.03);
        Gfx.mount(mul(tr(v.x, v.y + hover, v.z), ry(v.face)), u.mount, t, u.walk);
        P = mul(tr(0, ['dragaom', 'unicornio', 'fenrir'].includes(u.mount) ? 0.95 : 0.68, 0), mul(P, mul(tr(0, 0, -0.2), sc(0.92, 0.92, 0.92))));
      }
      if (u.side === 'm' && MONSTERS[u.kind].boss && u.hp > 0) { Gfx.outline(0); Gfx.bossAura(tr(v.x, 0, v.z), t, u.rage); if (u.rage) P = mul(P, sc(1.12, 1.12, 1.12)); }
      if (u.side === 'h' && u.hp <= 0) { const k = Math.min(1, (u.rev || 0) / 2.5); for (let i = 0; i < 24; i++) { const a2 = i / 24 * 6.283; dot(tr(v.x + Math.cos(a2) * 1.6, 0.15, v.z + Math.sin(a2) * 1.6), 0, 0, 0, 0.25, 0.1, 0.25, i / 24 < k ? '#5cff8a' : '#ff5a4a', 1); } for (let i = 0; i < 3; i++) dot(tr(v.x, 2.2 + i * 0.3 + Math.sin(t * 4) * 0.2, v.z), 0, 0, 0, i === 1 ? 0.7 : 0.2, 0.2, 0.2, '#5cff8a', 1); }
      Gfx.outline(look(u.kind) === 'dragao' ? 0.05 : 0.032);
      Gfx.tint(u.hp <= 0 && v.dead < 0.2 ? '#ff4a3a' : u.side === 'm' && MONSTERS[u.kind].tint);
      (MODEL[look(u.kind)] || MODEL.goblin)(lookScale(P, u.kind), { t: t + Number(u.id.slice(1)), walk: u.walk && u.hp > 0, anim: u.anim, wind: u.wind, gear: u.gear, draw: u.side === 'h' && u.wind > 0 ? 1 : u.charge, evoTint: u.evo && window.DATA.EVOS[u.evo].color });
      if (u.evo && u.hp > 0) Gfx.evolved(P, window.DATA.EVOS[u.evo].color, t, (u.level || state.level) >= 9);
      Gfx.tint(null);
      if (u.side === 'm' && Gfx.DECOR[u.kind]) Gfx.DECOR[u.kind](lookScale(P, u.kind), { t: t + Number(u.id.slice(1)) });
      Gfx.outline(0);
      if (u.side === 'm' && u.hp <= 0) continue;
      // anel colorido no chão
      const col = u.side === 'h' ? (opts.local.includes(u.id) ? '#ffe070' : CLASSES[u.kind].color) : '#e04030';
      const r = look(u.kind) === 'dragao' ? 3 : 0.9;
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; box(mul(tr(v.x + Math.cos(a) * r, 0.04, v.z + Math.sin(a) * r), ry(-a)), 0, 0, 0, 0.14, 0.06, r * 0.4, col, 1); }
    }
    for (const p of c.shots || []) {
      const fxName = window.DATA.ABILITIES[p.ab].fx, cols = pal(fxName);
      const P = mul(tr(p.x, 1.4, p.z), ry(p.a));
      if (fxName === 'arrow' || fxName === 'volley') {
        const full = p.p >= 0.95;
        box(P, 0, 0, 0, 0.09, 0.09, 1.7, '#b98a50', 1);
        Gfx.cone(mul(P, mul(tr(0, 0, 1), rx(Math.PI / 2))), 0, 0, 0, 0.3, 0.45, 0.3, full ? '#ffd23f' : '#e8eef8', 1);
        for (const a of [0, 1.571]) box(mul(P, mul(tr(0, 0, -0.75), rz(a))), 0, 0, 0, 0.4, 0.03, 0.34, '#e8483c', 1);
        for (let i = 1; i < 5; i++) dot(P, 0, 0, -0.8 - i * 0.55 * (0.5 + p.p), 0.16 - i * 0.025, 0.16 - i * 0.025, 0.5, full ? '#ffd23f' : '#ffffff', 1, 0.8);
      }
      else { ball(P, 0, 0, 0, 0.55, 0.55, 0.55, cols[0], 1); ball(P, 0, 0, 0, 0.3, 0.3, 0.3, '#ffffff', 1); burst(p.x, 1.4, p.z, cols, 2, 1, 0.2, 0); }
    }
    for (const q of c.chests || []) { // baús
      const P = tr(q.px, 0, q.pz);
      box(P, 0, 0.4, 0, 1.1, 0.7, 0.8, '#8a5a2c'); box(P, 0, 0.4, 0, 1.16, 0.14, 0.86, '#e0ae3c');
      if (q.open) box(mul(P, mul(tr(0, 0.8, -0.4), rx(-1.3))), 0, 0.15, 0.3, 1.1, 0.25, 0.8, '#6a4420');
      else { box(P, 0, 0.9, 0, 1.12, 0.35, 0.82, '#a06a34'); ball(P, 0, 0.7, 0.45, 0.2, 0.2, 0.1, '#ffd23f', 1); dot(P, 0, 1.7 + Math.sin(t * 4) * 0.12, 0, 0.18, 0.18, 0.18, '#fff2a0', 1); }
    }
    for (const q of c.traps || []) { // armadilhas de espinhos: acendem antes de subir
      const P = tr(q.px, 0, q.pz), warn = q.t > 2.1;
      cyl(P, 0, 0.04, 0, 3.6, 0.05, 3.6, warn ? '#a83a2a' : '#4a4f5c', 0, 0.85);
      for (let i = 0; i < 9; i++) { const a = i * 2.4, rr = i ? 0.5 + (i % 3) * 0.45 : 0; Gfx.cone(P, Math.cos(a) * rr, q.up ? 0.55 : 0.08, Math.sin(a) * rr, 0.3, q.up ? 1 : 0.12, 0.3, '#d8dee8'); }
    }
    for (const f of c.effects || []) { // chuva de flechas, meteoros, chamas e espíritos
      for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283 + t * 0.6; box(mul(tr(f.x + Math.cos(a) * f.r, 0.07, f.z + Math.sin(a) * f.r), ry(-a)), 0, 0, 0, 0.14, 0.08, f.r * 0.14, f.kind === 'flames' || f.kind === 'meteoros' ? '#ff7a20' : f.kind === 'spirits' ? '#ffe27a' : '#e8eef8', 1); }
      if (f.kind === 'volley' || f.kind === 'tempestade') for (let i = 0; i < 26; i++) { const q = (i * 0.618 + 0.1) % 1, a = i * 2.4, y = 7 - ((t * 14 + i * 1.7) % 7), P = tr(f.x + Math.cos(a) * q * f.r, y, f.z + Math.sin(a) * q * f.r); box(P, 0, 0, 0, 0.07, 1.1, 0.07, '#c9a060', 1); Gfx.cone(mul(P, rx(Math.PI)), 0, 0.65, 0, 0.2, 0.3, 0.2, '#e8eef8', 1); }
      else if (f.kind === 'flames') for (let i = 0; i < 9; i++) { const q = (i * 0.618) % 1, a = i * 2.4; Gfx.flame(tr(f.x + Math.cos(a) * q * f.r, 0, f.z + Math.sin(a) * q * f.r), t, i, 1.1); }
      else if (f.kind === 'spirits') for (let i = 0; i < 5; i++) { const a = t * 2.2 + i * 1.257; ball(tr(f.x + Math.cos(a) * f.r * 0.8, 1.4 + Math.sin(t * 3 + i) * 0.4, f.z + Math.sin(a) * f.r * 0.8), 0, 0, 0, 0.55, 0.7, 0.55, '#fff2b0', 1, 0.95); }
    }
    for (const u of cur) { // atordoado: estrelas; queimando ou envenenado: brasas
      const v = shown.get(u.id);
      if (!v || u.hp <= 0) continue;
      if (u.stun > 0) for (let i = 0; i < 3; i++) dot(tr(v.x + Math.cos(t * 5 + i * 2.1) * 0.6, 3.1, v.z + Math.sin(t * 5 + i * 2.1) * 0.6), 0, 0, 0, 0.22, 0.22, 0.22, '#7fe3ff', 1);
      if ((u.burn > 0 || u.poison > 0) && Math.random() < 0.25) parts.push({ x: v.x + Math.random() - 0.5, y: 0.6 + Math.random(), z: v.z + Math.random() - 0.5, vx: 0, vy: 2, vz: 0, g: 0, size: 0.2, col: u.burn > 0 ? '#ff8a20' : '#8ee83f', life: 0.6, age: 0 });
      if (u.guard > 0) ball(tr(v.x + Math.sin(v.face) * 0.5, 1.3, v.z + Math.cos(v.face) * 0.5), 0, 0, 0, 2.1, 2.1, 2.1, u.guard < 0.28 ? '#bff4ff' : '#5fb8ff', 1, 0.28);
    }
    const lead = mine[0];
    if (lead && lead.hp > 0 && mouse && aimPoint && lead.px !== undefined) { // mira no chão
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + t; box(mul(tr(aimPoint.x + Math.cos(a) * 0.6, 0.08, aimPoint.z + Math.sin(a) * 0.6), ry(-a)), 0, 0, 0, 0.1, 0.06, 0.2, '#ffffff', 1, 0.9); }
      if (lead.charge > 0) { // trajetória enquanto tensiona
        const a = Math.atan2(aimPoint.x - lead.px, aimPoint.z - lead.pz), L = Wd.isMelee(Wd.skills(lead)[0]) ? 3.5 : 9 + 13 * Math.min(1, lead.charge);
        for (let d = 1.4; d < L; d += 0.9) dot(tr(lead.px + Math.sin(a) * d, 1.3, lead.pz + Math.cos(a) * d), 0, 0, 0, 0.18, 0.18, 0.18, lead.charge >= 0.99 ? '#ffd23f' : '#ffffff', 1, 0.85);
      }
    }
    for (const o of c.orbs || []) { const y = 0.8 + Math.sin(t * 4 + o.x) * 0.18; ball(tr(o.x, y, o.z), 0, 0, 0, 0.6, 0.6, 0.6, '#3cff7a', 1); box(tr(o.x, y, o.z), 0, 0, 0.3, 0.3, 0.09, 0.04, '#ffffff', 1); box(tr(o.x, y, o.z), 0, 0, 0.3, 0.09, 0.3, 0.04, '#ffffff', 1); }
    for (const p of parts) { p.age += dt; p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt; p.vy -= p.g * dt; }
    parts = parts.filter(p => p.age < p.life);
    gl.enable(gl.BLEND); gl.depthMask(false);
    for (const u of cur) { const v = shown.get(u.id); if (v && u.hp > 0) cyl(tr(v.x, 0.03, v.z), 0, 0, 0, look(u.kind) === 'dragao' ? 5 : 1.4, 0.02, look(u.kind) === 'dragao' ? 5 : 1.4, '#000000', 1, 0.3); }
    for (const z of c.zones || []) { // aviso de ataque em área: saia ou pule!
      const k = 1 - z.t / z.max;
      for (let i = 0; i < 32; i++) { const a = i / 32 * 6.283; box(mul(tr(z.x + Math.cos(a) * z.r, 0.08, z.z + Math.sin(a) * z.r), ry(-a)), 0, 0, 0, 0.25, 0.1, z.r * 0.18, '#ff3020', 1, 0.95); }
      box(mul(tr(z.x, 0.06, z.z), ry(0.78)), 0, 0, 0, z.r * 1.4 * k, 0.04, z.r * 1.4 * k, '#ff6020', 1, 0.45);
    }
    for (const u of cur) { // rival preparando um golpe: o anel fecha na hora de rolar ou aparar; o círculo é o alcance
      const v = shown.get(u.id);
      if (!v || u.hp <= 0 || !(u.wind > 0) || !rival(u)) continue;
      const k = Math.min(1, u.wind / (u.warn >= 13 ? 0.7 : 0.35)), r = 1 + 2.4 * k;
      for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283; box(mul(tr(v.x + Math.cos(a) * r, 1.2, v.z + Math.sin(a) * r), ry(-a)), 0, 0, 0, 0.12, 0.12, r * 0.2, '#ff3020', 1, 0.95); }
      if (u.warn > 0) for (let i = 0; i < 48; i++) { const a = i / 48 * 6.283; box(mul(tr(v.x + Math.cos(a) * u.warn, 0.1, v.z + Math.sin(a) * u.warn), ry(-a)), 0, 0, 0, 0.25, 0.1, u.warn * 0.1, '#ff3020', 1, 0.9); }
    }
    for (const p of parts) dot(tr(p.x, p.y, p.z), 0, 0, 0, p.size, p.size, p.size, p.col, 1, 1 - p.age / p.life);

    // nomes, barras de vida e números de dano em 2D
    hc.setTransform(ratio, 0, 0, ratio, 0, 0);
    hc.clearRect(0, 0, w, h);
    const screen = (x, y, z) => { const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15]; return cw < 0.1 ? null : [(vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / cw * w / 2 + w / 2, h / 2 - (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / cw * h / 2]; };
    hc.textAlign = 'center';
    for (const u of cur) {
      const v = shown.get(u.id);
      if (!v || (u.side === 'm' && u.hp <= 0)) continue;
      const shape = look(u.kind), tall = (shape === 'dragao' ? 6 : shape === 'ogro' ? 4.6 : shape === 'necro' ? 4.3 : u.elite ? 4 : 3.2) * (u.side === 'm' && MONSTERS[u.kind].scale ? Math.max(1, MONSTERS[u.kind].scale * 0.9) : 1);
      const p = screen(v.x, tall + v.y + (u.side === 'h' && u.mount && u.hp > 0 ? 1.2 : 0), v.z);
      if (!p) continue;
      if (rival(u)) p[1] = Math.max(p[1], 62); // o aviso nunca sai pelo topo da tela
      hc.font = 'bold 12px Georgia'; hc.lineWidth = 3; hc.strokeStyle = '#000';
      const name = u.hp <= 0 ? `💀 ${u.name}${state.duel ? '' : ' — fique perto para reanimar'}` : (u.wind > 0 ? '! ' : '') + u.name;
      hc.strokeText(plain(name), p[0], p[1] - 9); hc.fillStyle = u.side === 'h' ? '#dff0ff' : '#ffd0c8'; hc.fillText(plain(name), p[0], p[1] - 9);
      if (u.hp > 0 && rival(u) && (u.wind > 0 || u.charge >= 0.55)) { // vermelho: golpe saindo; amarelo: golpe carregado pronto
        hc.font = '900 44px Georgia'; hc.lineWidth = 6; hc.strokeText('!', p[0], p[1] - 26);
        hc.fillStyle = u.wind > 0 ? '#ff4030' : '#ffd23f'; hc.fillText('!', p[0], p[1] - 26);
      }
      if (u.hp > 0 && v.sayT > 0) { // nome do golpe ao lado do "!"
        v.sayT -= dt; hc.textAlign = 'left'; hc.font = '900 20px Georgia'; hc.lineWidth = 4;
        hc.strokeText(plain(v.say), p[0] + 14, p[1] - 34); hc.fillStyle = '#ff8a70'; hc.fillText(plain(v.say), p[0] + 14, p[1] - 34);
        hc.textAlign = 'center';
      }
      hc.fillStyle = '#000b'; hc.fillRect(p[0] - 30, p[1] - 4, 60, 8);
      const k = u.hp > 0 ? u.hp / u.max : (u.rev || 0) / 2.5;
      hc.fillStyle = u.hp <= 0 ? '#7fd4ff' : u.side === 'h' ? '#4ddb6a' : '#e8402a'; hc.fillRect(p[0] - 29, p[1] - 3, 58 * k, 6);
    }
    texts = texts.filter(q => (q.age += dt) < 1);
    for (const q of texts) {
      const p = screen(q.x, q.y + q.age * 1.6, q.z);
      if (!p) continue;
      hc.globalAlpha = Math.min(1, (1 - q.age) * 2.5);
      hc.font = `900 ${q.big ? 32 : 22}px Georgia`; hc.lineWidth = 4; hc.strokeStyle = '#000';
      hc.strokeText(plain(q.text), p[0], p[1]); hc.fillStyle = q.color; hc.fillText(plain(q.text), p[0], p[1]);
    }
    hc.globalAlpha = 1;
    if (dice) { // crítico: um d20 cai na tela
      dice.age += dt;
      const p = Math.min(1, dice.age / 0.8), fall = p < 0.55 ? (p / 0.55) ** 2 : 1 - Math.sin((p - 0.55) / 0.45 * Math.PI) * 0.18;
      Art.d20(dieCanvas.getContext('2d'), 120, p, 20, 45);
      hc.drawImage(dieCanvas, w - 140, -120 + fall * (h * 0.45), 120, 120);
      if (dice.age > 1.5) dice = null;
    }
    if (joy) { hc.strokeStyle = '#fff8'; hc.lineWidth = 3; hc.beginPath(); hc.arc(joy.x, joy.y, 50, 0, 7); hc.stroke(); hc.fillStyle = '#fff8'; hc.beginPath(); hc.arc(joy.x + joy.dx * 40, joy.y + joy.dy * 40, 20, 0, 7); hc.fill(); }

    camView = { eye: [ex, ey, ez], yaw: camYaw, pitch, tx: 1 / proj[0], ty: 1 / proj[5] };
    const me = mine[0] || state.heroes[0];
    // carga do arco/golpe junto ao cursor
    if (me.charge > 0.05 && me.hp > 0) {
      const at = mouse || (p => p && { x: p[0], y: p[1] })(screen(me.px, 3.8, me.pz)) || { x: w / 2, y: h / 2 };
      const full = me.charge >= 0.99;
      hc.lineWidth = 6; hc.strokeStyle = '#0009'; hc.beginPath(); hc.arc(at.x, at.y, 22, 0, 6.283); hc.stroke();
      hc.strokeStyle = full ? '#ffd23f' : '#ffffff'; hc.beginPath(); hc.arc(at.x, at.y, 22, -1.571, -1.571 + 6.283 * Math.min(1, me.charge)); hc.stroke();
      if (full) { hc.font = '800 12px system-ui'; hc.fillStyle = '#ffd23f'; hc.fillText('SOLTE!', at.x, at.y - 30); }
    }
    skillBar(me);
    hud.style.cursor = 'crosshair';
    if ((hudT += dt) > 0.1) { hudT = 0; status(me); minimap(); }
  }

  // Dados do servidor (modo rede).
  function sync(rt, list) {
    if (!state || !state.combat || state.combat.id !== rt.id) return;
    state.potions = rt.potions; state.items = rt.items; state.combat.orbs = rt.orbs; state.combat.barrels = rt.barrels; state.combat.effects = rt.effects; state.combat.chests = rt.chests; state.combat.traps = rt.traps;
    for (const n of rt.units) if (n.side === 'm' && !state.combat.mons.some(m => m.id === n.id)) state.combat.mons.push(Object.assign({}, n));
    const all = E.units(state);
    for (const n of rt.units) { const u = all.find(q => q.id === n.id); if (u) Object.assign(u, n); }
    state.combat.shots = rt.shots; state.combat.zones = rt.zones;
    events(list);
  }

  window.Arena = { open, close, sync, portrait };
})();
