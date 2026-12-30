#!/usr/bin/env node
// Simulador de Coroa de Cinzas: joga todos os modos sem navegador e confere o estado a cada passo.
// Não altera o código do jogo. `node tools/sim.js --ajuda` mostra as opções.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const ROOT = path.join(__dirname, '..');
const D = require(path.join(ROOT, 'public/data.js')).DATA;
const { Engine: E } = require(path.join(ROOT, 'public/engine.js'));
const { World } = require(path.join(ROOT, 'public/world.js'));
const { CLASSES, ITEMS, ABILITIES, MONSTERS, CAMPAIGN, TALENTS, EVOS, PETS, MOUNTS } = D;
const KINDS = Object.keys(CLASSES);
const DT = 1 / 60;
const MODES = ['turnos', 'acao', 'arena', 'duelo'];
const PHASES = ['scene', 'result', 'shop', 'rest', 'combat', 'defeat', 'end', 'draft', 'duelend'];

// ---------- sorteio reproduzível ----------
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const int = n => Math.floor(Math.random() * n);
const pick = list => list[int(list.length)];
const chance = p => Math.random() < p;

// ---------- verificações de estado ----------
function checker(run) {
  const seen = new Set();
  const fail = (code, msg) => {
    if (seen.has(code)) return;
    seen.add(code);
    run.problems.push({ code, msg, seed: run.seed, mode: run.mode, step: run.step });
  };
  const num = (code, v, min, max, what) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return fail(code + ':nan', `${what} não é um número (${v})`);
    if (v < min - 1e-6 || v > max + 1e-6) fail(code, `${what} = ${+v.toFixed(2)}, esperado entre ${min} e ${max}`);
  };
  return function check(s) {
    if (!PHASES.includes(s.phase)) fail('fase', `fase desconhecida "${s.phase}"`);
    num('level', s.level, 1, D.XP.length, 'nível do grupo');
    num('xp', s.xp, 0, 1e9, 'experiência');
    num('potions', s.potions, 0, 999, 'poções');
    for (const k in s.items) num('item-' + k, s.items[k], 0, 999, 'estoque de ' + k);
    for (const b of s.bag) if (!ITEMS[b.id]) fail('mochila', `item inexistente na mochila: ${b.id}`);
    const c = s.combat;
    if (s.phase === 'combat' && !c) return fail('sem-combate', 'fase de combate sem dados de combate');
    const town = !!(c && c.town);
    for (const h of s.heroes) {
      const w = `${h.kind}`;
      num('hero-max', h.max, 1, 1e6, `vida máxima (${w})`);
      num('hero-hp', h.hp, 0, h.max, `vida (${w})`);
      num('hero-maxslots', h.maxSlots, 0, 40, `magias máximas (${w})`);
      num('hero-slots', h.slots, 0, h.maxSlots, `magias (${w})`);
      num('gold', h.gold, 0, 1e7, `ouro (${w})`);
      num('speed', h.speed, 1, 30, `movimento (${w})`);
      for (const id of h.known) if (!ABILITIES[id]) fail('habilidade', `habilidade inexistente: ${id}`);
      for (const id of h.talents) if (!TALENTS[id]) fail('talento', `talento inexistente: ${id}`);
      for (const slot in h.gear) if (!ITEMS[h.gear[slot]] || ITEMS[h.gear[slot]].slot !== slot) fail('gear-' + slot, `equipamento inválido em ${slot}: ${h.gear[slot]}`);
      if (h.pet && !Object.prototype.hasOwnProperty.call(PETS, h.pet)) fail('pet', `pet inválido: ${h.pet}`);
      if (h.mount && !Object.prototype.hasOwnProperty.call(MOUNTS, h.mount)) fail('mount', `montaria inválida: ${h.mount}`);
    }
    if (!c || s.phase !== 'combat') return;
    const units = E.units(s);
    const ids = new Set();
    for (const u of units) {
      if (ids.has(u.id)) fail('id-repetido', `duas unidades com o id ${u.id}`);
      ids.add(u.id);
      if (u.side === 'm') { num('mon-max', u.max, 1, 1e8, `vida máxima (${u.kind})`); num('mon-hp', u.hp, 0, u.max, `vida (${u.kind})`); }
      if (s.action) {
        num('px', u.px, -0.5, 36.5, `posição x (${u.kind})`);
        num('pz', u.pz, -0.5, 24.5, `posição z (${u.kind})`);
        if (u.st !== undefined && u.side === 'h') num('stamina', u.st, -15, 100, `fôlego (${u.kind})`);
        if (u.ult !== undefined && u.side === 'h') num('ult', u.ult, 0, 100, `barra suprema (${u.kind})`);
        if (u.healLeft !== undefined) num('healLeft', u.healLeft, 0, u.max, `cura restante no duelo (${u.kind})`);
      } else if (!town) {
        num('x', u.x, 0, D.W - 1, `casa x (${u.kind})`);
        num('y', u.y, 0, D.H - 1, `casa y (${u.kind})`);
      }
    }
    if (!s.action) {
      const busy = new Map();
      for (const u of units) if (u.hp > 0) { const k = u.x + ',' + u.y; if (busy.has(k)) fail('sobrepostos', `${busy.get(k)} e ${u.kind} na mesma casa`); busy.set(k, u.kind); }
      if (!c.order.length || !E.current(s)) fail('turno', 'ordem de turnos sem unidade atual');
    }
  };
}

// ---------- pilotos ----------
// "bot": a IA do próprio jogo (heroi.ai = true). "humano": comandos como os de um jogador.
function humanInput(s, h, mem) {
  const foes = (s.duel ? s.heroes.filter(o => o !== h) : s.combat.mons).filter(o => o.hp > 0);
  if (!foes.length) return {};
  const dist = o => Math.hypot(o.px - h.px, o.pz - h.pz);
  const t = foes.reduce((a, b) => (dist(b) < dist(a) ? b : a));
  const m = mem[h.id] || (mem[h.id] = { hold: 0, side: chance(0.5) ? 1 : -1, think: 0, block: 0 });
  const list = World.skills(h), basic = list[0], melee = World.isMelee(basic);
  const gap = dist(t), dx = t.px - h.px, dz = t.pz - h.pz, l = gap || 1;
  // mira antecipando o alvo (projétil a ~24 u/s), com o erro de uma mão humana
  const lead = melee ? 0 : (gap / 24) * (0.6 + Math.random() * 0.6);
  const inp = { mx: 0, mz: 0, aim: { x: t.px + (t.vx || 0) * lead + (Math.random() - 0.5) * 1.2, z: t.pz + (t.vz || 0) * lead + (Math.random() - 0.5) * 1.2 } };
  if ((m.think -= DT) <= 0) { m.think = 0.6 + Math.random(); if (chance(0.3)) m.side = -m.side; }
  const want = melee ? 2 : 8;
  const far = gap > want + 0.6 ? 1 : !melee && gap < want - 2 ? -1 : 0;
  inp.mx = dx / l * far - dz / l * m.side * (melee && gap > 4 ? 0 : 0.6);
  inp.mz = dz / l * far + dx / l * m.side * (melee && gap > 4 ? 0 : 0.6);
  // arco/cajado tensionam e soltam; corpo a corpo alterna toques e golpes pesados
  if (World.chargeable(basic)) {
    m.hold += DT;
    // solta com 60% da carga (maior dano por segundo); às vezes carrega tudo (perfura/explode)
    // pressionado de perto, só toca (sem perder velocidade); sem carga o tiro sai fraco mas ele foge
    if (!melee) inp.attack = gap < 5 ? !(h.charge > 0) : !(h.charge >= (m.side > 0 ? 0.6 : 1));
    else if (gap < 3.2) { const heavy = m.side > 0; if (m.hold < (heavy ? 0.6 : 0.1)) inp.attack = true; else if (m.hold > (heavy ? 0.75 : 0.45)) m.hold = 0; }
  } else inp.attack = chance(0.5);
  if (chance(0.06)) {
    const usable = list.map((ab, i) => [ab, i]).filter(([ab, i]) => {
      if (i === 0 || !h.cd || !World.ready(h, ab)) return false; // antes do 1º tick não há recargas
      if (ab.type === 'heal') return ab.target === 'self' || ab.target === 'ally' ? h.hp < h.max * 0.6 : true;
      if (ab.buff === 'bless') return !h.bless;
      if (ab.type === 'blink') return melee ? gap > 6 : gap < 3;
      if (ab.type === 'surge') return true;
      const reach = World.isMelee(ab) ? 2.6 : ab.radius && ab.target === 'self' ? ab.radius * World.T * 0.8 : ab.range * World.T;
      return gap <= reach;
    });
    if (usable.length) inp.skill = pick(usable)[1];
  }
  // corre para alcançar ou para escapar, guardando fôlego para rolar
  if (h.st > 45 && (melee ? gap > 6 : gap < 5)) inp.sprint = true;
  if (t.anim > 0.3 && gap < 5 && chance(0.12)) inp.dodge = true;
  // aviso de golpe: reage uma vez, perto da hora; às vezes rola, às vezes apara, às vezes não vê
  if (!(t.wind > 0)) m.seen = false;
  else if (t.side === 'h' && t.wind < 0.12 && !m.seen) { m.seen = true; const r = Math.random(); if (r < 0.4) inp.dodge = true; else if (r < 0.55) m.block = 0.25; }
  if ((m.block -= DT) > 0) inp.guard = true;
  if (melee && gap < 3 && chance(0.01)) inp.guard = true;
  if (h.ult >= 100 && gap < 12) inp.ult = true;
  if (h.flies && chance(0.004)) inp.jump = true;
  if (!s.duel && h.hp < h.max * 0.4 && s.potions > 0 && chance(0.05)) inp.item = 'potion';
  return inp;
}

// decisões fora do combate (loja, ficha, vila): exercita os mesmos caminhos da interface
function manageRandomly(s, run) {
  const h = pick(s.heroes);
  const tries = [];
  if (h.points > 0) tries.push({ type: 'learn', skill: pick(E.learnable(h).concat('x')) });
  if (h.attr > 0) tries.push({ type: 'attr', stat: pick(['str', 'dex', 'con', 'int', 'wis', 'cha']) });
  if (E.canEvolve(h)) tries.push({ type: 'evolve', id: pick(Object.values(EVOS).filter(e => e.cls === h.kind)).id });
  const own = s.bag.filter(b => b.owner === h.id);
  if (own.length) tries.push({ type: pick(['equip', 'equip', 'sell']), item: pick(own).id });
  if (h.known.length > 3 && chance(0.1)) tries.push({ type: 'forget', skill: pick(h.known) });
  const town = s.combat && s.combat.town;
  if (town || s.phase === 'shop') tries.push({ type: 'buy', item: pick(E.shopStock(s)) });
  if (town) tries.push({ type: 'pet', item: pick(Object.keys(PETS)) }, { type: 'mount', item: pick(Object.keys(MOUNTS)) }, { type: 'forge' }, { type: 'contract', id: pick(E.CONTRACTS).id });
  for (const a of tries) if (E.act(s, Object.assign({ hero: h.id }, a))) run.actions[a.type] = (run.actions[a.type] || 0) + 1;
}

function humanTurn(s, run) {
  const u = E.current(s);
  const done = type => { run.actions[type] = (run.actions[type] || 0) + 1; return true; };
  const units = E.units(s);
  if (chance(0.03) && E.act(s, { type: 'dash' })) return done('dash');
  if (chance(0.08)) {
    const id = pick(['potion', 'gpotion', 'ether', 'bomb']), t = pick(units);
    if (E.act(s, { type: 'item', id, x: t.x, y: t.y })) return done('item');
  }
  for (const ab of E.abilitiesOf(u).slice().sort(() => Math.random() - 0.5)) {
    if (!E.usable(u, ab)) continue;
    const cells = ab.target === 'self' ? [[u.x, u.y]] : ab.type === 'blink' ? [[int(D.W), int(D.H)]] : units.map(o => [o.x, o.y]);
    for (const [x, y] of cells) if (E.canTarget(s, u, ab, x, y) && E.act(s, { type: 'ability', id: ab.id, x, y })) return done('ability');
  }
  const foes = units.filter(o => o.side === 'm' && o.hp > 0);
  if (u.move > 0 && foes.length) {
    const near = k => { const [x, y] = k.split(',').map(Number); return Math.min(...foes.map(f => E.dist({ x, y }, f))); };
    const cells = [...E.reach(s, u).keys()].filter(k => k !== u.x + ',' + u.y).sort((a, b) => near(a) - near(b));
    if (cells.length) { const [x, y] = (chance(0.85) ? cells[0] : pick(cells)).split(',').map(Number); if (E.act(s, { type: 'move', x, y })) return done('move'); }
  }
  if (E.act(s, { type: 'endTurn' })) return done('endTurn');
  return false;
}

// ---------- uma partida ----------
function runGame(cfg, seed) {
  Math.random = seeded(seed);
  const run = { mode: cfg.mode, seed, step: 0, problems: [], actions: {}, fights: [], outcome: '', pilot: cfg.pilot };
  const check = checker(run);
  const log = cfg.trace ? m => console.log(`[${run.step}] ${m}`) : null;
  const human = cfg.pilot === 'humano';
  const trace = s => { // mostra cada linha do diário assim que é escrita
    if (!log || s.log.hooked) return;
    s.log.forEach(log);
    Object.defineProperty(s.log, 'push', { value(l) { log(l); return Array.prototype.push.call(this, l); } });
    Object.defineProperty(s.log, 'hooked', { value: true });
  };
  try {
    const n = cfg.mode === 'duelo' ? 2 : cfg.players || 1 + int(4);
    const defs = Array.from({ length: n }, (_, i) => {
      const cls = (cfg.classes && cfg.classes[i]) || pick(KINDS);
      return { cls, name: (cfg.mode === 'duelo' ? 'jogador' : cls) + (i + 1), ai: !human, owner: human ? 'p' + i : null };
    });
    const action = cfg.mode !== 'turnos';
    const phases = cfg.mode === 'duelo' ? -2 : cfg.mode === 'arena' ? -1 : cfg.phases || (chance(0.7) ? 0 : 1 + int(E.FIGHTS));
    const diff = cfg.diff || pick(['facil', 'normal', 'dificil']);
    const s = E.create(defs, diff, action, phases, cfg.duel);
    run.setup = { diff, phases, heroes: s.heroes.map(h => h.kind) };
    if (s.duel) {
      if (!human) s.heroes.forEach(h => (h.ai = true));
      const o = s.duel.opts, extras = h => h.known.filter(id => !CLASSES[h.kind].start.includes(id));
      const [a, b] = s.heroes, kit = h => JSON.stringify([h.kind, h.gear, h.mount, h.pet, h.known]);
      if (s.heroes.some(h => !!h.mount !== o.mount || !!h.pet !== o.pet || extras(h).length !== o.skills) || (o.mirror && kit(a) !== kit(b)))
        run.problems.push({ code: 'duelo-opcoes', msg: 'o sorteio não respeitou as opções ' + JSON.stringify(o), seed, step: 0 });
      // escolhe entre as opções do sorteio como um jogador (e confere as regras)
      const choose = (h, slot, id) => E.act(s, { type: 'pick', hero: h.id, slot, id });
      for (const h of s.heroes) {
        if (Object.keys(h.offer).length > 0 !== (o.choice && (o.gear !== 'basico' || o.mount || o.pet || o.skills > 0))) run.problems.push({ code: 'duelo-oferta', msg: 'opções de escolha erradas em ' + JSON.stringify(o), seed, step: 0 });
        if (choose(h, 'weapon', 'nada') || choose(h, 'constructor', 'name')) run.problems.push({ code: 'duelo-escolha-invalida', msg: 'aceitou um item fora das opções', seed, step: 0 });
        for (const [slot, ids] of Object.entries(h.offer)) if (new Set(ids).size !== ids.length || !choose(h, slot, pick(ids))) run.problems.push({ code: 'duelo-escolha', msg: `não aceitou a escolha de ${slot}`, seed, step: 0 });
        if (extras(h).length !== o.skills || new Set(h.known).size !== h.known.length) run.problems.push({ code: 'duelo-escolha', msg: 'habilidades erradas depois da escolha', seed, step: 0 });
      }
      run.draft = s.heroes.map(h => ({ cls: h.kind, gear: Object.assign({}, h.gear), mount: h.mount, pet: h.pet, extra: h.known.filter(id => !CLASSES[h.kind].start.includes(id)) }));
    }
    const mem = {};
    let fight = null, retried = false, townClock = 0, last = '';
    const open = () => {
      const c = s.combat;
      fight = { id: c.id, title: c.title, time: 0, rounds: 0 };
      run.fights.push(fight);
      log && log(`--- ${c.title} (${s.heroes.map(h => `${h.kind} ${h.hp}/${h.max}`).join(', ')})`);
    };
    trace(s); check(s);
    const limit = cfg.maxSteps || 3e6;
    for (run.step = 0; run.step < limit; run.step++) {
      if (s.phase === 'end') { run.outcome = s.arena ? `caiu na onda ${s.wave}` : 'fim'; break; }
      if (s.arena && s.wave > cfg.waves) { run.outcome = `passou de ${cfg.waves} ondas`; break; }
      if (s.phase !== last) { log && log(`fase: ${s.phase}${s.duel ? '' : ' · etapa ' + s.node}`); last = s.phase; }

      if (s.duel) {
        if (s.phase === 'draft') { if (!E.act(s, { type: 'fight' })) throw new Error('não foi possível iniciar o duelo'); check(s); continue; }
        if (s.phase === 'duelend') {
          if (s.duel.champion !== null) { run.outcome = 'campeão'; run.champion = s.duel.champion; break; }
          if (s.duel.round >= 9) { run.outcome = 'empate'; break; }
          const w = s.duel.swap;
          if (!w !== (s.duel.winner === null || !s.duel.opts.comeback)) run.problems.push({ code: 'duelo-troca', msg: 'troca de quem perdeu errada', seed, step: run.step });
          if (w) { // quem perdeu troca um item; uma segunda troca é recusada
            const h = s.heroes[w.hero], slots = Object.keys(h.offer).filter(k => h.offer[k].length > 1), swap = slot => E.act(s, { type: 'pick', hero: h.id, slot, id: h.offer[slot][1] });
            const one = slots.length && pick(slots), two = slots.find(k => k !== one);
            if (one && !swap(one)) run.problems.push({ code: 'duelo-troca', msg: 'quem perdeu não conseguiu trocar ' + one, seed, step: run.step });
            if (two && swap(two)) run.problems.push({ code: 'duelo-troca', msg: 'trocou dois itens', seed, step: run.step });
            const win = s.heroes[1 - w.hero], any = Object.entries(win.offer || {})[0];
            if (any && E.act(s, { type: 'pick', hero: win.id, slot: any[0], id: any[1][0] })) run.problems.push({ code: 'duelo-troca', msg: 'quem venceu também trocou', seed, step: run.step });
          }
          if (s.duel.opts.swapclass) { // troca de classe, escolha livre e volta: tem de voltar igual
            const i = run.step % 2, h = s.heroes[i], other = pick(KINDS.filter(k => k !== h.kind)), change = cls => E.act(s, { type: 'class', hero: h.id, cls });
            const was = JSON.stringify(h);
            if (!change(other) || s.heroes[i].kind !== other) run.problems.push({ code: 'duelo-classe', msg: 'não trocou de classe', seed, step: run.step });
            for (const [slot, ids] of Object.entries(s.heroes[i].offer)) if (!E.act(s, { type: 'pick', hero: h.id, slot, id: ids[ids.length - 1] })) run.problems.push({ code: 'duelo-classe', msg: 'classe nova não pôde escolher ' + slot, seed, step: run.step });
            if (change('constructor') || !change(h.kind) || JSON.stringify(s.heroes[i]) !== was) run.problems.push({ code: 'duelo-classe', msg: 'voltar à classe não restaurou o herói', seed, step: run.step });
          }
          if (!E.act(s, { type: 'continue' })) throw new Error('duelo não avançou de rodada');
          check(s); continue;
        }
      }

      if (s.phase === 'combat') {
        const c = s.combat;
        if (c.town) {
          if ((townClock += 1) <= 30) { manageRandomly(s, run); check(s); continue; }
          townClock = 0; E.leaveTown(s, []); check(s); continue;
        }
        if (!fight || fight.id !== c.id) open();
        if (action) {
          const inputs = {};
          if (human) for (const h of s.heroes) if (h.hp > 0) inputs[h.id] = humanInput(s, h, mem);
          const hp = log ? E.units(s).map(u => u.hp) : null;
          if (c.over === undefined) fight.time += DT; // o desfecho não conta como luta
          const events = World.tick(s, DT, inputs);
          for (const e of events) if (e.t === 'num' && (!Number.isFinite(e.x) || /NaN|undefined/.test(e.text))) run.problems.push({ code: 'evento', msg: 'evento com valor inválido: ' + e.text, seed, mode: cfg.mode, step: run.step });
          if (log) for (const e of events) if (e.t === 'cast' && e.name) log(`t=${fight.time.toFixed(2)}s ${(E.units(s).find(u => u.id === e.id) || {}).name || ''} usa ${e.name}`);
          if (log) { E.units(s).forEach((u, i) => { if (hp[i] !== undefined && u.hp !== hp[i]) log(`t=${fight.time.toFixed(2)}s ${u.name}: ${hp[i]} → ${u.hp}`); }); }
          if (s.duel && s.phase === 'duelend') { fight.winner = s.duel.winner; log && log('rodada: ' + (s.duel.winner === null ? 'empate' : s.heroes[s.duel.winner].name)); }
          if (s.phase === 'combat' && fight.time > cfg.fightLimit) {
            run.outcome = 'travou';
            run.problems.push({ code: 'combate-sem-fim', msg: `combate "${fight.title}" passou de ${cfg.fightLimit}s de jogo`, seed, mode: cfg.mode, step: run.step });
            break;
          }
        } else {
          const before = c.round;
          if (E.isAITurn(s)) E.aiStep(s);
          else if (!human) throw new Error('turno de herói sem jogador: ' + (E.current(s) || {}).kind);
          else { if (chance(0.02)) manageRandomly(s, run); if (!humanTurn(s, run)) throw new Error('jogador sem nenhuma ação possível'); }
          fight.rounds = Math.max(fight.rounds, before);
          if (before > 150) { run.outcome = 'travou'; run.problems.push({ code: 'combate-sem-fim', msg: `combate "${fight.title}" passou de 150 rodadas`, seed, mode: cfg.mode, step: run.step }); break; }
        }
        trace(s); check(s); continue;
      }

      // fora do combate
      if (human) for (let i = int(4); i > 0; i--) { manageRandomly(s, run); check(s); }
      const phase = s.phase, node = s.node;
      if (phase === 'scene') {
        if (human) {
          let ok = false;
          for (const i of Array.from({ length: E.choicesFor(s).length }, (_, i) => i).sort(() => Math.random() - 0.5)) if (E.act(s, { type: 'choose', i })) { ok = true; break; }
          if (!ok && !E.settle(s, [])) throw new Error('cena sem nenhuma escolha possível');
        } else if (!E.settle(s, [])) throw new Error('cena não se resolveu');
      } else if (phase === 'result' || phase === 'shop' || phase === 'rest') {
        if (!E.act(s, { type: 'continue' })) throw new Error('não foi possível continuar na fase ' + phase);
      } else if (phase === 'defeat') {
        if (retried) { run.outcome = `derrota na etapa ${node}`; break; }
        retried = true;
        if (!E.act(s, { type: 'retry' })) throw new Error('não foi possível tentar de novo');
        fight = null;
      } else throw new Error('fase sem saída: ' + phase);
      trace(s); check(s);
    }
    if (!run.outcome) { run.outcome = 'travou'; run.problems.push({ code: 'partida-sem-fim', msg: `partida passou de ${limit} passos na fase ${s.phase}`, seed, mode: cfg.mode, step: run.step }); }
    if (s.duel) run.rounds = run.fights.map(f => ({ winner: f.winner === undefined ? null : f.winner, time: f.time }));
    log && log(`resultado: ${run.outcome}${run.champion !== undefined ? ' → ' + s.heroes[run.champion].name : ''}`);
  } catch (e) {
    const where = (e.stack || '').split('\n').find(l => l.includes('public')) || '';
    run.outcome = 'exceção';
    run.problems.push({ code: 'exceção:' + e.message, msg: `${e.message} ${where.trim()}`, seed, mode: cfg.mode, step: run.step });
  }
  return run;
}

// ---------- paralelismo ----------
function many(cfg, count, seed, jobs) {
  const seeds = Array.from({ length: count }, (_, i) => seed + i);
  if (jobs <= 1 || count < 8 || cfg.trace) return Promise.resolve(seeds.map(n => runGame(cfg, n)));
  const parts = Array.from({ length: jobs }, (_, j) => seeds.filter((_, i) => i % jobs === j)).filter(p => p.length);
  return Promise.all(parts.map(part => new Promise((resolve, reject) => {
    const w = new Worker(__filename, { workerData: { cfg, seeds: part } });
    w.once('message', resolve); w.once('error', reject);
  }))).then(r => r.flat().sort((a, b) => a.seed - b.seed));
}

// ---------- integridade dos dados ----------
function dataChecks() {
  const out = [];
  const add = (code, msg) => out.push({ code, msg, mode: 'dados' });
  // ids repetidos não aparecem no objeto pronto: é preciso ler o código-fonte
  const src = fs.readFileSync(path.join(ROOT, 'public/data.js'), 'utf8');
  const ids = [...src.matchAll(/^\s*\['(w_\w+)',/gm)].concat([...src.matchAll(/^\s*gear\('\w+', '(\w+)'/gm)]).map(m => m[1]);
  for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) add('id-repetido:' + id, `item "${id}" definido mais de uma vez; só a última definição vale`);
  for (const [k, c] of Object.entries(CLASSES)) {
    for (const id of c.abilities.concat(c.start)) if (!ABILITIES[id]) add('hab:' + id, `${k} usa a habilidade inexistente ${id}`);
    for (const slot in c.gear) if (!ITEMS[c.gear[slot]]) add('gear:' + k + slot, `${k} começa com item inexistente`);
    if (!World.ULT[k]) add('ult:' + k, `${k} não tem golpe supremo`);
    for (const g of E.DUEL_OPTS.gear) if (!E.DUEL[g] || !E.DUEL[g][k]) add('duel:' + g + k, `${k} não tem ajuste de duelo (${g})`);
    for (const slot of ['weapon', 'armor', 'acc']) if (!Object.values(ITEMS).some(it => it.slot === slot && it.rar === 4 && (!it.cls || it.cls.includes(c.kin || k)))) add('lend:' + k + slot, `${k} não tem ${slot} lendário para o duelo`);
    for (const slot of ['weapon', 'armor', 'acc']) if (!Object.values(ITEMS).some(it => it.slot === slot && it.rar === 3 && (!it.cls || it.cls.includes(c.kin || k)))) add('epico:' + k + slot, `${k} não tem ${slot} épico para o duelo`);
    if (Object.values(EVOS).filter(e => e.cls === k).length < 2) add('evo:' + k, `${k} tem menos de 2 evoluções`);
  }
  for (const e of Object.values(EVOS)) if (!ABILITIES[e.skill]) add('evoskill:' + e.id, `evolução ${e.id} sem habilidade`);
  for (const [k, m] of Object.entries(MONSTERS)) {
    for (const id of m.ab) if (!ABILITIES[id]) add('mab:' + k + id, `monstro ${k} usa habilidade inexistente ${id}`);
    if (m.minion && !MONSTERS[m.minion]) add('minion:' + k, `servo inexistente: ${m.minion}`);
  }
  CAMPAIGN.forEach((n, i) => { for (const f of n.foes || []) if (!MONSTERS[f]) add('foe:' + i, `etapa ${i} usa monstro inexistente ${f}`); });
  return out;
}

// ---------- entradas inválidas (o que um cliente adulterado pode mandar) ----------
function inputChecks() {
  const out = [];
  const add = (code, msg) => out.push({ code, msg, mode: 'entradas' });
  const mk = (diff, action, ph) => E.create([{ cls: 'guerreiro', name: 'a', owner: 'p' }], diff, action, ph);
  const tries = {
    'dificuldade': () => { const s = mk('constructor', false, -1); return E.units(s).every(u => Number.isFinite(u.hp)) || 'dificuldade "constructor" é aceita e gera vida NaN'; },
    'pet': () => { const s = mk('normal', true); s.combat = { town: true }; const h = s.heroes[0]; E.act(s, { type: 'pet', hero: h.id, item: 'constructor' }); return Number.isFinite(h.gold) || 'pet "constructor" é aceito e o ouro vira NaN'; },
    'escolha': () => { const s = mk('normal', false); E.act(s, { type: 'choose', i: 'length', who: s.heroes[0].id }); return true; },
  };
  for (const [name, fn] of Object.entries(tries)) {
    try { const r = fn(); if (r !== true) add('entrada:' + name, r); }
    catch (e) { add('entrada:' + name, `entrada inválida de ${name} lança exceção: ${e.message}`); }
  }
  return out;
}

// ---------- servidor em rede (numa cópia temporária, para não tocar no save.json) ----------
async function netChecks() {
  const { spawn } = require('child_process');
  const out = [], done = [];
  const add = (code, msg) => out.push({ code, msg, mode: 'rede' });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coroa-sim-'));
  fs.copyFileSync(path.join(ROOT, 'server.js'), path.join(dir, 'server.js'));
  fs.cpSync(path.join(ROOT, 'public'), path.join(dir, 'public'), { recursive: true });
  const port = 20000 + Math.floor(Math.random() * 20000), base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], { cwd: dir, env: Object.assign({}, process.env, { PORT: String(port) }) });
  let stderr = '';
  child.stderr.on('data', d => (stderr += d));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const streams = [];
  const post = body => fetch(base + '/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000) }).then(r => r.json()).then(r => r.ok);
  async function listen(pid) {
    const abort = new AbortController();
    const res = await fetch(`${base}/events?pid=${pid}`, { signal: abort.signal });
    const conn = { pid, state: null, lobby: null, count: 0, close: () => abort.abort() };
    (async () => {
      const dec = new TextDecoder();
      let buf = '';
      for await (const chunk of res.body) {
        buf += dec.decode(chunk, { stream: true });
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const line = buf.slice(0, i); buf = buf.slice(i + 2);
          if (!line.startsWith('data: {')) continue;
          const msg = JSON.parse(line.slice(6));
          conn.count++;
          if (msg.state) conn.state = msg.state;
          if (msg.lobby) { conn.lobby = msg.lobby; conn.state = null; }
          if (msg.rt) conn.rt = msg.rt;
        }
      }
    })().catch(() => {});
    streams.push(conn);
    return conn;
  }
  try {
    for (let i = 0; ; i++) { try { await fetch(base + '/', { signal: AbortSignal.timeout(500) }); break; } catch (e) { if (i > 50) throw new Error('servidor não subiu: ' + stderr); await sleep(100); } }
    const a = 'simulador-A0001', b = 'simulador-B0002';
    const A = await listen(a), B = await listen(b);
    const join = async () => { await post({ pid: a, type: 'join', cls: 'guerreiro', name: 'A' }); await post({ pid: b, type: 'join', cls: 'mago', name: 'B' }); };
    for (const [name, opts] of [['turnos', { action: false }], ['acao', { action: true }], ['arena', { phases: -1 }], ['duelo', { phases: -2 }]]) {
      await join();
      if (!(await post(Object.assign({ pid: a, type: 'start', diff: 'normal' }, opts)))) { add('rede-start:' + name, `não iniciou o modo ${name}`); continue; }
      await sleep(200);
      if (!A.state || !B.state) { add('rede-estado:' + name, `modo ${name}: cliente não recebeu o estado`); continue; }
      if (A.state.heroes.some(h => h.owner === b)) add('rede-pid', 'um jogador recebe o id do outro');
      if (name === 'duelo') { // um jogador não decide pelo outro
        const act = (pid, action) => post({ pid, type: 'act', action });
        const mine = (conn, pid) => JSON.stringify(conn.state.heroes.find(h => h.owner === pid).gear), other = () => JSON.stringify(A.state.heroes[1].gear);
        if (await act(a, { type: 'fight' })) add('rede-duelo-sozinho', 'um jogador começou a luta sem o outro');
        const before = other();
        if (!(await act(a, { type: 'reroll', hero: 'h1' }))) add('rede-duelo-sorteio', 'o jogador não conseguiu sortear o próprio herói');
        await sleep(150);
        if (other() !== before) add('rede-duelo-sorteio-alheio', 'o sorteio de um jogador mudou o herói do outro: ' + mine(B, b));
        if (await act(a, { type: 'reroll' })) add('rede-duelo-sorteio-2', 'sorteou duas vezes');
        const me = A.state.heroes.find(h => h.owner === a), rivalHero = A.state.heroes.find(h => h.owner !== a), rivalKit = other();
        if (!(await act(a, { type: 'pick', slot: 'weapon', id: me.offer.weapon[1] }))) add('rede-duelo-escolha', 'o jogador não conseguiu escolher um item');
        if (await act(a, { type: 'pick', hero: rivalHero.id, slot: 'weapon', id: 'w_espada' })) add('rede-duelo-escolha', 'aceitou item fora das opções');
        await act(a, { type: 'pick', hero: rivalHero.id, slot: 'mount', id: rivalHero.offer.mount[1] }); await sleep(150);
        if (B.state.heroes.find(h => h.owner === a || h.id === me.id).gear.weapon !== me.offer.weapon[1]) add('rede-duelo-escolha', 'a escolha não chegou ao outro computador');
        if (other() !== rivalKit || A.state.heroes.find(h => h.id === rivalHero.id).mount !== rivalHero.mount) add('rede-duelo-escolha-alheia', 'um jogador escolheu pelo outro');
        await act(a, { type: 'ready' }); await sleep(150);
        if (await act(a, { type: 'pick', slot: 'weapon', id: me.offer.weapon[0] })) add('rede-duelo-escolha', 'trocou de item depois de confirmar');
        if (A.state.phase !== 'draft') add('rede-duelo-pronto', 'a luta começou com um só pronto');
        await act(b, { type: 'ready' }); await sleep(150);
        if (A.state.phase !== 'combat') add('rede-fight', 'duelo não começou com os dois prontos');
      }
      for (let i = 0; i < 40; i++) {
        const s = A.state;
        if (!s) break;
        if (s.phase === 'combat' && s.action) await Promise.all([a, b].map(pid => post({ pid, type: 'input', input: { mx: 1, mz: 0, attack: i % 4 < 2 } })));
        else if (s.phase === 'scene') { for (const pid of [a, b]) for (let c = 0; c < 8; c++) if (await post({ pid, type: 'act', action: { type: 'choose', i: c } })) break; }
        else if (['result', 'shop', 'rest'].includes(s.phase)) await post({ pid: a, type: 'act', action: { type: 'continue' } });
        else if (s.phase === 'combat') { if (!(await post({ pid: a, type: 'act', action: { type: 'endTurn' } }))) await post({ pid: b, type: 'act', action: { type: 'endTurn' } }); }
        await sleep(60);
      }
      const s = A.state;
      if (!s) add('rede-caiu:' + name, `modo ${name}: partida sumiu`);
      else for (const h of s.heroes) if (!Number.isFinite(h.hp) || h.hp === null) add('rede-hp:' + name, `modo ${name}: vida inválida`);
      done.push(`${name} (fase ${s && s.phase}, ${A.count} mensagens)`);
      if (!(await post({ pid: a, type: 'reset' }))) add('rede-reset:' + name, 'reiniciar falhou');
      await sleep(100);
    }
    // anfitrião fecha a aba no lobby: outro jogador consegue começar?
    await post({ pid: a, type: 'leave' }); await post({ pid: b, type: 'leave' });
    await join();
    A.close();
    await sleep(9000);
    if (!(await post({ pid: b, type: 'start' }))) add('rede-anfitriao', 'anfitrião que fecha a aba continua na mesa e ninguém mais consegue começar');
    if (stderr) add('rede-stderr', 'o servidor registrou erros: ' + stderr.split('\n')[0]);
  } catch (e) {
    add('rede-exceção', e.message);
  } finally {
    streams.forEach(c => c.close());
    child.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return { problems: out, done };
}

// ---------- relatórios ----------
const pct = (w, n) => (n ? (100 * w) / n : 0);
const margin = (w, n) => (n ? 196 * Math.sqrt((w / n) * (1 - w / n) / n) : 0); // intervalo de 95%
const table = rows => { const size = rows[0].map((_, i) => Math.max(...rows.map(r => String(r[i]).length))); return rows.map(r => '  ' + r.map((c, i) => (i ? String(c).padStart(size[i]) : String(c).padEnd(size[i]))).join('  ')).join('\n'); };

function duelReport(runs) {
  const done = runs.filter(r => r.champion !== undefined);
  const tally = () => new Map();
  const add = (map, key, won) => { const v = map.get(key) || map.set(key, [0, 0]).get(key); v[0] += won; v[1]++; };
  const cls = tally(), vs = tally(), round = tally(), side = tally(), feats = { arma: tally(), armadura: tally(), 'acessório': tally(), montaria: tally(), pet: tally(), 'habilidade extra': tally() };
  let time = 0, rounds = 0, draws = 0, sudden = 0;
  // força média de cada classe: serve para separar o peso do item do peso de quem o recebe
  const base = new Map();
  for (const r of done) r.draft.forEach((h, i) => add(base, h.cls, r.champion === i ? 1 : 0));
  const expected = new Map(); // chave do item → vitórias esperadas só pela classe
  for (const r of done) {
    r.draft.forEach((h, i) => {
      const won = r.champion === i ? 1 : 0;
      add(cls, h.cls, won); add(vs, h.cls + '|' + r.draft[1 - i].cls, won); add(side, i ? 'direita' : 'esquerda', won);
      const rate = base.get(h.cls)[0] / base.get(h.cls)[1];
      const feat = (group, key) => { add(feats[group], key, won); expected.set(group + key, (expected.get(group + key) || 0) + rate); };
      feat('arma', ITEMS[h.gear.weapon].name); feat('armadura', ITEMS[h.gear.armor].name); feat('acessório', ITEMS[h.gear.acc].name);
      if (h.mount) feat('montaria', MOUNTS[h.mount].name);
      if (h.pet) feat('pet', PETS[h.pet].name);
      for (const id of h.extra) feat('habilidade extra', `${CLASSES[h.cls].name}: ${ABILITIES[id].name}`);
      for (const f of r.rounds) if (f.winner !== null) add(round, h.cls, f.winner === i ? 1 : 0);
    });
    for (const f of r.rounds) { rounds++; time += f.time; if (f.winner === null) draws++; if (f.time > 40) sudden++; }
  }
  const rank = [...cls].sort((a, b) => pct(...b[1]) - pct(...a[1]));
  console.log(`\n${done.length} duelos completos · ${rounds} rodadas · ${(time / rounds).toFixed(1)}s por rodada · ${pct(sudden, rounds).toFixed(0)}% chegam à morte súbita · ${pct(draws, rounds).toFixed(1)}% de empates`);
  console.log(`Lado esquerdo vence ${pct(...side.get('esquerda')).toFixed(1)}%, direito ${pct(...side.get('direita')).toFixed(1)}%\n`);
  console.log(table([['Classe', 'Vitórias', '±', 'Rodadas', 'Duelos'], ...rank.map(([k, [w, n]]) => [CLASSES[k].name, pct(w, n).toFixed(1) + '%', margin(w, n).toFixed(1), pct(...round.get(k)).toFixed(1) + '%', n])]));
  const short = k => CLASSES[k].name.slice(0, 4);
  console.log('\nConfrontos (% de vitória da linha contra a coluna):');
  console.log(table([['', ...rank.map(([k]) => short(k))], ...rank.map(([a]) => [CLASSES[a].name, ...rank.map(([b]) => (a === b ? '—' : vs.has(a + '|' + b) ? pct(...vs.get(a + '|' + b)).toFixed(0) : '?'))])]));
  console.log('\nPeso de cada sorteio: pontos acima ou abaixo da média das classes que o receberam ("n" = vezes que saiu):');
  for (const [title, map] of Object.entries(feats)) {
    const delta = ([k, [w, n]]) => pct(w - expected.get(title + k), n);
    const list = [...map].sort((a, b) => delta(b) - delta(a));
    const show = list.length > 12 ? list.slice(0, 6).concat(list.slice(-6)) : list;
    if (!list.length) continue;
    console.log(`\n ${title}`);
    console.log(table(show.map(e => [e[0], (delta(e) >= 0 ? '+' : '') + delta(e).toFixed(1), 'vitórias ' + pct(...e[1]).toFixed(1) + '%', '±' + margin(...e[1]).toFixed(1), 'n=' + e[1][1]])));
  }
  return rank.map(([k, [w, n]]) => ({ cls: k, win: pct(w, n), n }));
}

function summary(mode, runs) {
  const out = {};
  for (const r of runs) { const k = r.outcome.replace(/ (na etapa|na onda) \d+/, ''); out[k] = (out[k] || 0) + 1; }
  const fights = runs.reduce((t, r) => t + r.fights.length, 0);
  const actions = {};
  for (const r of runs) for (const k in r.actions) actions[k] = (actions[k] || 0) + r.actions[k];
  console.log(`\n== ${mode}: ${runs.length} partidas, ${fights} combates ==`);
  console.log('  resultados:', Object.entries(out).map(([k, v]) => `${k} ${v}`).join(' · '));
  if (Object.keys(actions).length) console.log('  ações de jogador:', Object.entries(actions).map(([k, v]) => `${k} ${v}`).join(' · '));
}

function problemsReport(problems) {
  const by = new Map();
  for (const p of problems) { const k = p.mode + ' · ' + p.code; const v = by.get(k) || by.set(k, { p, n: 0 }).get(k); v.n++; }
  console.log(`\n== Problemas: ${by.size} ${by.size ? '' : '(nenhum)'} ==`);
  for (const [, { p, n }] of by) console.log(`  [${p.mode}] ${p.msg}${n > 1 ? ` (${n} vezes)` : ''}${p.seed !== undefined ? `\n      repetir: --modo ${p.mode} --semente ${p.seed} --rastro (passo ${p.step})` : ''}`);
}

// ---------- linha de comando ----------
const HELP = `uso: node tools/sim.js [opções]
  --modo X          todos (padrão), turnos, acao, arena, duelo, rede, dados, entradas
  --partidas N      partidas por modo (duelo: 2000; demais: 40)
  --semente N       primeira semente (padrão 1); a mesma semente repete a mesma partida
  --piloto X        bot (IA do jogo), humano (comandos de jogador) ou ambos (padrão)
  --classes a,b     fixa as classes dos heróis (no duelo, só com "pick":true em --opcoes)
  --jogadores N     1 a 4 heróis
  --dificuldade X   facil, normal, dificil
  --fases N         campanha encurtada
  --ondas N         limite de ondas na arena (padrão 15)
  --opcoes JSON     opções do duelo: '{"mount":false,"pet":false,"rounds":5,"gear":"epico","skills":1,"pick":true,"mirror":true}'
  --sem-ajuste      duelo sem a força por classe (DUEL = 1)
  --ajuste JSON     testa outro ajuste sem mexer no código: '{"mago":[1.2,1.1]}'
  --rastro          mostra cada passo (use com --semente; roda 1 partida)
  --paralelo N      processos em paralelo
  --json ARQ        grava o resultado completo`;

async function main() {
  const args = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) { const k = argv[i].replace(/^--/, ''); args[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; }
  if (args.ajuda || args.help) return console.log(HELP);
  const mode = args.modo || 'todos';
  if (![...MODES, 'rede', 'dados', 'entradas', 'todos'].includes(mode)) { console.log(HELP); process.exitCode = 2; return; }
  const jobs = +args.paralelo || Math.max(1, os.availableParallelism() - 2);
  const seed = +args.semente || 1;
  const trace = !!args.rastro;
  const tune = args['sem-ajuste'] ? Object.fromEntries(KINDS.map(k => [k, [1, 1]])) : args.ajuste ? JSON.parse(args.ajuste) : null;
  const duel = args.opcoes ? JSON.parse(args.opcoes) : undefined;
  for (const [k, v] of Object.entries(duel || {})) if (!(E.DUEL_OPTS[k] || []).includes(v)) throw new Error(`opção de duelo inválida: ${k}=${v} (opções: ${JSON.stringify(E.DUEL_OPTS)})`);
  const pilots = args.piloto && args.piloto !== 'ambos' ? [args.piloto] : trace ? ['bot'] : ['bot', 'humano'];
  const classes = args.classes && args.classes.split(',');
  for (const c of classes || []) if (!CLASSES[c]) throw new Error(`classe desconhecida: ${c} (opções: ${KINDS.join(', ')})`);
  const problems = [], dump = {};
  const want = m => mode === 'todos' || mode === m;
  if (want('dados')) problems.push(...dataChecks());
  if (want('entradas')) problems.push(...inputChecks());
  for (const m of MODES.filter(want)) {
    const count = trace ? 1 : +args.partidas || (m === 'duelo' ? 2000 : 40);
    for (const pilot of pilots) {
      const cfg = { mode: m, pilot, trace, tune, duel, classes, players: +args.jogadores || 0, diff: args.dificuldade, phases: +args.fases || 0, waves: +args.ondas || 15, fightLimit: m === 'duelo' ? 300 : 900 };
      if (tune) for (const g in E.DUEL) Object.assign(E.DUEL[g], tune);
      const t = Date.now();
      const runs = await many(cfg, count, seed, jobs);
      summary(`${m} · piloto ${pilot}`, runs);
      console.log(`  tempo: ${((Date.now() - t) / 1000).toFixed(1)}s`);
      if (m === 'duelo' && !trace) dump[`duelo-${pilot}`] = duelReport(runs);
      problems.push(...runs.flatMap(r => r.problems.map(p => Object.assign(p, { mode: m }))));
    }
  }
  if (want('rede')) {
    const net = await netChecks();
    console.log('\n== rede ==\n  ' + net.done.join('\n  '));
    problems.push(...net.problems);
  }
  problemsReport(problems);
  if (args.json) fs.writeFileSync(args.json, JSON.stringify({ problems, duel: dump }, null, 2));
  if (problems.length) process.exitCode = 1;
}

process.stdout.on('error', e => { if (e.code === 'EPIPE') process.exit(0); throw e; }); // saída cortada por `| head`
if (isMainThread) main().catch(e => { console.error(e); process.exitCode = 2; });
else {
  if (workerData.cfg.tune) for (const g in E.DUEL) Object.assign(E.DUEL[g], workerData.cfg.tune);
  parentPort.postMessage(workerData.seeds.map(n => runGame(workerData.cfg, n)));
}
