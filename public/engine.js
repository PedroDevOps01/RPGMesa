// Motor de regras: roda no navegador (solo/local) e no servidor (rede).
(function (G) {
  'use strict';
  const D = typeof module !== 'undefined' ? require('./data.js').DATA : G.DATA;
  const { PETS, MOUNTS, ABILITIES, CLASSES, MONSTERS, CAMPAIGN, ITEMS, TALENTS, EVOS, W, H } = D;
  const MAX_SKILLS = 4;
  const d = n => 1 + Math.floor(Math.random() * n);
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const roll = (n, s) => { let t = 0; for (let i = 0; i < n; i++) t += d(s); return t; };
  const mod = v => Math.floor((v - 10) / 2);
  const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const prof = lvl => (lvl >= 9 ? 4 : lvl >= 5 ? 3 : 2);
  // os monstros acompanham o nível do grupo
  const threat = s => 1 + 0.085 * (s.level - 1);
  const DIFF = { facil: { hp: 0.75, dmg: 0.75 }, normal: { hp: 1, dmg: 1 }, dificil: { hp: 1.3, dmg: 1.2 } };

  // ---------- vila, taverna e modo arena ----------
  const CONTRACTS = [
    { id: 'cacada', name: 'Caçada', desc: 'Derrote 8 inimigos.', goal: 8, gold: 90, value: s => Object.values(s.kills).reduce((a, b) => a + b, 0) },
    { id: 'tesouro', name: 'Tesouro Perdido', desc: 'Abra 2 baús nas arenas.', goal: 2, gold: 80, value: s => s.opened || 0 },
    { id: 'regicida', name: 'Cabeça a Prêmio', desc: 'Derrote 1 chefe.', goal: 1, gold: 160, value: s => Object.keys(MONSTERS).filter(k => MONSTERS[k].boss).reduce((t, k) => t + (s.kills[k] || 0), 0) },
  ];
  const forgePrice = h => 80 * ((h.forge || 0) + 1);
  const NPCS = [
    { id: 'smith', name: 'Ferreiro Bram', tab: 'forge', px: 9, pz: 5, color: '#c87a3a' },
    { id: 'tavern', name: 'Taverneira Odete', tab: 'tavern', px: 19, pz: 4, color: '#a04a8a' },
    { id: 'shop', name: 'Mercador Tibo', tab: 'shop', px: 9, pz: 19, color: '#3a8a5a' },
    { id: 'stable', name: 'Domadora Iara', tab: 'stable', px: 19, pz: 20, color: '#3a6ac8' },
  ];
  const WORLD_W = 36, WORLD_H = 24;
  // rios, poças e lava: cada luta ganha um desenho diferente (as frestas são pontes)
  function terrain(s, theme) {
    const lava = theme === 'lair', k = lava ? 'lava' : 'water';
    const R = (x, z, w, h) => ({ x, z, w, h, k });
    return [
      [],
      [R(17, 0, 3, 5), R(17, 8, 3, 8), R(17, 19, 3, 5)],
      [R(10, 3, 5, 4), R(21, 16, 6, 4), R(22, 3, 4, 3), R(9, 17, 4, 4)],
      [R(8, 7, 7, 2), R(21, 7, 7, 2), R(8, 15, 7, 2), R(21, 15, 7, 2)],
      [R(15, 9, 6, 6)],
    ][(s.node + (s.wave || 0)) % 5];
  }
  const ARENA_THEMES = ['forest', 'crypt', 'snow', 'mountain', 'swamp', 'lair'];
  const ARENA_BOSSES = ['gruk', 'aracne', 'ossos', 'necro', 'colosso', 'hidra', 'cavaleiro', 'dragao', 'rei'];
  function waveNode(s) {
    const w = s.wave, mobs = Object.keys(MONSTERS).filter(k => !MONSTERS[k].boss).sort((a, b) => MONSTERS[a].xp - MONSTERS[b].xp);
    const top = Math.min(mobs.length, 3 + w), pick = i => mobs[(w * 7 + i * 5) % top];
    const foes = w % 5 === 0 ? [ARENA_BOSSES[(w / 5 - 1) % ARENA_BOSSES.length], pick(1), pick(2)] : Array.from({ length: Math.min(6, 3 + Math.floor(w / 3)) }, (_, i) => pick(i));
    return { type: 'combat', title: 'Arena: onda ' + w, theme: ARENA_THEMES[w % ARENA_THEMES.length], foes, text: '' };
  }
  const nodeOf = s => (s.arena ? waveNode(s) : CAMPAIGN[s.node]);
  function prep(u) { // estado de um herói ou monstro no modo de tempo real
    delete u.cd; u.px = u.x * 3 + 1.5; u.pz = u.y * 3 + 1.5; u.wind = 0; u.rest = 1; u.stun = u.burn = u.poison = u.charge = u.guard = u.kx = u.kz = u.vx = u.vz = 0; u.held = false; u.slam = false; u.ult = u.ult || 0; u.face = u.side === 'h' ? Math.PI / 2 : -Math.PI / 2; u.rev = 0;
    if (u.side === 'h') { u.flies = !!(CLASSES[u.kind].flies || u.mount === 'grifo' || u.mount === 'dragaom'); u.near = null; u.atGate = 0; u.ppx = u.px - 1.5; u.ppz = u.pz; }
  }
  const actOf = i => { for (let k = i; k >= 0; k--) if (CAMPAIGN[k].act) return CAMPAIGN[k].act; return ''; };
  function startTown(s, ev, title = 'Vila do Refúgio') {
    s.combat = { id: ++s.seq, town: true, theme: 'town', title, blocks: [], mons: [], order: [], ti: 0, round: 1, shots: [], zones: [], orbs: [], effects: [], barrels: [], chests: [], traps: [], reserve: [], drops: [], water: [], npcs: NPCS, gate: { px: 33, pz: 12 } };
    s.phase = 'combat';
    s.heroes.forEach((h, i) => { h.hp = h.max; h.slots = h.maxSlots; h.x = 1 + (i % 2); h.y = 3 + Math.floor(i / 2) * 2 - (i % 2 ? 0 : 1); prep(h); });
    ev.push({ t: 'banner', text: title, sub: 'Fale com os moradores e siga pelo portal' });
  }
  function leaveTown(s, ev) {
    s.combat = null;
    if (s.arena) { s.wave++; startCombat(s, waveNode(s), ev); return; }
    s.fromTown = true;
    if (s.market) { s.market = false; s.skipTown = true; advance(s, ev); s.skipTown = false; return; }
    enterNode(s, ev);
    autoShop(s);
  }
  function rollDrop(s, boss) { const n = s.bag.length, id = dropLoot(s, boss); if (id) s.bag.length = n; return id; }
  function pickup(s, h, id) {
    if (fits(h, id)) s.bag.push({ id, owner: h.id }); else h.gold += sellPrice(id);
    return fits(h, id) ? ITEMS[id].name : sellPrice(id) + ' de ouro';
  }

  function makeHero(def, i) {
    const c = CLASSES[def.cls] || CLASSES.guerreiro;
    const stats = Object.assign({}, c.stats);
    const max = c.hp + mod(stats.con);
    return { id: 'h' + i, side: 'h', kind: CLASSES[def.cls] ? def.cls : 'guerreiro', name: String(def.name || c.name).slice(0, 16), ai: !!def.ai, owner: def.owner || null, level: 1, stats, max, hp: max, ac: c.ac, speed: c.speed, slots: c.slots ? 2 : 0, maxSlots: c.slots ? 2 : 0, x: 0, y: 0, used: {}, fails: 0, gold: 40, forge: 0, pet: null, mount: null, evo: null, attr: 0, flies: !!c.flies, known: c.start.slice(), talents: [], points: 0, gear: Object.assign({}, c.gear) };
  }

  // soma dos bônus de equipamentos e talentos
  const bonus = (h, k) => (h.side !== 'h' ? 0 : (k === 'dmg' ? h.forge || 0 : 0) + Object.values(h.gear).reduce((t, id) => t + (ITEMS[id][k] || 0), 0) + h.talents.reduce((t, id) => t + (TALENTS[id][k] || 0), 0) + (h.evo ? (EVOS[h.evo].b[k] || 0) * (h.level >= 9 ? 2 : 1) : 0));
  // muda equipamento/talento e reaplica os atributos derivados
  function change(h, fn) {
    const before = ['hp', 'speed', 'slots'].map(k => bonus(h, k));
    fn();
    const [hp, speed, slots] = ['hp', 'speed', 'slots'].map((k, i) => bonus(h, k) - before[i]);
    h.max += hp; h.hp = Math.max(1, Math.min(h.max, h.hp + hp));
    h.speed += speed;
    h.maxSlots += slots; h.slots = Math.max(0, Math.min(h.maxSlots, h.slots + slots));
  }
  function learnable(h) {
    const c = CLASSES[h.kind];
    return c.abilities.filter(id => h.known.length < MAX_SKILLS && !h.known.includes(id) && ABILITIES[id].level <= h.level)
      .concat(Object.keys(TALENTS).filter(id => !h.talents.includes(id) && (!TALENTS[id].caster || c.slots)));
  }
  function learn(h, id) {
    if (!(h.points > 0) || !learnable(h).includes(id)) return false;
    h.points--;
    if (TALENTS[id]) change(h, () => h.talents.push(id)); else h.known.push(id);
    return true;
  }
  // companheiros escolhem sozinhos: a habilidade mais forte disponível
  function autoLearn(h) {
    while (h.points > 0) {
      const list = learnable(h);
      const best = list.filter(id => ABILITIES[id]).sort((a, b) => ABILITIES[b].level - ABILITIES[a].level)[0] || list[0];
      if (!best || !learn(h, best)) return;
    }
  }
  // limite de habilidades: esquecer devolve o ponto (o ataque básico fica)
  function forget(h, id) {
    const i = h.known.indexOf(id);
    if (i < 0 || id === CLASSES[h.kind].abilities[0]) return false;
    h.known.splice(i, 1); h.points++;
    return true;
  }
  const canEvolve = h => !h.evo && h.level >= 5;
  function evolve(h, id) {
    if (!canEvolve(h) || !EVOS[id] || EVOS[id].cls !== h.kind) return false;
    change(h, () => (h.evo = id));
    return true;
  }
  const ATTRS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  function raise(h, k) {
    if (!(h.attr > 0) || !ATTRS.includes(k) || h.stats[k] >= 22) return false;
    h.attr--;
    const before = mod(h.stats.con);
    h.stats[k]++;
    const gain = (mod(h.stats.con) - before) * h.level;
    h.max += gain; h.hp += gain;
    return true;
  }
  // companheiros cuidam de si: evoluem, distribuem atributos e compram equipamento
  function autoGrow(s, h) {
    const c = CLASSES[h.kind];
    if (canEvolve(h)) { const list = Object.values(EVOS).filter(e => e.cls === h.kind); evolve(h, list[d(list.length) - 1].id); }
    while (h.attr > 0 && raise(h, Object.keys(c.stats).sort((a, b) => c.stats[b] - c.stats[a])[0])) { /* atributo principal */ }
    while (h.attr > 0 && raise(h, 'con')) { /* depois constituição */ }
  }
  function autoShop(s) {
    for (const h of s.heroes) {
      if (!h.ai) continue;
      for (const slot of ['weapon', 'armor', 'acc']) {
        const better = id => ITEMS[id].slot === slot && fits(h, id) && ITEMS[id].price > ITEMS[h.gear[slot]].price;
        const own = s.bag.filter(b => b.owner === h.id && better(b.id)).sort((a, b) => ITEMS[b.id].price - ITEMS[a.id].price)[0];
        const buy = shopStock(s).filter(id => better(id) && ITEMS[id].price <= h.gold).sort((a, b) => ITEMS[b].price - ITEMS[a].price)[0];
        if (own && (!buy || ITEMS[own.id].price >= ITEMS[buy].price)) { s.bag.splice(s.bag.indexOf(own), 1); wear(s, h, own.id); }
        else if (buy && s.phase === 'shop') { h.gold -= ITEMS[buy].price; wear(s, h, buy); }
      }
    }
  }
  // ouro do grupo é repartido: cada um tem o seu
  const split = (s, total) => { for (const h of s.heroes) h.gold += Math.ceil(total / s.heroes.length); };
  const shopStock = s => Object.keys(ITEMS).filter(id => ITEMS[id].tier > 0 && ITEMS[id].tier <= (s.node >= 11 ? 3 : s.node >= 5 ? 2 : 1));
  const count = (s, id) => (id === 'potion' ? s.potions : s.items[id] || 0);
  const spend = (s, id) => { if (id === 'potion') s.potions--; else s.items[id]--; };

  const fits = (h, id) => !ITEMS[id].cls || ITEMS[id].cls.includes(CLASSES[h.kind].kin || h.kind);
  // recompensa de combate: um equipamento útil para alguém do grupo
  function dropLoot(s, boss) {
    const tier = s.node >= 11 ? 3 : s.node >= 5 ? 2 : 1;
    let pool = Object.keys(ITEMS).filter(id => { const it = ITEMS[id]; return it.slot !== 'use' && it.tier > 0 && it.tier <= tier && s.heroes.some(h => fits(h, id) && h.gear[it.slot] !== id) && !s.bag.some(b => b.id === id); });
    if (boss) { const best = pool.filter(id => ITEMS[id].rar >= 3); if (best.length) pool = best; }
    const id = pool[d(pool.length) - 1];
    if (!id) return null;
    const can = s.heroes.filter(h => fits(h, id) && h.gear[ITEMS[id].slot] !== id), h = can[d(can.length) - 1];
    s.bag.push({ id, owner: h.id });
    return id;
  }
  const sellPrice = id => Math.floor(ITEMS[id].price / 2);
  function wear(s, h, id) {
    const slot = ITEMS[id].slot, old = h.gear[slot];
    change(h, () => (h.gear[slot] = id));
    if (ITEMS[old].price > 0 && ITEMS[old].tier > 0 || ITEMS[old].slot === 'acc') s.bag.push({ id: old, owner: h.id });
  }

  function manage(s, a, ev) {
    const h = s.heroes.find(q => q.id === a.hero);
    if (a.type === 'learn') {
      if (!h || !learn(h, a.skill)) return false;
      note(s, `📖 ${h.name} aprendeu ${(ABILITIES[a.skill] || TALENTS[a.skill]).name}.`);
      ev.push({ t: 'rest' });
      return true;
    }
    if (!h) return false;
    const inTown = !!(s.combat && s.combat.town);
    if (['pet', 'mount', 'forge', 'contract'].includes(a.type) && !inTown) return false;
    if (a.type === 'buy' && !inTown && s.phase !== 'shop') return false;
    if (a.type === 'contract') { const q = CONTRACTS.find(c => c.id === a.id); if (!q || s.contract) return false; s.contract = { id: q.id, base: q.value(s) }; note(s, `📜 Contrato aceito: ${q.name}.`); ev.push({ t: 'coin' }); return true; }
    if (a.type === 'forge') { const price = forgePrice(h); if ((h.forge || 0) >= 5 || h.gold < price) return false; h.gold -= price; h.forge = (h.forge || 0) + 1; note(s, `🔨 A arma de ${h.name} agora é +${h.forge}.`); ev.push({ t: 'coin' }); return true; }
    if (a.type === 'pet' || a.type === 'mount') {
      const all = a.type === 'pet' ? D.PETS : D.MOUNTS, it = own(all, a.item) && all[a.item];
      if (!it || h[a.type] === a.item || h.gold < it.price) return false;
      h.gold -= it.price; h[a.type] = a.item;
      if (s.combat && s.combat.town) h.flies = !!(CLASSES[h.kind].flies || (h.mount === 'grifo' || h.mount === 'dragaom'));
      note(s, `🐾 ${h.name} agora tem: ${it.name}.`); ev.push({ t: 'coin' }); return true;
    }
    if (a.type === 'forget') { if (!forget(h, a.skill)) return false; ev.push({ t: 'rest' }); return true; }
    if (a.type === 'evolve') { if (!evolve(h, a.id)) return false; note(s, `✨ ${h.name} evoluiu para ${EVOS[a.id].name}!`); ev.push({ t: 'level', level: h.level }); claim(s); return true; }
    if (a.type === 'attr') { if (!raise(h, a.stat)) return false; ev.push({ t: 'rest' }); return true; }
    if (a.type === 'equip' || a.type === 'sell') { // só o dono mexe no próprio item
      const i = s.bag.findIndex(b => b.id === a.item && b.owner === h.id);
      if (i < 0) return false;
      if (a.type === 'sell') { s.bag.splice(i, 1); h.gold += sellPrice(a.item); }
      else { if (!fits(h, a.item)) return false; s.bag.splice(i, 1); wear(s, h, a.item); note(s, `🎽 ${h.name} equipou ${ITEMS[a.item].name}.`); }
      ev.push({ t: 'coin' });
      return true;
    }
    if (!shopStock(s).includes(a.item)) return false;
    const it = ITEMS[a.item];
    if (it.slot === 'use') {
      if (h.gold < it.price) return false;
      h.gold -= it.price;
      if (a.item === 'potion') s.potions++; else s.items[a.item] = (s.items[a.item] || 0) + 1;
    } else {
      if (!fits(h, a.item) || h.gear[it.slot] === a.item || h.gold < it.price) return false;
      h.gold -= it.price;
      wear(s, h, a.item);
      note(s, `🛒 ${h.name} equipou ${it.name}.`);
    }
    ev.push({ t: 'coin' });
    return true;
  }

  function create(defs, diff, action, phases, duel) {
    if (Number(phases) === -2) { // duelo: sempre dois jogadores, ação em tempo real
      const o = duelOpts(duel);
      const s = create(defs.slice(0, 2).map((q, i) => Object.assign({}, q, { ai: o.foe === 'bot' && i === 1 })), diff, true, 1);
      newDuel(s, o);
      return s;
    }
    const arena = Number(phases) === -1;
    if (arena) { action = true; phases = 0; }
    const s = { phases: Math.max(1, Math.min(FIGHTS.length, Number(phases) || FIGHTS.length)), action: !!action, phase: 'scene', node: 0, diff: own(DIFF, diff) ? diff : 'normal', heroes: defs.slice(0, 4).map(makeHero), kills: {}, potions: 2 + defs.slice(0, 4).filter(h => h.cls === 'clerigo').length, items: { gpotion: 0, ether: 0, bomb: 1 }, bag: [], xp: 0, level: 1, log: [], combat: null, result: null, flags: {}, seq: 0, retry: null, arena, wave: arena ? 1 : 0, contract: null, act: '' };
    // grupos pequenos ganham mais vida para compensar
    const boost = [2, 1.45, 1.15, 1][s.heroes.length - 1];
    for (const h of s.heroes) {
      h.boost = boost; h.max = Math.round(h.max * boost) + bonus(h, 'hp'); h.hp = h.max;
      h.speed += bonus(h, 'speed'); h.maxSlots += bonus(h, 'slots'); h.slots = h.maxSlots;
    }
    note(s, '📜 A aventura começa: ' + s.heroes.map(h => h.name).join(', ') + '.');
    if (arena) startCombat(s, waveNode(s), []);
    return s;
  }

  // ---------- duelo 1x1: cada um monta o herói num draft de itens sorteados ----------
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = d(i + 1) - 1; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const one = list => list[d(list.length) - 1];
  // opções da partida; o primeiro valor de cada lista é o padrão
  const DUEL_OPTS = { mount: [true, false], pet: [true, false], rounds: [3, 1, 5], gear: ['lendario', 'epico', 'basico'], skills: [2, 0, 1], pick: [false, true], mirror: [false, true], choice: [true, false], comeback: [true, false], swapclass: [true, false], foe: ['jogador', 'bot'] };
  const duelOpts = o => {
    const r = Object.fromEntries(Object.entries(DUEL_OPTS).map(([k, list]) => [k, o && list.includes(o[k]) ? o[k] : list[0]]));
    if (r.mirror) r.choice = r.comeback = r.swapclass = false; // heróis iguais do começo ao fim
    return r;
  };
  // um herói de duelo: classe dada, o resto (itens, montaria, pet, habilidades) sorteado
  function dealHero(h, i, cls, o) {
    const q = makeHero({ cls, name: h.name, owner: h.owner, ai: h.ai }, i), size = o.choice ? 3 : 1;
    q.league = o.gear;
    q.extra = [];
    q.offer = {};
    for (const slot of duelSlots(o)) { // o primeiro de cada trio já vem equipado
      const taken = Object.values(q.offer).flat();
      q.offer[slot] = shuffle(duelPool(q, slot, o).filter(id => !taken.includes(id))).slice(0, size);
      setSlot(q, slot, q.offer[slot][0]);
    }
    if (!o.choice) q.offer = {};
    return q;
  }
  // cada espaço do sorteio: itens, montaria, pet e habilidades extras
  const duelSlots = o => [...(o.gear === 'basico' ? [] : ['weapon', 'armor', 'acc']), ...(o.mount ? ['mount'] : []), ...(o.pet ? ['pet'] : []), ...Array.from({ length: o.skills }, (_, i) => 'skill' + i)];
  function duelPool(q, slot, o) {
    if (slot === 'mount') return Object.keys(MOUNTS).filter(id => MOUNTS[id].legend);
    if (slot === 'pet') return Object.keys(PETS);
    if (slot.startsWith('skill')) return CLASSES[q.kind].abilities.filter(id => !q.known.includes(id));
    return Object.keys(ITEMS).filter(id => ITEMS[id].slot === slot && ITEMS[id].rar === (o.gear === 'epico' ? 3 : 4) && fits(q, id));
  }
  const slotValue = (q, slot) => (slot === 'mount' || slot === 'pet' ? q[slot] : slot.startsWith('skill') ? q.extra[+slot[5]] : q.gear[slot]);
  function setSlot(q, slot, id) {
    if (slot === 'mount' || slot === 'pet') q[slot] = id;
    else if (slot.startsWith('skill')) { q.extra[+slot[5]] = id; q.known = CLASSES[q.kind].start.concat(q.extra.filter(Boolean)); }
    else q.gear[slot] = id;
  }
  // escolha entre as opções: livre no sorteio; entre rodadas, só quem perdeu, em um espaço
  function pickOffer(s, a) {
    const q = s.duel, i = s.heroes.findIndex(h => h.id === a.hero), h = s.heroes[i];
    if (!h || q.ready[i] || !h.offer || typeof a.slot !== 'string' || !Array.isArray(h.offer[a.slot]) || !h.offer[a.slot].includes(a.id)) return false;
    if (s.phase === 'duelend' && !(q.free && q.free[i])) { // quem trocou de classe escolhe tudo de novo
      const w = q.swap;
      if (!w || w.hero !== i || (w.slot && w.slot !== a.slot)) return false;
      if (!w.slot) w.was = slotValue(h, a.slot);
      w.slot = a.id === w.was ? null : a.slot; // voltar ao item antigo libera a troca de novo
    } else if (s.phase !== 'draft' && s.phase !== 'duelend') return false;
    setSlot(h, a.slot, a.id);
    return true;
  }
  // troca de classe entre rodadas; voltar a uma classe já vista traz o mesmo sorteio (não dá para ficar sorteando)
  function changeClass(s, a) {
    const q = s.duel, i = s.heroes.findIndex(h => h.id === a.hero), h = s.heroes[i];
    if (!h || s.phase !== 'duelend' || !q.opts.swapclass || q.ready[i] || !own(CLASSES, a.cls) || a.cls === h.kind) return false;
    q.stash[i][h.kind] = { hero: h, free: q.free[i] };
    const back = own(q.stash[i], a.cls) && q.stash[i][a.cls];
    s.heroes[i] = back ? back.hero : dealHero(h, i, a.cls, q.opts);
    q.free[i] = back ? back.free : q.champion === null;
    q.chose[i] = true;
    return true;
  }
  const fresh = () => ({ stash: [{}, {}], free: [false, false], chose: [false, false] });
  const twin = (a, b) => Object.assign(b, { gear: Object.assign({}, a.gear), mount: a.mount, pet: a.pet, known: a.known.slice(), extra: a.extra.slice() });
  function newDuel(s, o = s.duel.opts) { // o que não foi escolhido nas opções é sorteado
    const drawn = shuffle(Object.keys(CLASSES)), kept = i => o.pick || (s.duel && s.duel.chose && s.duel.chose[i]);
    const classes = s.heroes.map((h, i) => (kept(i) ? h.kind : drawn[i]));
    if (o.mirror) classes[1] = classes[0];
    s.heroes = s.heroes.map((h, i) => dealHero(h, i, classes[i], o));
    if (o.mirror) twin(s.heroes[0], s.heroes[1]);
    s.duel = { round: 1, wins: [0, 0], winner: null, champion: null, opts: o, rerolls: 1, mine: [1, 1], ready: [false, false], swap: null, ...fresh() };
    s.phase = 'draft'; s.combat = null;
  }
  // em rede: cada um sorteia de novo só o próprio herói, uma vez (no espelho, muda os dois)
  function rerollHero(s, i) {
    const q = s.duel, o = q.opts, h = s.heroes[i];
    if (!h || s.phase !== 'draft' || !(q.mine[i] > 0)) return false;
    const cls = o.pick ? h.kind : one(Object.keys(CLASSES).filter(c => s.heroes.every(x => x.kind !== c)));
    s.heroes[i] = dealHero(h, i, cls, o);
    if (o.mirror) { const j = 1 - i; s.heroes[j] = dealHero(s.heroes[j], j, cls, o); twin(s.heroes[i], s.heroes[j]); }
    q.mine[i]--; q.ready = [false, false];
    return true;
  }
  // força por classe no duelo [dano, vida], uma tabela por tipo de item, calibrada por simulação (tools/sim.js)
  const DUEL = {
    lendario: { guerreiro: [1.03, 0.93], mago: [1.36, 1.13], ladino: [1.23, 1.04], clerigo: [1.25, 1.07], patrulheiro: [1.03, 0.93], barbaro: [1.01, 0.92], bardo: [1.21, 1.04], druida: [1.09, 0.97], valquiria: [1.09, 0.96] },
    epico: { guerreiro: [0.92, 0.93], mago: [1.17, 1.1], ladino: [1.17, 1.1], clerigo: [1.16, 1.09], patrulheiro: [0.9, 0.91], barbaro: [0.91, 0.92], bardo: [1.15, 1.09], druida: [0.89, 0.91], valquiria: [0.99, 0.97] },
    basico: { guerreiro: [1.19, 0.95], mago: [1.5, 1.11], ladino: [1.51, 1.11], clerigo: [1.42, 1.07], patrulheiro: [1.18, 0.94], barbaro: [1.13, 0.91], bardo: [1.48, 1.1], druida: [1.07, 0.87], valquiria: [1.23, 0.96] },
  };
  // sem montaria quem ataca de longe leva vantagem: esta correção multiplica dano e vida
  const ON_FOOT = { guerreiro: 1.03, mago: 0.97, ladino: 1.03, clerigo: 1.01, patrulheiro: 0.95, barbaro: 1.04, bardo: 1.02, druida: 0.92, valquiria: 1.03 };
  // ficha do herói no duelo: a mesma usada na luta e mostrada no sorteio
  function duelSheet(h) {
    const c = CLASSES[h.kind], [power, life] = DUEL[h.league || 'lendario'][h.kind].map(v => v * (h.mount ? 1 : ON_FOOT[h.kind]));
    return { power, max: Math.round((60 + c.hp * 2 + mod(h.stats.con) * 3 + bonus(h, 'hp') * 2) * life), speed: c.speed + bonus(h, 'speed'), maxSlots: (c.slots ? 3 : 0) + bonus(h, 'slots') };
  }
  function duelRound(s, ev) {
    const themes = ['forest', 'crypt', 'mountain', 'lair', 'snow', 'swamp'], theme = themes[d(themes.length) - 1];
    s.combat = { id: ++s.seq, theme, title: `Duelo, rodada ${s.duel.round}: ${s.duel.wins.join(' x ')}`, blocks: [[4, 2], [7, 5], [4, 6], [7, 1]], mons: [], order: [], ti: 0, round: 1, shots: [], zones: [], effects: [], orbs: [], barrels: [], chests: [], traps: [], drops: [], water: [], reserve: [], power: 1, clock: 0, duel: true };
    s.phase = 'combat'; s.potions = 0; s.items = { gpotion: 0, ether: 0, bomb: 0 };
    s.heroes.forEach((h, i) => {
      for (const k of ['cd', 'slam', 'held', 'aim', 'windup', 'wind', 'warn']) delete h[k];
      Object.assign(h, { second: i === 1, level: 5, ult: 0, bless: false, mark: null, pt: 1, aura: undefined }, duelSheet(h));
      h.hp = h.max; h.healLeft = Math.round(h.max * 0.25); h.slots = h.maxSlots;
      prep(h);
      h.px = i ? 27 : 9; h.pz = 12;
    });
    ev.push({ t: 'banner', text: 'Duelo', sub: 'Rodada ' + s.duel.round });
  }
  function duelCheck(s, ev) {
    if (s.phase !== 'combat') return true;
    const up = s.heroes.map(h => h.hp > 0);
    if (up[0] && up[1]) return false;
    const q = s.duel, w = up[0] ? 0 : up[1] ? 1 : null;
    q.winner = w; if (w !== null) q.wins[w]++;
    const need = Math.ceil(q.opts.rounds / 2);
    q.champion = q.wins[0] >= need ? 0 : q.wins[1] >= need ? 1 : null;
    s.phase = 'duelend'; s.combat = null;
    q.swap = null;
    Object.assign(q, fresh());
    if (w !== null && q.champion === null && q.opts.comeback) { // quem perdeu troca um item antes da próxima
      const h = s.heroes[1 - w];
      q.swap = { hero: 1 - w, slot: null, was: null };
      h.offer = {};
      for (const slot of duelSlots(q.opts)) {
        const now = slotValue(h, slot);
        h.offer[slot] = [now, ...shuffle(duelPool(h, slot, q.opts).filter(id => id !== now)).slice(0, 2)];
      }
    }
    ev.push({ t: 'banner', text: w === null ? 'Empate' : s.heroes[w].name, sub: w === null ? 'Ninguém ficou de pé' : q.champion !== null ? 'Venceu o duelo!' : 'Venceu a rodada' });
    return true;
  }

  function note(s, t) { s.log.push(t); if (s.log.length > 60) s.log.shift(); }
  const units = s => (s.combat ? s.heroes.concat(s.combat.mons) : s.heroes);
  const byId = (s, id) => units(s).find(u => u.id === id);
  const current = s => (s.combat ? byId(s, s.combat.order[s.combat.ti]) : null);
  const alive = u => u.hp > 0;
  const unitAt = (s, x, y) => units(s).find(u => u.x === x && u.y === y && (alive(u) || u.side === 'h'));
  const blocked = (s, x, y) => s.combat.blocks.some(b => b[0] === x && b[1] === y);
  const abilitiesOf = u => (u.side === 'm' ? u.ab || MONSTERS[u.kind].ab : CLASSES[u.kind].abilities.filter(a => u.known.includes(a)).concat(u.evo ? [EVOS[u.evo].skill] : [])).map(a => ABILITIES[a]);

  // ---------- progressão ----------
  function gainXP(s, n, ev) {
    s.xp += n;
    while (s.level < D.XP.length && s.xp >= D.XP[s.level]) {
      s.level++;
      for (const h of s.heroes) {
        const c = CLASSES[h.kind];
        change(h, () => (h.level = s.level));
        if (s.level % 2 === 0) h.attr += 2;
        const gain = Math.round((c.hpLvl + mod(h.stats.con)) * h.boost);
        h.max += gain;
        h.maxSlots = (c.slots ? [0, 2, 3, 4, 5, 6, 7, 8, 9, 9, 10, 10, 11][s.level] : 0) + bonus(h, 'slots');
        h.points++;
        if (h.ai) { autoLearn(h); autoGrow(s, h); }
        h.hp = h.max; h.slots = h.maxSlots;
      }
      note(s, `⭐ O grupo alcançou o nível ${s.level}!`);
      ev.push({ t: 'level', level: s.level });
    }
  }

  // ---------- campanha ----------
  function enterNode(s, ev) {
    const n = CAMPAIGN[s.node];
    s.result = null; s.acted = {}; s.report = []; s.advantage = false;
    if (n.type === 'combat') startCombat(s, n, ev);
    else if (n.type === 'shop' && s.action) { s.market = true; startTown(s, ev, n.title); }
    else { s.phase = n.type === 'story' ? 'scene' : n.type; if (n.type === 'end') ev.push({ t: 'victory' }); }
  }
  // campanha encurtada: "fases" = quantas batalhas serão jogadas (o dragão é sempre a última)
  const FIGHTS = CAMPAIGN.map((n, i) => (n.type === 'combat' ? i : -1)).filter(i => i >= 0);
  function inRoute(s, i) {
    const total = FIGHTS.length, n = Math.max(1, Math.min(total, s.phases || total));
    const picked = n === 1 ? [FIGHTS[total - 1]] : Array.from({ length: n }, (_, k) => FIGHTS[Math.round(k * (total - 1) / (n - 1))]);
    const node = CAMPAIGN[i];
    if (node.type === 'combat') return picked.includes(i);
    if (i === 0 || node.type === 'shop' || node.type === 'end') return true;
    return picked.includes(FIGHTS.find(f => f > i));
  }
  function advance(s, ev) {
    while (s.node < CAMPAIGN.length - 1) {
      s.node++;
      if (inRoute(s, s.node)) break;
      const n = CAMPAIGN[s.node];
      if (n.type !== 'combat') continue;
      // batalha pulada: o grupo ainda recebe a experiência e o ouro dela
      const xp = n.foes.reduce((t, k) => t + MONSTERS[k].xp, 0);
      split(s, 20 + Math.round(xp / 2));
      gainXP(s, Math.round(xp * 1.1), ev);
    }
    const act = actOf(s.node);
    if (s.action && act !== s.act) { const first = !s.act; s.act = act; if (!first && !s.skipTown && CAMPAIGN[s.node].type !== 'shop') { autoShop(s); return startTown(s, ev); } }
    enterNode(s, ev);
    autoShop(s);
  }

  // Cada herói faz uma ação por cena: opções da história, talentos de classe e ações gerais.
  const X = (cls, label, stat, dc, ok, fail) => ({ cls, label, check: { stat, dc }, ok, fail });
  const R = (text, o) => Object.assign({ text }, o);
  const ok = (t, o) => R(t, o);
  const gen = (label, stat, dc, good, bad) => ({ label, check: { stat, dc }, ok: good, fail: bad });
  const SIGNATURE = [
    ['guerreiro', 'str', [['Treinar o grupo', { xp: 20 }], ['Quebrar um cofre enferrujado', { gold: 45 }], ['Improvisar barricadas', { ambush: true }], ['Carregar os feridos', { heal: 10 }]]],
    ['mago', 'int', [['Identificar um achado arcano', { gold: 40 }], ['Estudar um grimório', { xp: 25 }], ['Destilar um tônico', { potion: 1 }], ['Armar uma runa explosiva', { bomb: 1 }]]],
    ['ladino', 'dex', [['Montar um frasco explosivo', { bomb: 1 }], ['Abrir um baú trancado', { gold: 50 }], ['Espionar o inimigo', { ambush: true }], ['Trapacear nos dados', { gold: 35, xp: 10 }]]],
    ['clerigo', 'wis', [['Rezar uma bênção de cura', { heal: 14 }], ['Consagrar água', { potion: 1 }], ['Ouvir um presságio', { xp: 25 }], ['Inspirar os heróis', { help: true, xp: 10 }]]],
    ['patrulheiro', 'wis', [['Colher ervas curativas', { potion: 1 }], ['Caçar e vender peles', { gold: 40 }], ['Rastrear o inimigo', { ambush: true }], ['Preparar uma refeição', { heal: 10 }]]],
    ['barbaro', 'str', [['Intimidar saqueadores', { gold: 45 }], ['Caçar com as próprias mãos', { heal: 12 }], ['Derrubar o acampamento inimigo', { ambush: true }], ['Vencer um duelo de força', { xp: 25 }]]],
    ['bardo', 'cha', [['Cantar por moedas', { gold: 50 }], ['Contar o feito do grupo', { xp: 25 }], ['Acalmar os ânimos', { heal: 10, help: true }], ['Arrancar segredos de um viajante', { ambush: true }]]],
    ['druida', 'wis', [['Pedir aos pássaros que espiem', { ambush: true }], ['Brotar frutos curativos', { potion: 1 }], ['Ouvir as árvores', { xp: 25 }], ['Chuva restauradora', { heal: 14 }]]],
  ].reduce((m, [cls, stat, list]) => (m[cls] = list.map(([label, gain]) => X(cls, label, stat, 12, ok('Deu certo!', gain), ok('Não foi desta vez.', {}))), m), {});
  const GENERAL = [
    gen('👀 Vigiar os arredores', 'wis', 12, R('Vocês pegam os inimigos de surpresa.', { ambush: true }), R('Só sombras.', {})),
    gen('🎒 Vasculhar suprimentos', 'int', 12, R('Uma poção esquecida.', { potion: 1 }), R('Armadilha velha!', { hurt: 3 })),
    gen('🤝 Encorajar o grupo (próximo com vantagem)', 'cha', 12, R('Os ânimos se acendem.', { help: true, xp: 10 }), R('Ninguém se comove.', {})),
    gen('🩹 Tratar ferimentos', 'wis', 11, R('Curativos firmes.', { heal: 8 }), R('Ajuda um pouco.', { heal: 3 })),
    gen('🗺️ Desenhar um mapa', 'int', 12, R('O mapa vale experiência.', { xp: 20 }), R('Vocês se perdem um pouco.', {})),
    gen('💰 Pechinchar com viajantes', 'cha', 12, R('Ótimo negócio.', { gold: 35 }), R('Vocês pagam caro.', { gold: 5 })),
    gen('🧗 Explorar um caminho alto', 'dex', 13, R('Lá em cima, um tesouro.', { gold: 50 }), R('Uma queda feia.', { hurt: 4 })),
    gen('🔥 Improvisar uma bomba', 'int', 13, R('Funcionou!', { bomb: 1 }), R('Explodiu cedo.', { hurt: 3 })),
    gen('🎣 Pescar e cozinhar', 'wis', 11, R('Barriga cheia.', { heal: 10 }), R('Nada morde.', {})),
    gen('⛏️ Cavar em ruínas', 'str', 13, R('Relíquias!', { gold: 45, xp: 10 }), R('Só poeira.', {})),
    gen('📖 Contar lendas ao fogo', 'cha', 11, R('Todos aprendem algo.', { xp: 20 }), R('Bocejos.', {})),
    gen('🏋️ Treinar até o limite', 'con', 13, R('Vocês ficam mais fortes.', { xp: 30 }), R('Exaustão.', { hurt: 2 })),
  ];
  function choicesFor(s) {
    const n = CAMPAIGN[s.node], mine = c => s.heroes.some(h => h.kind === c.cls);
    // cada cena sorteia um conjunto diferente de talentos e ações gerais
    const scene = CAMPAIGN.slice(0, s.node).filter(q => q.type === 'story').length;
    const talents = Object.values(SIGNATURE).map(list => list[scene % list.length]);
    const general = [0, 1, 2, 3].map(k => GENERAL[(scene * 4 + k) % GENERAL.length]);
    return (n.choices || []).concat((n.classChoices || []).filter(mine), talents.filter(mine), general);
  }
  const acted = s => s.acted || (s.acted = {});
  const toAct = s => s.heroes.filter(h => acted(s)[h.id] === undefined);
  const takenBy = (s, i) => s.heroes.find(h => acted(s)[h.id] === i);
  const canPick = (s, h, i) => { const c = Number.isInteger(i) && choicesFor(s)[i]; return !!c && (!c.cls || c.cls === h.kind) && !takenBy(s, i); };

  function perform(s, h, i, ev, show) {
    const ch = choicesFor(s)[i];
    let out = ch.ok, roll = null;
    if (ch.check) {
      const st = ch.check.stat, adv = !!ch.cls || !!s.advantage;
      const d20 = adv ? Math.max(d(20), d(20)) : d(20), m = mod(h.stats[st]) + prof(s.level), ok = d20 + m >= ch.check.dc;
      s.advantage = false;
      roll = { d20, mod: m, dc: ch.check.dc, ok, adv };
      if (show) ev.push({ t: 'roll', who: h.name, label: (adv ? 'Vantagem · ' : '') + 'Teste de ' + { str: 'Força', dex: 'Destreza', con: 'Constituição', int: 'Inteligência', wis: 'Sabedoria', cha: 'Carisma' }[st], d20, mod: m, dc: ch.check.dc, ok, big: true });
      note(s, `🎲 ${h.name}: ${d20}+${m} contra CD ${ch.check.dc} — ${ok ? 'sucesso' : 'falha'}.`);
      if (!ok) out = ch.fail;
    }
    if (out.gold) h.gold += out.gold;
    if (out.potion) s.potions += out.potion;
    if (out.bomb) s.items.bomb = (s.items.bomb || 0) + out.bomb;
    if (out.hurt) for (const o of s.heroes) o.hp = Math.max(1, o.hp - out.hurt);
    if (out.heal) for (const o of s.heroes) o.hp = Math.min(o.max, o.hp + out.heal);
    if (out.ambush) s.flags.ambush = true;
    if (out.help) s.advantage = true;
    acted(s)[h.id] = i;
    (s.report || (s.report = [])).push({ id: h.id, who: h.name, action: ch.label, roll, text: out.text, gold: out.gold || 0, xp: out.xp || 0, potion: out.potion || 0, bomb: out.bomb || 0, hurt: out.hurt || 0, heal: out.heal || 0 });
    if (out.xp) gainXP(s, out.xp, ev);
  }

  // quando todos os jogadores agiram, a IA faz a parte dela e a cena se resolve
  function settle(s, ev) {
    if (s.phase !== 'scene' || toAct(s).some(h => !h.ai)) return false;
    for (const h of toAct(s)) {
      const list = choicesFor(s), open = list.map((c, i) => i).filter(i => canPick(s, h, i));
      const i = open.find(i => list[i].cls) ?? open[0];
      if (i !== undefined) perform(s, h, i, ev, false);
    }
    const sum = k => s.report.reduce((t, r) => t + r[k], 0);
    s.phase = 'result';
    s.result = { text: 'O grupo agiu. Veja o que aconteceu:', report: s.report, gold: sum('gold'), xp: sum('xp'), potion: sum('potion'), hurt: sum('hurt') };
    return true;
  }

  function choose(s, i, ev, who) {
    const open = toAct(s);
    const h = who ? open.find(q => q.id === who) : open.find(q => !q.ai && canPick(s, q, i)) || open.find(q => canPick(s, q, i));
    if (!h || !canPick(s, h, i)) return false;
    perform(s, h, i, ev, true);
    settle(s, ev);
    return true;
  }

  // objetivo opcional de cada batalha: vale ouro e poção a mais
  function objective(s) {
    return s.node % 2
      ? { text: 'Vença sem nenhum herói caído', done: () => s.heroes.every(h => h.hp > 0) }
      : { text: s.action ? 'Vença em até 60 segundos' : 'Vença em até 8 rodadas', done: () => (s.action ? (s.combat.clock || 0) <= 60 : s.combat.round <= 8) };
  }

  const EVOLVED = ['', '', 'Veterano', 'Ancestral'], EXTRA = { goblin: 'sling', cultista: 'quake', lobo: 'fang', ogro: 'quake', aranha: 'web', harpia: 'web', gargula: 'quake', morcego: 'fang' };
  function evolveMonster(m, tier) {
    m.tier = tier;
    const k = 1 + 0.12 * (tier - (m.hp < m.max ? 2 : 1));
    m.name = m.name.replace(/ (Veterano|Ancestral)$/, '') + ' ' + EVOLVED[tier];
    m.hp = m.max = Math.round(m.max * k);
    const extra = EXTRA[MONSTERS[m.kind].look || m.kind];
    if (extra && !MONSTERS[m.kind].ab.includes(extra)) m.ab = MONSTERS[m.kind].ab.concat(extra);
  }

  // o lado dos heróis alcança o lado dos monstros?
  function open(blocks) {
    const wall = new Set(blocks.map(b => b[0] + ',' + b[1])), seen = new Set(['0,3']), list = [[0, 3]];
    for (let i = 0; i < list.length; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = list[i][0] + dx, y = list[i][1] + dy, k = x + ',' + y;
      if (x >= 0 && y >= 0 && x < W && y < H && !wall.has(k) && !seen.has(k)) { seen.add(k); list.push([x, y]); }
    }
    return list.length === W * H - wall.size;
  }

  // missões secundárias: progresso medido pela campanha inteira
  const slain = (s, ...kinds) => kinds.reduce((t, k) => t + (s.kills[k] || 0), 0);
  const QUESTS = [
    { id: 'goblins', name: 'Praga Verde', desc: 'Derrote 8 goblins e orcs.', goal: 8, gold: 60, potion: 1, value: s => slain(s, 'goblin', 'arqueiro', 'orc', 'xama', 'gruk') },
    { id: 'chefes', name: 'Caçadores de Coroas', desc: 'Derrote 3 chefes.', goal: 3, gold: 150, potion: 2, value: s => Object.keys(MONSTERS).filter(k => MONSTERS[k].boss).reduce((t, k) => t + slain(s, k), 0) },
    { id: 'mortos', name: 'Descanso Eterno', desc: 'Derrote 10 mortos-vivos.', goal: 10, gold: 120, potion: 1, value: s => slain(s, 'esqueleto', 'zumbi', 'guarda', 'espectro') },
    { id: 'ceus', name: 'Donos do Céu', desc: 'Derrote 5 inimigos voadores.', goal: 5, gold: 120, potion: 1, value: s => slain(s, 'morcego', 'harpia', 'gargula') },
    { id: 'baus', name: 'Caça ao Tesouro', desc: 'Abra 6 baús nas arenas (modo Ação).', goal: 6, gold: 100, potion: 2, value: s => s.opened || 0 },
    { id: 'evo', name: 'Lendas Vivas', desc: 'Evolua a classe de todos os heróis.', goal: 1, gold: 100, potion: 1, value: s => (s.heroes.every(h => h.evo) ? 1 : 0) },
    { id: 'bestas', name: 'Grande Bestiário', desc: 'Registre 18 criaturas diferentes.', goal: 18, gold: 200, potion: 2, value: s => Object.keys(s.kills).length },
  ];
  const quests = s => QUESTS.map(q => ({ id: q.id, name: q.name, desc: q.desc, goal: q.goal, gold: q.gold, potion: q.potion, now: Math.min(q.goal, q.value(s)), done: !!(s.done || {})[q.id] }));
  function claim(s) {
    const q0 = s.contract && CONTRACTS.find(q => q.id === s.contract.id);
    if (q0 && q0.value(s) - s.contract.base >= q0.goal) { for (const h of s.heroes) h.gold += q0.gold; s.contract = null; note(s, `📜 Contrato cumprido: ${q0.name}! +${q0.gold} ouro por herói.`); }
    for (const q of QUESTS) {
      if ((s.done || (s.done = {}))[q.id] || q.value(s) < q.goal) continue;
      s.done[q.id] = true;
      for (const h of s.heroes) h.gold += q.gold;
      s.potions += q.potion;
      note(s, `📜 Missão cumprida: ${q.name}! +${q.gold} ouro por herói.`);
    }
  }

  // ---------- combate ----------
  // força de cada luta do modo Ação, calibrada com 100 campanhas simuladas (chave = posição na campanha)
  const POWER = { 2: 0.74, 5: 1.55, 6: 0.92, 9: 1.55, 10: 1.05, 12: 1.4, 15: 1.45, 17: 1.4, 19: 0.82, 23: 1.35, 25: 1.45, 27: 1.35, 30: 1.45, 32: 1.35 };
  function startCombat(s, n, ev) {
    s.retry = JSON.stringify({ heroes: s.heroes, potions: s.potions, items: s.items, bag: s.bag, flags: s.flags });
    const party = s.heroes.length, df = DIFF[s.diff];
    const boss = MONSTERS[n.foes[0]].boss;
    const count = boss ? Math.min(n.foes.length, party) : Math.min(n.foes.length, party + 1);
    const hpK = df.hp * (boss ? 0.3 + 0.175 * party : 1);
    const mons = n.foes.slice(0, count).map((k, i) => {
      const m = MONSTERS[k];
      const hp = Math.max(4, Math.round(m.hp * (m.boss ? hpK : df.hp) * threat(s)));
      return { id: 'm' + i, side: 'm', kind: k, name: m.name + (n.foes.indexOf(k) !== n.foes.lastIndexOf(k) ? ' ' + (i + 1) : ''), hp, max: hp, ac: m.ac, speed: m.speed, x: 0, y: 0, used: {}, level: 1 };
    });
    const blocks = [], taken = new Set();
    for (let i = 0; i < 9; i++) {
      const x = 3 + d(6) - 1, y = d(H) - 1;
      if (!taken.has(x + ',' + y)) { taken.add(x + ',' + y); blocks.push([x, y]); }
    }
    while (blocks.length && !open(blocks)) blocks.pop(); // o sorteio nunca pode fechar o caminho
    // monstros evoluem junto com a jornada
    const tier = s.level >= 9 ? 3 : s.level >= 5 ? 2 : 1;
    for (const m of mons) if (!MONSTERS[m.kind].boss && tier > 1) evolveMonster(m, tier);
    s.combat = { id: ++s.seq, theme: n.theme, title: n.title, blocks, mons, order: [], ti: 0, round: 1 };
    s.phase = 'combat';
    const rows = [3, 5, 1, 6];
    s.heroes.forEach((h, i) => Object.assign(h, { x: i % 2 ? 0 : 1, y: rows[i], used: {}, fails: 0, bless: false, mark: null, slowed: false }));
    const spots = [[10, 3], [10, 5], [9, 1], [11, 4], [10, 7], [11, 1]];
    mons.forEach((m, i) => { m.x = spots[i][0]; m.y = spots[i][1]; });
    if (s.flags.ambush) { mons.forEach(m => (m.hp = Math.ceil(m.hp * 0.65))); delete s.flags.ambush; }
    if (s.action) { // modo Ação: posições contínuas e inimigos mais resistentes (há muito mais golpes)
      Object.assign(s.combat, { shots: [], zones: [] });
      for (const u of units(s)) prep(u);
      s.combat.power = s.arena ? 1 : POWER[s.node] || 1;
      for (const m of mons) m.hp = m.max = Math.round(m.hp * s.combat.power);
      s.combat.water = terrain(s, n.theme); s.combat.drops = [];
      if (s.arena) for (const m of mons) m.hp = Math.round(m.hp * (1 + 0.08 * s.wave));
      for (const m of mons) m.hp = m.max = Math.round(m.hp * (MONSTERS[m.kind].boss ? 42 * [1, 0.95, 0.95, 1][party - 1] : 15.5 * [0.6, 0.8, 0.9, 1][party - 1]));
      for (const m of mons) if (!MONSTERS[m.kind].boss && d(100) <= 18) { m.elite = true; m.name = '★ ' + m.name + ' de Elite'; m.hp = m.max = Math.round(m.hp * 1.6); }
      s.combat.reserve = boss ? [] : mons.slice(0, Math.ceil(mons.length / 2)).map((m, i) => Object.assign({}, m, { id: 'r' + i, elite: false, name: MONSTERS[m.kind].name + ' (reforço)', hp: Math.round(MONSTERS[m.kind].hp * df.hp * 9.5 * [0.6, 0.8, 0.9, 1][party - 1] * threat(s)), max: Math.round(MONSTERS[m.kind].hp * df.hp * 9.5 * [0.6, 0.8, 0.9, 1][party - 1] * threat(s)), px: W * 3 - 2, pz: 3 + i * 6, cd: undefined }));
      s.combat.orbs = []; s.combat.effects = [];
      s.combat.barrels = [[13, 5], [19, 18], [26, 8]].map(([px, pz], i) => ({ id: 'b' + i, px, pz }));
      s.combat.chests = [[8, 4], [28, 20]].map(([px, pz], i) => ({ id: 'c' + i, px: px + d(5) - 3, pz: pz + d(3) - 2, open: false }));
      s.combat.traps = [[15, 12], [21, 7], [24, 16]].map(([px, pz], i) => ({ id: 't' + i, px, pz, t: i * 1.3, up: false }));
      note(s, `⚔️ ${n.title}! ${n.text}`);
      ev.push({ t: 'banner', text: n.title, sub: (MONSTERS[n.foes[0]].taunt ? MONSTERS[n.foes[0]].taunt + ' — ' : '') + 'Objetivo: ' + objective(s).text });
      return;
    }
    const init = units(s).map(u => ({ u, v: d(20) + (u.side === 'h' ? mod(u.stats.dex) : MONSTERS[u.kind].dex) }));
    init.sort((a, b) => b.v - a.v);
    s.combat.order = init.map(o => o.u.id);
    note(s, `⚔️ ${n.title}! ${n.text}`);
    ev.push({ t: 'banner', text: n.title, sub: 'Role a iniciativa!' });
    beginTurn(s, ev);
  }

  function beginTurn(s, ev) {
    const c = s.combat, u = current(s);
    if (!u || (u.side === 'm' && !alive(u))) return nextTurn(s, ev);
    if (!alive(u)) {
      if (u.fails >= 3) return nextTurn(s, ev);
      const r = d(20);
      ev.push({ t: 'roll', who: u.name, label: 'Salvaguarda contra a Morte', d20: r, mod: 0, dc: 10, ok: r >= 10, big: true });
      if (r === 20) { u.hp = 1; u.fails = 0; ev.push({ t: 'heal', id: u.id, amt: 1 }); note(s, `✨ ${u.name} volta à consciência!`); }
      else {
        if (r < 10) u.fails++;
        note(s, `💀 ${u.name} luta pela vida (${u.fails}/3 falhas).`);
        return nextTurn(s, ev);
      }
    }
    Object.assign(u, { move: u.slowed ? 1 : u.speed, a: 1, b: 1, slowed: false });
    c.turnSeq = (c.turnSeq || 0) + 1;
    ev.push({ t: 'turn', id: u.id });
  }

  function nextTurn(s, ev) {
    const c = s.combat;
    if (checkEnd(s, ev)) return;
    c.ti++;
    if (c.ti >= c.order.length) { c.ti = 0; c.round++; }
    beginTurn(s, ev);
  }

  function checkEnd(s, ev) {
    const c = s.combat;
    if (!c) return true;
    if (c.town) return false;
    if (!c.mons.some(alive)) {
      for (const q of c.drops || []) { // o que ficou no chão vai para quem está mais perto
        const h = s.heroes.find(o => o.id === q.owner) || s.heroes.filter(alive).sort((a, b) => Math.hypot(a.px - q.px, a.pz - q.pz) - Math.hypot(b.px - q.px, b.pz - q.pz))[0];
        if (h) pickup(s, h, q.item);
      }
      const xp = nodeOf(s).foes.reduce((t, k) => t + MONSTERS[k].xp, 0);
      const share = Math.round(xp * 1.1);
      const gold = 20 + Math.round(xp / 2);
      split(s, gold);
      const goal = objective(s), won = goal.done(), bossFight = c.mons.some(m => MONSTERS[m.kind].boss);
      const extra = (won ? 40 + 10 * s.level : 0) + (bossFight ? 150 : 0);
      split(s, extra);
      for (const m of c.mons) s.kills[m.kind] = (s.kills[m.kind] || 0) + 1;
      claim(s);
      if (won) s.potions++;
      if (bossFight) s.potions += 2;
      for (const h of s.heroes) { h.hp = Math.max(h.hp, Math.ceil(h.max * 0.6)); h.slots = Math.min(h.maxSlots, h.slots + 1); h.bless = false; h.mark = null; }
      const loot = dropLoot(s, c.mons.some(m => MONSTERS[m.kind].boss));
      if (loot) note(s, `🎁 Saque: ${ITEMS[loot].name}, para ${s.heroes.find(h => h.id === s.bag[s.bag.length - 1].owner).name}!`);
      s.combat = null; s.retry = null;
      if (s.arena) { // próxima onda; a cada 3, uma parada na vila
        note(s, `🏆 Onda ${s.wave} vencida!`);
        gainXP(s, share, ev);
        autoShop(s);
        if (s.wave % 3 === 0) startTown(s, ev); else { s.wave++; startCombat(s, waveNode(s), ev); }
        return true;
      }
      s.phase = 'result';
      s.result = { loot, text: `Vitória! Os inimigos caíram. ${won ? '🏅 Objetivo cumprido' : '✖ Objetivo perdido'}: ${goal.text}.${bossFight ? ' 👑 Chefe derrotado! ' + (MONSTERS[c.mons.find(m => MONSTERS[m.kind].boss).kind].dying || '') : ''}`, gold: gold + extra, xp: share, potion: (won ? 1 : 0) + (bossFight ? 2 : 0), hurt: 0 };
      note(s, `🏆 Vitória! +${share} XP, +${gold} ouro.`);
      ev.push({ t: 'win' });
      gainXP(s, share, ev);
      return true;
    }
    if (!s.heroes.some(alive)) {
      if (s.arena) { s.phase = 'end'; s.combat = null; ev.push({ t: 'defeat' }); return true; }
      s.phase = 'defeat';
      note(s, '☠️ O grupo caiu...');
      ev.push({ t: 'defeat' });
      return true;
    }
    return false;
  }

  function reach(s, u) {
    const out = new Map([[u.x + ',' + u.y, []]]);
    let front = [[u.x, u.y]];
    for (let step = 0; step < u.move; step++) {
      const next = [];
      for (const [x, y] of front) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || out.has(k) || (blocked(s, nx, ny) && !(u.flies || (u.side === 'm' && MONSTERS[u.kind].flies)))) continue;
        const o = unitAt(s, nx, ny);
        if (o && o.side !== u.side && alive(o)) continue;
        out.set(k, out.get(x + ',' + y).concat([[nx, ny]]));
        next.push([nx, ny]);
      }
      front = next;
    }
    for (const k of [...out.keys()]) {
      const [x, y] = k.split(',').map(Number), o = unitAt(s, x, y);
      if (o && o !== u) out.delete(k);
    }
    return out;
  }

  function usable(u, ab) {
    if (ab.cost === 'a' && !(u.a > 0)) return false;
    if (ab.cost === 'b' && !(u.b > 0)) return false;
    if (ab.slot && u.side === 'h' && u.slots < ab.slot) return false;
    if (ab.uses && (u.used[ab.id] || 0) >= ab.uses) return false;
    return true;
  }

  // Unidades afetadas ao usar `ab` mirando em (x,y).
  function affected(s, u, ab, x, y, from) {
    from = from || u;
    const friendly = ab.type === 'heal' || ab.buff === 'bless';
    const want = o => (friendly ? o.side === u.side : o.side !== u.side && alive(o));
    if (ab.target === 'self' && !ab.radius) return [u];
    if (ab.radius) {
      const c = ab.target === 'self' ? from : { x, y };
      return units(s).filter(o => want(o) && dist(o === u ? from : o, c) <= ab.radius);
    }
    const o = unitAt(s, x, y);
    return o && want(o) ? [o] : [];
  }

  function canTarget(s, u, ab, x, y, from) {
    from = from || u;
    if (x < 0 || y < 0 || x >= W || y >= H) return false;
    if (ab.target === 'self') return x === from.x && y === from.y;
    if (dist(from, { x, y }) > ab.range) return false;
    if (ab.type === 'blink') return !blocked(s, x, y) && !unitAt(s, x, y);
    return affected(s, u, ab, x, y, from).length > 0;
  }

  const statMod = (u, ab) => (ab.stat ? mod(u.stats[ab.stat]) : 0);
  const diceCount = (u, ab) => ab.dice[0] * (ab.scale && u.level >= 5 ? 2 : 1);

  function damage(s, src, t, amt, ev, crit) {
    if (src.side === 'm') amt = Math.max(1, Math.round(amt * DIFF[s.diff].dmg * threat(s) * (MONSTERS[src.kind].boss ? 1.15 : 1)));
    const was = t.hp;
    t.hp = Math.max(0, t.hp - amt);
    ev.push({ t: 'damage', id: t.id, amt, crit, hp: t.hp });
    if (was > 0 && t.hp === 0) { ev.push({ t: 'die', id: t.id }); note(s, `💥 ${t.name} caiu!`); t.fails = 0; }
  }
  function heal(t, amt, ev) {
    if (t.hp === 0 && t.fails >= 3) return;
    t.hp = Math.min(t.max, t.hp + amt);
    t.fails = 0;
    ev.push({ t: 'heal', id: t.id, amt, hp: t.hp });
  }

  function strike(s, u, ab, t, ev) {
    const hero = u.side === 'h';
    const d20 = d(20);
    const bless = u.bless ? d(4) : 0;
    const toHit = hero ? statMod(u, ab) + prof(u.level) + bonus(u, 'atk') + bless : ab.toHit;
    const ac = t.ac + bonus(t, 'ac');
    const crit = d20 >= 20 - bonus(u, 'crit'), hit = crit || (d20 !== 1 && d20 + toHit >= ac);
    ev.push({ t: 'roll', who: u.name, label: ab.name, d20, mod: toHit, dc: ac, ok: hit, crit, big: hero });
    if (!hit) { ev.push({ t: 'miss', id: t.id }); note(s, `${u.name} erra ${t.name}.`); return; }
    let n = diceCount(u, ab) * (crit ? 2 : 1);
    let dmg = roll(n, ab.dice[1]) + (hero ? statMod(u, ab) + bonus(u, 'dmg') + roll(bonus(u, 'elem'), 6) : ab.bonus);
    if (ab.sneak && units(s).some(o => o !== u && o.side === u.side && alive(o) && dist(o, t) === 1)) dmg += roll(Math.ceil(u.level / 2) * (crit ? 2 : 1), 6);
    if (u.mark === t.id) dmg += roll(1, 6);
    note(s, `${crit ? '🔥 CRÍTICO! ' : ''}${u.name} acerta ${t.name} com ${ab.name} (${dmg}).`);
    damage(s, u, t, dmg, ev, crit);
    if (bonus(u, 'ls')) heal(u, Math.ceil(dmg * bonus(u, 'ls')), ev);
  }

  function useAbility(s, u, ab, x, y, ev) {
    if (!usable(u, ab) || !canTarget(s, u, ab, x, y)) return false;
    const targets = affected(s, u, ab, x, y);
    if (ab.cost === 'a') u.a--; else if (ab.cost === 'b') u.b--;
    if (ab.slot && u.side === 'h') u.slots -= ab.slot;
    if (ab.uses) u.used[ab.id] = (u.used[ab.id] || 0) + 1;
    ev.push({ t: 'cast', id: u.id, fx: ab.fx, x, y, name: ab.name, radius: ab.radius, ranged: ab.range > 2, targets: targets.map(t => t.id) });
    if (ab.type === 'atk') {
      const times = u.side === 'h' && u.kind === 'guerreiro' && u.level >= 5 && ab.id === 'espada' ? 2 : 1;
      for (const t of targets) for (let i = 0; i < times && alive(t); i++) strike(s, u, ab, t, ev);
    } else if (ab.type === 'save') {
      const dc = u.side === 'h' ? 8 + prof(u.level) + statMod(u, ab) : ab.dc;
      const base = roll(diceCount(u, ab), ab.dice[1]) + bonus(u, 'dmg');
      note(s, `${u.name} usa ${ab.name}!`);
      for (const t of targets) {
        const sm = t.side === 'h' ? mod(t.stats[ab.save]) : MONSTERS[t.kind].dex;
        const saved = d(20) + sm >= dc;
        if (ab.slow && !saved) t.slowed = true;
        damage(s, u, t, saved ? Math.floor(base / 2) : base, ev);
      }
    } else if (ab.type === 'auto') {
      note(s, `${u.name} usa ${ab.name}!`);
      for (const t of targets) damage(s, u, t, roll(ab.dice[0], ab.dice[1]) + ab.plus + bonus(u, 'dmg'), ev);
    } else if (ab.type === 'heal') {
      note(s, `${u.name} usa ${ab.name}.`);
      const amt = roll(ab.dice[0], ab.dice[1]) + statMod(u, ab) + (ab.lvlBonus ? u.level : 0);
      for (const t of targets) heal(t, amt, ev);
    } else if (ab.type === 'buff') {
      if (ab.buff === 'bless') targets.forEach(t => (t.bless = true));
      else u.mark = targets[0].id;
      note(s, `${u.name} usa ${ab.name}.`);
    } else if (ab.type === 'surge') { u.a++; note(s, `⚡ ${u.name} age novamente!`); }
    else if (ab.type === 'blink') { u.x = x; u.y = y; ev.push({ t: 'blink', id: u.id, x, y }); }
    checkEnd(s, ev);
    return true;
  }

  function useItem(s, u, id, x, y, ev) {
    const it = Object.prototype.hasOwnProperty.call(ITEMS, id) && ITEMS[id];
    if (!it || it.slot !== 'use' || !(count(s, id) > 0) || !(u.a > 0)) return false;
    let targets;
    if (id === 'bomb') targets = dist(u, { x, y }) <= 5 ? units(s).filter(o => o.side !== u.side && alive(o) && dist(o, { x, y }) <= 1) : [];
    else { const t = unitAt(s, x, y); targets = t && t.side === u.side && dist(u, t) <= 1 ? [t] : []; }
    if (!targets.length) return false;
    u.a--; spend(s, id);
    ev.push({ t: 'cast', id: u.id, fx: id === 'bomb' ? 'fire' : 'heal', x, y, name: it.name, radius: id === 'bomb' ? 1 : 0, ranged: id === 'bomb', targets: targets.map(t => t.id) });
    if (id === 'bomb') { const base = roll(3, 6); targets.forEach(t => damage(s, u, t, base, ev)); }
    else if (id === 'ether') targets[0].slots = Math.min(targets[0].maxSlots, targets[0].slots + 2);
    else heal(targets[0], id === 'gpotion' ? roll(4, 4) + 12 : roll(2, 4) + 4, ev);
    checkEnd(s, ev);
    return true;
  }

  function moveTo(s, u, x, y, ev) {
    const path = reach(s, u).get(x + ',' + y);
    if (!path || !path.length) return false;
    u.move -= path.length;
    u.x = x; u.y = y;
    ev.push({ t: 'move', id: u.id, path });
    return true;
  }

  // ---------- ações do jogador ----------
  function act(s, a) {
    const ev = [];
    const ok = (() => {
      if (s.duel) {
        if (a.type === 'ready') { // em rede a luta só começa quando os dois confirmam
          const q = s.duel, i = s.heroes.findIndex(h => h.id === a.hero);
          if (i < 0 || q.ready[i] || !['draft', 'duelend'].includes(s.phase)) return false;
          q.ready[i] = true;
          if (!s.heroes.every((h, k) => q.ready[k] || h.ai)) return true;
          q.ready = [false, false];
          if (s.phase === 'duelend' && q.champion !== null) newDuel(s);
          else { if (s.phase === 'duelend') q.round++; duelRound(s, ev); }
          return true;
        }
        if (a.type === 'pick') return pickOffer(s, a);
        if (a.type === 'class') return changeClass(s, a);
        if (a.type === 'fight') { if (s.phase !== 'draft') return false; duelRound(s, ev); return true; }
        if (a.type === 'reroll') { // um novo sorteio por partida
          if (a.hero !== undefined) return rerollHero(s, s.heroes.findIndex(h => h.id === a.hero));
          if (s.phase !== 'draft' || !(s.duel.rerolls > 0)) return false;
          const left = s.duel.rerolls - 1;
          newDuel(s); s.duel.rerolls = left; return true;
        }
        if (s.phase !== 'duelend') return false;
        if (a.type === 'rematch') { newDuel(s); return true; }
        if (a.type !== 'continue' || s.duel.champion !== null) return false;
        s.duel.round++; duelRound(s, ev); return true;
      }
      if (['buy', 'learn', 'equip', 'sell', 'forget', 'evolve', 'attr', 'pet', 'mount', 'forge', 'contract'].includes(a.type) && (['scene', 'result', 'shop', 'rest'].includes(s.phase) || (s.combat && s.combat.town))) return manage(s, a, ev);
      if (s.phase === 'scene') return a.type === 'choose' && choose(s, a.i, ev, a.who);
      if (s.phase === 'result') { if (a.type !== 'continue') return false; advance(s, ev); return true; }
      if (s.phase === 'shop') { if (a.type !== 'continue') return false; advance(s, ev); return true; }
      if (s.phase === 'rest') {
        if (a.type !== 'continue') return false;
        for (const h of s.heroes) { h.hp = h.max; h.slots = h.maxSlots; }
        note(s, '🔥 O grupo descansa e recupera as forças.');
        ev.push({ t: 'rest' });
        advance(s, ev);
        return true;
      }
      if (s.phase === 'defeat') {
        if (a.type !== 'retry') return false;
        const snap = JSON.parse(s.retry);
        Object.assign(s, snap);
        for (const h of s.heroes) { h.hp = h.max; h.slots = h.maxSlots; }
        startCombat(s, CAMPAIGN[s.node], ev);
        return true;
      }
      if (s.phase !== 'combat' || s.action) return false;
      const u = current(s);
      if (a.type === 'move') return moveTo(s, u, a.x, a.y, ev);
      if (a.type === 'ability') { const ab = abilitiesOf(u).find(q => q.id === a.id); return !!ab && useAbility(s, u, ab, a.x, a.y, ev); }
      if (a.type === 'item') return useItem(s, u, a.id, a.x, a.y, ev);
      if (a.type === 'dash') { if (!(u.a > 0)) return false; u.a--; u.move += u.speed; note(s, `${u.name} dispara em corrida.`); return true; }
      if (a.type === 'endTurn') { nextTurn(s, ev); return true; }
      return false;
    })();
    return ok ? ev : null;
  }

  // ---------- IA (monstros e companheiros) ----------
  function isAITurn(s) {
    if (s.phase !== 'combat' || s.action) return false;
    const u = current(s);
    return u.side === 'm' || u.ai;
  }

  function score(s, u, ab, targets) {
    const avg = ab.dice ? diceCount(u, ab) * (ab.dice[1] + 1) / 2 + (ab.bonus || ab.plus || statMod(u, ab) || 0) : 0;
    if (ab.type === 'heal') {
      let v = 0;
      for (const t of targets) {
        if (t.hp === 0 && t.fails < 3) v += 30;
        else if (t.hp < t.max * 0.5) v += Math.min(avg, t.max - t.hp) * 1.4;
      }
      return v - ab.slot * 2;
    }
    if (ab.buff === 'bless') return targets.some(t => !t.bless) && targets.length > 1 ? 9 : 0;
    if (ab.buff === 'mark') return u.mark && alive(byId(s, u.mark) || { hp: 0 }) ? 0 : 5;
    if (!ab.dice) return 0;
    let v = 0;
    for (const t of targets) v += Math.min(avg, t.hp) + (avg >= t.hp ? 8 : 0) + (t.max - t.hp) / t.max * 2;
    return v - ab.slot * 3 - (ab.uses ? 1 : 0) + (u.side === 'm' && ab.uses ? 8 : 0);
  }

  function aiStep(s) {
    const ev = [], u = current(s);
    const spots = [...reach(s, u).keys()].map(k => k.split(',').map(Number));
    const foes = units(s).filter(o => o.side !== u.side && alive(o));
    let best = null;
    for (const ab of abilitiesOf(u)) {
      if (!usable(u, ab) || ab.type === 'blink' || ab.type === 'surge') continue;
      for (const [x, y] of spots) {
        const from = { x, y };
        const aims = ab.target === 'self' ? [from] : ab.target === 'tile' ? foes : units(s);
        for (const t of aims) {
          if (!canTarget(s, u, ab, t.x === undefined ? x : t.x, t.y, from)) continue;
          const hits = affected(s, u, ab, t.x, t.y, from);
          if (!hits.length) continue;
          const near = Math.min(...foes.map(f => dist(from, f)));
          const v = score(s, u, ab, hits) + (ab.range > 2 ? Math.min(near, 4) * 0.3 : 0) - dist(u, from) * 0.02;
          if (v > 0 && (!best || v > best.v)) best = { v, ab, x, y, tx: t.x, ty: t.y };
        }
      }
    }
    if (best) {
      if (best.x !== u.x || best.y !== u.y) moveTo(s, u, best.x, best.y, ev);
      const tx = best.ab.target === 'self' ? u.x : best.tx, ty = best.ab.target === 'self' ? u.y : best.ty;
      if (useAbility(s, u, best.ab, tx, ty, ev)) return ev;
    } else if (u.move > 0 && foes.length) {
      // aproxima-se pelo caminho real, contornando obstáculos
      const goal = reach(s, Object.assign({}, u, { move: W * H }));
      let path = null;
      for (const [k, p] of goal) {
        const [x, y] = k.split(',').map(Number);
        const near = foes.some(f => dist({ x, y }, f) === 1);
        if (near && (!path || p.length < path.length)) path = p;
      }
      if (path) {
        const ok = reach(s, u);
        for (let i = Math.min(u.move, path.length) - 1; i >= 0; i--) if (ok.has(path[i].join(','))) { moveTo(s, u, path[i][0], path[i][1], ev); break; }
      }
    }
    if (s.phase === 'combat') nextTurn(s, ev);
    return ev;
  }

  G.Engine = { create, act, aiStep, isAITurn, current, reach, canTarget, affected, usable, abilitiesOf, units, unitAt, blocked, dist, finish: checkEnd, DUEL, DUEL_OPTS, duelSheet, duelCheck, bonus, learnable, shopStock, count, spend, fits, sellPrice, leaveTown, rollDrop, pickup, prep, CONTRACTS, forgePrice, startArena: (s, ev) => startCombat(s, waveNode(s), ev), FIGHTS: CAMPAIGN.filter(n => n.type === 'combat').length, objective, threat, canEvolve, evolveMonster, MAX_SKILLS, quests, choicesFor, inRoute, toAct, takenBy, canPick, settle };
})(typeof module !== 'undefined' ? module.exports : window);
