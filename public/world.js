// Combate em tempo real (modo Ação). Roda no navegador (solo/local) e no servidor (rede).
(function (G) {
  'use strict';
  const node = typeof module !== 'undefined';
  const D = node ? require('./data.js').DATA : G.DATA;
  const E = node ? require('./engine.js').Engine : G.Engine;
  const { ABILITIES, CLASSES, MONSTERS, ITEMS } = D;
  const W = 36, H = 24, T = 3; // arena em unidades; T = tamanho de uma casa
  const d = n => 1 + Math.floor(Math.random() * n);
  const roll = (n, s) => { let t = 0; for (let i = 0; i < n; i++) t += d(s); return t; };
  const mod = v => Math.floor((v - 10) / 2);
  const len = (x, z) => Math.hypot(x, z);
  const dist = (a, b) => len(a.px - b.px, a.pz - b.pz);
  const alive = u => u.hp > 0;
  const radius = u => (u.side === 'm' ? 0.7 * (MONSTERS[u.kind].big || 1) * ((MONSTERS[u.kind].look || u.kind) === 'dragao' ? 1.6 : 1) : 0.6);

  const isMelee = ab => ab.type === 'atk' && ab.range <= 2;
  // golpes que podem ser carregados: segure para tensionar, solte para disparar
  const chargeable = ab => isMelee(ab) || (ab.range > 2 && !ab.slot && !ab.uses && (ab.type === 'atk' || ab.scale));
  const isBow = ab => ab.fx === 'arrow';
  const FULL = 0.85; // segundos até a carga máxima
  const boss = m => !!(MONSTERS[m.kind] || {}).boss;
  function cooldown(u, ab) {
    if (ab.type === 'surge') return 18;
    if (ab.type === 'blink') return 5;
    if (ab.id === 'folego') return 14;
    if (ab.uses) return 9;
    if (ab.slot) return 3.5;
    let cd = isMelee(ab) ? 0.42 : 0.55;
    if (u.kind === 'guerreiro' && u.level >= 5) cd *= 0.65; // Ataque Extra
    cd /= 1 + E.bonus(u, 'aspd');
    return u.haste > 0 ? cd * 0.5 : cd;
  }
  const skills = u => E.abilitiesOf(u);
  const isFreeAttack = ab => ['atk', 'save'].includes(ab.type) && !ab.slot && !ab.uses;
  const ready = (u, ab) => !(u.cd[ab.id] > 0) && (!ab.slot || u.slots >= ab.slot);
  const reachOf = (u, ab) => (isMelee(ab) ? 2.6 : ab.radius && ab.target === 'self' ? ab.radius * T * 0.8 : ab.range * T);

  const isFoe = (s, a, b) => a.side !== b.side || (!!s.duel && a !== b);
  const targets = (s, u) => (s.duel ? s.heroes.filter(o => o !== u) : s.combat.mons);
  // fôlego por classe: [quanto cada esforço gasta, recuperação por segundo, pausa antes de recuperar]
  const STAMINA = { guerreiro: [0.75, 10, 1.2], barbaro: [0.65, 8, 1.4], patrulheiro: [0.8, 12, 1], ladino: [0.8, 15, 0.7], valquiria: [0.85, 12, 1], bardo: [0.9, 11, 1], druida: [0.95, 11, 1.1], clerigo: [1, 9, 1.2], mago: [1.25, 8, 1.3] };
  const sta = u => STAMINA[u.kind] || [1, 9, 1.2];
  function init(u) { if (!u.cd) Object.assign(u, { cd: {}, anim: 0, air: 0, vy: 0, haste: 0, slow: 0, regen: 0, rev: 0, roll: 0, combo: 0, comboT: 0, st: 100, vx: 0, vz: 0, charge: 0, held: false, guard: 0, stun: 0, burn: 0, poison: 0, dot: 0, kx: 0, kz: 0, jumps: 0, mult: 1, soar: 0, face: u.side === 'h' && !u.second ? Math.PI / 2 : -Math.PI / 2 }); }

  function move(s, u, dx, dz, dt, speed) {
    const l = len(dx, dz);
    u.walk = l > 0.01;
    if (!u.walk) return;
    u.face = Math.atan2(dx, dz);
    const k = speed * dt * (u.slow > 0 ? 0.35 : 1) / Math.max(1, l);
    u.px += dx * k; u.pz += dz * k;
    collide(s, u);
  }
  function push(u, fromX, fromZ, power) {
    if (u.side === 'm' && boss(u)) power *= 0.2;
    const x = u.px - fromX, z = u.pz - fromZ, l = len(x, z) || 1;
    u.kx += x / l * power; u.kz += z / l * power;
  }
  const parrying = t => t.side === 'h' && t.guard > 0 && t.guard < 0.28; // defesa no tempo certo
  function stun(s, m, time) {
    if (m.side === 'h' && (m.roll > 0 || parrying(m))) return; // rolar ou aparar também evita o atordoamento
    if (m.side === 'm' && boss(m)) time *= 0.3;
    m.stun = Math.max(m.stun || 0, time);
    if (m.side === 'm' && !boss(m) && m.wind > 0) { m.wind = 0; s.combat.zones = s.combat.zones.filter(z => z.by !== m.id); }
  }
  // o herói acelera e freia em vez de ligar/desligar
  function steer(s, u, dx, dz, dt, speed, aim) {
    const l = len(dx, dz), k = l > 0.01 ? speed * (u.slow > 0 ? 0.35 : 1) / Math.max(1, l) : 0;
    const grip = Math.min(1, dt * (u.air > 0 ? 9 : 24)); // resposta quase imediata
    u.vx += (dx * k - u.vx) * grip; u.vz += (dz * k - u.vz) * grip;
    u.walk = len(u.vx, u.vz) > 1;
    if (aim) u.face = Math.atan2(aim.x - u.px, aim.z - u.pz);
    else if (l > 0.01) u.face = Math.atan2(dx, dz);
    u.px += u.vx * dt; u.pz += u.vz * dt;
    collide(s, u);
  }
  function collide(s, u) {
    const r = radius(u), flying = u.flies || (u.side === 'm' && MONSTERS[u.kind].flies);
    for (const [bx, by] of flying ? [] : s.combat.blocks) {
      const cx = bx * T + T / 2, cz = by * T + T / 2, x = u.px - cx, z = u.pz - cz, l = len(x, z) || 0.01, min = r + 0.9;
      // leve empurrão lateral para contornar o obstáculo
      if (l < min) { u.px = cx + x / l * min - z / l * 0.06; u.pz = cz + z / l * min + x / l * 0.06; }
    }
    u.px = Math.max(r, Math.min(W - r, u.px)); u.pz = Math.max(r, Math.min(H - r, u.pz));
  }

  const num = (ev, u, text, color, big) => ev.push({ t: 'num', x: u.px, z: u.pz, text, color, big, id: u.id });

  function hurt(s, t, amt, ev, crit, src) {
    if (!alive(t) || t.roll > 0) return;
    if (s.duel) amt *= 0.21 * (src && src.power || 1) * (1 + Math.max(0, (s.combat.clock || 0) - 40) / 12); // morte súbita depois de 40s // entre heróis o dano é reduzido, senão um golpe decide a rodada
    if (t.side === 'h' && t.guard > 0) {
      if (parrying(t)) {
        num(ev, t, 'APARADO!', '#7fe3ff', true); ev.push({ t: 'parry', id: t.id }); ev.push({ t: 'fx', fx: 'ice', x: t.px, z: t.pz, r: 1.5 });
        if (src) { stun(s, src, 1.8); push(src, t.px, t.pz, 10); }
        t.st = Math.min(100, t.st + 30);
        return;
      }
      amt *= 0.3; t.st -= 10; ev.push({ t: 'fx', fx: 'buff', x: t.px, z: t.pz, r: 1 });
    }
    t.hp = Math.max(0, t.hp - Math.max(1, Math.round(amt)));
    num(ev, t, (crit ? 'CRÍTICO ' : '-') + Math.max(1, Math.round(amt)), t.side === 'h' ? '#ff6b5a' : crit ? '#ffd23f' : '#fff', crit);
    ev.push({ t: 'hit', id: t.id, x: t.px, z: t.pz, crit, k: Math.min(1, amt / t.max) });
    if (!alive(t)) {
      ev.push({ t: 'die', x: t.px, z: t.pz });
      t.rev = 0;
      if (t.side === 'm' && s.combat.drops && (boss(t) || d(100) <= (t.elite ? 60 : 9))) {
        for (const h of boss(t) ? s.heroes : [null]) { // chefe: um prêmio para cada um
          const item = E.rollDrop(s, boss(t));
          if (item) s.combat.drops.push({ id: 'd' + (s.seq += 1), item, rar: ITEMS[item].rar || 1, owner: h && h.id, px: Math.max(1, Math.min(W - 1, t.px + Math.random() * 4 - 2)), pz: Math.max(1, Math.min(H - 1, t.pz + Math.random() * 4 - 2)) });
        }
      }
      if (t.side === 'm' && (t.elite || d(100) <= 35)) s.combat.orbs.push({ x: t.px, z: t.pz, life: 14 });
      s.log.push(`💥 ${t.name} caiu!`); if (s.log.length > 60) s.log.shift();
    }
  }
  function heal(t, amt, ev) {
    if (t.healLeft !== undefined) { // no duelo a cura vale metade e tem limite por rodada
      amt = Math.min(Math.round(amt * 0.5), t.healLeft); t.healLeft -= amt;
      if (amt <= 0) return;
    }
    t.hp = Math.min(t.max, t.hp + amt); num(ev, t, '+' + amt, '#7dff9a'); ev.push({ t: 'fx', fx: 'heal', x: t.px, z: t.pz, r: 1 }); }

  // Aplica o efeito de uma habilidade em um alvo (d20 contra CA, ou salvaguarda).
  function apply(s, u, ab, t, ev, base) {
    const hero = u.side === 'h';
    const sm = hero && ab.stat ? mod(u.stats[ab.stat]) : 0;
    const k = hero ? 0.9 : (s.diff === 'facil' ? 0.65 : s.diff === 'dificil' ? 1.25 : 1.05) * [0.56, 0.84, 1.02, 1.18][s.heroes.length - 1] * (s.combat.power || 1) * E.threat(s) * (boss(u) ? 1.5 : 1) * (1 + 0.08 * ((u.tier || 1) - 1));
    const dice = ab.dice[0] * (ab.scale && u.level >= 5 ? 2 : 1);
    if (ab.type === 'auto') return hurt(s, t, (roll(ab.dice[0], ab.dice[1]) + ab.plus + E.bonus(u, 'dmg')) * k, ev);
    if (ab.type === 'save') {
      const dc = hero ? 8 + (u.level >= 5 ? 3 : 2) + sm : ab.dc;
      const saved = d(20) + (t.side === 'h' ? mod(t.stats[ab.save]) : MONSTERS[t.kind].dex) >= dc;
      const total = base || roll(dice, ab.dice[1]) + E.bonus(u, 'dmg');
      if (ab.slow && !saved) { t.slow = 4; if (ab.fx === 'ice') stun(s, t, 1.6); }
      if (!saved && (ab.fx === 'fire' || ab.fx === 'meteor')) t.burn = 3;
      if (!saved && ab.fx === 'shadow' && t.side === 'm') stun(s, t, 1.2);
      return hurt(s, t, (saved ? total / 2 : total) * k * (u.mult || 1), ev, false, u);
    }
    const toHit = hero ? sm + (u.level >= 5 ? 3 : 2) + E.bonus(u, 'atk') + (u.bless ? d(4) : 0) : ab.toHit;
    const ac = t.ac + E.bonus(t, 'ac'), r = d(20), crit = r >= 20 - E.bonus(u, 'crit');
    if (!crit && (r === 1 || r + toHit < ac)) return num(ev, t, 'Errou', '#b9c2d0');
    let amt = roll(dice * (crit ? 2 : 1), ab.dice[1]) + (hero ? sm + E.bonus(u, 'dmg') + roll(E.bonus(u, 'elem'), 6) : ab.bonus * (u.elite ? 2.5 : 1));
    if (ab.sneak && E.units(s).some(o => o !== u && !isFoe(s, u, o) && alive(o) && dist(o, t) < 3.2)) amt += roll(Math.ceil(u.level / 2), 6);
    if (u.mark === t.id) amt += d(6);
    amt *= u.mult || 1;
    if (ab.fx === 'poison') t.poison = 4;
    if (hero && E.bonus(u, 'elem') && d(3) === 1) t.burn = 2;
    if (hero && ab === ABILITIES[CLASSES[u.kind].abilities[0]]) { // a cada 3 golpes seguidos, um combo
      u.combo = u.comboT > 0 ? u.combo + 1 : 1; u.comboT = 2.2;
      if (u.combo % 3 === 0) { amt *= 1.4; push(t, u.px, u.pz, 9); stun(s, t, 0.5); num(ev, u, 'COMBO x' + u.combo + '!', '#ff9a2b', true); ev.push({ t: 'fx', fx: 'fire', x: t.px, z: t.pz, r: 1 }); }
    }
    if (t.side === 'm' && TRAIT[t.kind] === 'armor' && Math.cos(Math.atan2(u.px - t.px, u.pz - t.pz) - t.face) > 0.5) { amt *= 0.65; if (Math.random() < 0.3) num(ev, t, 'bloqueou', '#c8d0e0'); }
    if (u.side === 'm' && TRAIT[u.kind] === 'drain') u.hp = Math.min(u.max, u.hp + Math.round(amt * k));
    if (t.side === 'm' && hero) { // combos em dupla
      const now = s.combat.clock || 0;
      if (t.lastBy && t.lastBy !== u.id && now - t.lastT < 1.5 && !(t.duoT > now)) { amt *= 1.35; t.duoT = now + 2.5; num(ev, t, 'EM DUPLA!', '#8fe4ff', true); ev.push({ t: 'fx', fx: 'arcane', x: t.px, z: t.pz, r: 1.5 }); }
      if (t.stun > 0 && ABILITIES && isMelee(skills(u)[0])) { amt *= 1.5; t.stun = 0; num(ev, t, 'ESTILHAÇOU!', '#bff4ff', true); ev.push({ t: 'fx', fx: 'ice', x: t.px, z: t.pz, r: 2 }); }
      if (t.burn > 0 && t.poison > 0) { // fogo + veneno explodem
        t.burn = t.poison = 0; num(ev, t, 'EXPLOSÃO TÓXICA!', '#c8ff4a', true); ev.push({ t: 'fx', fx: 'fire', x: t.px, z: t.pz, r: 4 });
        for (const o of s.combat.mons) if (alive(o) && len(o.px - t.px, o.pz - t.pz) < 4) hurt(s, o, 8 + 3 * s.level, ev);
      }
      t.lastBy = u.id; t.lastT = now;
    }
    hurt(s, t, amt * k, ev, crit, u);
    if (hero) u.ult = Math.min(100, (u.ult || 0) + 3); else if (t.side === 'h') t.ult = Math.min(100, (t.ult || 0) + 5);
    if (hero) push(t, u.px, u.pz, (u.mult || 1) * 3.5);
    const ls = E.bonus(u, 'ls');
    if (ls && u.hp < u.max) { if (u.healLeft === undefined) u.hp = Math.min(u.max, u.hp + Math.ceil(amt * ls)); else heal(u, Math.ceil(amt * 0.3 * ls), ev); }
  }

  function explode(s, u, ab, x, z, r, ev) {
    ev.push({ t: 'fx', fx: ab.fx, x, z, r });
    const base = roll(ab.dice[0], ab.dice[1]) + E.bonus(u, 'dmg');
    if (u.side === 'h') for (const b of s.combat.barrels.slice()) if (len(b.px - x, b.pz - z) <= r) boom(s, b, ev);
    for (const o of E.units(s)) if (isFoe(s, u, o) && alive(o) && len(o.px - x, o.pz - z) <= r + radius(o) && !(!s.duel && o.side === 'h' && o.air > 0.8)) { apply(s, u, ab, o, ev, base); push(o, x, z, ab.target === 'self' ? 8 : 6); }
  }

  // barril explosivo: ataque-o perto dos inimigos
  function boom(s, b, ev) {
    const i = s.combat.barrels.indexOf(b);
    if (i < 0) return;
    s.combat.barrels.splice(i, 1);
    ev.push({ t: 'fx', fx: 'meteor', x: b.px, z: b.pz, r: 4.5 });
    ev.push({ t: 'cast', id: '', fx: 'meteor', x: b.px, z: b.pz });
    for (const m of s.duel ? s.heroes : s.combat.mons) if (alive(m) && len(m.px - b.px, m.pz - b.pz) <= 4.5 + radius(m)) hurt(s, m, 18 + s.level * 6, ev);
    for (const o of s.combat.barrels.slice()) if (len(o.px - b.px, o.pz - b.pz) <= 5) boom(s, o, ev);
  }

  function nearest(list, u, max, cone) {
    let best = null, bv = Infinity;
    for (const o of list) {
      const l = dist(u, o) - radius(o);
      if (l > max) continue;
      let a = Math.atan2(o.px - u.px, o.pz - u.pz) - u.face;
      a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      if (cone && a > cone) continue;
      const v = l + a * 2; // mira assistida: prefere quem está à frente
      if (v < bv) { best = o; bv = v; }
    }
    return best;
  }

  const LINGER = { volley: { time: 2.4, every: 0.4, share: 0.34 }, tempestade: { time: 3.2, every: 0.4, share: 0.3 }, meteoros: { time: 2.6, every: 0.45, share: 0.4, spread: true }, flames: { time: 2.5, every: 0.5, share: 0.3 }, spirits: { time: 6, every: 0.8, share: 0.28, follow: true } };
  function zoneEffect(s, u, ab, x, z, r) {
    const l = LINGER[ab.base || ab.id], base = roll(ab.dice[0], ab.dice[1]) + E.bonus(u, 'dmg');
    s.combat.effects.push({ kind: ab.base || ab.id, by: u.id, x, z, r, t: l.time, next: 0.25, every: l.every, dmg: Math.max(1, base * l.share), spread: !!l.spread, follow: !!l.follow });
  }
  function effects(s, dt, ev) {
    s.combat.effects = s.combat.effects.filter(f => {
      const u = E.units(s).find(o => o.id === f.by);
      if (!u || !alive(u)) return false;
      if (f.follow) { f.x = u.px; f.z = u.pz; }
      f.t -= dt;
      if ((f.next -= dt) <= 0) {
        f.next = f.every;
        let x = f.x, z = f.z, r = f.r;
        if (f.spread) { const a = Math.random() * 6.283, q = Math.random() * f.r; x += Math.cos(a) * q; z += Math.sin(a) * q; r = 3; ev.push({ t: 'fx', fx: 'meteor', x, z, r }); }
        else ev.push({ t: 'fx', fx: ABILITIES[f.kind].fx, x, z, r: 1 });
        for (const b of s.combat.barrels.slice()) if (len(b.px - x, b.pz - z) <= r) boom(s, b, ev);
        for (const m of targets(s, u)) if (alive(m) && len(m.px - x, m.pz - z) <= r + radius(m)) {
          if (f.kind === 'flames' || f.kind === 'meteoros') m.burn = 2;
          if (f.kind === 'volley' || f.kind === 'tempestade') m.slow = 1;
          hurt(s, m, f.dmg, ev, false, u);
        }
      }
      return f.t > 0;
    });
  }

  // no duelo, habilidades de ataque e o golpe supremo avisam antes de sair: dá tempo de rolar, aparar ou interromper
  const WARN = { skill: 0.35, ult: 0.7 };
  const warns = ab => ['atk', 'save', 'auto'].includes(ab.type) && !isFreeAttack(ab);
  function begin(s, h, ab, ev) {
    if (!ab || !s.duel || !warns(ab)) return cast(s, h, ab, ev);
    if (h.windup || !ready(h, ab)) return false;
    return windup(h, { ab: ab.id, t: WARN.skill }, ab.target === 'self' ? reachOf(h, ab) : 0, ab.name, ev);
  }
  function windup(h, what, r, name, ev) {
    h.windup = what; h.wind = what.t; h.warn = r; h.charge = 0;
    ev.push({ t: 'warn', id: h.id, name });
    return true;
  }
  const calm = h => { h.windup = null; h.wind = 0; h.warn = 0; };

  function cast(s, u, ab, ev, charge) {
    if (!ab || !ready(u, ab)) return false;
    const units = E.units(s), foes = units.filter(o => isFoe(s, u, o) && alive(o)), friends = units.filter(o => !isFoe(s, u, o));
    const p = charge === undefined ? 0.45 : charge; // força da carga (0..1)
    const heavy = isMelee(ab) && p >= 0.55 && u.side === 'h' && u.st >= 20 * sta(u)[0];
    const range = reachOf(u, ab) + (heavy ? 0.9 : 0);
    const aim = u.side === 'h' && u.aim;
    let aimPoint = null;
    if (aim) {
      const dx = aim.x - u.px, dz = aim.z - u.pz, l = len(dx, dz) || 1, k = Math.min(1, Math.max(range, 6) / l);
      aimPoint = { px: u.px + dx * k, pz: u.pz + dz * k };
      u.face = Math.atan2(dx, dz);
    }
    let target = null;
    if (ab.type === 'heal' && ab.target === 'ally') {
      target = friends.filter(o => o.hp < o.max && dist(u, o) <= range).sort((a, b) => a.hp / a.max - b.hp / b.max)[0];
      if (!target) return false;
    } else if (ab.buff === 'mark') { target = nearest(foes, u, range); if (!target) return false; }
    else if (ab.type === 'auto') { target = (aimPoint && nearest(foes, aimPoint, 6)) || nearest(foes, u, range); if (!target) return false; }
    else if (ab.target === 'tile' && ab.type !== 'blink') { target = aimPoint || nearest(foes, u, range); if (!target) return false; }
    u.cd[ab.id] = cooldown(u, ab) * (heavy ? 1.6 : 1);
    // no duelo os ataques grátis dividem a recarga: alternar lâmina e arco não dobra o dano
    if (s.duel && u.side === 'h' && isFreeAttack(ab)) for (const o of skills(u)) if (o !== ab && isFreeAttack(o)) u.cd[o.id] = Math.max(u.cd[o.id] || 0, u.cd[ab.id]);
    u.mult = !chargeable(ab) || u.side !== 'h' ? 1 : isMelee(ab) ? (heavy ? 1.8 : 1) : 0.6 + 0.9 * p;
    if (heavy) u.st -= 20 * sta(u)[0];
    if (ab.slot) u.slots -= ab.slot;
    u.anim = 0.35;
    if (target && target !== u) u.face = Math.atan2(target.px - u.px, target.pz - u.pz);
    ev.push({ t: 'cast', id: u.id, fx: heavy ? 'whirl' : ab.fx, name: ab.name, x: u.px, z: u.pz, hero: u.side === 'h' });
    if (LINGER[ab.base || ab.id]) {
      const self = ab.target === 'self';
      const at = self ? u : target;
      zoneEffect(s, u, ab, at.px, at.pz, self ? range : (ab.radius + 0.4) * T * 0.8);
      return true;
    }
    if (ab.type === 'heal') {
      const amt = roll(ab.dice[0], ab.dice[1]) + (ab.stat ? mod(u.stats[ab.stat]) : 0) + (ab.lvlBonus ? u.level : 0);
      for (const o of ab.radius ? friends : [target || u]) heal(o, amt, ev);
    } else if (ab.buff === 'bless') friends.forEach(o => { o.bless = true; ev.push({ t: 'fx', fx: 'holy', x: o.px, z: o.pz, r: 1 }); });
    else if (ab.buff === 'mark') u.mark = target.id;
    else if (ab.type === 'surge') { u.haste = s.duel ? 4 : 6; u.cd = { surto: u.cd.surto }; ev.push({ t: 'fx', fx: 'buff', x: u.px, z: u.pz, r: 2 }); }
    else if (ab.type === 'blink') {
      ev.push({ t: 'fx', fx: 'shadow', x: u.px, z: u.pz, r: 1.5 });
      const jump = aimPoint ? Math.min(9, len(aimPoint.px - u.px, aimPoint.pz - u.pz)) : 8;
      u.px += Math.sin(u.face) * jump; u.pz += Math.cos(u.face) * jump; collide(s, u);
      ev.push({ t: 'fx', fx: 'shadow', x: u.px, z: u.pz, r: 1.5 });
    } else if (ab.target === 'self') explode(s, u, ab, u.px, u.pz, range, ev);
    else if (ab.dash) {
      const t = (aimPoint && nearest(foes, aimPoint, 5)) || nearest(foes, u, 14);
      if (t) {
        u.face = Math.atan2(t.px - u.px, t.pz - u.pz);
        const go = Math.max(0, dist(u, t) - radius(t) - 1.2);
        ev.push({ t: 'fx', fx: 'shadow', x: u.px, z: u.pz, r: 1.5 });
        u.px += Math.sin(u.face) * go; u.pz += Math.cos(u.face) * go; collide(s, u);
        apply(s, u, ab, t, ev);
        ev.push({ t: 'fx', fx: ab.fx, x: t.px, z: t.pz, r: 2.5 });
      }
    }
    else if (isMelee(ab)) {
      const t = nearest(foes, u, range, aim ? 1.0 : 1.5);
      if (t && !aim) u.face = Math.atan2(t.px - u.px, t.pz - u.pz);
      if (heavy) { // golpe carregado: arco largo, derruba e interrompe
        for (const o of foes) {
          let a = Math.atan2(o.px - u.px, o.pz - u.pz) - u.face;
          if (dist(u, o) - radius(o) <= range && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 1.6) { apply(s, u, ab, o, ev); push(o, u.px, u.pz, 12); stun(s, o, 0.8); }
        }
        ev.push({ t: 'fx', fx: 'buff', x: u.px + Math.sin(u.face) * 2, z: u.pz + Math.cos(u.face) * 2, r: 2.5 });
      } else if (t) apply(s, u, ab, t, ev);
      if (u.side === 'h') { u.vx += Math.sin(u.face) * 7; u.vz += Math.cos(u.face) * 7; } // passo à frente
      if (u.side === 'h') for (const b of s.combat.barrels.slice()) if (len(b.px - u.px, b.pz - u.pz) <= range + 0.5 && (b.px - u.px) * Math.sin(u.face) + (b.pz - u.pz) * Math.cos(u.face) > 0) boom(s, b, ev);
    } else {
      // com mira manual a flecha vai reto (leve correção); sem mira, busca o alvo
      const t = ab.type === 'auto' ? target : aim ? null : nearest(foes, u, range, 0.9) || nearest(foes, u, range);
      if (t && t.id) u.face = Math.atan2(t.px - u.px, t.pz - u.pz);
      const n = ab.id === 'missiles' || ab.id === 'triplo' ? 3 : 1;
      const bow = isBow(ab), speed = bow ? 24 + 20 * p : 20 + 8 * p;
      const pierce = ab.id === 'perfurante' ? 9 : chargeable(ab) && bow && p >= 0.95 ? 3 : 0;
      const blast = chargeable(ab) && !bow && p >= 0.95 ? 2.8 : 0;
      for (let i = 0; i < n; i++) s.combat.shots.push({ x: u.px, z: u.pz, a: u.face + (i - (n - 1) / 2) * (ab.type === 'auto' ? 0.9 : 0.16), tid: t && t.id, by: u.id, ab: ab.id, life: (bow ? range * (1 + p * 0.3) : range) / speed + 0.25, n, speed, pierce, blast, mult: u.mult, p, hit: [] });
    }
    return true;
  }

  function shots(s, dt, ev) {
    const units = E.units(s);
    s.combat.shots = s.combat.shots.filter(p => {
      const u = units.find(o => o.id === p.by), ab = ABILITIES[p.ab], t = units.find(o => o.id === p.tid && alive(o));
      if (!u || !ab) return false;
      if (t) { // persegue o alvo
        let a = Math.atan2(t.px - p.x, t.pz - p.z) - p.a;
        a = Math.atan2(Math.sin(a), Math.cos(a));
        p.a += Math.max(-dt * 9, Math.min(dt * 9, a));
      }
      const speed = p.speed || 16;
      p.x += Math.sin(p.a) * speed * dt; p.z += Math.cos(p.a) * speed * dt; p.life -= dt;
      u.mult = p.mult || 1;
      const hit = units.find(o => isFoe(s, u, o) && alive(o) && !(p.hit && p.hit.includes(o.id)) && !(o.side === 'h' && (o.roll > 0 || (!s.duel && o.air > 1.2))) && len(o.px - p.x, o.pz - p.z) < radius(o) + 0.5);
      const barrel = u.side === 'h' && s.combat.barrels.find(b => len(b.px - p.x, b.pz - p.z) < 0.9);
      if (barrel) { boom(s, barrel, ev); return false; }
      if (!hit && p.life > 0 && p.x > 0 && p.z > 0 && p.x < W && p.z < H) return true;
      if (ab.radius || (p.blast && (hit || p.life <= 0))) explode(s, u, ab.radius ? ab : Object.assign({}, ab, { type: 'save', save: 'dex' }), p.x, p.z, p.blast || (ab.radius + 0.3) * T * 0.8, ev);
      else if (hit) {
        if (ab.type === 'auto') hurt(s, hit, (roll(ab.dice[0], ab.dice[1]) + ab.plus + E.bonus(u, 'dmg')) / p.n, ev);
        else apply(s, u, ab, hit, ev);
        ev.push({ t: 'fx', fx: ab.fx, x: p.x, z: p.z, r: 1 });
        if (ab.id === 'ice') stun(s, hit, 1.6);
        if (p.pierce > 0) { p.pierce--; p.hit.push(hit.id); return true; }
      }
      return false;
    });
  }

  function item(s, u, id, ev) {
    const it = Object.prototype.hasOwnProperty.call(ITEMS, id) && ITEMS[id];
    if (!it || it.slot !== 'use' || !(E.count(s, id) > 0) || u.cd.item > 0) return;
    if (id === 'bomb') {
      const t = nearest(targets(s, u).filter(alive), u, 18);
      if (!t) return;
      const base = roll(3, 6);
      ev.push({ t: 'cast', id: u.id, fx: 'fire', x: u.px, z: u.pz });
      ev.push({ t: 'fx', fx: 'fire', x: t.px, z: t.pz, r: 3.5 });
      for (const m of targets(s, u)) if (alive(m) && len(m.px - t.px, m.pz - t.pz) <= 3.5 + radius(m)) hurt(s, m, base * 2, ev);
    } else if (id === 'ether') {
      if (u.slots >= u.maxSlots) return;
      u.slots = Math.min(u.maxSlots, u.slots + 2);
      ev.push({ t: 'fx', fx: 'arcane', x: u.px, z: u.pz, r: 1 });
    } else {
      if (u.hp >= u.max) return;
      heal(u, id === 'gpotion' ? roll(4, 4) + 12 : roll(2, 4) + 4, ev);
    }
    E.spend(s, id);
    u.cd.item = 3;
  }

  // Companheiros controlados pelo jogo.
  function bot(s, u, potions) {
    const foes = targets(s, u).filter(alive), down = !s.duel && s.heroes.find(h => !alive(h));
    const list = skills(u), t = nearest(foes, u, 99);
    const inp = { mx: 0, mz: 0 };
    if (!t) return inp;
    const go = (o, stop) => { if (dist(u, o) > stop) { inp.mx = o.px - u.px; inp.mz = o.pz - u.pz; } };
    for (let i = list.length - 1; i >= 0; i--) {
      const ab = list[i];
      if (!ready(u, ab) || ab.type === 'blink' || Math.random() > 0.08) continue;
      if (ab.type === 'heal' && !s.heroes.some(h => h.hp < h.max * 0.55)) continue;
      if (ab.id === 'folego' && u.hp > u.max * 0.55) continue;
      if (ab.buff === 'bless' && u.bless) continue;
      if (ab.type !== 'heal' && ab.type !== 'buff' && ab.type !== 'surge' && dist(u, t) - radius(t) > reachOf(u, ab)) continue;
      inp.skill = i; break;
    }
    const basic = list[0], range = isMelee(basic) ? 2.2 : Math.min(12, reachOf(u, basic));
    if (down && dist(u, down) < 14) go(down, 1.5); else go(t, range + radius(t) - 0.3);
    if (dist(u, t) - radius(t) <= reachOf(u, basic)) { inp.attack = true; if (!inp.mx && !inp.mz) u.face = Math.atan2(t.px - u.px, t.pz - u.pz); }
    for (const z of s.combat.zones) if (z.side === 'm' && len(u.px - z.x, u.pz - z.z) < z.r + 0.5) { inp.mx = u.px - z.x || 1; inp.mz = u.pz - z.z; if (z.t < 0.35) inp[Math.random() < 0.5 ? 'jump' : 'dodge'] = Math.random() < 0.3; }
    return inp;
  }

  function monster(s, m, dt, ev) {
    const foes = s.heroes.filter(alive);
    m.walk = false;
    if (!foes.length) return;
    const t = foes.reduce((a, b) => (dist(m, b) < dist(m, a) ? b : a));
    if (m.wind > 0) { // preparando o golpe: dá tempo de esquivar
      m.wind -= dt;
      if (m.wind <= 0) {
        const ab = ABILITIES[m.doing];
        m.anim = 0.35;
        if (ab.type !== 'atk' || ab.target === 'self') { /* a zona no chão resolve o dano */ }
        else if (ab.range > 2) s.combat.shots.push({ x: m.px, z: m.pz, a: Math.atan2(t.px - m.px, t.pz - m.pz), tid: t.id, by: m.id, ab: ab.id, life: ab.range * T / 20 + 0.4, n: 1 });
        else if (dist(m, t) - radius(m) <= (ab.range > 1 ? 3.8 : 2.2) && t.air < 0.8) apply(s, m, ab, t, ev);
      }
      return;
    }
    if (boss(m) && !m.rage && m.hp < m.max / 2) { // segunda fase
      m.rage = true; m.speed += 1;
      ev.push({ t: 'banner', text: m.name, sub: 'FASE 2: a fúria despertou!' }); ev.push({ t: 'fx', fx: 'meteor', x: m.px, z: m.pz, r: 6 });
      for (const h of s.heroes) if (alive(h) && dist(m, h) < 8) push(h, m.px, m.pz, 16);
      m.sp = 1;
    }
    if (m.rage && m.sp !== undefined) m.sp -= dt * 0.6;
    const sp = MONSTERS[m.kind].special;
    if (sp && (s.heroes.length > 1 || s.level >= 5) && (m.sp = (m.sp === undefined ? 6 : m.sp) - dt) <= 0) { // ataque especial: várias áreas de uma vez
      m.sp = m.hp < m.max / 2 ? 7 : 10;
      m.anim = 0.35;
      special(s, m, foes, sp, ev);
    }
    trait(s, m, t, dt, ev);
    const gap = dist(m, t) - radius(m);
    m.face = Math.atan2(t.px - m.px, t.pz - m.pz);
    let best = null;
    for (const id of (m.ab || MONSTERS[m.kind].ab)) {
      const ab = ABILITIES[id];
      if (m.cd[id] > 0) continue;
      const max = ab.target === 'self' ? 5 : ab.range <= 1 ? 1.9 : ab.range === 2 ? 3.4 : ab.range * T;
      if (gap <= max) { best = ab; break; }
    }
    if (best && !(m.rest > 0)) {
      const zone = best.type === 'save' || best.target === 'self';
      const rage = MONSTERS[m.kind].boss ? (m.hp < m.max / 2 ? 0.65 : 0.9) : 1; // chefes atacam mais e enfurecem
      m.cd[best.id] = (best.uses ? 7 : 1.6 + Math.random() * 0.8) * rage;
      m.rest = 1.1 * rage; m.doing = best.id;
      m.wind = zone ? 1.2 : 0.45;
      if (zone) {
        const self = best.target === 'self';
        s.combat.zones.push({ x: self ? m.px : t.px, z: self ? m.pz : t.pz, r: self ? 6 : (best.radius + 0.5) * T * 0.8, t: 1.2, max: 1.2, by: m.id, ab: best.id, side: 'm' });
      }
      return;
    }
    const ranged = ABILITIES[MONSTERS[m.kind].ab[0]].range > 2 && !MONSTERS[m.kind].boss;
    const want = ranged ? 9 : 1.4;
    if (gap > want) move(s, m, t.px - m.px, t.pz - m.pz, dt, MONSTERS[m.kind].speed * 0.75);
    else if (ranged && gap < 5) { move(s, m, m.px - t.px, m.pz - t.pz, dt, MONSTERS[m.kind].speed * 0.45); m.face = Math.atan2(t.px - m.px, t.pz - m.pz); }
  }

  // golpe supremo: enche lutando e vale um golpe enorme por classe
  const ULT = { guerreiro: ['Juramento de Aço', 'meteor'], mago: ['Apocalipse Arcano', 'arcane'], ladino: ['Mil Sombras', 'shadow'], clerigo: ['Julgamento Divino', 'holy', true], patrulheiro: ['Dilúvio de Flechas', 'arrow'], barbaro: ['Cólera do Titã', 'meteor'], bardo: ['Sinfonia Final', 'holy', true], druida: ['Despertar da Floresta', 'poison', true], valquiria: ['Fúria de Valhala', 'holy'] };
  function ultimate(s, h, ev, go) {
    if (!(h.ult >= 100)) return;
    const [name, fx, heals] = ULT[h.kind];
    if (s.duel && !go) { if (!h.windup) windup(h, { ult: true, t: WARN.ult }, 13, name, ev); return; }
    h.ult = 0; h.anim = 0.35;
    ev.push({ t: 'banner', text: name, sub: h.name });
    ev.push({ t: 'fx', fx, x: h.px, z: h.pz, r: 10 });
    for (const m of targets(s, h)) if (alive(m) && dist(h, m) <= 13) {
      ev.push({ t: 'fx', fx, x: m.px, z: m.pz, r: 2 });
      stun(s, m, 1.5); push(m, h.px, h.pz, 9);
      hurt(s, m, Math.round((22 + 9 * s.level) * (boss(m) ? 1.4 : 1)), ev, true, h);
    }
    if (heals) for (const o of s.duel ? [h] : s.heroes) if (alive(o)) heal(o, Math.round(o.max * 0.5), ev);
  }

  // baús e armadilhas da arena
  function hazards(s, dt, ev) {
    const c = s.combat;
    for (const chest of c.chests || []) {
      const h = !chest.open && s.heroes.find(q => alive(q) && len(q.px - chest.px, q.pz - chest.pz) < 1.6);
      if (!h) continue;
      chest.open = true;
      const roll = Math.random(), gold = 25 + 8 * s.level;
      if (roll < 0.6) { h.gold += gold; num(ev, h, '+' + gold + ' ouro', '#ffd23f', true); }
      else if (roll < 0.85) { s.potions++; num(ev, h, '+1 poção', '#7dffa0', true); }
      else { s.items.bomb = (s.items.bomb || 0) + 1; num(ev, h, '+1 frasco', '#ff9a2b', true); }
      s.opened = (s.opened || 0) + 1;
      ev.push({ t: 'fx', fx: 'holy', x: chest.px, z: chest.pz, r: 2 });
    }
    for (const trap of c.traps || []) {
      trap.t = (trap.t + dt) % 4;
      const up = trap.t > 2.8;
      if (up && !trap.up) for (const u of E.units(s)) if (alive(u) && !(u.flies || (u.side === 'm' && MONSTERS[u.kind].flies)) && !(u.air > 0.6) && !(u.roll > 0) && len(u.px - trap.px, u.pz - trap.pz) < 2) hurt(s, u, u.side === 'h' ? 3 + Math.floor(s.level / 3) : 10 + 3 * s.level, ev);
      trap.up = up;
    }
  }

  // cada tipo luta de um jeito
  const TRAIT = { lobo: 'lunge', infernal: 'lunge', orc: 'lunge', espectro: 'blink', diabrete: 'blink', morcego: 'drain', xama: 'healer', guarda: 'armor', golem: 'armor', gargula: 'armor' };
  function trait(s, m, t, dt, ev) {
    const kind = TRAIT[m.kind];
    if (!kind || kind === 'armor' || kind === 'drain' || (m.tc = (m.tc === undefined ? 2 + Math.random() * 3 : m.tc) - dt) > 0) return;
    const gap = dist(m, t);
    m.tc = 5 + Math.random() * 2;
    if (kind === 'lunge' && gap > 3 && gap < 9) { m.kx += (t.px - m.px) / gap * 16; m.kz += (t.pz - m.pz) / gap * 16; ev.push({ t: 'fx', fx: 'slash', x: m.px, z: m.pz, r: 1.5 }); }
    else if (kind === 'blink' && gap > 4) {
      ev.push({ t: 'fx', fx: 'shadow', x: m.px, z: m.pz, r: 1.5 });
      m.px = t.px - Math.sin(t.face) * 2.2; m.pz = t.pz - Math.cos(t.face) * 2.2; collide(s, m);
      ev.push({ t: 'fx', fx: 'shadow', x: m.px, z: m.pz, r: 1.5 });
    } else if (kind === 'healer') {
      const hurtOne = s.combat.mons.filter(q => alive(q) && q.hp < q.max * 0.8).sort((a, b) => a.hp / a.max - b.hp / b.max)[0];
      if (hurtOne) { m.anim = 0.35; heal(hurtOne, Math.round(hurtOne.max * 0.12), ev); }
    } else m.tc = 1;
  }

  // golpe especial de cada chefe: desenho próprio das áreas de perigo
  function special(s, m, foes, ab, ev) {
    const hard = m.hp < m.max / 2, t = foes[Math.floor(Math.random() * foes.length)];
    const toward = Math.atan2(t.px - m.px, t.pz - m.pz);
    const zone = (x, z, delay, r) => s.combat.zones.push({ x, z, r: r || 2.6, t: delay, max: delay, by: m.id, ab, side: 'm' });
    const line = (angle, n, delay) => { for (let i = 1; i <= n; i++) zone(m.px + Math.sin(angle) * i * 3.6, m.pz + Math.cos(angle) * i * 3.6, delay + i * 0.14); };
    const ring = (radius, n, delay) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283; zone(m.px + Math.sin(a) * radius, m.pz + Math.cos(a) * radius, delay); } };
    const rain = n => { for (let i = 0; i < n; i++) { const q = foes[i % foes.length], off = i < foes.length ? 0 : 10; zone(q.px + (Math.random() - 0.5) * off, q.pz + (Math.random() - 0.5) * off, 1.4 + i * 0.18, 3); } };
    const patterns = {
      gruk: () => { ring(5, 7, 1.4); if (hard) ring(10, 12, 2.2); },
      aracne: () => {
        rain(hard ? 4 : 2);
        if (s.combat.mons.filter(q => alive(q) && q.brood).length < 3) { // chama filhotes
          const hp = Math.max(8, Math.round(m.max * 0.04));
          s.combat.mons.push({ id: 's' + (s.seq += 1), side: 'm', kind: 'aranha', name: 'Filhote', brood: true, hp, max: hp, ac: 11, speed: 6, used: {}, cd: {}, level: 1, x: 0, y: 0, px: m.px + 2, pz: m.pz + 2, wind: 0, rest: 1.5, face: -1.57, kx: 0, kz: 0, vx: 0, vz: 0, dot: 0 });
        }
      },
      ossos: () => { line(toward, 6, 1.1); if (hard) { line(toward + 0.6, 6, 1.5); line(toward - 0.6, 6, 1.5); } },
      colosso: () => { const g = dist(m, t) || 1; m.kx += (t.px - m.px) / g * 22; m.kz += (t.pz - m.pz) / g * 22; zone(t.px, t.pz, 1.2, 5); if (hard) ring(8, 8, 2); },
      hidra: () => { for (const a of hard ? [-0.7, -0.35, 0, 0.35, 0.7] : [-0.4, 0, 0.4]) line(toward + a, 4, 1.3); },
      cavaleiro: () => { for (let k = 0; k < 4; k++) line(toward + k * 1.571, 5, 1.2); if (hard) for (let k = 0; k < 4; k++) line(toward + 0.785 + k * 1.571, 5, 2.2); },
      necro: () => { ring(6, 8, 1.4); rain(hard ? 3 : 1); },
      dragao: () => { for (const a of [-0.3, 0, 0.3]) line(toward + a, 6, 1.4); if (hard) rain(3); },
      rei: () => { const i = (m.turn = (m.turn || 0) + 1) % 3; if (i === 0) { ring(5, 8, 1.3); ring(10, 14, 2); } else if (i === 1) for (let k = 0; k < 6; k++) line(toward + k * 1.047, 5, 1.3); else rain(hard ? 8 : 5); },
    };
    (patterns[m.kind] || (() => rain(hard ? 5 : 3)))();
    if (m.rage && (m.alt = !m.alt)) rain(3);
    ev.push({ t: 'fx', fx: ABILITIES[ab].fx, x: m.px, z: m.pz, r: 3 });
  }

  // companheiros lutam ao lado do dono
  function pets(s, dt, ev) {
    for (const h of s.heroes) {
      if (!h.pet || !alive(h)) continue;
      const tx = h.px - Math.sin(h.face) * 1.8 + 1, tz = h.pz - Math.cos(h.face) * 1.8, go = Math.min(1, dt * 4);
      h.ppx += (tx - h.ppx) * go; h.ppz += (tz - h.ppz) * go;
      if ((h.pt = (h.pt || 1) - dt) > 0) continue;
      const t = nearest(targets(s, h).filter(alive), h, 99);
      if (h.pet === 'fada') { h.pt = 6; if (h.hp < h.max) heal(h, Math.ceil(h.max * 0.1), ev); continue; }
      if (!t || dist(h, t) > 12) { h.pt = 0.4; continue; }
      if (h.pet === 'lobo') { h.pt = 1.5; h.ppx = t.px - 1; h.ppz = t.pz; ev.push({ t: 'fx', fx: 'slash', x: t.px, z: t.pz, r: 1.2 }); hurt(s, t, 5 + 3 * s.level, ev, false, h); }
      else { h.pt = 3.2; ev.push({ t: 'fx', fx: 'fire', x: t.px, z: t.pz, r: 3 }); for (const o of targets(s, h)) if (alive(o) && len(o.px - t.px, o.pz - t.pz) < 3) hurt(s, o, 7 + 3 * s.level, ev, false, h); }
    }
  }

  const wetAt = (c, u) => (c.water || []).find(r => u.px > r.x && u.px < r.x + r.w && u.pz > r.z && u.pz < r.z + r.h);

  // vila: andar, conversar e atravessar o portal
  function town(s, dt, inputs, ev) {
    const c = s.combat, humans = s.heroes.filter(h => !h.ai), lead = humans[0] || s.heroes[0];
    c.clock = (c.clock || 0) + dt;
    for (const h of s.heroes) {
      init(h);
      for (const k in h.cd) h.cd[k] -= dt;
      h.roll = Math.max(0, (h.roll || 0) - dt); h.soar -= dt;
      if (h.flies) h.air = h.soar > 0 ? Math.min(2.6, h.air + dt * 9) : Math.max(0, h.air - dt * 7);
      else if (h.air > 0 || h.vy > 0) { h.air = Math.max(0, h.air + h.vy * dt); h.vy = h.air > 0 ? h.vy - 30 * dt : 0; }
      let inp = inputs[h.id] || {};
      if (h.ai) inp = h !== lead && dist(h, lead) > 3 ? { mx: lead.px - h.px, mz: lead.pz - h.pz } : {};
      if (inp.jump) { if (h.flies) h.soar = 2.2; else if (h.air === 0) h.vy = 11; }
      steer(s, h, inp.mx || 0, inp.mz || 0, dt, h.speed * 1.72 * (inp.sprint ? 1.5 : 1) * pace(h));
      h.ppx += (h.px - 1.6 - h.ppx) * Math.min(1, dt * 4); h.ppz += (h.pz + 0.8 - h.ppz) * Math.min(1, dt * 4);
      const npc = c.npcs.find(n => len(h.px - n.px, h.pz - n.pz) < 3);
      h.near = npc ? npc.tab : null;
      h.atGate = !h.ai && len(h.px - c.gate.px, h.pz - c.gate.pz) < 2.4 ? (h.atGate || 0) + dt : 0;
    }
    if (humans.some(h => h.atGate > 0.8) || (!humans.length && c.clock > 0.5)) E.leaveTown(s, ev);
    return ev;
  }
  const pace = h => ({ cavalo: 1.35, javali: 1.2, grifo: 1.15, dragaom: 1.35, unicornio: 1.4, fenrir: 1.45 }[h.mount] || 1);

  // desfecho: alguns instantes em câmera lenta antes de fechar, para o golpe final e a queda aparecerem
  const OUTRO = { duel: 2.4, fight: 1.8 };
  const over = s => (s.duel ? s.heroes.some(h => !alive(h)) : (!s.combat.mons.some(alive) && !s.combat.reserve.length) || !s.heroes.some(alive));
  const conclude = (s, ev) => (s.duel ? E.duelCheck(s, ev) : E.finish(s, ev));
  function outro(s, dt, ev) {
    const c = s.combat, slow = dt * (c.over > (s.duel ? OUTRO.duel : OUTRO.fight) - 0.8 ? 0.35 : 1);
    for (const u of E.units(s)) { // só termina o movimento em curso: ninguém age nem se machuca
      Object.assign(u, { walk: false, wind: 0, warn: 0, guard: 0, charge: 0, stun: 0 });
      u.anim = Math.max(0, u.anim - slow); u.roll = Math.max(0, (u.roll || 0) - slow); u.air = Math.max(0, (u.air || 0) - slow * 8);
      if (Math.abs(u.kx) + Math.abs(u.kz) > 0.2) { u.px += u.kx * slow; u.pz += u.kz * slow; const drag = Math.pow(0.002, slow); u.kx *= drag; u.kz *= drag; collide(s, u); }
    }
    if ((c.over -= dt) <= 0) conclude(s, ev);
    return ev;
  }

  // inputs: { idDoHeroi: { mx, mz, attack, skill, jump, potion } }
  function tick(s, dt, inputs) {
    const ev = [], c = s.combat;
    if (!s.action || s.phase !== 'combat' || !c) return ev;
    if (c.town) return town(s, dt, inputs, ev);
    if (c.over !== undefined) return outro(s, dt, ev);
    const before = E.units(s).map(u => [u, u.px, u.pz]);
    for (const u of E.units(s)) {
      init(u);
      for (const k in u.cd) u.cd[k] -= dt;
      u.anim = Math.max(0, u.anim - dt); u.roll = Math.max(0, (u.roll || 0) - dt); u.comboT -= dt; u.haste -= dt; u.slow -= dt; u.rest -= dt;
      if (u.flies && !u.slam) { u.soar -= dt; u.air = u.soar > 0 ? Math.min(2.6, u.air + dt * 9) : Math.max(0, u.air - dt * 7); u.vy = 0; }
      else if (u.air > 0 || u.vy > 0) { u.air = Math.max(0, u.air + u.vy * dt); u.vy = u.air > 0 ? u.vy - 30 * dt : 0; }
    }
    for (const h of s.heroes) {
      if (!alive(h)) { // um aliado por perto reanima
        const near = !s.duel && s.heroes.some(o => o !== h && alive(o) && dist(o, h) < 2.5);
        h.rev = near ? h.rev + dt * (s.heroes.some(o => o.kind === 'clerigo' && alive(o) && dist(o, h) < 2.5) ? 2 : 1) : 0;
        if (h.rev > 2.5) { h.rev = 0; heal(h, Math.ceil(h.max * 0.3), ev); ev.push({ t: 'revive' }); }
        continue;
      }
      if (h.maxSlots && h.slots < h.maxSlots && (h.regen += dt) > 9) { h.regen = 0; h.slots++; }
      const inp = h.ai ? bot(s, h) : inputs[h.id] || {};
      h.aim = !h.ai && inp.aim ? inp.aim : null;
      if (s.duel && h.stun > 0) { h.stun -= dt; h.walk = false; h.charge = 0; h.held = false; h.guard = 0; calm(h); continue; }
      h.stun = 0;
      // fôlego: rolar, correr, defender e golpes pesados
      const [cost, regen, pause] = sta(h);
      const busy = !!h.windup, guarding = !!inp.guard && h.st > 5 && h.air === 0 && !busy;
      h.guard = guarding ? h.guard + dt : 0;
      const moving = !!(inp.mx || inp.mz), sprint = !!inp.sprint && moving && h.st > 2 && !guarding;
      if (h.st < h.lastSt) h.stWait = pause * 0.5; // só esforços bruscos pausam a recuperação // gastou: demora a voltar
      h.stWait = (h.stWait || 0) - dt;
      if (h.stWait <= 0) h.st = Math.min(100, h.st + regen * dt * (guarding || sprint ? 0.4 : 1));
      if (guarding) h.st -= 9 * cost * dt; else if (sprint) h.st -= 24 * cost * dt;
      h.lastSt = h.st;
      if (inp.dodge && !(h.cd.dodge > 0) && h.st >= 25 * cost) { // rolamento: rápido e invulnerável
        h.cd.dodge = 0.7; h.roll = 0.32; h.st -= 25 * cost; h.charge = 0; calm(h); // rolar cancela o golpe preparado
        if (moving) h.face = h.rollDir = Math.atan2(inp.mx, inp.mz); else h.rollDir = h.face;
        ev.push({ t: 'jump', id: h.id });
      }
      if (h.roll > 0) { h.vx = Math.sin(h.rollDir) * 24; h.vz = Math.cos(h.rollDir) * 24; h.px += h.vx * dt; h.pz += h.vz * dt; collide(s, h); }
      else steer(s, h, inp.mx || 0, inp.mz || 0, dt, h.speed * 1.72 * pace(h) * (busy ? 0.5 : sprint ? 1.5 : guarding ? 0.4 : h.charge > 0.2 ? 0.55 : 1), busy || h.charge > 0 || inp.attack ? h.aim : null);
      if (h.flies) { // voadores: Espaço sobe e fica fora do alcance dos golpes no chão
        if (inp.jump && h.st >= 30 * cost && !(h.soar > 0)) { h.soar = 2.2; h.st -= 30 * cost; ev.push({ t: 'jump', id: h.id }); }
      }
      else if (inp.jump && h.air === 0) { h.vy = 11; h.jumps = 1; ev.push({ t: 'jump', id: h.id }); }
      else if (inp.jump && h.jumps === 1) { h.vy = 10; h.air = Math.max(h.air, 0.05); h.jumps = 2; ev.push({ t: 'jump', id: h.id }); ev.push({ t: 'fx', fx: 'arcane', x: h.px, z: h.pz, r: 1 }); }
      if ((h.mount === 'javali' || h.mount === 'fenrir') && sprint && (h.tramp = (h.tramp || 0) - dt) <= 0) for (const m of targets(s, h)) if (alive(m) && dist(h, m) - radius(m) < 1.4) { h.tramp = 1; hurt(s, m, 6 + 3 * s.level, ev, false, h); push(m, h.px, h.pz, 14); if (h.mount === 'fenrir') { stun(s, m, 1.2); ev.push({ t: 'fx', fx: 'ice', x: m.px, z: m.pz, r: 2 }); } }
      if (h.mount === 'unicornio' && (h.aura = (h.aura === undefined ? 6 : h.aura) - dt) <= 0) { h.aura = 7; for (const o of s.duel ? [h] : s.heroes) if (alive(o) && o.hp < o.max && dist(h, o) < 8) heal(o, Math.ceil(o.max * 0.08), ev); }
      if (h.mount === 'dragaom' && (h.aura = (h.aura === undefined ? 4 : h.aura) - dt) <= 0) { const t = nearest(targets(s, h).filter(alive), h, 99); h.aura = t && dist(h, t) < 12 ? 4 : 0.5; if (h.aura === 4) { ev.push({ t: 'fx', fx: 'fire', x: t.px, z: t.pz, r: 3.5 }); for (const o of targets(s, h)) if (alive(o) && len(o.px - t.px, o.pz - t.pz) < 3.5) { hurt(s, o, 10 + 4 * s.level, ev, false, h); o.burn = 3; } } }
      for (const q of c.drops || []) if (!q.gone && (!q.owner || q.owner === h.id) && len(h.px - q.px, h.pz - q.pz) < 1.5) { q.gone = true; num(ev, h, E.pickup(s, h, q.item), '#ffd23f', true); ev.push({ t: 'fx', fx: 'holy', x: q.px, z: q.pz, r: 1.5 }); ev.push({ t: 'pickup' }); }
      const list = skills(h), basic = list[0];
      if (h.windup) {
        h.wind = h.windup.t -= dt;
        if (h.windup.t <= 0) { const q = h.windup; calm(h); if (q.ult) ultimate(s, h, ev, true); else cast(s, h, ABILITIES[q.ab], ev); }
      } else if (Number.isInteger(inp.skill)) begin(s, h, list[inp.skill], ev);
      h.ult = Math.min(100, (h.ult || 0) + dt * 0.7);
      if (inp.ult || (h.ai && h.ult >= 100 && targets(s, h).some(m => alive(m) && dist(h, m) < 11))) ultimate(s, h, ev);
      if (h.windup) h.held = !!inp.attack; // preparando: sem golpe comum
      else if (h.ai) { if (inp.attack && !(h.anim > 0)) cast(s, h, basic, ev, chargeable(basic) && !isMelee(basic) ? 0.5 : 0); }
      else {
        const press = !!inp.attack && !h.held, release = !inp.attack && h.held;
        h.held = !!inp.attack;
        if (isMelee(basic)) { // toque = golpe; segurar e soltar = golpe pesado
          if (press && h.air > 0.7 && h.st >= 15 * cost) { h.slam = true; h.soar = 0; h.vy = -22; h.st -= 15 * cost; }
          else if (press) cast(s, h, basic, ev, 0);
          if (inp.attack) h.charge += dt / FULL;
          if (release) { if (h.charge >= 0.55) { delete h.cd[basic.id]; cast(s, h, basic, ev, Math.min(1, h.charge)); } h.charge = 0; }
        } else if (chargeable(basic)) { // arco/cajado: tensiona e solta
          if (inp.attack && !(h.cd[basic.id] > 0)) { const before = h.charge; h.charge = Math.min(1, h.charge + dt / FULL * (h.haste > 0 ? 1.8 : 1 + E.bonus(h, 'aspd'))); if (before < 1 && h.charge >= 1) ev.push({ t: 'fx', fx: 'buff', x: h.px, z: h.pz, r: 1 }); }
          else if (!inp.attack && h.charge > 0) { cast(s, h, basic, ev, h.charge); h.charge = 0; }
        } else if (inp.attack && !(h.anim > 0)) cast(s, h, basic, ev);
      }
      if (h.slam && h.air === 0) { // ataque aéreo
        h.slam = false;
        ev.push({ t: 'fx', fx: 'meteor', x: h.px, z: h.pz, r: 3.5 });
        h.mult = 1.25;
        for (const m of targets(s, h)) if (alive(m) && dist(h, m) - radius(m) <= 3.5) { apply(s, h, basic, m, ev); push(m, h.px, h.pz, 11); stun(s, m, 0.7); }
      }
      if (inp.item) item(s, h, inp.item, ev);
    }
    for (const m of E.units(s)) { // empurrões e dano contínuo
      if (Math.abs(m.kx) + Math.abs(m.kz) > 0.2) { m.px += m.kx * dt; m.pz += m.kz * dt; const drag = Math.pow(0.002, dt); m.kx *= drag; m.kz *= drag; collide(s, m); }
      if (!alive(m) || !(m.burn > 0 || m.poison > 0)) continue;
      m.burn -= dt; m.poison -= dt;
      if ((m.dot += dt) >= 0.6) {
        m.dot = 0;
        const amt = m.side === 'h' ? 1 : (m.burn > 0 ? 2 : 0) + (m.poison > 0 ? 3 : 0) + Math.floor(s.level / 2);
        if (amt) { ev.push({ t: 'fx', fx: m.burn > 0 ? 'fire' : 'poison', x: m.px, z: m.pz, r: 1 }); m.hp = Math.max(m.side === 'h' ? 1 : 0, m.hp - amt); num(ev, m, '-' + amt, m.burn > 0 ? '#ff9a2b' : '#9cf24a'); if (!alive(m)) ev.push({ t: 'die', x: m.px, z: m.pz }); }
      }
    }
    for (const m of c.mons) { if (!alive(m)) continue; if (m.stun > 0) { m.stun -= dt; m.walk = false; } else monster(s, m, dt, ev); }
    pets(s, dt, ev);
    shots(s, dt, ev);
    c.drops = (c.drops || []).filter(q => !q.gone);
    for (const [u, x, z] of before) { // água atrasa, lava queima
      if (!alive(u) || u.air > 0.5 || u.flies || (u.side === 'm' && MONSTERS[u.kind].flies)) continue;
      const r = wetAt(c, u);
      if (!r) continue;
      u.px = x + (u.px - x) * 0.55; u.pz = z + (u.pz - z) * 0.55;
      if (r.k === 'lava' && (u.lavaT = (u.lavaT || 0) - dt) <= 0) { u.lavaT = 0.8; hurt(s, u, u.side === 'h' ? 2 + Math.floor(s.level / 3) : 6 + 2 * s.level, ev); }
    }
    effects(s, dt, ev);
    hazards(s, dt, ev);
    c.clock = (c.clock || 0) + dt;
    if (c.clock > 25 && !c.evolved) { // o mais forte dos sobreviventes evolui no meio da luta
      const m = c.mons.filter(q => alive(q) && !boss(q) && (q.tier || 1) < 3).sort((a, b) => b.hp - a.hp)[0];
      if (m) { c.evolved = true; E.evolveMonster(m, (m.tier || 1) + 1); ev.push({ t: 'banner', text: m.name, sub: 'O inimigo evoluiu!' }); ev.push({ t: 'fx', fx: 'shadow', x: m.px, z: m.pz, r: 3 }); }
    }
    const chief = c.mons.find(m => boss(m) && alive(m));
    if (chief && !c.summoned && chief.hp < chief.max * 0.55 && (s.heroes.length > 1 || s.level >= 7)) { // chefe ferido chama reforços
      c.summoned = true;
      const hp = Math.round(chief.max * 0.05);
      [8, 16].forEach((pz, i) => c.mons.push({ id: 's' + i, side: 'm', kind: MONSTERS[chief.kind].minion || 'esqueleto', name: 'Servo do Chefe', hp, max: hp, ac: 12, speed: 5, used: {}, level: 1, x: 0, y: 0, px: W - 3, pz, wind: 0, rest: 1, face: -1.57, kx: 0, kz: 0, vx: 0, vz: 0, dot: 0 }));
      ev.push({ t: 'banner', text: chief.name, sub: 'Chama seus servos!' });
    }
    c.zones = c.zones.filter(z => {
      const u = c.mons.find(m => m.id === z.by);
      if (!u || !alive(u)) return false;
      if ((z.t -= dt) > 0) return true;
      const ab = ABILITIES[z.ab];
      explode(s, u, ab, z.x, z.z, z.r, ev);
      return false;
    });
    c.orbs = c.orbs.filter(o => {
      const h = s.heroes.find(q => alive(q) && q.hp < q.max && len(q.px - o.x, q.pz - o.z) < 1.6);
      if (h) heal(h, Math.ceil(h.max * 0.2), ev);
      return !h && (o.life -= dt) > 0;
    });
    if (c.reserve.length && !c.mons.some(alive)) { // segunda onda
      for (const m of c.reserve) { c.mons.push(m); ev.push({ t: 'fx', fx: 'shadow', x: m.px, z: m.pz, r: 3 }); }
      c.reserve = [];
      ev.push({ t: 'banner', text: '⚠️ Reforços!', sub: 'Uma segunda onda chegou' });
    }
    if (over(s)) {
      c.over = s.duel ? OUTRO.duel : OUTRO.fight;
      const up = s.heroes.filter(alive);
      ev.push({ t: 'banner', text: s.duel ? (up[0] ? up[0].name : 'Empate') : up.length ? 'Vitória!' : 'Derrota', sub: 'Golpe final' });
    }
    return ev;
  }

  // Dados enviados pelo servidor a cada quadro.
  function snapshot(s) {
    const pick = u => ({ id: u.id, px: u.px, pz: u.pz, face: u.face, hp: u.hp, anim: u.anim, air: u.air, walk: u.walk, slots: u.slots, cd: u.cd, rev: u.rev, wind: u.wind, warn: u.warn, roll: u.roll, st: u.st, charge: u.charge, guard: u.guard, stun: u.stun, burn: u.burn, poison: u.poison, kind: u.kind, name: u.name, max: u.max, side: u.side, elite: u.elite, tier: u.tier, evo: u.evo, flies: u.flies, ult: u.ult, gold: u.gold, rage: u.rage, pet: u.pet, mount: u.mount, ppx: u.ppx, ppz: u.ppz, near: u.near });
    return { id: s.combat.id, potions: s.potions, items: s.items, units: E.units(s).map(pick), shots: s.combat.shots, zones: s.combat.zones, orbs: s.combat.orbs, barrels: s.combat.barrels, effects: s.combat.effects, chests: s.combat.chests, traps: s.combat.traps, drops: s.combat.drops };
  }

  G.World = { STAMINA, ULT, tick, snapshot, skills, ready, cooldown, chargeable, isBow, isMelee, W, H, T };
})(typeof module !== 'undefined' ? module.exports : window);
