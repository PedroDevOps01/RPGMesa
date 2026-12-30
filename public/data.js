(function (G) {
  'use strict';
  // type: atk (rola d20 x CA) | save (alvo resiste) | auto (acerta sempre) | heal | buff | blink | surge
  const A = (id, name, icon, o) => Object.assign({ id, name, icon, cost: 'a', type: 'atk', range: 1, radius: 0, slot: 0, uses: 0, level: 1, target: 'enemy', fx: 'slash' }, o);

  const ABILITIES = {
    espada: A('espada', 'Golpe de Espada', '⚔️', { dice: [1, 10], stat: 'str', desc: 'Ataque corpo a corpo: 1d10 + FOR.' }),
    folego: A('folego', 'Segundo Fôlego', '💨', { cost: 'b', type: 'heal', dice: [1, 10], lvlBonus: true, target: 'self', range: 0, uses: 1, fx: 'heal', desc: 'Ação bônus: recupere 1d10 + nível. 1x por combate.' }),
    surto: A('surto', 'Surto de Ação', '⚡', { cost: 'free', type: 'surge', target: 'self', range: 0, uses: 1, level: 2, fx: 'buff', desc: 'Turnos: ganhe uma ação extra. Ação 3D: ataques duas vezes mais rápidos por 6s (4s no duelo).' }),
    amplo: A('amplo', 'Golpe Giratório', '🌀', { dice: [1, 10], stat: 'str', target: 'self', range: 0, radius: 1, uses: 2, level: 3, fx: 'whirl', desc: 'Ataca todos os inimigos ao redor. 2x por combate.' }),

    firebolt: A('firebolt', 'Raio de Fogo', '🔥', { dice: [1, 10], stat: 'int', range: 8, fx: 'fire', scale: true, desc: 'Truque: 1d10 de fogo à distância (2d10 no nível 5).' }),
    missiles: A('missiles', 'Mísseis Mágicos', '✨', { type: 'auto', dice: [3, 4], plus: 3, range: 8, slot: 1, fx: 'arcane', desc: '3d4+3 de força. Nunca erra. Gasta 1 magia.' }),
    flames: A('flames', 'Explosão de Chamas', '💥', { type: 'save', save: 'dex', dice: [3, 6], stat: 'int', range: 5, radius: 1, target: 'tile', slot: 1, level: 2, fx: 'fire', desc: '3d6 em área 3x3. Teste de DES reduz à metade.' }),
    ice: A('ice', 'Prisão de Gelo', '❄️', { type: 'save', save: 'con', dice: [2, 8], stat: 'int', range: 7, slot: 1, level: 3, slow: true, fx: 'ice', desc: '2d8 de frio e o alvo mal consegue se mover.' }),
    fireball: A('fireball', 'Bola de Fogo', '☄️', { type: 'save', save: 'dex', dice: [8, 6], stat: 'int', range: 9, radius: 2, target: 'tile', slot: 2, level: 5, fx: 'meteor', desc: '8d6 em área 5x5. Gasta 2 magias. Só atinge inimigos.' }),

    rapier: A('rapier', 'Estocada', '🗡️', { dice: [1, 8], stat: 'dex', sneak: true, desc: '1d8 + DES. Ataque Furtivo se um aliado estiver junto do alvo.' }),
    bow: A('bow', 'Arco Curto', '🏹', { dice: [1, 6], stat: 'dex', range: 7, sneak: true, fx: 'arrow', desc: '1d6 + DES à distância. Aceita Ataque Furtivo.' }),
    blink: A('blink', 'Passo Sombrio', '👣', { cost: 'b', type: 'blink', target: 'tile', range: 4, level: 2, fx: 'shadow', desc: 'Ação bônus: teleporte-se até 4 casas.' }),
    poison: A('poison', 'Lâmina Venenosa', '☠️', { dice: [3, 8], stat: 'dex', sneak: true, uses: 2, level: 3, fx: 'poison', desc: '3d8 + DES de veneno. 2x por combate.' }),

    mace: A('mace', 'Maça', '🔨', { dice: [1, 8], stat: 'str', desc: '1d8 + FOR.' }),
    sacred: A('sacred', 'Chama Sagrada', '🌟', { type: 'save', save: 'dex', dice: [1, 8], stat: 'wis', range: 7, fx: 'holy', scale: true, desc: 'Truque: luz radiante, 1d8 (2d8 no nível 5).' }),
    word: A('word', 'Palavra Curativa', '💚', { cost: 'b', type: 'heal', dice: [1, 6], stat: 'wis', lvlBonus: true, target: 'ally', range: 8, slot: 1, fx: 'heal', desc: 'Ação bônus: cura à distância. Levanta caídos.' }),
    bless: A('bless', 'Bênção', '🙏', { type: 'buff', buff: 'bless', target: 'self', range: 0, radius: 12, slot: 1, level: 2, fx: 'holy', desc: 'Todos os aliados ganham +1d4 nos ataques neste combate.' }),
    mass: A('mass', 'Cura em Massa', '💖', { type: 'heal', dice: [2, 8], stat: 'wis', target: 'self', range: 0, radius: 12, slot: 2, level: 3, fx: 'heal', desc: 'Cura todo o grupo. Gasta 2 magias.' }),
    spirits: A('spirits', 'Espíritos Guardiões', '👼', { type: 'save', save: 'wis', dice: [4, 8], stat: 'wis', target: 'self', range: 0, radius: 3, slot: 2, level: 5, fx: 'holy', desc: '4d8 radiante em inimigos a até 3 casas. Gasta 2 magias.' }),

    longbow: A('longbow', 'Arco Longo', '🏹', { dice: [1, 8], stat: 'dex', range: 9, fx: 'arrow', desc: '1d8 + DES de longe.' }),
    blades: A('blades', 'Lâminas Gêmeas', '⚔️', { dice: [2, 6], stat: 'dex', desc: '2d6 + DES corpo a corpo.' }),
    mark: A('mark', 'Marca do Caçador', '🎯', { cost: 'b', type: 'buff', buff: 'mark', range: 9, slot: 1, fx: 'shadow', desc: 'Ação bônus: seus ataques causam +1d6 no alvo marcado.' }),
    volley: A('volley', 'Chuva de Flechas', '🌧️', { type: 'save', save: 'dex', dice: [3, 8], stat: 'dex', range: 9, radius: 1, target: 'tile', uses: 2, level: 3, fx: 'volley', desc: '3d8 em área 3x3. 2x por combate.' }),

    grito: A('grito', 'Grito de Guerra', '📣', { cost: 'b', type: 'buff', buff: 'bless', target: 'self', range: 0, radius: 12, uses: 1, level: 2, fx: 'buff', desc: 'Ação bônus: o grupo ganha +1d4 nos ataques neste combate.' }),
    relampago: A('relampago', 'Relâmpago', '⚡', { type: 'save', save: 'dex', dice: [6, 6], stat: 'int', range: 8, radius: 1, target: 'tile', slot: 2, level: 4, fx: 'arcane', desc: '6d6 elétrico em área 3x3. Gasta 2 magias.' }),
    facas: A('facas', 'Leque de Facas', '🔪', { dice: [2, 6], stat: 'dex', target: 'self', range: 0, radius: 2, uses: 2, level: 2, fx: 'whirl', desc: 'Ataca todos os inimigos a até 2 casas. 2x por combate.' }),
    ervas: A('ervas', 'Ervas Curativas', '🌿', { cost: 'b', type: 'heal', dice: [2, 4], stat: 'wis', lvlBonus: true, target: 'ally', range: 5, uses: 2, level: 2, fx: 'heal', desc: 'Ação bônus: cura um aliado. 2x por combate.' }),

    investida: A('investida', 'Investida', '🐂', { dice: [2, 10], stat: 'str', range: 3, uses: 2, level: 3, dash: true, fx: 'slash', desc: 'Avança até o inimigo e golpeia com 2d10.' }),
    terremoto: A('terremoto', 'Terremoto', '🌋', { type: 'save', save: 'dex', dice: [4, 8], stat: 'str', target: 'self', range: 0, radius: 3, uses: 2, level: 6, slow: true, fx: 'meteor', desc: 'Racha o chão: 4d8 ao redor e derruba o movimento.' }),
    execucao: A('execucao', 'Golpe Titânico', '🪓', { dice: [6, 10], stat: 'str', uses: 1, level: 8, fx: 'meteor', desc: 'Um golpe devastador: 6d10 + FOR.' }),
    teleporte: A('teleporte', 'Teleporte', '🌀', { cost: 'b', type: 'blink', target: 'tile', range: 5, level: 2, fx: 'arcane', desc: 'Ação bônus: salta instantaneamente para longe.' }),
    geada: A('geada', 'Nova de Gelo', '🧊', { type: 'save', save: 'con', dice: [3, 8], stat: 'int', target: 'self', range: 0, radius: 2, slot: 1, level: 3, slow: true, fx: 'ice', desc: '3d8 de frio ao redor e congela os inimigos.' }),
    meteoros: A('meteoros', 'Chuva de Meteoros', '🌠', { type: 'save', save: 'dex', dice: [10, 6], stat: 'int', range: 9, radius: 3, target: 'tile', slot: 3, level: 7, fx: 'meteor', desc: '10d6 numa área enorme. Gasta 3 magias.' }),
    fumaca: A('fumaca', 'Bomba de Fumaça', '💨', { type: 'save', save: 'con', dice: [2, 8], stat: 'dex', target: 'self', range: 0, radius: 2, uses: 2, level: 4, slow: true, fx: 'shadow', desc: '2d8 ao redor e deixa os inimigos lentos.' }),
    cortes: A('cortes', 'Mil Cortes', '🌪️', { dice: [5, 6], stat: 'dex', target: 'self', range: 0, radius: 2, uses: 2, level: 6, fx: 'whirl', desc: '5d6 + DES em todos ao redor.' }),
    assassinar: A('assassinar', 'Assassinar', '💀', { dice: [8, 8], stat: 'dex', range: 3, uses: 1, level: 8, dash: true, fx: 'shadow', desc: 'Salta nas sombras: 8d8 num único alvo.' }),
    martelo: A('martelo', 'Martelo Espiritual', '🔱', { cost: 'b', type: 'auto', dice: [2, 8], plus: 3, range: 7, slot: 1, level: 4, fx: 'holy', desc: 'Ação bônus: arma de luz que nunca erra.' }),
    juizo: A('juizo', 'Juízo Divino', '☀️', { type: 'save', save: 'dex', dice: [8, 8], stat: 'wis', range: 8, radius: 2, target: 'tile', slot: 3, level: 7, fx: 'holy', desc: '8d8 radiante caindo do céu.' }),
    triplo: A('triplo', 'Tiro Triplo', '🔱', { type: 'auto', dice: [3, 8], plus: 3, range: 8, uses: 3, level: 3, fx: 'arrow', desc: 'Três flechas certeiras que perseguem o alvo.' }),
    gelada: A('gelada', 'Flecha Glacial', '❄️', { type: 'save', save: 'con', dice: [4, 6], stat: 'dex', range: 8, radius: 1, target: 'tile', uses: 2, level: 4, slow: true, fx: 'ice', desc: '4d6 em área e congela.' }),
    perfurante: A('perfurante', 'Tiro Perfurante', '🌟', { dice: [7, 8], stat: 'dex', range: 10, uses: 2, level: 6, fx: 'arrow', desc: 'Uma flecha brutal: 7d8 + DES.' }),
    tempestade: A('tempestade', 'Tempestade de Flechas', '⛈️', { type: 'save', save: 'dex', dice: [9, 6], stat: 'dex', range: 9, radius: 3, target: 'tile', uses: 1, level: 8, fx: 'volley', desc: '9d6 numa área gigantesca.' }),

    sismica: A('sismica', 'Lâmina Sísmica', '🌋', { dice: [3, 10], stat: 'str', target: 'self', range: 0, radius: 2, uses: 2, level: 4, fx: 'meteor', desc: '3d10 ao redor com a força do golpe.' }),
    cristais: A('cristais', 'Espinhos de Cristal', '💎', { type: 'save', save: 'dex', dice: [5, 8], stat: 'int', range: 8, radius: 1, target: 'tile', uses: 2, level: 4, slow: true, fx: 'ice', desc: '5d8 em área e deixa lento.' }),
    dardo: A('dardo', 'Dardo Envenenado', '☠️', { dice: [4, 8], stat: 'dex', range: 8, uses: 3, level: 3, fx: 'poison', desc: '4d8 + DES à distância, com veneno.' }),
    lanca_solar: A('lanca_solar', 'Lança Solar', '☀️', { type: 'save', save: 'dex', dice: [6, 8], stat: 'wis', range: 9, radius: 1, target: 'tile', uses: 2, level: 4, fx: 'holy', desc: '6d8 de luz caindo num ponto.' }),
    falcao: A('falcao', 'Salto do Falcão', '🦅', { dice: [5, 8], stat: 'dex', range: 4, uses: 2, level: 4, dash: true, fx: 'slash', desc: 'Salta até o inimigo e golpeia com 5d8.' }),
    esmagar: A('esmagar', 'Salto Esmagador', '🐂', { dice: [5, 10], stat: 'str', range: 4, uses: 2, level: 4, dash: true, fx: 'meteor', desc: 'Salta sobre o inimigo: 5d10 + FOR.' }),
    acorde: A('acorde', 'Acorde Explosivo', '🎵', { type: 'save', save: 'con', dice: [5, 8], stat: 'cha', target: 'self', range: 0, radius: 3, uses: 2, level: 4, slow: true, fx: 'arcane', desc: '5d8 ao redor e atrasa os inimigos.' }),
    raizes: A('raizes', 'Raízes Vivas', '🌿', { type: 'save', save: 'dex', dice: [4, 8], stat: 'wis', range: 8, radius: 2, target: 'tile', uses: 2, level: 4, slow: true, fx: 'poison', desc: '4d8 e prende os pés dos inimigos.' }),
    lanca_raio: A('lanca_raio', 'Lança Relâmpago', '⚡', { dice: [6, 8], stat: 'str', range: 9, uses: 2, level: 4, fx: 'arcane', desc: 'Arremessa um raio: 6d8 + FOR.' }),

    // monstros
    scim: A('scim', 'Cimitarra', '', { dice: [1, 6], bonus: 2, toHit: 4 }),
    sling: A('sling', 'Arco Tosco', '', { dice: [1, 6], bonus: 1, toHit: 4, range: 6, fx: 'arrow' }),
    bite: A('bite', 'Mordida', '', { dice: [1, 6], bonus: 2, toHit: 4 }),
    fang: A('fang', 'Presas Venenosas', '', { dice: [1, 8], bonus: 1, toHit: 4, fx: 'poison' }),
    rust: A('rust', 'Lâmina Enferrujada', '', { dice: [1, 6], bonus: 2, toHit: 4 }),
    claw: A('claw', 'Garras', '', { dice: [1, 8], bonus: 2, toHit: 4 }),
    dark: A('dark', 'Seta Sombria', '', { dice: [1, 10], bonus: 2, toHit: 5, range: 7, fx: 'shadow' }),
    club: A('club', 'Clava Gigante', '', { dice: [2, 8], bonus: 3, toHit: 6 }),
    nova: A('nova', 'Nova Necrótica', '', { type: 'save', save: 'con', dice: [3, 6], dc: 13, range: 6, radius: 1, target: 'tile', uses: 2, fx: 'shadow' }),
    dbite: A('dbite', 'Mandíbulas', '', { dice: [2, 8], bonus: 3, toHit: 7, range: 2 }),
    breath: A('breath', 'Sopro de Cinzas', '', { type: 'save', save: 'dex', dice: [6, 6], dc: 14, range: 7, radius: 1, target: 'tile', uses: 2, fx: 'meteor' }),
    reap: A('reap', 'Ceifada', '', { dice: [2, 10], bonus: 4, toHit: 8, range: 2 }),
    tail: A('tail', 'Golpe de Cauda', '', { dice: [2, 6], bonus: 3, toHit: 7, target: 'self', range: 0, radius: 2, uses: 2, fx: 'whirl' }),
  };

  const CLASSES = {
    guerreiro: { name: 'Guerreiro', color: '#d9534f', hp: 12, hpLvl: 8, ac: 16, speed: 5, slots: 0, stats: { str: 16, dex: 13, con: 15, int: 9, wis: 11, cha: 10 }, abilities: ['espada', 'folego', 'surto', 'amplo', 'grito', 'investida', 'terremoto', 'execucao', 'sismica'], start: ['espada', 'folego'], gear: { weapon: 'w_espada', armor: 'a_malha', acc: 'c_vigor' }, desc: 'Muita vida e armadura. A linha de frente. Ataque Extra no nível 5.' },
    mago: { name: 'Mago', color: '#6c7bff', hp: 8, hpLvl: 5, ac: 13, speed: 5, slots: 1, stats: { str: 8, dex: 14, con: 13, int: 16, wis: 12, cha: 10 }, abilities: ['firebolt', 'missiles', 'flames', 'ice', 'relampago', 'fireball', 'teleporte', 'geada', 'meteoros', 'cristais'], start: ['firebolt', 'missiles'], gear: { weapon: 'w_cajado', armor: 'a_manto', acc: 'c_cristal' }, desc: 'Frágil, mas devasta áreas inteiras com magia.' },
    ladino: { name: 'Ladino', color: '#a96bd6', hp: 9, hpLvl: 6, ac: 15, speed: 6, slots: 0, stats: { str: 9, dex: 17, con: 13, int: 12, wis: 11, cha: 14 }, abilities: ['rapier', 'bow', 'blink', 'facas', 'poison', 'fumaca', 'cortes', 'assassinar', 'dardo'], start: ['rapier', 'bow'], gear: { weapon: 'w_adagas', armor: 'a_couro', acc: 'c_botas' }, desc: 'Rápido e letal. Ataque Furtivo causa dano enorme.' },
    clerigo: { name: 'Clérigo', color: '#e8b84a', hp: 10, hpLvl: 6, ac: 16, speed: 5, slots: 1, stats: { str: 14, dex: 10, con: 14, int: 10, wis: 16, cha: 12 }, abilities: ['mace', 'sacred', 'word', 'bless', 'mass', 'spirits', 'martelo', 'juizo', 'lanca_solar'], start: ['mace', 'sacred', 'word'], gear: { weapon: 'w_maca', armor: 'a_malha', acc: 'c_simbolo' }, desc: 'Cura, abençoa e queima mortos-vivos.' },
    patrulheiro: { name: 'Patrulheiro', color: '#4caf7a', hp: 11, hpLvl: 7, ac: 15, speed: 6, slots: 1, stats: { str: 12, dex: 16, con: 14, int: 10, wis: 14, cha: 9 }, abilities: ['longbow', 'blades', 'mark', 'ervas', 'volley', 'triplo', 'gelada', 'perfurante', 'tempestade', 'falcao'], start: ['longbow', 'mark'], gear: { weapon: 'w_arco', armor: 'a_couro', acc: 'c_aljava' }, desc: 'Atirador versátil que caça o alvo marcado.' },
  };

  const MONSTERS = {
    goblin: { name: 'Goblin', hp: 7, ac: 13, speed: 6, xp: 12, ab: ['scim'], dex: 2 },
    arqueiro: { name: 'Goblin Arqueiro', hp: 7, ac: 12, speed: 5, xp: 12, ab: ['sling'], dex: 2 },
    lobo: { name: 'Lobo Atroz', hp: 12, ac: 12, speed: 6, xp: 18, ab: ['bite'], dex: 2 },
    aranha: { name: 'Aranha Gigante', hp: 18, ac: 13, speed: 5, xp: 25, ab: ['fang'], dex: 3 },
    esqueleto: { name: 'Esqueleto', hp: 13, ac: 13, speed: 5, xp: 18, ab: ['rust'], dex: 2 },
    zumbi: { name: 'Zumbi', hp: 22, ac: 9, speed: 3, xp: 18, ab: ['claw'], dex: -1 },
    cultista: { name: 'Cultista', hp: 20, ac: 13, speed: 5, xp: 30, ab: ['dark'], dex: 1 },
    ogro: { name: 'Ogro', hp: 50, ac: 11, speed: 5, xp: 80, ab: ['club'], dex: -1, big: 1.35 },
    necro: { name: 'Morwen, a Necromante', hp: 60, ac: 13, speed: 5, xp: 150, ab: ['nova', 'dark'], dex: 2, big: 1.2, boss: true },
    dragao: { name: 'Vharzul, o Dragão das Cinzas', hp: 120, ac: 16, speed: 5, xp: 400, ab: ['breath', 'tail', 'dbite'], dex: 1, big: 1.9, boss: true },
  };

  Object.assign(MONSTERS, {
    colosso: { name: 'Grum, o Colosso', look: 'ogro', tint: '#4a70b8', scale: 1.45, hp: 95, ac: 13, speed: 5, xp: 350, ab: ['club', 'tail'], dex: 0, big: 1.8, boss: true },
    cavaleiro: { name: 'Sir Ossian, o Cavaleiro da Morte', look: 'esqueleto', scale: 1.75, hp: 100, ac: 14, speed: 5, xp: 450, ab: ['reap', 'tail', 'nova'], dex: 2, big: 1.7, boss: true },
    rei: { name: 'Malakar, o Rei das Cinzas', look: 'necro', scale: 1.7, hp: 170, ac: 16, speed: 5, xp: 900, ab: ['breath', 'nova', 'reap', 'tail'], dex: 3, big: 2, boss: true },
  });
  // ---------- classes novas: reaproveitam mecânicas (base) com nome e força próprios; "kin" define equipamento ----------
  const clone = (id, base, name, icon, desc, o) => (ABILITIES[id] = Object.assign({}, ABILITIES[base], { id, base, name, icon, desc }, o));
  const kit = (kind, list) => list.map(([id, base, name, icon, desc, o]) => (clone(id, base, name, icon, desc, o), id));
  const hero = (id, from, o) => { const ab = kit(id, o.kit); delete o.kit; CLASSES[id] = Object.assign({}, CLASSES[from], { kin: from, gear: CLASSES[from].gear, abilities: ab, start: [ab[0], ab[1]] }, o); };
  hero('barbaro', 'guerreiro', { name: 'Bárbaro', color: '#c4622d', hp: 14, hpLvl: 9, ac: 14, speed: 6, stats: { str: 17, dex: 13, con: 16, int: 8, wis: 11, cha: 9 }, desc: 'Fúria pura: a maior vida do grupo e machadadas pesadas.', kit: [
    ['machadada', 'espada', 'Machadada', '🪓', '1d12 + FOR.', { dice: [1, 12] }],
    ['sangue', 'folego', 'Sangue Quente', '🩸', 'Recupera 1d12 + nível.', { dice: [1, 12] }],
    ['frenesi', 'surto', 'Frenesi', '😡', 'Ataques em ritmo dobrado.', {}],
    ['redemoinho', 'amplo', 'Redemoinho', '🌪️', 'Gira acertando todos ao redor.', {}],
    ['urro', 'grito', 'Urro Selvagem', '🦁', 'O grupo luta melhor.', {}],
    ['salto', 'investida', 'Salto Feroz', '🦘', 'Salta no inimigo com força.', {}],
    ['ira', 'terremoto', 'Ira da Terra', '🌋', 'Racha o chão ao redor.', {}],
    ['massacre', 'execucao', 'Massacre', '💀', 'O golpe mais brutal.', {}]] });
  hero('bardo', 'ladino', { name: 'Bardo', color: '#e0569a', hp: 11, hpLvl: 7, ac: 15, slots: 1, stats: { str: 9, dex: 16, con: 13, int: 11, wis: 11, cha: 17 }, desc: 'Canções que curam, inspiram e desorientam.', kit: [
    ['florete', 'rapier', 'Florete', '🤺', 'Estocada rápida.', {}],
    ['nota', 'bow', 'Nota Cortante', '🎵', 'Um acorde que fere à distância.', { fx: 'arcane' }],
    ['cancao', 'word', 'Canção Curativa', '🎶', 'Cura um aliado.', {}],
    ['inspirar', 'bless', 'Inspiração', '🎺', 'O grupo ganha bônus de ataque.', {}],
    ['dissonancia', 'fumaca', 'Dissonância', '📯', 'Ruído que fere e atrasa.', {}],
    ['balada', 'mass', 'Balada da Esperança', '💞', 'Cura o grupo inteiro.', {}],
    ['sinfonia', 'spirits', 'Sinfonia Espectral', '🎼', 'Notas giram ao seu redor.', {}],
    ['finale', 'juizo', 'Gran Finale', '🎇', 'O acorde que derruba salões.', {}]] });
  hero('druida', 'mago', { name: 'Druida', color: '#8bbf3f', hp: 10, hpLvl: 6, ac: 14, stats: { str: 10, dex: 13, con: 14, int: 16, wis: 16, cha: 9 }, desc: 'A fúria da natureza: espinhos, raios e seiva curativa.', kit: [
    ['espinho', 'firebolt', 'Espinho Venenoso', '🌵', 'Projétil de natureza.', { fx: 'poison' }],
    ['seiva', 'ervas', 'Seiva Curativa', '🌱', 'Cura um aliado.', {}],
    ['vinhas', 'flames', 'Vinhas Cortantes', '🌿', 'Raízes que ferem a área.', { fx: 'poison', slow: true }],
    ['orvalho', 'ice', 'Orvalho Gélido', '❄️', 'Congela o alvo.', {}],
    ['raio', 'relampago', 'Raio da Tempestade', '🌩️', 'Elétrico em área.', {}],
    ['nevasca', 'geada', 'Nevasca', '🌨️', 'Congela ao redor.', {}],
    ['cataclisma', 'meteoros', 'Cataclisma', '☄️', 'O céu cai sobre os inimigos.', {}],
    ['primavera', 'fireball', 'Bomba de Esporos', '🍄', 'Explosão venenosa.', { fx: 'poison' }]] });

  hero('valquiria', 'guerreiro', { name: 'Valquíria', color: '#59c8e8', flies: true, hp: 11, hpLvl: 7, ac: 15, speed: 6, stats: { str: 16, dex: 15, con: 14, int: 9, wis: 12, cha: 12 }, desc: 'Voa sobre obstáculos. Espaço sobe alto, fora do alcance de golpes no chão.', kit: [
    ['lanca', 'espada', 'Lança Alada', '🔱', '1d10 + FOR.', { dice: [1, 10] }],
    ['alento', 'folego', 'Alento Celeste', '🕊️', 'Recupera a própria vida.', {}],
    ['rasante', 'investida', 'Rasante', '🦅', 'Mergulha sobre o inimigo.', {}],
    ['tufao', 'amplo', 'Tufão de Asas', '🌪️', 'Acerta todos ao redor.', {}],
    ['cantico', 'grito', 'Cântico de Batalha', '📯', 'O grupo luta melhor.', {}],
    ['plumas', 'volley', 'Chuva de Plumas', '🪶', 'Plumas cortantes caem na área.', {}],
    ['trovao', 'terremoto', 'Trovão dos Céus', '⚡', 'Onda de choque ao redor.', {}],
    ['ragnarok', 'execucao', 'Ragnarök', '☄️', 'O golpe do fim dos tempos.', {}]] });

  // habilidade extra das classes derivadas
  for (const [k, id] of [['barbaro', 'esmagar'], ['bardo', 'acorde'], ['druida', 'raizes'], ['valquiria', 'lanca_raio']]) CLASSES[k].abilities.push(id);

  // ---------- inimigos e chefes ----------
  Object.assign(ABILITIES, {
    web: A('web', 'Teia Pegajosa', '', { type: 'save', save: 'dex', dice: [2, 6], dc: 12, range: 6, radius: 1, target: 'tile', uses: 3, slow: true, fx: 'poison' }),
    quake: A('quake', 'Pisão Sísmico', '', { type: 'save', save: 'dex', dice: [3, 6], dc: 13, target: 'self', range: 0, radius: 2, uses: 3, fx: 'meteor' }),
    frost: A('frost', 'Hálito Gélido', '', { type: 'save', save: 'con', dice: [4, 6], dc: 14, range: 7, radius: 1, target: 'tile', uses: 3, slow: true, fx: 'ice' }),
  });
  const M = (name, look, hp, ac, speed, xp, ab, o) => Object.assign({ name, look, hp, ac, speed, xp, ab, dex: 1 }, o);
  Object.assign(MONSTERS, {
    orc: M('Orc Saqueador', 'goblin', 18, 13, 5, 30, ['club'], { scale: 1.3, tint: '#a8d890' }),
    diabrete: M('Diabrete', 'goblin', 9, 14, 7, 20, ['dark'], { scale: 0.85, tint: '#ff7a58' }),
    xama: M('Xamã Goblin', 'cultista', 14, 12, 5, 30, ['dark'], { scale: 0.9, tint: '#9cff9c' }),
    espectro: M('Espectro', 'cultista', 22, 13, 6, 35, ['dark'], { tint: '#a8e4ff' }),
    infernal: M('Cão Infernal', 'lobo', 24, 13, 7, 40, ['bite'], { scale: 1.15, tint: '#ff7040' }),
    viuva: M('Viúva Sombria', 'aranha', 26, 14, 6, 40, ['fang'], { tint: '#c890ff' }),
    golem: M('Golem de Pedra', 'ogro', 40, 14, 3, 60, ['club'], { tint: '#5c8ce0' }),
    guarda: M('Guarda Maldito', 'esqueleto', 30, 15, 5, 45, ['rust'], { scale: 1.2, tint: '#8888b0' }),
  });
  Object.assign(MONSTERS, {
    morcego: M('Morcego Vampiro', 'morcego', 12, 13, 7, 25, ['bite'], { flies: true }),
    harpia: M('Harpia', 'harpia', 22, 13, 7, 40, ['claw', 'sling'], { flies: true }),
    gargula: M('Gárgula', 'gargula', 34, 15, 5, 55, ['claw'], { flies: true }),
  });
  const B = (name, look, scale, hp, ac, xp, ab, o) => M(name, look, hp, ac, 5, xp, ab, Object.assign({ scale, big: scale, boss: true }, o));
  Object.assign(MONSTERS, {
    gruk: B('Gruk, o Rei Goblin', 'goblin', 1.9, 26, 12, 90, ['scim', 'quake'], { tint: '#d8e070', minion: 'goblin', taunt: '"Meu trono é de ossos de herói. Falta o seu!"', dying: '"Ele... vai queimar tudo... vocês não sabem..."' }),
    aracne: B('Aracne, a Mãe das Teias', 'aranha', 2.2, 36, 12, 130, ['fang', 'web'], { tint: '#ff90c0', minion: 'aranha', special: 'web', taunt: 'Mil olhos se abrem na escuridão. Ela tem fome.', dying: 'No casulo, um brasão da sua vila. Chegaram tarde para alguém.' }),
    ossos: B('O Colosso de Ossos', 'esqueleto', 2.3, 65, 13, 180, ['club', 'quake'], { tint: '#f0ead0', minion: 'esqueleto', special: 'quake', taunt: 'Cem guerreiros mortos se levantam como um só.', dying: 'Os ossos sussurram nomes... um deles é o do seu mentor.' }),
    hidra: B('Vyssa, a Serpente Glacial', 'serpente', 1.35, 110, 15, 500, ['dbite', 'frost'], { big: 1.5, minion: 'espectro', special: 'frost', taunt: 'O lago congela quando ela respira.', dying: '"Eu era guardiã... até ele me acorrentar. Libertem os outros."' }),
  });
  Object.assign(MONSTERS.necro, { minion: 'esqueleto', special: 'nova', taunt: '"Sua mãe implorou antes de morrer. Ela agora marcha comigo."', dying: '"Malakar... me prometeu... a minha filha de volta..."' });
  Object.assign(MONSTERS.dragao, { minion: 'cultista', special: 'breath', taunt: '"Eu queimei seus reis. Vocês são só lenha."', dying: '"Tolos... eu era o selo que o prendia."' });
  Object.assign(MONSTERS.colosso, { minion: 'orc', special: 'quake', taunt: '"Correntes... doem. Vocês vão doer mais."', dying: '"Livre... finalmente..."' });
  Object.assign(MONSTERS.cavaleiro, { minion: 'guarda', special: 'nova', taunt: '"Eu já fui um de vocês. Vejam no que se tornarão."', dying: '"Digam ao reino... que eu tentei."' });
  Object.assign(MONSTERS.rei, { minion: 'espectro', special: 'breath', taunt: '"Carregaram minha coroa até mim. Que gentileza."', dying: '"A coroa... escolhe outro... cuidado com quem a usar."' });
  const C = (theme, title, text, foes) => ({ type: 'combat', theme, title, text, foes });
  const CAMPAIGN = [
    { type: 'story', theme: 'tavern', act: 'Ato I — A Estrada Queimada', title: 'A Taverna do Javali Dourado', text: 'A chuva castiga Vila Brasal. Um velho mensageiro coloca sobre a mesa uma coroa partida, ainda quente. "Vharzul despertou", sussurra. "Quem levar os fragmentos até o Pico Negro pode matá-lo... ou morrer tentando."', choices: [
      { label: 'Negociar uma recompensa melhor', check: { stat: 'cha', dc: 12 }, ok: { text: 'O mensageiro cede e adianta um saco de moedas.', gold: 80 }, fail: { text: '"Há vidas em jogo", retruca, pagando o mínimo.', gold: 25 } },
      { label: 'Examinar a coroa partida', check: { stat: 'int', dc: 12 }, ok: { text: 'As runas revelam: o dragão teme a luz. Vocês aprendem muito.', xp: 40, gold: 30 }, fail: { text: 'As runas queimam seus dedos, mas o trabalho está aceito.', gold: 30, hurt: 2 } },
      { label: 'Aceitar a missão sem hesitar', ok: { text: 'O povo ergue canecas por vocês. A estalajadeira oferece poções.', potion: 1, gold: 30 } },
    ] },
    { type: 'story', theme: 'forest', title: 'A Estrada Velha', text: 'Carroças tombadas e fumaça. Pegadas pequenas somem no mato. Algo observa vocês.', choices: [
      { label: 'Procurar a emboscada', check: { stat: 'wis', dc: 11 }, ok: { text: 'Vocês flagram os goblins primeiro! Eles começam feridos.', ambush: true }, fail: { text: 'Uma flecha zune do nada. Emboscada!', hurt: 2 } },
      { label: 'Avançar com escudos erguidos', ok: { text: 'Vocês marcham em formação. Os goblins atacam.' } },
    ] },
    C('forest', 'Emboscada Goblin', 'Os goblins saltam das moitas!', ['goblin', 'orc', 'arqueiro', 'goblin', 'arqueiro', 'xama']),
    C('forest', 'O Trono de Lixo', 'O acampamento goblin, e no centro, o rei.', ['gruk', 'goblin', 'xama', 'goblin']),
    { type: 'shop', theme: 'tavern', title: 'Mercado de Vila Cedro', text: 'Uma ferreira e um boticário montam suas bancas para os heróis.' },
    C('forest', 'A Toca da Mata Sombria', 'Teias cobrem as árvores. Olhos amarelos brilham.', ['lobo', 'morcego', 'aranha', 'viuva', 'morcego', 'lobo']),
    C('forest', 'A Rainha das Teias', 'O ninho pulsa. Casulos balançam no escuro.', ['aracne', 'aranha', 'viuva', 'aranha']),
    { type: 'rest', theme: 'camp', title: 'Acampamento', text: 'Sob as estrelas, o fogo estala. Vocês podem descansar antes de entrar na cripta.' },
    { type: 'story', theme: 'crypt', act: 'Ato II — A Cripta dos Reis', title: 'A Porta das Três Luas', text: 'O primeiro fragmento jaz sob a terra. A porta de pedra pergunta: "O que cresce quanto mais dele se tira?"', choices: [
      { label: 'Responder: "Um buraco"', ok: { text: 'A porta se abre em silêncio. Há oferendas antigas lá dentro.', gold: 60, xp: 40, potion: 1 } },
      { label: 'Responder: "A escuridão"', ok: { text: 'Errado! Uma rajada de dardos dispara antes da porta ceder.', hurt: 6 } },
      { label: 'Arrombar a porta', check: { stat: 'str', dc: 14 }, ok: { text: 'A pedra racha com um estrondo.', xp: 30 }, fail: { text: 'O teto desaba em parte antes da porta abrir.', hurt: 5 } },
    ] },
    C('crypt', 'Salão dos Ossos', 'Os antigos guardas se levantam.', ['esqueleto', 'esqueleto', 'zumbi', 'esqueleto', 'zumbi', 'esqueleto']),
    C('crypt', 'O Ossuário', 'As paredes de ossos começam a se mover.', ['ossos', 'esqueleto', 'guarda', 'esqueleto']),
    { type: 'rest', theme: 'crypt', title: 'Santuário Esquecido', text: 'Uma fonte ainda brilha com água limpa.' },
    C('crypt', 'A Necromante', '"A coroa é minha!", grita Morwen, erguendo os mortos.', ['necro', 'esqueleto', 'esqueleto', 'zumbi', 'esqueleto']),
    { type: 'shop', theme: 'camp', act: 'Ato III — O Pico Negro', title: 'O Mercador Errante', text: '"Lá em cima ninguém vende nada", ri o mercador. "Comprem agora."' },
    { type: 'story', theme: 'mountain', title: 'A Escalada', text: 'O caminho estreito contorna um abismo. Cinzas caem como neve.', choices: [
      { label: 'Escalar pelo atalho', check: { stat: 'dex', dc: 13 }, ok: { text: 'Um atalho perfeito e um baú de aventureiros antigos.', gold: 90, xp: 60 }, fail: { text: 'Pedras soltas! A queda machuca.', hurt: 8, xp: 20 } },
      { label: 'Seguir a trilha longa', check: { stat: 'con', dc: 12 }, ok: { text: 'O fôlego aguenta e vocês chegam inteiros.', xp: 50 }, fail: { text: 'O ar rarefeito cobra seu preço.', hurt: 4, xp: 30 } },
    ] },
    C('mountain', 'Guardiões do Pico', 'Um ogro bloqueia a passagem.', ['harpia', 'cultista', 'orc', 'harpia', 'golem', 'orc']),
    { type: 'rest', theme: 'camp', title: 'Última Fogueira', text: 'Ninguém fala muito. Amanhã, o dragão.' },
    C('lair', 'O Culto das Cinzas', 'Os servos de Vharzul cantam diante do covil.', ['gargula', 'infernal', 'harpia', 'diabrete', 'gargula', 'cultista']),
    { type: 'rest', theme: 'lair', title: 'Antes do Covil', text: 'Os fragmentos da coroa se unem e os enchem de vigor.' },
    C('lair', 'Vharzul, o Dragão das Cinzas', 'A montanha treme. Duas brasas se abrem na escuridão: "MORTAIS."', ['dragao']),
    { type: 'rest', theme: 'lair', title: 'Cinzas que Não Esfriam', text: 'O dragão caiu, mas a coroa sussurra um nome: Malakar.' },
    { type: 'story', theme: 'mountain', act: 'Ato IV — As Terras Mortas', title: 'A Fronteira Cinzenta', text: 'Além do pico, nada cresce. Um refugiado aponta o horizonte: "Ele está erguendo um exército."', choices: [
      { label: 'Recrutar os refugiados', check: { stat: 'cha', dc: 14 }, ok: { text: 'Eles entregam o que têm e seguem vocês de longe.', potion: 2, gold: 60 }, fail: { text: 'O medo fala mais alto.', gold: 20 } },
      { label: 'Atravessar o pântano de cinzas', check: { stat: 'con', dc: 14 }, ok: { text: 'Um atalho até a retaguarda inimiga.', ambush: true }, fail: { text: 'O pântano cobra seu preço.', hurt: 8 } },
    ] },
    { type: 'shop', theme: 'camp', title: 'A Forja dos Exilados', text: 'Ferreiros sobreviventes reacendem a forja para os caçadores de dragão.' },
    C('mountain', 'A Ponte do Colosso', 'Um gigante acorrentado guarda a única travessia.', ['colosso', 'ogro', 'cultista', 'cultista']),
    { type: 'rest', theme: 'camp', title: 'Ruínas da Torre', text: 'Paredes quebradas, mas um bom abrigo.' },
    C('crypt', 'O Exército Sem Fim', 'Os mortos marcham em fileiras.', ['guarda', 'zumbi', 'espectro', 'guarda', 'golem', 'zumbi']),
    C('mountain', 'O Lago Morto', 'Sob o gelo, algo imenso se desenrola.', ['hidra', 'espectro', 'espectro', 'zumbi']),
    C('crypt', 'O Cavaleiro da Morte', '"Ninguém chega ao meu rei."', ['cavaleiro', 'esqueleto', 'esqueleto', 'cultista']),
    { type: 'story', theme: 'lair', act: 'Ato V — O Trono de Cinzas', title: 'Os Portões do Abismo', text: 'Os portões respiram. Do outro lado, o Rei das Cinzas espera pela coroa.', choices: [
      { label: 'Usar a coroa como chave', check: { stat: 'wis', dc: 15 }, ok: { text: 'A coroa obedece a vocês, não a ele.', ambush: true, potion: 2 }, fail: { text: 'A coroa queima ao toque.', hurt: 10 } },
      { label: 'Forçar os portões', check: { stat: 'str', dc: 15 }, ok: { text: 'As dobradiças cedem com um trovão.', gold: 150 }, fail: { text: 'O estrondo alerta os guardas.', hurt: 6 } },
    ] },
    { type: 'shop', theme: 'lair', title: 'O Último Mercador', text: '"Se vocês perderem, não sobra ninguém para comprar."' },
    C('lair', 'A Guarda do Abismo', 'A elite do Rei bloqueia o salão.', ['gargula', 'golem', 'guarda', 'harpia', 'infernal', 'morcego']),
    { type: 'rest', theme: 'lair', title: 'Antes do Trono', text: 'Um último juramento ao redor do fogo.' },
    C('lair', 'Malakar, o Rei das Cinzas', '"Entreguem a coroa... e morram depressa."', ['rei', 'cultista', 'esqueleto', 'ogro']),
    { type: 'end', theme: 'victory', title: 'A Coroa Restaurada', text: 'O rugido se apaga. A coroa, inteira, volta a brilhar, e Vila Brasal cantará seus nomes por cem gerações.' },
  ];

  // falas que abrem cada cena
  const lines = (title, list) => { const n = CAMPAIGN.find(q => q.title === title); if (n) n.lines = list; };
  lines('A Taverna do Javali Dourado', [['📜 Mensageiro', 'Três dias sem dormir... Vila Alta virou cinza. Minha filha estava lá.'], ['🍺 Estalajadeira', 'E quem vai? Os soldados fugiram. Sobraram vocês.'], ['📜 Mensageiro', 'Peguem a coroa. Se eu não acordar amanhã, não parem.']]);
  lines('A Estrada Velha', [['🗣️ Narrador', 'Um boneco de pano na lama. Ainda está quente.'], ['👧 Voz no mato', 'Eles levaram todo mundo para o rei deles... por favor.']]);
  lines('A Porta das Três Luas', [['🕯️ Espírito do Rei', 'Juramos guardar o fragmento. Juramos... e uma de nós nos traiu.'], ['🕯️ Espírito do Rei', 'Morwen. Ela acorda os mortos. Ela acorda a nós.']]);
  lines('A Escalada', [['🗣️ Narrador', 'O mensageiro morreu esta noite. A coroa ficou gelada por uma hora.'], ['⚔️ Seu grupo', 'Então subimos. Por ele. Por todos.']]);
  lines('A Fronteira Cinzenta', [['🧓 Refugiado', 'O dragão não era o mal. Era a tranca da jaula!'], ['👑 Voz na coroa', 'Obrigado por abrirem a porta, pequenos heróis.']]);
  lines('Os Portões do Abismo', [['👑 Malakar', 'Cada um de vocês quer algo. Eu posso dar. Basta me entregar a coroa.'], ['🕊️ Vyssa', 'Não escutem. Ele disse o mesmo ao Cavaleiro.'], ['⚔️ Seu grupo', 'Chegamos longe demais para ajoelhar.']]);
  lines('A Coroa Restaurada', [['👑 A coroa', 'Há um trono vazio. Alguém precisa decidir.'], ['🗣️ Narrador', 'Vocês a partem de novo, e cada um leva um pedaço. Nunca mais um só rei.']]);

  // Ações de história exclusivas: só quem é da classe pode tentar, e rola com vantagem.
  const X = (cls, label, stat, dc, ok, fail) => ({ cls, label, check: { stat, dc }, ok, fail });
  const R = (text, o) => Object.assign({ text }, o);
  const extra = (title, list) => { CAMPAIGN.find(n => n.title === title).classChoices = list; };
  extra('A Taverna do Javali Dourado', [
    X('guerreiro', 'Desafiar o brutamontes da taverna numa queda de braço', 'str', 13, R('A mesa racha! A taverna inteira paga a aposta.', { gold: 90, xp: 30 }), R('Você perde e paga a rodada.', { gold: 20 })),
    X('mago', 'Ler as memórias presas na coroa partida', 'int', 12, R('Você vê o covil do dragão e aprende seus truques.', { xp: 80 }), R('A visão queima sua mente.', { hurt: 3, xp: 20 })),
    X('ladino', 'Aliviar o bolso do nobre na mesa ao lado', 'dex', 12, R('Uma bolsa pesada muda de dono sem um ruído.', { gold: 130 }), R('Pego no ato! Uma briga estoura.', { gold: 10, hurt: 3 })),
    X('clerigo', 'Abençoar a estalagem em troca de suprimentos', 'wis', 12, R('Comovida, a estalajadeira entrega seu estoque.', { potion: 3, gold: 30 }), R('A bênção sai tímida, mas ela agradece.', { potion: 1, gold: 30 })),
    X('patrulheiro', 'Interrogar os caçadores sobre a estrada', 'wis', 11, R('Eles revelam onde os goblins se escondem.', { ambush: true, gold: 40 }), R('Só contam bravatas.', { gold: 30 })),
  ]);
  extra('A Estrada Velha', [
    X('guerreiro', 'Bater no escudo e atrair os inimigos para campo aberto', 'str', 12, R('Eles saem do esconderijo desorganizados e feridos.', { ambush: true, xp: 30 }), R('A provocação só os deixa furiosos.', { hurt: 2 })),
    X('mago', 'Enviar um olho arcano por cima das árvores', 'int', 12, R('Você mapeia cada arqueiro antes do ataque.', { ambush: true, xp: 40 }), R('O olho se desfaz numa teia.', {})),
    X('ladino', 'Sumir nas sombras e sabotar as armas deles', 'dex', 13, R('Cordas cortadas e botas amarradas. Que confusão!', { ambush: true, gold: 60 }), R('Um galho estala. Fuja!', { hurt: 3 })),
    X('clerigo', 'Socorrer o mercador ferido na carroça', 'wis', 11, R('Grato, ele divide o que salvou.', { gold: 70, potion: 1, xp: 30 }), R('Ele resiste, mas pouco pode oferecer.', { gold: 20 })),
    X('patrulheiro', 'Seguir as pegadas e armar uma contra-emboscada', 'wis', 11, R('A caça virou caçador.', { ambush: true, xp: 50 }), R('As pegadas eram iscas.', { hurt: 3 })),
  ]);
  extra('A Porta das Três Luas', [
    X('guerreiro', 'Segurar o mecanismo de pedra enquanto o grupo passa', 'str', 14, R('Músculos vencem a engenharia anã.', { xp: 70, gold: 40 }), R('A pedra esmaga seu ombro.', { hurt: 6, xp: 20 })),
    X('mago', 'Decifrar as runas das três luas', 'int', 13, R('As runas obedecem e abrem a câmara secreta.', { gold: 120, xp: 60 }), R('As runas explodem em faíscas.', { hurt: 4 })),
    X('ladino', 'Desarmar a armadilha e abrir a fechadura oculta', 'dex', 13, R('Clique. O cofre dos reis é seu.', { gold: 150, potion: 1 }), R('Um dardo passa de raspão.', { hurt: 4 })),
    X('clerigo', 'Orar pelos reis antigos pedindo passagem', 'wis', 13, R('Os espíritos abrem a porta e curam o grupo.', { potion: 3, xp: 60 }), R('O silêncio é a única resposta.', {})),
    X('patrulheiro', 'Achar a passagem pelo fluxo de ar', 'wis', 12, R('Um túnel esquecido, cheio de oferendas.', { gold: 90, xp: 50 }), R('O túnel termina num ninho de morcegos.', { hurt: 3 })),
  ]);
  extra('A Escalada', [
    X('guerreiro', 'Carregar o grupo e a corda pela encosta', 'str', 13, R('Ninguém fica para trás.', { xp: 80 }), R('A corda queima suas mãos.', { hurt: 5 })),
    X('mago', 'Criar degraus de gelo sobre o abismo', 'int', 14, R('Uma ponte cintilante leva direto a um ninho abandonado.', { gold: 130, xp: 60 }), R('O gelo trinca sob seus pés.', { hurt: 6 })),
    X('ladino', 'Escalar primeiro e revistar o acampamento do culto', 'dex', 13, R('Ouro do culto e suprimentos.', { gold: 140, potion: 2 }), R('Um vigia atira uma pedra.', { hurt: 5 })),
    X('clerigo', 'Invocar uma luz contra as cinzas sufocantes', 'wis', 13, R('O ar se limpa e o ânimo volta.', { xp: 80, potion: 2 }), R('A luz falha por um instante.', { hurt: 3 })),
    X('patrulheiro', 'Encontrar a trilha das cabras-da-montanha', 'wis', 12, R('Caminho seguro e um baú esquecido.', { gold: 110, xp: 60 }), R('A trilha desmorona.', { hurt: 5 })),
  ]);

  // use = consumível · weapon/armor/acc = equipamento · rar = raridade (1 comum … 4 lendário)
  const I = (slot, name, icon, price, desc, o) => Object.assign({ slot, name, icon, price, desc, tier: 1, rar: 1 }, o);
  const ITEMS = {
    potion: I('use', 'Poção de Cura', '🧪', 30, 'Cura 2d4+4.'),
    gpotion: I('use', 'Poção Maior', '🍷', 80, 'Cura 4d4+12.', { tier: 2 }),
    ether: I('use', 'Elixir Arcano', '🔷', 60, 'Recupera 2 espaços de magia.'),
    bomb: I('use', 'Frasco Explosivo', '💣', 55, '3d6 de fogo em área.'),
  };
  // armas: [id, nome, ícone, classe, tipo, preço, loja, raridade, bônus, cor, brilho]
  const GU = 'guerreiro', MA = 'mago', LA = 'ladino', CL = 'clerigo', RA = 'patrulheiro';
  const WEAPONS = [
    ['w_espada', 'Espada Gasta', '🗡️', GU, 'sword', 0, 0, 1, {}, '#b8bec8'],
    ['w_longa', 'Espada Longa', '🗡️', GU, 'sword', 100, 1, 1, { atk: 1, dmg: 1 }, '#e4ecf6'],
    ['w_sabre', 'Sabre Veloz', '⚔️', GU, 'sword', 190, 1, 2, { atk: 1, aspd: 0.25 }, '#bfe8ff'],
    ['w_machado', 'Machado de Batalha', '🪓', GU, 'axe', 230, 2, 2, { dmg: 4, crit: 1 }, '#c8ccd4'],
    ['w_montante', 'Montante do Colosso', '🗡️', GU, 'greatsword', 300, 2, 3, { atk: 1, dmg: 7 }, '#9aa8c0'],
    ['w_chamas', 'Espada Flamejante', '🔥', GU, 'sword', 340, 2, 3, { atk: 2, elem: 1 }, '#ff7a28', 1],
    ['w_gelida', 'Lâmina do Inverno', '❄️', GU, 'greatsword', 380, 3, 3, { atk: 2, dmg: 3, elem: 1 }, '#8fe4ff', 1],
    ['w_excalibrasa', 'Excalibrasa', '👑', GU, 'greatsword', 620, 3, 4, { atk: 3, dmg: 4, elem: 2, crit: 1 }, '#ffd23f', 1],

    ['w_cajado', 'Cajado de Aprendiz', '🪄', MA, 'staff', 0, 0, 1, {}, '#8fe8ff'],
    ['w_carvalho', 'Cajado de Carvalho', '🪄', MA, 'staff', 110, 1, 1, { atk: 1, dmg: 1 }, '#8dffa0'],
    ['w_brasa', 'Cajado das Brasas', '🔥', MA, 'staff', 240, 1, 2, { atk: 1, dmg: 2, elem: 1 }, '#ff7a28'],
    ['w_glacial', 'Cajado Glacial', '❄️', MA, 'staff', 300, 2, 3, { atk: 2, slots: 1, elem: 1 }, '#bfefff'],
    ['w_tempestade', 'Cetro da Tempestade', '⚡', MA, 'staff', 420, 2, 3, { atk: 2, dmg: 4, aspd: 0.2 }, '#c48aff'],
    ['w_arquimago', 'Cajado do Arquimago', '🌌', MA, 'staff', 640, 3, 4, { atk: 3, dmg: 7, slots: 2 }, '#ff6ad8'],

    ['w_adagas', 'Adagas Velhas', '🔪', LA, 'dagger', 0, 0, 1, {}, '#b8bec8'],
    ['w_punhais', 'Punhais de Aço', '🔪', LA, 'dagger', 100, 1, 1, { atk: 1, dmg: 1 }, '#e4ecf6'],
    ['w_rapieira', 'Rapieira Elegante', '🤺', LA, 'sword', 210, 1, 2, { atk: 2, crit: 1 }, '#f4e4b0'],
    ['w_veneno', 'Presas Venenosas', '☠️', LA, 'dagger', 300, 2, 3, { atk: 1, elem: 2 }, '#9cf24a', 1],
    ['w_sombria', 'Gêmeas Sombrias', '🌑', LA, 'dagger', 380, 2, 3, { atk: 2, aspd: 0.3, ls: 0.15 }, '#a070ff', 1],
    ['w_dente', 'Dente do Dragão', '🐲', LA, 'dagger', 600, 3, 4, { atk: 3, dmg: 4, crit: 2, elem: 1 }, '#ff5a3c', 1],

    ['w_maca', 'Maça Simples', '🔨', CL, 'mace', 0, 0, 1, {}, '#aab4c2'],
    ['w_maco', 'Maça de Aço', '🔨', CL, 'mace', 100, 1, 1, { atk: 1, dmg: 1 }, '#e4ecf6'],
    ['w_martelo', 'Martelo de Guerra', '⚒️', CL, 'hammer', 220, 1, 2, { dmg: 5 }, '#c8ccd4'],
    ['w_maca_aurora', 'Maça da Aurora', '🌅', CL, 'mace', 340, 2, 3, { atk: 2, elem: 1, ls: 0.15 }, '#ffcf6a', 1],
    ['w_celestial', 'Martelo Celestial', '✨', CL, 'hammer', 620, 3, 4, { atk: 3, dmg: 6, elem: 1, slots: 1 }, '#fff2a0', 1],

    ['w_arco', 'Arco de Caça', '🏹', RA, 'bow', 0, 0, 1, {}, '#8a5a30'],
    ['w_elfico', 'Arco Élfico', '🏹', RA, 'bow', 120, 1, 1, { atk: 1, dmg: 1 }, '#c9a063'],
    ['w_vento', 'Arco do Vento', '🍃', RA, 'bow', 220, 1, 2, { atk: 1, aspd: 0.3 }, '#8ce8c0'],
    ['w_besta', 'Besta Pesada', '🎯', RA, 'crossbow', 260, 2, 2, { dmg: 6, crit: 1 }, '#9aa0ac'],
    ['w_igneo', 'Arco Ígneo', '🔥', RA, 'bow', 360, 2, 3, { atk: 2, elem: 1 }, '#ff7a28', 1],
    ['w_lunar', 'Arco Lunar', '🌙', RA, 'bow', 620, 3, 4, { atk: 3, dmg: 5, crit: 2, aspd: 0.2 }, '#cfe0ff', 1],
    ['w_trovao', 'Martelo do Trovão', '🔨', GU, 'hammer', 620, 3, 4, { atk: 2, dmg: 7, elem: 1 }, '#9ad8ff', 1],
    ['w_aurora', 'Machado da Aurora', '🪓', GU, 'axe', 620, 3, 4, { atk: 3, dmg: 7, crit: 3 }, '#ff9ab0', 1],
    ['w_vortice', 'Cajado do Vórtice', '🪄', MA, 'staff', 620, 3, 4, { atk: 3, dmg: 3, aspd: 0.3 }, '#8affe0', 1],
    ['w_brasaeterna', 'Cetro da Brasa Eterna', '🔥', MA, 'staff', 620, 3, 4, { atk: 2, dmg: 4, elem: 2 }, '#ff6a20', 1],
    ['w_sussurro', 'Sussurro da Meia-Noite', '🗡️', LA, 'dagger', 620, 3, 4, { atk: 3, dmg: 6, crit: 3 }, '#b48aff', 1],
    ['w_jade', 'Presa de Jade', '🗡️', LA, 'dagger', 620, 3, 4, { atk: 3, dmg: 4, elem: 1, aspd: 0.25 }, '#5affa0', 1],
    ['w_alvorada', 'Maça da Alvorada', '🌟', CL, 'mace', 620, 3, 4, { atk: 3, dmg: 4, elem: 2 }, '#fff0a0', 1],
    ['w_juramento', 'Malho do Juramento', '🔨', CL, 'hammer', 620, 3, 4, { atk: 3, dmg: 8, crit: 1 }, '#ffd27a', 1],
    ['w_vendaval', 'Arco do Vendaval', '🏹', RA, 'bow', 620, 3, 4, { atk: 3, dmg: 4, aspd: 0.35 }, '#a0ffd0', 1],
    ['w_trovejante', 'Besta Trovejante', '🏹', RA, 'crossbow', 620, 3, 4, { atk: 2, dmg: 6, elem: 1 }, '#ffe45a', 1],
  ];
  const describe = o => [o.atk && `+${o.atk} acerto`, o.dmg && `+${o.dmg} dano`, o.elem && `+${o.elem}d6 elemental`, o.crit && `crítico ${20 - o.crit}-20`, o.aspd && `${Math.round(o.aspd * 100)}% mais rápido`, o.ls && `rouba ${Math.round(o.ls * 100)}% de vida`, o.ac && `+${o.ac} CA`, o.hp && `+${o.hp} vida`, o.speed && `+${o.speed} movimento`, o.slots && `+${o.slots} magia`].filter(Boolean).join(' · ') || 'Equipamento inicial.';
  for (const [id, name, icon, cls, type, price, tier, rar, b, c, glow] of WEAPONS) ITEMS[id] = I('weapon', name, icon, price, describe(b), Object.assign({ cls: [cls], type, tier, rar, look: { c, glow } }, b));
  const gear = (slot, id, name, icon, price, tier, rar, b, extra) => (ITEMS[id] = I(slot, name, icon, price, describe(b), Object.assign({ tier, rar }, b, extra)));
  const heavy = [GU, CL], medium = [GU, CL, RA, LA];
  gear('armor', 'a_manto', 'Manto Simples', '🧥', 0, 0, 1, {});
  gear('armor', 'a_couro', 'Couro Batido', '🦺', 0, 0, 1, {});
  gear('armor', 'a_malha', 'Cota de Malha', '⛓️', 0, 0, 1, {});
  gear('armor', 'a_tachas', 'Couro com Tachas', '🦺', 110, 1, 1, { ac: 1 }, { cls: medium, tint: '#8a5a34' });
  gear('armor', 'a_arcano', 'Manto Arcano', '🧙', 160, 1, 2, { ac: 1, slots: 1 }, { cls: [MA], tint: '#7a3ad0' });
  gear('armor', 'a_sombras', 'Traje das Sombras', '🥷', 220, 2, 2, { ac: 1, speed: 1, crit: 1 }, { cls: [LA, RA], tint: '#2c2c44' });
  gear('armor', 'a_placas', 'Placas de Aço', '🛡️', 260, 1, 2, { ac: 2, hp: 6 }, { cls: heavy, tint: '#cfd8e8' });
  gear('armor', 'a_mitral', 'Malha de Mitral', '✨', 320, 2, 3, { ac: 2, speed: 1 }, { tint: '#a8f0e8' });
  gear('armor', 'a_paladino', 'Armadura do Paladino', '🏰', 440, 2, 3, { ac: 3, hp: 10 }, { cls: heavy, tint: '#f0c850' });
  gear('armor', 'a_estrelas', 'Vestes Estelares', '🌌', 460, 3, 4, { ac: 2, slots: 2, dmg: 3, hp: 14 }, { cls: [MA, CL], tint: '#3a2a90' });
  gear('armor', 'a_escamas', 'Escamas de Dragão', '🐉', 580, 3, 4, { ac: 3, hp: 18, speed: 1 }, { tint: '#d8442c' });
  gear('armor', 'a_couraca_fenix', 'Couraça da Fênix', '🔥', 560, 3, 4, { ac: 3, hp: 14, dmg: 2 }, { tint: '#ff8a2a' });
  gear('armor', 'a_eclipse', 'Manto do Eclipse', '🌙', 560, 3, 4, { ac: 3, speed: 1, crit: 2, hp: 14 }, { tint: '#2a1a50' });
  gear('acc', 'c_tempestade', 'Olho da Tempestade', '⚡', 500, 3, 4, { atk: 2, aspd: 0.25, elem: 1, hp: 6 });
  gear('acc', 'c_gigante', 'Coração de Gigante', '💖', 500, 3, 4, { hp: 20, dmg: 3 });
  gear('acc', 'c_garra', 'Garra Sombria', '☠️', 500, 3, 4, { dmg: 4, crit: 2, hp: 16 });
  gear('acc', 'c_vigor', 'Anel de Vigor', '💍', 40, 0, 1, { hp: 3 });
  gear('acc', 'c_cristal', 'Cristal de Foco', '💎', 60, 0, 1, { slots: 1 });
  gear('acc', 'c_botas', 'Botas Leves', '👢', 50, 0, 1, { speed: 1 });
  gear('acc', 'c_simbolo', 'Símbolo Sagrado', '📿', 50, 0, 1, { hp: 4 });
  gear('acc', 'c_aljava', 'Aljava Encantada', '🎯', 60, 0, 1, { atk: 1 });
  gear('acc', 'c_luvas', 'Luvas do Duelista', '🧤', 140, 1, 2, { aspd: 0.2, atk: 1 });
  gear('acc', 'c_trevo', 'Trevo da Sorte', '🍀', 160, 1, 2, { crit: 2 });
  gear('acc', 'c_amuleto', 'Amuleto da Vida', '❤️', 170, 2, 2, { hp: 16 });
  gear('acc', 'c_vampiro', 'Colar Vampírico', '🦇', 280, 2, 3, { ls: 0.2 });
  gear('acc', 'c_orbe', 'Orbe Estelar', '🔮', 300, 2, 3, { slots: 2, dmg: 3 });
  gear('acc', 'c_coroa', 'Anel do Rei', '👑', 520, 3, 4, { atk: 2, ac: 1, hp: 12, dmg: 2 });

  // variações de cada tipo de arma
  const LINES = [[GU, 'sword', 'Espada', '🗡️'], [GU, 'axe', 'Machado', '🪓'], [MA, 'staff', 'Cajado', '🪄'], [LA, 'dagger', 'Adaga', '🔪'], [CL, 'hammer', 'Martelo', '⚒️'], [RA, 'bow', 'Arco', '🏹'], [RA, 'crossbow', 'Besta', '🎯']];
  const MODS = [['rubra', 'Rubra', 1, 2, 150, '#e8483c', { dmg: 3, ls: 0.1 }], ['ligeira', 'Ligeira', 1, 2, 130, '#8ce8c0', { aspd: 0.25, atk: 1 }], ['cruel', 'Cruel', 2, 3, 280, '#c890ff', { dmg: 3, crit: 3 }], ['runica', 'Rúnica', 3, 3, 420, '#6ad8ff', { atk: 2, dmg: 4, elem: 1 }]];
  for (const [cls, type, noun, icon] of LINES) for (const [k, adj, tier, rar, price, c, b] of MODS) {
    const fem = ['Espada', 'Adaga', 'Besta'].includes(noun);
    ITEMS['x_' + type + '_' + k] = I('weapon', `${noun} ${fem ? adj : adj.replace(/a$/, 'o')}`, icon, price, describe(b), Object.assign({ cls: [cls], type, tier, rar, look: { c, glow: rar > 2 ? 1 : 0 } }, b));
  }
  gear('armor', 'a_cacador', 'Manto do Caçador', '🧥', 130, 1, 1, { hp: 8, speed: 1 }, { tint: '#4a7a3a' });
  gear('armor', 'a_espinhos', 'Cota de Espinhos', '🌵', 240, 2, 2, { ac: 1, dmg: 3 }, { tint: '#7a4a4a' });
  gear('armor', 'a_fenix', 'Manto da Fênix', '🔥', 400, 2, 3, { hp: 20, ls: 0.1 }, { tint: '#ff8a30' });
  gear('armor', 'a_vazio', 'Armadura do Vazio', '🕳️', 700, 3, 4, { ac: 3, hp: 16, dmg: 2 }, { tint: '#2a1a50' });
  gear('acc', 'c_presa', 'Presa de Lobo', '🐺', 90, 1, 1, { dmg: 2 });
  gear('acc', 'c_pena', 'Pena de Harpia', '🪶', 150, 1, 2, { speed: 2 });
  gear('acc', 'c_rubi', 'Rubi Ardente', '♦️', 260, 2, 3, { elem: 1, dmg: 2 });
  gear('acc', 'c_escudo', 'Broche Guardião', '🛡️', 200, 2, 2, { ac: 2 });
  gear('acc', 'c_ampulheta', 'Ampulheta Quebrada', '⏳', 380, 3, 3, { aspd: 0.35, slots: 1 });
  gear('acc', 'c_asa', 'Asa de Anjo', '👼', 650, 3, 4, { speed: 2, hp: 20, atk: 2 });

  // ---------- evoluções de classe (nível 5; no nível 9 o bônus dobra) ----------
  const EVOS = {};
  const E2 = (cls, list) => list.map(([id, name, icon, b, base, skill, color]) => {
    clone('e_' + id, base, skill, icon, `Habilidade de ${name}.`, { level: 5, uses: ABILITIES[base].uses || (ABILITIES[base].slot ? undefined : 3) });
    EVOS[id] = Object.assign({ id, cls, name, icon, color, skill: 'e_' + id, desc: `${describe(b)} · ganha ${skill}.` }, { b });
  });
  E2('guerreiro', [['paladino', 'Paladino', '🛡️', { ac: 2, hp: 10 }, 'mass', 'Luz Protetora', '#ffe07a'], ['campeao', 'Campeão', '⚔️', { dmg: 4, crit: 2 }, 'amplo', 'Tempestade de Aço', '#ff5a4a']]);
  E2('mago', [['piromante', 'Piromante', '🔥', { dmg: 4, elem: 1 }, 'fireball', 'Inferno', '#ff7a28'], ['criomante', 'Criomante', '❄️', { slots: 2, ac: 1 }, 'geada', 'Era do Gelo', '#8fe4ff']]);
  E2('ladino', [['assassino', 'Assassino', '🗡️', { dmg: 3, crit: 3 }, 'assassinar', 'Golpe Fatal', '#d03050'], ['sombra', 'Dançarino das Sombras', '🌑', { speed: 2, aspd: 0.2 }, 'fumaca', 'Véu Negro', '#8060d0']]);
  E2('clerigo', [['sumo', 'Sumo Sacerdote', '✨', { slots: 2, hp: 8 }, 'mass', 'Milagre', '#fff0a0'], ['inquisidor', 'Inquisidor', '⚖️', { dmg: 4, atk: 1 }, 'juizo', 'Sentença', '#ffb030']]);
  E2('patrulheiro', [['atirador', 'Atirador de Elite', '🎯', { atk: 2, dmg: 4 }, 'perfurante', 'Tiro Mortal', '#ffd23f'], ['fera', 'Senhor das Feras', '🐺', { hp: 14, ls: 0.15 }, 'spirits', 'Matilha Espiritual', '#70e090']]);
  E2('barbaro', [['berserker', 'Berserker', '😡', { dmg: 5, ls: 0.1 }, 'terremoto', 'Fúria Cega', '#ff3020'], ['totem', 'Guardião Totêmico', '🗿', { hp: 24, ac: 1 }, 'grito', 'Totem Ancestral', '#c8a060']]);
  E2('bardo', [['menestrel', 'Menestrel', '🎶', { slots: 2, hp: 8 }, 'mass', 'Hino da Vida', '#ff90c8'], ['duelista', 'Duelista Cantor', '🤺', { dmg: 3, aspd: 0.25 }, 'cortes', 'Dança das Lâminas', '#e050a0']]);
  E2('druida', [['arquidruida', 'Arquidruida', '🌳', { slots: 2, dmg: 3 }, 'meteoros', 'Ira da Floresta', '#60d040'], ['metamorfo', 'Metamorfo', '🐻', { hp: 20, ac: 2 }, 'terremoto', 'Patada do Urso', '#b08050']]);
  E2('valquiria', [['serafim', 'Serafim', '👼', { ac: 2, hp: 12 }, 'mass', 'Graça Alada', '#fff4c0'], ['ceifadora', 'Ceifadora', '💀', { dmg: 5, ls: 0.15 }, 'execucao', 'Colheita', '#a050ff']]);

  // Talentos: alternativa às habilidades na hora de subir de nível.
  const TALENTS = {
    t_vigor: { name: 'Vigor', icon: '💪', desc: '+10 de vida máxima.', hp: 10 },
    t_precisao: { name: 'Precisão', icon: '🎯', desc: '+1 de acerto e dano.', atk: 1 },
    t_couraca: { name: 'Couraça', icon: '🛡️', desc: '+1 de CA.', ac: 1 },
    t_agil: { name: 'Celeridade', icon: '🌪️', desc: '+1 de movimento.', speed: 1 },
    t_brutal: { name: 'Brutalidade', icon: '🩸', desc: '+4 de dano.', dmg: 4 },
    t_olho: { name: 'Olho de Águia', icon: '👁️', desc: 'Crítico mais frequente.', crit: 2 },
    t_furia: { name: 'Mãos Rápidas', icon: '💫', desc: 'Ataques 20% mais rápidos (Ação 3D).', aspd: 0.2 },
    t_sangue: { name: 'Sede de Sangue', icon: '🦇', desc: 'Recupera 12% do dano causado.', ls: 0.12 },
    t_arcano: { name: 'Fonte Arcana', icon: '🔷', desc: '+2 espaços de magia.', slots: 2, caster: true },
  };

  G.DATA = { EVOS, ABILITIES, CLASSES, MONSTERS, CAMPAIGN, ITEMS, TALENTS, XP: [0, 100, 260, 480, 760, 1100, 1500, 2000, 2700, 3500, 4500, 5700], W: 12, H: 8 };
})(typeof module !== 'undefined' ? module.exports : window);

// companheiros e montarias (modo Ação)
(function (G) {
  const D = G.DATA;
  D.PETS = {
    lobo: { name: 'Lobo Cinzento', price: 220, desc: 'Morde o inimigo mais próximo a cada instante.' },
    fada: { name: 'Fada da Aurora', price: 260, desc: 'Cura seu dono de tempos em tempos.' },
    dragao: { name: 'Dragonete', price: 380, desc: 'Cospe fogo em área nos inimigos.' },
  };
  D.MOUNTS = {
    cavalo: { name: 'Cavalo de Guerra', price: 180, desc: 'Anda 35% mais rápido.' },
    javali: { name: 'Javali Couraçado', price: 260, desc: '20% mais rápido; correndo, atropela os inimigos.' },
    grifo: { name: 'Grifo', price: 420, desc: '15% mais rápido e voa: Espaço sobe.' },
    dragaom: { name: 'Dragão Ancestral', price: 950, legend: true, desc: 'LENDÁRIA. Voa, anda 35% mais rápido e cospe fogo sozinho.' },
    unicornio: { name: 'Unicórnio Astral', price: 800, legend: true, desc: 'LENDÁRIA. 40% mais rápido e cura o grupo por perto.' },
    fenrir: { name: 'Fenrir Gélido', price: 850, legend: true, desc: 'LENDÁRIA. 45% mais rápido; correndo, atropela e congela.' },
  };
})(typeof module !== 'undefined' ? module.exports : window);
