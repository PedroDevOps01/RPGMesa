(function () {
  'use strict';
  const { ABILITIES, CLASSES, MONSTERS, CAMPAIGN, ITEMS, TALENTS, EVOS, XP, W, H } = window.DATA;
  const E = window.Engine, Arena = window.Arena, World = window.World, A = window.Art, S = window.Sound, FX = A.FX;
  const $ = q => document.querySelector(q);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const CELL = 80, center = (x, y) => [x * CELL + 40, y * CELL + 40];
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } } };

  let mode = null;          // 'solo' | 'local' | 'net'
  let state = null;         // estado atual do motor
  let view = {};            // posição/HP exibidos de cada unidade (para animar)
  let viewCombat = 0, selected = null, hover = null, queue = [], busy = false, aiTimer = null;
  let net = null;           // { pid, es, lobby }

  // ---------- telas ----------
  function show(id) { for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id; }
  function click(el, fn) { el.addEventListener('click', e => { S.init(); S.sfx('click'); fn(e); }); }
  function portrait(canvas, kind, gear, o) {
    if (Arena.portrait(canvas, kind, gear, o)) return;
    const c = canvas.getContext('2d'); c.clearRect(0, 0, canvas.width, canvas.height); A.sprite(c, kind, canvas.width / 2, canvas.height * 0.54, canvas.width * 0.95, 0);
  }
  const startGear = kind => CLASSES[kind].gear;
  // modelos 3D girando nas telas de menu e escolha de heróis
  setInterval(() => {
    if (state || document.hidden) return;
    const t = performance.now() / 1000;
    document.querySelectorAll('canvas[data-turn]').forEach((c, i) => { const k = c.dataset.turn; portrait(c, k, startGear(k), { t: t + i, yaw: Math.sin(t * 0.8 + i) * 0.55 }); });
  }, 50);

  function menu() {
    mode = null; state = null; closeSheet(); seenPoints = 0; clearTimeout(aiTimer); queue = []; Arena.close();
    if (net) { // saída pedida pelo jogador
      clearTimeout(net.watch); if (net.es) net.es.close();
      try { sessionStorage.removeItem('cc-net'); } catch (e) { /* ignore */ }
    }
    net = null; netNotice('');
    S.music('tavern'); show('menu');
    const saved = store.get('cc-save4');
    const served = location.protocol.startsWith('http');
    $('#menu').innerHTML = `<h1>COROA DE CINZAS</h1><p class="sub">Um RPG de fantasia: dados, heróis, masmorras e um dragão.</p>
      <div class="lineup">${Object.keys(CLASSES).map(k => `<canvas width="300" height="360" data-turn="${k}"></canvas>`).join('')}</div>
      <div class="menu-buttons">
        ${saved ? '<button class="primary" data-m="cont"><em>▶</em><span>Continuar Campanha<small>Volte de onde parou</small></span></button>' : ''}
        <button class="${saved ? '' : 'primary'}" data-m="solo"><em>🗡️</em><span>Jogar Sozinho<small>Você lidera; o jogo controla o grupo</small></span></button>
        <button data-m="arena"><em>🏆</em><span>Modo Arena<small>Ondas sem fim; recorde: ${store.get('cc-record') || 0}</small></span></button>
        <button data-m="duel"><em>⚔️</em><span>Duelo 1x1<small>Mano a mano com draft de itens</small></span></button>
        <button data-m="local"><em>👥</em><span>Mesa Local<small>Várias pessoas no mesmo aparelho</small></span></button>
        <button data-m="net" ${served ? '' : 'disabled'}><em>🌐</em><span>Rede Local<small>${served ? 'Cada um no seu aparelho' : 'Inicie: node server.js'}</small></span></button>
        <button data-m="help"><em>📖</em><span>Como Jogar<small>Controles e regras</small></span></button>
      </div>
      <p class="credit">Regras baseadas no System Reference Document 5.1 (SRD 5.1) da Wizards of the Coast LLC, licença CC-BY-4.0 (creativecommons.org/licenses/by/4.0). Mundo, arte, história e música originais. Projeto não oficial.</p>`;
    for (const b of document.querySelectorAll('#menu button')) click(b, () => {
      const m = b.dataset.m;
      if (m === 'help') return help();
      if (m === 'cont') { try { const d = JSON.parse(saved); mode = d.mode; return startGame(d.state, []); } catch (e) { store.set('cc-save4', ''); return menu(); } }
      if (m === 'net') return netSetup();
      if (m === 'duel') { mode = 'local'; phases = -2; return setup(); }
      if (m === 'arena') { mode = 'solo'; phases = -1; } else { mode = m; if (phases < 0) phases = E.FIGHTS; }
      if (phases === -2) phases = E.FIGHTS;
      setup();
    });
  }

  function help() {
    const m = $('#modal');
    m.hidden = false;
    m.innerHTML = `<div class="box"><h2>Como Jogar</h2>
      <p><b>Ação 3D:</b> WASD anda, mire com o mouse, clique ataca, 1–9 habilidades, Espaço pula, <br><b>Arco e cajado:</b> segure o clique para tensionar e solte; carga máxima atravessa (arco) ou explode (magia). Mire com o mouse.<br><b>Espada:</b> toque encadeia golpes; segure e solte para um golpe pesado; ataque no ar para esmagar o chão.<br>Um toque no Shift (ou V, ou clique direito) rola; segurado, corre. Z/X giram a câmera e ⚙️ ajusta os controles. C defende (no tempo certo, apara e atordoa). Espaço duas vezes = pulo duplo (quem voa, sobe). G solta o golpe supremo quando a barra enche. Há baús para abrir e armadilhas de espinhos nas arenas. Botão direito gira a câmera. Q E R T usam itens. Acerte os barris vermelhos para explodi-los, pegue os orbes verdes para curar e encadeie 3 golpes para um combo. Saia dos círculos vermelhos! Fique perto de um aliado caído para reanimá-lo.</p>
      <p><b>Duelo 1x1:</b> escolha 1 de 3 em cada item, na mesma raridade. Quem perde a rodada pode trocar um. Um anel e um “!” vermelhos avisam que o rival vai soltar uma habilidade: role, apare (C na hora certa) ou atordoe para interromper. “!” amarelo é golpe carregado.</p>
      <p><b>Loja, Mochila e Habilidades:</b> botões no topo, fora do combate.</p>
      <p><i>Modo Mesa (turnos):</i></p>
      <p><b>História:</b> escolha o que o grupo faz. Testes rolam um d20 + seu bônus contra uma dificuldade (CD).</p>
      <p><b>Combate:</b> segue a ordem de iniciativa. No seu turno você pode <b>mover</b> (casas azuis), usar <b>1 ação</b> e <b>1 ação bônus</b>. Escolha a habilidade e clique no alvo vermelho (ou verde, para curar).</p>
      <p><b>Acerto:</b> d20 + bônus ≥ CA do alvo. Um <b>20 natural</b> é crítico.</p>
      <p><b>Caídos:</b> com 0 de vida, o herói faz salvaguardas. Cure-o ou use uma poção (alvo adjacente).</p>
      <p><b>Níveis:</b> o grupo sobe até o nível 8, ganhando vida, magias e habilidades.</p>
      <p><b>Atalhos:</b> 1–9 escolhe habilidade, Espaço encerra o turno, Esc cancela.</p>
      <button class="primary">Entendi</button></div>`;
    click(m.querySelector('button'), () => (m.hidden = true));
  }

  const NAMES = ['Aldric', 'Lyra', 'Nix', 'Irmã Vela', 'Thorn', 'Brakk', 'Melo', 'Sílvia', 'Freya'];
  const ICONS = { guerreiro: '⚔️', mago: '🔮', ladino: '🗡️', clerigo: '✨', patrulheiro: '🏹', barbaro: '🪓', bardo: '🎵', druida: '🌿', valquiria: '🪽' };
  const STAT = { str: 'FOR', dex: 'DES', con: 'CON', int: 'INT', wis: 'SAB', cha: 'CAR' };
  const PET_ICONS = { lobo: '🐺', fada: '🕊', dragao: '🐉' };
  const MOUNT_ICONS = { cavalo: '🏃', javali: '💪', grifo: '🪽', dragaom: '🐉', unicornio: '🌟', fenrir: '🐺' };
  // opções do duelo, lembradas entre partidas
  const DUEL_FIELDS = [
    ['foe', 'Adversário', [['jogador', 'Outro jogador'], ['bot', 'Computador']]],
    ['mount', 'Montaria', [[true, 'Com'], [false, 'Sem']]],
    ['pet', 'Pet', [[true, 'Com'], [false, 'Sem']]],
    ['rounds', 'Rodadas', [[1, 'Única'], [3, 'Melhor de 3'], [5, 'Melhor de 5']]],
    ['gear', 'Itens', [['lendario', 'Lendários'], ['epico', 'Épicos'], ['basico', 'Iniciais']]],
    ['skills', 'Habilidades extras', [[0, 'Nenhuma'], [1, '1'], [2, '2']]],
    ['pick', 'Classe', [[false, 'Sorteada'], [true, 'Cada um escolhe']]],
    ['choice', 'Sorteio', [[true, 'Escolher 1 de 3'], [false, 'Tudo sorteado']]],
    ['comeback', 'Quem perde a rodada', [[true, 'Troca 1 item'], [false, 'Mantém tudo']]],
    ['swapclass', 'Classe entre rodadas', [[true, 'Pode trocar'], [false, 'Fica a mesma']]],
    ['mirror', 'Espelho', [[false, 'Não'], [true, 'Tudo igual, sem escolha']]],
  ];
  const duelCfg = {};
  try { Object.assign(duelCfg, JSON.parse(store.get('cc-duel') || '{}')); } catch (e) { /* padrão */ }
  for (const [k, list] of Object.entries(E.DUEL_OPTS)) if (!list.includes(duelCfg[k])) duelCfg[k] = list[0];
  const duelPanel = skip => `<div class="box duel-opts">${DUEL_FIELDS.filter(f => f[0] !== skip).map(([k, label, list]) => `<div class="opt">${label}<div class="seg">${list.map(([v, n]) => `<button data-opt="${k}" data-v="${v}" class="${duelCfg[k] === v ? 'sel' : ''}">${n}</button>`).join('')}</div></div>`).join('')}</div>`;
  const bindDuelPanel = done => {
    for (const b of document.querySelectorAll('[data-opt]')) click(b, () => {
      duelCfg[b.dataset.opt] = E.DUEL_OPTS[b.dataset.opt].find(v => String(v) === b.dataset.v);
      store.set('cc-duel', JSON.stringify(duelCfg));
      done();
    });
  };
  const statBars = k => Object.entries(CLASSES[k].stats).map(([n, v]) => `<div>${STAT[n]}<i><b style="width:${v / 18 * 100}%"></b></i>${v}</div>`).join('');
  const staText = k => { const [c, r] = window.World.STAMINA[k]; return `${c <= 0.8 ? 'gasta pouco' : c < 1.1 ? 'gasto médio' : 'gasta muito'}, ${r >= 12 ? 'recupera rápido' : r >= 10 ? 'recuperação média' : 'recupera devagar'}`; };
  const classOptions = sel => Object.entries(CLASSES).map(([k, c]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${c.name}</option>`).join('');
  const seg = (id, value, list) => `<div class="seg" id="${id}">${list.map(([v, n]) => `<button data-v="${v}" class="${v === value ? 'sel' : ''}">${n}</button>`).join('')}</div>`;

  function setup() {
    show('setup');
    const order = ['guerreiro', 'clerigo', 'mago', 'ladino'];
    let list = order.slice(0, mode === 'solo' ? 4 : 2).map((cls, i) => ({ cls, name: NAMES[Object.keys(CLASSES).indexOf(cls)], ai: mode === 'solo' && i > 0 }));
    let diff = 'normal', style = 'action';
    const duel = phases === -2;
    const isAI = (h, i) => (duel ? duelCfg.foe === 'bot' && i === 1 : mode === 'local' ? style === 'action' && i > 1 : h.ai);
    const mirrored = i => duel && duelCfg.mirror && i > 0;
    const chooses = i => !duel || (duelCfg.pick && !mirrored(i)); // no duelo, a classe pode sair no sorteio
    const render = () => {
      $('#setup').innerHTML = `<h2>${duel ? '⚔️ Duelo 1x1' : mode === 'solo' ? '⚔️ Monte seu grupo' : '👥 Quem senta à mesa?'}</h2>
        ${style === 'action' && mode === 'local' ? '<p class="sub">Mesmo teclado, até 2 jogadores · J1: WASD, F atacar, 1–9, V rolar, Shift correr · J2: setas, K atacar, L/O/P habilidades, U rolar, N correr, H defender, J pular</p>' : ''}
        <div class="heroes">${list.map((h, i) => `<div class="box card" data-i="${i}" style="--cc:${CLASSES[h.cls].color}">
          <div class="stage3d" ${chooses(i) ? '' : 'hidden'}><canvas width="350" height="380" data-turn="${h.cls}"></canvas></div>
          <div class="chips" ${chooses(i) ? '' : 'hidden'}>${Object.keys(CLASSES).map(k => `<button data-cls="${k}" class="${k === h.cls ? 'sel' : ''}" title="${CLASSES[k].name}">${ICONS[k]}</button>`).join('')}</div>
          <span>${chooses(i) ? CLASSES[h.cls].name : mirrored(i) ? '🪞 Mesmo herói do Jogador 1' : '🎲 Herói sorteado'} · ${isAI(h, i) ? (duel ? '🤖 Computador' : '🤖 Companheiro') : '🎮 Jogador'}</span>
          <input maxlength="16" value="${esc(h.name)}" aria-label="Nome">
          <p>${chooses(i) ? CLASSES[h.cls].desc : mirrored(i) ? 'Luta com o mesmo herói e os mesmos itens.' : 'O herói sai no sorteio.'}</p>
          <div class="stats" ${chooses(i) ? '' : 'hidden'}>${statBars(h.cls)}</div>
          ${duel ? '' : `<p><small>Fôlego: ${staText(h.cls)}</small></p>`}
          ${!duel && list.length > 1 && (mode !== 'local' || list.length > 2) ? '<button class="rm">Remover</button>' : ''}
        </div>`).join('')}</div>
        ${duel ? duelPanel() : ''}
        <div class="bar-actions" ${duel ? 'hidden' : ''}>
          <button id="add" ${list.length >= 4 ? 'disabled' : ''}>＋ Herói</button>
          ${seg('style', style, [['action', '🎮 Ação 3D'], ['turn', '🎲 Mesa (turnos)']])}
          ${seg('diff', diff, [['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil']])}
          <select id="phases" style="width:170px" aria-label="Fases">${phaseOptions(phases)}</select>
        </div>
        <div class="bar-actions"><button id="back">← Voltar</button><button id="go" class="primary">${duel ? '🎲 Sortear tudo' : '⚔️ Começar a Campanha'}</button></div>`;
      for (const b of document.querySelectorAll('#style button')) click(b, () => { style = b.dataset.v; render(); });
      for (const b of document.querySelectorAll('#diff button')) click(b, () => { diff = b.dataset.v; render(); });
      for (const card of document.querySelectorAll('.card')) {
        const i = +card.dataset.i, h = list[i];
        portrait(card.querySelector('canvas'), h.cls, startGear(h.cls));
        card.querySelector('input').oninput = e => (h.name = e.target.value);
        for (const b of card.querySelectorAll('[data-cls]')) click(b, () => { h.cls = b.dataset.cls; h.name = NAMES[Object.keys(CLASSES).indexOf(h.cls)]; render(); });
        const rm = card.querySelector('.rm');
        if (rm) click(rm, () => { list.splice(i, 1); if (mode === 'solo') list[0].ai = false; render(); });
      }
      if (!duel) click($('#add'), () => { list.push({ cls: 'patrulheiro', name: 'Thorn', ai: mode === 'solo' }); render(); });
      click($('#back'), menu);
      bindDuelPanel(render);
      if (!duel) $('#phases').onchange = e => (phases = +e.target.value);
      click($('#go'), () => startGame(E.create(list.map(h => Object.assign({}, h, { ai: mode === 'local' ? false : h.ai })), diff, style === 'action', phases, duelCfg), [{ t: 'banner', text: 'Coroa de Cinzas', sub: duel ? 'Duelo 1x1' : CAMPAIGN[0].act }]));
    };
    render();
  }

  // ---------- rede ----------
  async function send(body) {
    try {
      const r = await fetch('api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ pid: net.pid }, body)) });
      return await r.json();
    } catch (e) { hint('⚠️ Sem conexão com o anfitrião.'); return { ok: false }; }
  }

  // religa sozinho: queda de Wi-Fi, aparelho que dormiu ou servidor reiniciado
  function connect(link) {
    if (net !== link) return; // saiu da rede
    clearTimeout(link.watch);
    if (link.es) link.es.close();
    const es = (link.es = new EventSource('events?pid=' + link.pid));
    const retry = () => {
      if (net !== link || link.es !== es) return;
      es.close(); clearTimeout(link.watch);
      netNotice('⚠️ Conexão caiu. Reconectando...');
      link.watch = setTimeout(() => connect(link), 1500);
    };
    const alive = () => { clearTimeout(link.watch); link.watch = setTimeout(retry, 12000); }; // o servidor dá sinal a cada 4s
    alive();
    es.onopen = () => { netNotice(''); alive(); };
    es.onerror = retry;
    es.addEventListener('ping', alive);
    es.onmessage = ev => {
      if (net !== link || link.es !== es) return;
      alive(); netNotice('');
      const m = JSON.parse(ev.data);
      if (m.rt) { if (state) Arena.sync(m.rt, m.events || []); }
      else if (m.state) {
        if (!state) startGame(m.state, m.events || []);
        else receive(m.state, m.events || []);
      } else if (m.lobby) { net.lobby = m.lobby; if (state) { state = null; queue = []; Arena.close(); } lobby(); }
    };
  }
  function netNotice(text) { const n = $('#netmsg'); n.textContent = text; n.hidden = !text; }
  // voltar à aba depois de o aparelho dormir: religa na hora
  document.addEventListener('visibilitychange', () => { if (!document.hidden && net && net.es && net.es.readyState !== 1) connect(net); });

  function netSetup() {
    mode = 'net';
    let pid = null;
    try { pid = sessionStorage.getItem('cc-pid'); if (!pid) sessionStorage.setItem('cc-pid', (pid = Math.random().toString(36).slice(2) + Date.now().toString(36))); } catch (e) { pid = Math.random().toString(36).slice(2) + Date.now().toString(36); }
    net = { pid, lobby: null };
    try { sessionStorage.setItem('cc-net', '1'); } catch (e) { /* sem retomada automática */ }
    connect(net);
    show('setup');
    $('#setup').innerHTML = '<h2>Conectando à mesa...</h2>';
  }

  const phaseOptions = cur => Array.from({ length: E.FIGHTS }, (_, i) => i + 1).map(n => `<option value="${n}" ${n === +cur ? 'selected' : ''}>${n === E.FIGHTS ? n + ' fases (completa)' : n === 1 ? '1 fase (só o chefe final)' : n + ' fases'}</option>`).join('') + `<option value="-1" ${+cur === -1 ? 'selected' : ''}>Arena sem fim</option><option value="-2" ${+cur === -2 ? 'selected' : ''}>Duelo 1x1 (2 jogadores)</option>`;
  let phases = E.FIGHTS;

  function lobby() {
    show('setup');
    const L = net.lobby, me = L.players.find(p => p.you);
    const prevName = $('#pname') ? $('#pname').value : (me ? me.name : store.get('cc-name') || '');
    const prevFill = $('#fill') ? $('#fill').checked : true;
    const prevDiff = $('#diff') && $('#fill') ? $('#diff').value : 'normal';
    const prevPhases = $('#nphases') ? $('#nphases').value : E.FIGHTS;
    const prevStyle = $('#style') ? $('#style').value : 'action';
    const prevCls = $('#pcls') ? $('#pcls').value : (me ? me.cls : 'guerreiro');
    $('#setup').innerHTML = `<h2>🌐 Mesa em Rede Local</h2>
      <div class="box"><p>Outros jogadores abrem no navegador:</p>${L.urls.map(u => `<h2>${esc(u)}</h2>`).join('')}</div>
      <div class="row">
        <input id="pname" maxlength="16" placeholder="Nome do herói" value="${esc(prevName)}" style="width:200px">
        <select id="pcls" style="width:170px">${classOptions(prevCls)}</select>
        <button id="join" class="primary">${me ? 'Atualizar herói' : 'Sentar à mesa'}</button>
      </div>
      <div class="heroes">${L.players.map(p => `<div class="box card"><canvas width="160" height="160" data-k="${esc(p.cls)}"></canvas><b>${esc(p.name)}</b><span>${CLASSES[p.cls].name}${p.you ? ' (você)' : ''}${p.host ? ' 👑' : ''}</span></div>`).join('') || '<p>Ninguém na mesa ainda.</p>'}</div>
      ${L.saved ? `<div class="box"><p>💾 Campanha salva (nível ${L.saved.level}): ${L.saved.heroes.map(h => esc(h.name) + ' · ' + CLASSES[h.cls].name).join(', ')}</p>${me && me.host ? '<button id="resume" class="primary">▶ Continuar campanha salva</button><p class="sub">Sentem-se com as mesmas classes para recuperar seus heróis.</p>' : ''}</div>` : ''}
      ${me && me.host ? `<div class="row"><label class="camp-only"><input type="checkbox" id="fill" ${prevFill ? 'checked' : ''} style="width:auto"> Completar grupo com IA</label>
        <select id="style" class="camp-only" style="width:200px"><option value="action">Ação 3D (tempo real)</option><option value="turn" ${prevStyle === 'turn' ? 'selected' : ''}>Mesa (turnos)</option></select>
        <select id="diff" class="camp-only" style="width:130px">${[['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil']].map(([v, l]) => `<option value="${v}" ${v === prevDiff ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select id="nphases" style="width:180px" aria-label="Fases">${phaseOptions(prevPhases)}</select>
        <button id="go" class="primary">⚔️ Começar</button></div><div id="duelopts">${duelPanel('foe')}</div>` : '<p class="sub">O primeiro a sentar (👑) inicia a partida.</p>'}
      <button id="back">Sair</button>`;
    for (const c of document.querySelectorAll('#setup canvas[data-k]')) portrait(c, c.dataset.k, startGear(c.dataset.k));
    click($('#join'), () => { const name = $('#pname').value.trim(); store.set('cc-name', name); send({ type: 'join', name, cls: $('#pcls').value }); });
    if ($('#go')) {
      const sync = () => { // o duelo tem opções próprias no lugar das de campanha
        const duel = +$('#nphases').value === -2;
        $('#duelopts').hidden = !duel;
        for (const el of document.querySelectorAll('#setup .camp-only')) el.hidden = duel;
      };
      $('#nphases').onchange = sync; sync();
      bindDuelPanel(lobby);
      click($('#go'), () => send({ type: 'start', fill: $('#fill').checked, diff: $('#diff').value, action: $('#style').value === 'action', phases: +$('#nphases').value, duel: duelCfg }));
    }
    if ($('#resume')) click($('#resume'), () => send({ type: 'resume' }));
    click($('#back'), async () => { await send({ type: 'leave' }); menu(); });
  }

  // ---------- jogo ----------
  function startGame(s, events) {
    state = null; viewCombat = 0; view = {}; selected = null; queue = [];
    $('#panel').hidden = true;
    show('game');
    receive(s, events);
  }

  function syncView(s, events) {
    if (s.combat && s.combat.id !== viewCombat) {
      viewCombat = s.combat.id; view = {};
      // posiciona todos onde estavam antes dos movimentos deste lote
      for (const u of E.units(s)) view[u.id] = { x: u.x, y: u.y, hp: u.hp, flash: 0, lunge: null };
      for (const ev of [...events].reverse()) if (ev.t === 'move' && view[ev.id]) Object.assign(view[ev.id], { x: ev.path[0][0], y: ev.path[0][1] });
    }
  }

  function receive(s, events) {
    syncView(s, events);
    queue.push({ s, events });
    if (!busy) pump();
  }

  async function pump() {
    busy = true;
    while (queue.length) {
      const { s, events } = queue.shift();
      const first = !state;
      if (!first) $('#actions').innerHTML = '';
      // mantém o tabuleiro visível enquanto anima o fim do combate
      const fighting = state && state.combat && !s.combat;
      if (!fighting) { state = s; if (!s.combat) viewCombat = 0; }
      if (s.combat || fighting) $('#panel').hidden = true;
      // eventos do combate 3D são desenhados pela arena; aqui só os da interface
      const action = s.action && (s.combat || fighting);
      for (const ev of events) {
        if (action && !['win', 'defeat', 'level', 'banner', 'victory', 'coin', 'rest'].includes(ev.t)) continue;
        try { await animate(ev, s); } catch (err) { console.error('Animação ignorada:', err); } // nunca travar a partida
      }
      state = s;
      if (s.combat) for (const u of E.units(s)) if (view[u.id]) Object.assign(view[u.id], { x: u.x, y: u.y, hp: u.hp });
      selected = null;
      refresh();
      if (mode !== 'net') {
        if (s.phase === 'end') store.set('cc-save4', '');
        else if (!s.duel) store.set('cc-save4', JSON.stringify({ mode, state: s }));
      }
    }
    busy = false;
    if (state && state.combat && state.combat.town) { if (sheet) drawSheet(); }
    else if (state && !state.combat && !['end', 'defeat'].includes(state.phase)) {
      const points = pending().reduce((t, h) => t + h.points + h.attr + (E.canEvolve(h) ? 1 : 0), 0);
      if (points > seenPoints) openSheet('skills');
      seenPoints = points;
      if (sheet) drawSheet();
    } else closeSheet();
    scheduleAI();
  }

  function scheduleAI() {
    clearTimeout(aiTimer);
    if (mode !== 'net' && state && E.isAITurn(state)) aiTimer = setTimeout(() => { if (state && E.isAITurn(state)) { const ev = E.aiStep(state); receive(state, ev); } }, 500);
  }

  async function animate(ev, s) {
    const v = ev.id && view[ev.id];
    const unit = ev.id && (s.combat ? E.units(s) : s.heroes).find(u => u.id === ev.id);
    switch (ev.t) {
      case 'banner': { const b = $('#banner'); b.innerHTML = `${esc(ev.text)}<small>${esc(ev.sub || '')}</small>`; b.hidden = false; S.sfx('turn'); await sleep(1500); b.hidden = true; break; }
      case 'turn': renderOrder(s, ev.id); if (unit && unit.side === 'h' && !unit.ai) S.sfx('turn'); await sleep(150); break;
      case 'move': if (v) for (const [x, y] of ev.path) await tween(v, x, y, 90); break;
      case 'blink': if (v) { FX.burst(...center(v.x, v.y), ['#a96bd6', '#fff'], 25); v.x = ev.x; v.y = ev.y; FX.burst(...center(v.x, v.y), ['#a96bd6', '#fff'], 25); await sleep(250); } break;
      case 'cast': await castFx(ev); break;
      case 'roll': await rollDice(ev); break;
      case 'miss': if (v) { FX.text(...center(v.x, v.y), 'Errou!', '#cfd6e0', 22); S.sfx('miss'); await sleep(250); } break;
      case 'damage': if (v) {
        const [x, y] = center(v.x, v.y);
        v.hp = ev.hp; v.flash = 250;
        FX.text(x, y - 20, (ev.crit ? 'CRÍTICO ' : '-') + ev.amt, ev.crit ? '#ffd23f' : '#ff6b5a', ev.crit ? 34 : 28);
        FX.burst(x, y, ['#c0201a', '#ff5a3c'], ev.crit ? 40 : 14, ev.crit ? 7 : 4, { g: 0.2 });
        FX.shake = ev.crit ? 16 : 6; S.sfx(ev.crit ? 'crit' : 'hit');
        await sleep(220);
      } break;
      case 'heal': if (v) { const [x, y] = center(v.x, v.y); if (ev.hp !== undefined) v.hp = ev.hp; else v.hp = ev.amt; FX.text(x, y - 20, '+' + ev.amt, '#8dff9a'); for (let i = 0; i < 22; i++) FX.add({ x: x - 28 + Math.random() * 56, y: y + 30, vy: -1 - Math.random() * 2, color: '#6dffa0', life: 900 }); await sleep(250); } break;
      case 'die': if (v) { FX.burst(...center(v.x, v.y), ['#777', '#aaa', '#8b5cf6'], 45, 5); S.sfx('die'); await sleep(300); } break;
      case 'level': S.sfx('level'); await animate({ t: 'banner', text: `⭐ Nível ${ev.level}!`, sub: 'Vida e magias restauradas. Novas habilidades liberadas.' }, s); break;
      case 'win': S.sfx('win'); await animate({ t: 'banner', text: '🏆 Vitória!' }, s); break;
      case 'defeat': S.sfx('defeat'); await animate({ t: 'banner', text: '☠️ Derrota' }, s); break;
      case 'victory': S.sfx('win'); break;
      case 'coin': S.sfx('coin'); break;
      case 'rest': S.sfx('heal'); break;
    }
  }

  function tween(v, x, y, ms) {
    return new Promise(res => {
      const x0 = v.x, y0 = v.y, t0 = performance.now();
      const step = () => { const p = Math.min(1, (performance.now() - t0) / ms); v.x = x0 + (x - x0) * p; v.y = y0 + (y - y0) * p; if (p < 1) setTimeout(step, 16); else res(); };
      step();
    });
  }

  async function castFx(ev) {
    const v = view[ev.id];
    if (!v) return;
    const [sx, sy] = center(v.x, v.y), [tx, ty] = center(ev.x, ev.y);
    const pal = { fire: ['#ff4b1f', '#ff9a2b', '#ffe27a'], meteor: ['#ff3b0f', '#ff8a1f', '#fff0a0'], ice: ['#7fdcff', '#e8fbff'], arcane: ['#b66bff', '#6bd0ff', '#fff'], holy: ['#ffe27a', '#fff'], heal: ['#6dffa0', '#e4ffe9'], shadow: ['#8b5cf6', '#3b1a66'], poison: ['#8ee83f', '#3d7a1a'], arrow: ['#f3e1b0'], volley: ['#f3e1b0'], slash: ['#fff', '#cfe6ff'], whirl: ['#fff', '#ffd27a'], buff: ['#ffd23f'] }[ev.fx] || ['#fff'];
    FX.text(sx, sy - 40, ev.name, '#ffe9b0', 18);
    S.sfx(ev.fx);
    const projectile = ev.ranged && (sx !== tx || sy !== ty) && ev.fx !== 'holy' && ev.fx !== 'heal';
    if (projectile) {
      const ms = ev.fx === 'meteor' ? 480 : 280;
      const n = ev.fx === 'volley' ? 7 : ev.fx === 'arcane' ? 3 : 1;
      const t0 = performance.now();
      await new Promise(res => {
        const step = () => {
          const p = Math.min(1, (performance.now() - t0) / ms);
          for (let i = 0; i < n; i++) {
            const arc = Math.sin(p * Math.PI) * (n > 1 ? (i - (n - 1) / 2) * 34 : ev.fx === 'meteor' ? -90 : 0);
            const x = sx + (tx - sx) * p, y = sy + (ty - sy) * p + arc;
            if (ev.fx === 'arrow' || ev.fx === 'volley') FX.add({ x, y, vx: (tx - sx) / 40, vy: (ty - sy) / 40, shape: 'line', r: 3, color: pal[0], life: 90 });
            else FX.burst(x, y, pal, ev.fx === 'meteor' ? 12 : 5, 1.4, { life: 300 });
          }
          if (p < 1) setTimeout(step, 16); else res();
        };
        step();
      });
    } else if (!ev.radius && (sx !== tx || sy !== ty) && ev.fx !== 'heal') {
      v.lunge = { dx: (tx - sx) * 0.4, dy: (ty - sy) * 0.4, t0: performance.now() };
      await sleep(150);
    }
    if (ev.radius && ev.radius < 6) {
      FX.add({ x: tx, y: ty, shape: 'ring', r: 10, grow: (ev.radius + 0.5) * CELL, color: pal[0], life: 650 });
      for (let i = 0; i < ev.radius * 50; i++) FX.add({ x: tx + (Math.random() - 0.5) * (ev.radius * 2 + 1) * CELL, y: ty + (Math.random() - 0.5) * (ev.radius * 2 + 1) * CELL, vy: -Math.random() * 2, color: pal[i % pal.length], r: 3 + Math.random() * 7, life: 400 + Math.random() * 600 });
      FX.shake = ev.fx === 'meteor' ? 22 : 8;
    }
    for (const id of ev.targets || []) {
      const t = view[id];
      if (!t) continue;
      const [x, y] = center(t.x, t.y);
      if (ev.fx === 'slash' || ev.fx === 'whirl') FX.add({ x, y, shape: 'slash', rot: Math.random() * 6, color: '#fff', life: 320 });
      else if (ev.fx === 'holy') for (let i = 0; i < 30; i++) FX.add({ x: x + (Math.random() - 0.5) * 30, y: y - 160 + Math.random() * 180, vy: 3, color: pal[i % 2], life: 500 });
      else FX.burst(x, y, pal, 22, 4);
    }
    await sleep(280);
  }

  async function rollDice(ev) {
    const box = $('#dice'), cv = box.querySelector('canvas'), c = cv.getContext('2d'), label = box.querySelector('div');
    if (!ev.big) return; // rolagens de monstros ficam só no registro
    box.hidden = false; label.innerHTML = `${esc(ev.who)} — ${esc(ev.label)}`; label.className = '';
    S.sfx('dice');
    const color = ev.d20 === 20 ? 45 : ev.d20 === 1 ? 0 : 265;
    // o dado cai do alto, quica na mesa e para no resultado
    const t0 = performance.now(), ms = 1500;
    let bounces = 0;
    await new Promise(res => { const step = () => {
      const p = Math.min(1, (performance.now() - t0) / ms);
      const hit = [0.34, 0.62, 0.8, 1], seg = hit.findIndex(h => p <= h);
      const h = seg === 0 ? 1 - (p / 0.34) ** 2 : Math.sin((p - hit[seg - 1]) / (hit[seg] - hit[seg - 1]) * Math.PI) * [0, 0.3, 0.11, 0.035][seg];
      if (seg > bounces) { bounces = seg; S.sfx('hit'); }
      cv.style.transform = `translate(${(1 - p) * (1 - p) * -260}px, ${-h * innerHeight * 0.6}px)`;
      cv.style.filter = `drop-shadow(0 ${14 + h * 120}px ${8 + h * 20}px #000c)`;
      A.d20(c, 220, p, ev.d20, color);
      if (p < 1) setTimeout(step, 16); else res();
    }; step(); });
    if (ev.ok) S.sfx(ev.crit || ev.d20 === 20 ? 'level' : 'coin');
    label.innerHTML = `${ev.d20} ${ev.mod >= 0 ? '+' : ''}${ev.mod} = ${ev.d20 + ev.mod} vs ${ev.dc}<br>${ev.crit ? '💥 ACERTO CRÍTICO!' : ev.ok ? 'Sucesso!' : 'Falha!'}`;
    label.className = ev.ok ? 'ok' : 'no';
    await sleep(700);
    box.hidden = true;
  }

  // ---------- interface ----------
  function myTurn() {
    if (!state || busy || state.phase !== 'combat') return null;
    const u = E.current(state);
    if (!u || u.side !== 'h' || u.ai) return null;
    if (mode === 'net' && u.owner !== net.pid) return null;
    return u;
  }

  async function doAction(a) {
    if (!state || busy) return;
    if (mode === 'net') { await send({ type: 'act', action: a }); return; }
    const ev = E.act(state, a);
    if (ev) receive(state, ev);
  }

  function hint(t) { $('#hint').textContent = t; }

  function renderOrder(s, on) {
    const c = s.combat;
    $('#order').innerHTML = !c ? '' : `<span>Rodada ${c.round}</span>` + c.order.map(id => { const u = E.units(s).find(q => q.id === id); return `<span class="${u.side} ${id === on ? 'on' : ''} ${u.hp <= 0 ? 'dead' : ''}">${esc(u.name)}</span>`; }).join('');
  }

  function refresh() {
    const s = state;
    if (!s) return;
    const node = CAMPAIGN[s.node];
    if (s.action && s.combat && s.phase === 'combat') return openArena(s);
    Arena.close();
    let act = '';
    for (let i = 0; i <= s.node; i++) if (CAMPAIGN[i].act) act = CAMPAIGN[i].act;
    S.music(s.combat ? 'battle' : node.theme);

    const icon = q => (q.type === 'combat' ? (q.foes.some(f => MONSTERS[f].boss) ? '🐲' : '⚔️') : { story: '📜', shop: '🛒', rest: '🔥', end: '👑' }[q.type]);
    if (s.duel) {
      $('#top').innerHTML = `<div class="title"><small>Mano a mano, ${s.duel.opts.rounds > 1 ? 'melhor de ' + s.duel.opts.rounds : 'rodada única'}</small><h2>Duelo: ${s.duel.wins.join(' x ')}</h2></div><button id="quit">☰ Menu</button>`;
      click($('#quit'), menu);
      for (const id of ['#party', '#actions', '#order']) $(id).innerHTML = '';
      closeSheet(); renderPanel(); hint('');
      return;
    }
    $('#top').innerHTML = `<div class="title"><small>${esc(act)}</small><h2>${esc(node.title)}</h2></div><span class="chip">💰 ${s.heroes.filter(mineHero).map(h => (mode === 'local' ? esc(h.name) + ' ' : '') + h.gold).join(' · ') || 0}</span><span class="chip">🧪 ${s.potions}</span>${s.phase === 'shop' ? '<button data-open="shop">🛒 Loja</button>' : ''}<button data-open="bag">🎒 Mochila</button><button data-open="skills" class="${pending().length ? 'primary' : ''}">📖 Habilidades${pending().length ? ' ⭐' : ''}</button><button id="quit">☰ Menu</button>
      <div class="track">${CAMPAIGN.map((q, i) => !E.inRoute(s, i) ? '' : `<span class="${i < s.node ? 'done' : i === s.node ? 'now' : ''}" title="${esc(q.title)}">${icon(q)}</span>`).join('')}</div>`;
    for (const b of document.querySelectorAll('#top [data-open]')) click(b, () => openSheet(b.dataset.open));
    click($('#quit'), () => { if (mode === 'net') { const m = $('#modal'); m.hidden = false; m.innerHTML = '<div class="box"><p>Sair da mesa em rede?</p><div class="row"><button id="stay">Ficar</button><button id="out">Sair</button><button id="reset">Encerrar a partida para todos</button></div></div>'; click($('#stay'), () => (m.hidden = true)); click($('#out'), () => { m.hidden = true; menu(); }); click($('#reset'), () => { m.hidden = true; send({ type: 'reset' }); }); } else menu(); });

    const cur = s.combat ? E.current(s) : null;
    const prevXP = XP[s.level - 1], nextXP = XP[s.level] || prevXP;
    $('#party').innerHTML = s.heroes.map(h => `<div class="hero ${cur === h ? 'on' : ''} ${h.hp <= 0 ? 'down' : ''}" style="--cc:${CLASSES[h.kind].color}">
      <header><canvas width="108" height="108" data-k="${h.kind}" data-id="${h.id}"></canvas><div><b>${esc(h.name)}</b>${CLASSES[h.kind].name} nv ${h.level}<br>CA ${h.ac + E.bonus(h, 'ac')} ${h.ai ? '🤖' : mode === 'net' && h.owner === net.pid ? '⭐ você' : ''}</div></header>
      <div class="bar"><i style="width:${100 * h.hp / h.max}%"></i><span>${h.hp}/${h.max}</span></div>
      <div class="bar xp"><i style="width:${s.level >= XP.length ? 100 : 100 * (s.xp - prevXP) / (nextXP - prevXP)}%"></i><span>${s.level >= XP.length ? 'Nível máximo' : s.xp + '/' + nextXP + ' XP'}</span></div>
      ${h.maxSlots ? `<div class="pips" title="Espaços de magia">${'◆'.repeat(h.slots)}${'◇'.repeat(Math.max(0, h.maxSlots - h.slots))}</div>` : ''}</div>`).join('');
    for (const c of document.querySelectorAll('#party canvas')) { const q = s.heroes.find(h => h.id === c.dataset.id); portrait(c, c.dataset.k, q.gear, { head: true, evo: q.evo }); }

    const log = $('#log');
    log.innerHTML = s.log.map(l => `<p>${esc(l)}</p>`).join('');
    log.scrollTop = log.scrollHeight;
    renderOrder(s, cur && cur.id);
    renderActions();
    renderPanel();
  }

  function mood() {
    const c = state && state.combat;
    if (c) S.music(c.town ? 'town' : c.mons.some(m => MONSTERS[m.kind].boss) ? 'boss' : ['battle', 'battle2', 'battle3'][(state.node + (state.wave || 0)) % 3]);
  }
  function openArena(s) {
    mood();
    const humans = s.heroes.filter(h => !h.ai);
    const local = mode === 'net' ? s.heroes.filter(h => h.owner === net.pid).map(h => h.id) : (humans.length ? humans : s.heroes).slice(0, mode === 'local' ? 2 : 1).map(h => h.id);
    // quem não tem teclado próprio vira companheiro
    if (mode !== 'net') s.heroes.forEach(h => (h.ai = !local.includes(h.id)));
    Arena.open(s, {
      local,
      net: mode === 'net' ? input => send({ type: 'input', input }) : null,
      mood, sheet: openSheet,
      done: st => { const town = st.fromTown; st.fromTown = false; receive(st, st.phase === 'defeat' || st.arena ? [{ t: 'defeat' }] : town ? [] : [{ t: 'win' }]); },
    });
  }
  $('#leave').addEventListener('click', () => {
    if (mode !== 'net') return menu();
    send({ type: 'leave' }); menu();
  });

  function renderActions() {
    const bar = $('#actions'), s = state;
    bar.innerHTML = '';
    if (s.phase !== 'combat') return hint('');
    const u = myTurn();
    if (!u) { const c = E.current(s); return hint(c.side === 'm' ? `⏳ Turno de ${c.name}...` : `⏳ Aguardando ${c.name}...`); }
    const add = (icon, name, enabled, fn, badge, sel, title) => {
      const b = document.createElement('button');
      b.className = 'act' + (sel ? ' sel' : '');
      b.disabled = !enabled; b.title = title || name;
      b.innerHTML = `<em>${icon}</em>${esc(name)}${badge ? `<sup>${badge}</sup>` : ''}`;
      click(b, fn);
      bar.appendChild(b);
    };
    const pick = id => () => { selected = selected === id ? null : id; renderActions(); };
    for (const ab of E.abilitiesOf(u)) {
      const badge = ab.slot ? '◆'.repeat(ab.slot) : ab.uses ? ab.uses - (u.used[ab.id] || 0) + 'x' : '';
      const self = ab.target === 'self';
      add(ab.icon, ab.name, E.usable(u, ab), self ? () => doAction({ type: 'ability', id: ab.id, x: u.x, y: u.y }) : pick(ab.id), badge, selected === ab.id, `${ab.desc} (${ab.cost === 'a' ? 'ação' : ab.cost === 'b' ? 'ação bônus' : 'livre'}; alcance ${ab.range})`);
    }
    for (const id of ['potion', 'gpotion', 'ether', 'bomb']) if (E.count(s, id) > 0) add(ITEMS[id].icon, ITEMS[id].name, u.a > 0, pick(id), E.count(s, id), selected === id, ITEMS[id].desc + ' (ação)');
    add('🏃', 'Correr', u.a > 0, () => doAction({ type: 'dash' }), '', false, 'Gasta a ação para mover o dobro');
    add('⏭️', 'Fim do Turno', true, () => doAction({ type: 'endTurn' }), '', false, 'Espaço');
    const ab = selected && !ITEMS[selected] && E.abilitiesOf(u).find(a => a.id === selected);
    hint(ab ? `${ab.name}: ${ab.desc} Clique no alvo.` : selected === 'bomb' ? 'Clique numa casa a até 5 de distância.' : ITEMS[selected] ? 'Clique em você ou num aliado adjacente.' : `Vez de ${u.name} — movimento ${u.move} · ação ${u.a} · bônus ${u.b}. Clique numa casa azul ou escolha uma habilidade.`);
  }

  function renderPanel() {
    const p = $('#panel'), s = state, n = CAMPAIGN[s.node];
    p.className = '';
    if (s.phase === 'combat') { p.hidden = true; return; }
    p.hidden = false;
    if (s.phase === 'draft' || s.phase === 'duelend') return renderDuel(p, s);
    let html = `<h2>${esc(n.title)}</h2>`;
    if (s.phase === 'scene') {
      const STATN = { str: 'Força', dex: 'Destreza', con: 'Constituição', int: 'Inteligência', wis: 'Sabedoria', cha: 'Carisma' };
      const list = E.choicesFor(s), open = E.toAct(s);
      const actor = open.find(mineHero);
      const party = s.heroes.map(h => {
        const done = !open.includes(h);
        return `<span class="turnchip ${h === actor ? 'now' : ''} ${done ? 'done' : ''}" style="--cc:${CLASSES[h.kind].color}">${ICONS[h.kind]} ${esc(h.name)} ${done ? '✅' : h.ai ? '🤖' : '⏳'}</span>`;
      }).join('');
      const talk = (n.lines || []).map(([who, text], i) => `<div class="line" style="animation-delay:${i * 0.7}s"><b>${esc(who)}</b>${esc(text)}</div>`).join('');
      html += `<p>${esc(n.text)}</p>${talk}<div class="turns">${party}</div>`;
      if (!actor) html += `<p><b>Aguardando ${open.filter(h => !h.ai).map(h => esc(h.name)).join(', ')} escolher...</b></p>`;
      else {
        const tag = c => (c.check ? `<span class="tag">🎲 ${STATN[c.check.stat]} CD ${c.check.dc}</span>` : '');
        const button = (c, i) => {
          const by = E.takenBy(s, i);
          return `<button data-a="choose" data-i="${i}" data-who="${actor.id}" ${by ? 'disabled' : ''} ${c.cls ? `class="feat" style="--cc:${CLASSES[c.cls].color}"` : ''}>${c.cls ? `<canvas width="112" height="112" data-hero="${actor.id}"></canvas><span><b>${ICONS[c.cls]} Talento de ${CLASSES[c.cls].name}</b>${esc(c.label)}<small>${tag(c)} ✨ vantagem</small></span>` : esc(c.label) + tag(c)}${by ? ` <small>✅ ${esc(by.name)}</small>` : ''}</button>`;
        };
        const pick = f => list.map((c, i) => (f(c) ? button(c, i) : '')).join('');
        const general = c => !c.cls && !(n.choices || []).includes(c);
        html += `<h3>Vez de ${esc(actor.name)}: escolha uma ação${s.advantage ? ' · ✨ com vantagem' : ''}</h3><div class="feats">${pick(c => c.cls === actor.kind)}</div><div class="feats">${pick(c => !c.cls && !general(c))}</div><h3>Outras ações</h3><div class="feats">${pick(general)}</div>`;
      }
    }
    else if (s.phase === 'result') {
      const r = s.result;
      const report = (r.report || []).map(q => `<div class="act-row ${q.roll && !q.roll.ok ? 'bad' : 'good'}"><b>${esc(q.who)}</b> — ${esc(q.action)}<br>${q.roll ? `🎲 ${q.roll.d20}+${q.roll.mod} contra ${q.roll.dc}: <em>${q.roll.ok ? 'Sucesso' : 'Falha'}</em>. ` : ''}${esc(q.text)} <small>${[q.gold && '💰 +' + q.gold, q.xp && '✨ +' + q.xp + ' XP', q.potion && '🧪 +' + q.potion, q.bomb && '💣 +' + q.bomb, q.heal && '❤️ cura', q.hurt && '💔 -' + q.hurt].filter(Boolean).join(' · ')}</small></div>`).join('');
      html += `<p>${esc(r.text)}</p>${report}<div class="loot">${r.gold ? `<span>💰 +${r.gold}</span>` : ''}${r.xp ? `<span>✨ +${r.xp} XP</span>` : ''}${r.potion ? `<span>🧪 +${r.potion}</span>` : ''}${r.hurt ? `<span>💔 -${r.hurt} vida</span>` : ''}</div>${r.loot ? `<button class="loot-card r${ITEMS[r.loot].rar}" data-a="bag">🎁 Saque: ${ITEMS[r.loot].icon} <b>${ITEMS[r.loot].name}</b><br><small>${ITEMS[r.loot].desc} — clique para equipar</small></button>` : ''}<button class="primary" data-a="continue">Continuar ➜</button>`;
} else if (s.phase === 'shop') html += `<p>${esc(n.text)} Cada herói gasta o próprio ouro.</p><button data-a="shop">🛒 Ver mercadorias</button><button class="primary" data-a="continue">Seguir viagem ➜</button>`;
    else if (s.phase === 'rest') html += `<p>${esc(n.text)}</p><button class="primary" data-a="continue">🔥 Descansar e prosseguir</button>`;
    else if (s.phase === 'defeat') html += `<p>A escuridão envolve o grupo... mas os bardos contam a história de novo.</p><button class="primary" data-a="retry">🔁 Tentar o combate novamente</button>`;
    else if (s.phase === 'end' && s.arena) { p.className = 'center'; const best = Math.max(s.wave - 1, +store.get('cc-record') || 0); store.set('cc-record', String(best)); html = `<h2>Fim da Arena</h2><p>Vocês venceram <b>${s.wave - 1}</b> ondas. Recorde neste aparelho: <b>${best}</b>.</p><button class="primary" data-a="menu">Voltar ao menu</button>`; }
    else if (s.phase === 'end') { p.className = 'center'; html += `<p>${esc(n.text)}</p>${(n.lines || []).map(([who, text]) => `<div class="line"><b>${esc(who)}</b>${esc(text)}</div>`).join('')}<p class="loot"><span>Heróis: ${s.heroes.map(h => esc(h.name)).join(', ')}</span><span>💰 ${s.heroes.reduce((t, h) => t + h.gold, 0)}</span><span>Nível ${s.level}</span></p><p>🎉 <b>Fim da campanha. Obrigado por jogar!</b></p><button data-a="menu">Voltar ao menu</button>`; }
    p.innerHTML = html;
    if (s.phase === 'scene') p.classList.add('scene');
    for (const c of p.querySelectorAll('canvas[data-hero]')) { const h = s.heroes.find(q => q.id === c.dataset.hero); portrait(c, h.kind, h.gear, { head: true, evo: h.evo }); }
    for (const b of p.querySelectorAll('button')) click(b, () => {
      const a = b.dataset.a;
      if (a === 'shop') return openSheet('shop');
      if (a === 'bag') return openSheet('bag');
      if (a === 'menu') return mode === 'net' ? send({ type: 'reset' }) : menu();
      doAction({ type: a, i: Number(b.dataset.i), who: b.dataset.who });
    });
  }

  function renderDuel(p, s) {
    const q = s.duel, draft = s.phase === 'draft', over = q.champion !== null, name = i => esc(s.heroes[i].name);
    const thing = (icon, title, desc, rar) => `<div class="item r${rar}"><em>${icon}</em><div><b>${esc(title)}</b><small>${esc(desc)}</small></div></div>`;
    const me = mode === 'net' ? s.heroes.findIndex(h => h.owner === net.pid) : -1; // em rede, cada um decide por si
    const swap = !draft && !over && q.swap, SLOT = { weapon: 'Arma', armor: 'Armadura', acc: 'Acessório', mount: 'Montaria', pet: 'Pet', skill0: 'Habilidade extra', skill1: 'Habilidade extra' };
    const info = (slot, id) => {
      const o = slot === 'mount' ? window.DATA.MOUNTS[id] : slot === 'pet' ? window.DATA.PETS[id] : slot.startsWith('skill') ? ABILITIES[id] : ITEMS[id];
      return [slot === 'mount' ? MOUNT_ICONS[id] : slot === 'pet' ? PET_ICONS[id] : o.icon, o.name, o.desc, slot === 'mount' ? 4 : slot === 'pet' ? 3 : o.rar || 1];
    };
    const valueOf = (h, slot) => (slot === 'mount' || slot === 'pet' ? h[slot] : slot.startsWith('skill') ? h.extra[+slot[5]] : h.gear[slot]);
    // quem escolhe agora: no sorteio, cada um o seu; entre rodadas, só quem perdeu
    const canPick = (h, i) => !h.ai && !q.ready[i] && (mode !== 'net' || i === me) && Object.keys(h.offer || {}).length > 0 && (draft || (swap && swap.hero === i) || (q.free && q.free[i]));
    const choices = (h, i) => Object.entries(h.offer).map(([slot, ids]) => {
      const locked = swap && !(q.free && q.free[i]) && swap.slot && swap.slot !== slot;
      return `<div class="pick"><h4>${SLOT[slot]}</h4>${ids.map(id => { const [icon, title, desc, rar] = info(slot, id), on = valueOf(h, slot) === id; return `<button class="item r${rar}${on ? ' on' : ''}" aria-pressed="${on}" data-hero="${h.id}" data-slot="${slot}" data-id="${id}" ${locked || on ? 'disabled' : ''}><em>${icon}</em><div><b>${esc(title)}</b><small>${esc(desc)}</small></div></button>`; }).join('')}</div>`;
    }).join('');
    const loadout = (h, i) => {
      const c = CLASSES[h.kind], picking = canPick(h, i);
      // em rede, as escolhas do rival só aparecem depois da primeira luta
      if (draft && mode === 'net' && i !== me && me >= 0 && q.opts.choice) return `<div class="fighter" style="--cc:${c.color}"><header><canvas width="108" height="108" data-hero="${h.id}" data-plain="1"></canvas><div><b>${esc(h.name)}</b><span>${ICONS[h.kind]} ${c.name}${q.ready[i] ? ' · ✅ pronto' : ' · escolhendo...'}</span></div></header><p class="sub">As escolhas do rival ficam escondidas até a primeira luta.</p></div>`;
      const d = E.duelSheet(h), ult = World.ULT[h.kind];
      const nums = [['❤ Vida', d.max], ['🛡 CA', h.ac + E.bonus(h, 'ac')], ['👟 Movimento', d.speed], ['🎯 Acerto', '+' + E.bonus(h, 'atk')], ['⚔ Dano', '+' + E.bonus(h, 'dmg')], d.maxSlots && ['◆ Magias', d.maxSlots]].filter(Boolean);
      return `<div class="fighter" style="--cc:${c.color}"><header><canvas width="108" height="108" data-hero="${h.id}"></canvas><div><b>${esc(h.name)}</b><span>${ICONS[h.kind]} ${c.name}${draft ? '' : ' · ' + q.wins[i] + ' vitória(s)'}${mode === 'net' && q.ready[i] ? ' · ✅ pronto' : ''}</span></div></header>
        <div class="loot">${nums.map(([k, v]) => `<span>${k} ${v}</span>`).join('')}</div>
        ${!draft && q.opts.swapclass && !h.ai && !q.ready[i] && (mode !== 'net' || i === me) ? `<label class="pick-class">Trocar de classe <select data-class="${h.id}">${Object.keys(CLASSES).map(k => `<option value="${k}" ${k === h.kind ? 'selected' : ''}>${CLASSES[k].name}</option>`).join('')}</select></label>` : ''}
        ${picking ? choices(h, i) + h.known.filter(k => !h.extra.includes(k)).map(k => thing(ABILITIES[k].icon, ABILITIES[k].name, ABILITIES[k].desc, 1)).join('') : `${Object.values(h.gear).map(id => thing(ITEMS[id].icon, ITEMS[id].name, ITEMS[id].desc, ITEMS[id].rar)).join('')}
        ${h.mount ? thing(MOUNT_ICONS[h.mount], window.DATA.MOUNTS[h.mount].name, window.DATA.MOUNTS[h.mount].desc, 4) : ''}
        ${h.pet ? thing(PET_ICONS[h.pet], window.DATA.PETS[h.pet].name, window.DATA.PETS[h.pet].desc, 3) : ''}
        ${h.known.map(k => thing(ABILITIES[k].icon, ABILITIES[k].name, ABILITIES[k].desc, 1)).join('')}`}
        ${thing('🌟', ult[0] + ' (golpe supremo)', 'A barra enche lutando; solte com G.', 2)}</div>`;
    };
    const rules = DUEL_FIELDS.filter(f => mode !== 'net' || f[0] !== 'foe').map(([k, label, list]) => `${label}: ${list.find(v => v[0] === q.opts[k])[1]}`).join(' · ');
    const title = draft ? 'Sorteio do duelo' : over ? name(q.champion) + ' venceu o duelo!' : q.winner === null ? 'Rodada empatada' : name(q.winner) + ' venceu a rodada';
    const go = draft ? 'Começar a luta' : over ? 'Revanche com novo sorteio' : 'Próxima rodada';
    const buttons = (mode === 'net'
      ? (me < 0 ? '' : `<button class="primary" data-a="ready" ${q.ready[me] ? 'disabled' : ''}>${q.ready[me] ? '⏳ Aguardando ' + name(1 - me) + '...' : '✅ Pronto: ' + go.toLowerCase()}</button>` + (draft && q.mine[me] > 0 ? '<button data-a="reroll">🎲 Sortear meu herói de novo (uma vez)</button>' : ''))
      : draft
        ? '<button class="primary" data-a="fight">⚔️ Começar a luta</button>' + (q.rerolls > 0 ? '<button data-a="reroll">🎲 Sortear de novo (uma vez)</button>' : '')
        : `<button class="primary" data-a="${over ? 'rematch' : 'continue'}">${go}</button>`) + '<button data-a="menu">Sair do duelo</button>';
    p.className = 'scene draft';
    p.innerHTML = `<h2>${title}</h2>${draft ? '' : `<h3>${name(0)} ${q.wins[0]} x ${q.wins[1]} ${name(1)}</h3>`}<p class="sub">${esc(rules)}</p>
      ${swap && !s.heroes[swap.hero].ai ? `<p class="tip">${me === swap.hero || me < 0 ? name(swap.hero) + ', você perdeu a rodada: troque 1 item se quiser.' : name(swap.hero) + ' pode trocar 1 item antes da próxima rodada.'}</p>` : ''}
      <div class="row">${buttons}</div><div class="versus${draft && me >= 0 && q.opts.choice ? ' secret' + me : ''}">${s.heroes.map(loadout).join('')}</div>`;
    for (const c of p.querySelectorAll('canvas[data-hero]')) { const h = s.heroes.find(x => x.id === c.dataset.hero); portrait(c, h.kind, c.dataset.plain ? CLASSES[h.kind].gear : h.gear, { head: true }); }
    for (const sel of p.querySelectorAll('select[data-class]')) sel.addEventListener('change', () => doAction({ type: 'class', hero: sel.dataset.class, cls: sel.value }));
    for (const b of p.querySelectorAll('button[data-slot]')) click(b, () => doAction({ type: 'pick', hero: b.dataset.hero, slot: b.dataset.slot, id: b.dataset.id }));
    for (const b of p.querySelectorAll('button[data-a]')) click(b, () => (b.dataset.a === 'menu' ? (mode === 'net' ? send({ type: 'reset' }) : menu()) : doAction({ type: b.dataset.a })));
  }

  // ---------- loja, mochila e habilidades ----------
  let sheet = null, sheetHero = null, seenPoints = 0;
  const mineHero = h => !h.ai && (mode !== 'net' || h.owner === net.pid);
  const canManage = h => !h.ai && (mode !== 'net' || h.owner === net.pid);
  const pending = () => (state && !state.duel ? state.heroes.filter(h => mineHero(h) && ((h.points > 0 && E.learnable(h).length) || h.attr > 0 || E.canEvolve(h))) : []);
  function closeSheet() { sheet = null; $('#modal').hidden = true; }
  function openSheet(tab) {
    if (!state || (state.combat && !state.combat.town)) return;
    sheet = services().includes(tab) || !SERVICE.includes(tab) ? tab : 'bag';
    const want = tab === 'skills' && pending()[0];
    if (want) sheetHero = want.id;
    drawSheet();
  }
  // loja e serviços só aparecem onde existem: no mercado, ou perto do morador na vila
  const SERVICE = ['shop', 'forge', 'stable', 'tavern'];
  const services = () => (state.combat && state.combat.town ? state.heroes.filter(mineHero).map(h => h.near).filter(Boolean) : state.phase === 'shop' ? ['shop'] : []);
  function drawSheet() {
    const s = state, m = $('#modal');
    if (SERVICE.includes(sheet) && !services().includes(sheet)) sheet = 'bag';
    const h = s.heroes.find(q => q.id === sheetHero) || s.heroes.find(mineHero) || s.heroes[0];
    sheetHero = h.id;
    const mayEdit = canManage(h), slotName = { weapon: 'Arma', armor: 'Armadura', acc: 'Acessório' };
    const card = (icon, name, desc, button, rar) => `<div class="item r${rar || 1}"><em>${icon}</em><div><b>${esc(name)}</b><small>${esc(desc)}</small></div>${button || ''}</div>`;
    let body = '';
    if (sheet === 'shop') {
      body = E.shopStock(s).filter(id => E.fits(h, id)).sort((x, y) => Object.keys(ITEMS[x]).includes('type') - Object.keys(ITEMS[y]).includes('type') || ITEMS[x].price - ITEMS[y].price).reverse().map(id => {
        const it = ITEMS[id], gear = it.slot !== 'use', has = gear && h.gear[it.slot] === id;
        const price = it.price;
        return card(it.icon, it.name + (gear ? ` · ${slotName[it.slot]}` : ` (você tem ${E.count(s, id)})`), it.desc,
          `<button data-buy="${id}" ${has || h.gold < price || !mayEdit ? 'disabled' : ''}>${has ? 'Equipado' : '💰 ' + price}</button>`, it.rar);
      }).join('') + '<small>Mostrando itens que o herói selecionado pode usar. O antigo vai para a mochila. Novas mercadorias a cada ato.</small>';
    } else if (sheet === 'bag') {
      body = '<h3>Equipado</h3>' + Object.entries(h.gear).map(([slot, id]) => card(ITEMS[id].icon, `${slotName[slot]}: ${ITEMS[id].name}`, ITEMS[id].desc, '', ITEMS[id].rar)).join('')
        + `<h3>Itens de ${esc(h.name)}</h3>` + (s.bag.filter(b => b.owner === h.id).map(({ id }) => card(ITEMS[id].icon, `${ITEMS[id].name} · ${slotName[ITEMS[id].slot]}`, ITEMS[id].desc, `<button class="primary" data-equip="${id}" ${mayEdit && E.fits(h, id) ? '' : 'disabled'}>${E.fits(h, id) ? 'Equipar' : 'Outra classe'}</button><button data-sell="${id}" ${mayEdit ? '' : 'disabled'}>💰 ${E.sellPrice(id)}</button>`, ITEMS[id].rar)).join('') || '<p>Nenhum item guardado. Cada um só vende o que é seu.</p>')
        + '<h3>Mochila do grupo</h3>' + (['potion', 'gpotion', 'ether', 'bomb'].filter(id => E.count(s, id) > 0).map(id => card(ITEMS[id].icon, `${ITEMS[id].name} ×${E.count(s, id)}`, ITEMS[id].desc)).join('') || '<p>Vazia.</p>');
    } else if (sheet === 'sheet') {
      const names = { str: 'Força', dex: 'Destreza', con: 'Constituição', int: 'Inteligência', wis: 'Sabedoria', cha: 'Carisma' };
      const evo = h.evo && EVOS[h.evo];
      body = `<h3>${esc(h.name)} · ${evo ? evo.icon + ' ' + evo.name + (h.level >= 9 ? ' Mestre' : '') : CLASSES[h.kind].name} · nível ${h.level}</h3><p>❤ ${h.hp}/${h.max} · CA ${h.ac + E.bonus(h, 'ac')} · movimento ${h.speed} · dano +${E.bonus(h, 'dmg')} · acerto +${E.bonus(h, 'atk')}${h.flies ? ' · 🪽 voa' : ''}</p>`
        + (E.canEvolve(h) ? '<h3>✨ Escolha sua evolução</h3>' + Object.values(EVOS).filter(v => v.cls === h.kind).map(v => card(v.icon, v.name, v.desc + ' No nível 9 o bônus dobra.', `<button class="primary" data-evolve="${v.id}" ${mayEdit ? '' : 'disabled'}>Evoluir</button>`, 4)).join('') : !h.evo ? '<p>🔒 Evolução de classe no nível 5.</p>' : '')
        + `<h3>Atributos · pontos: ${h.attr}</h3>` + Object.entries(names).map(([k, n]) => `<div class="attr"><span>${n}</span><b>${h.stats[k]}</b><button data-attr="${k}" ${h.attr > 0 && mayEdit ? '' : 'disabled'}>＋</button></div>`).join('');
    } else if (sheet === 'forge') {
      const n = h.forge || 0, price = E.forgePrice(h);
      body = '<h3>Forja do Bram</h3><p>“Aço bom não se compra: se bate.” Cada nível dá +1 de dano.</p>' + card(ITEMS[h.gear.weapon].icon, `${ITEMS[h.gear.weapon].name} +${n}`, n >= 5 ? 'No limite da forja.' : `Próximo: +${n + 1} de dano.`, `<button class="primary" data-forge="1" ${n >= 5 || h.gold < price || !mayEdit ? 'disabled' : ''}>💰 ${price}</button>`, Math.min(4, 1 + n));
    } else if (sheet === 'stable') {
      const list = (kind, all, icon) => Object.entries(all).map(([id, it]) => card(icon[id], it.name, it.desc, `<button data-${kind}="${id}" ${h[kind] === id || h.gold < it.price || !mayEdit ? 'disabled' : ''}>${h[kind] === id ? 'Com você' : '💰 ' + it.price}</button>`, it.legend ? 4 : 3)).join('');
      body = '<h3>Companheiros (modo Ação)</h3><p>“Trate bem, que eles lutam por você.”</p>' + list('pet', window.DATA.PETS, PET_ICONS) + '<h3>Montarias</h3>' + list('mount', window.DATA.MOUNTS, MOUNT_ICONS);
    } else if (sheet === 'tavern') {
      body = '<h3>Taverna da Odete</h3><p>“Dizem que a coroa de cinzas ainda sussurra o nome de quem a procura... Pegue um contrato, beba algo e não morra.”</p>' + E.CONTRACTS.map(c => { const on = s.contract && s.contract.id === c.id; return card('📜', c.name, `${c.desc} Paga ${c.gold} de ouro por herói.`, `<button class="primary" data-contract="${c.id}" ${s.contract || !mayEdit ? 'disabled' : ''}>${on ? `${Math.max(0, c.value(s) - s.contract.base)}/${c.goal}` : 'Aceitar'}</button>`, on ? 3 : 1); }).join('');
    } else if (sheet === 'quests') {
      body = '<h3>Missões secundárias</h3>' + E.quests(s).map(q => card(q.done ? '✅' : '📜', `${q.name} · ${q.now}/${q.goal}`, `${q.desc} Prêmio: ${q.gold} de ouro por herói e ${q.potion} poção.`, '', q.done ? 2 : 1)).join('');
    } else if (sheet === 'beasts') {
      const seen = Object.entries(s.kills || {});
      body = `<h3>Bestiário · ${seen.length}/${Object.keys(MONSTERS).length} descobertos</h3>` + (seen.map(([k, n]) => card(MONSTERS[k].boss ? '👑' : MONSTERS[k].flies ? '🦇' : '👹', `${MONSTERS[k].name} ×${n}`, `Vida ${MONSTERS[k].hp} · CA ${MONSTERS[k].ac}${MONSTERS[k].flies ? ' · voa' : ''}${MONSTERS[k].boss ? ' · chefe' : ''}`, '', MONSTERS[k].boss ? 4 : 1)).join('') || '<p>Derrote monstros para registrá-los.</p>');
    } else {
      const known = E.abilitiesOf(h), cap = h.known.length >= E.MAX_SKILLS;
      const ult = World.ULT[h.kind];
      body = `<h3>Golpe supremo</h3>${card('🌟', ult[0], 'Toda classe já nasce com ele, só no modo Ação. A barra azul enche lutando; cheia, aperte G (ou o botão da estrela). Não gasta ponto.', '', 4)}<p>Pontos de habilidade de ${esc(h.name)}: <b>${h.points}</b> · espaços ${h.known.length}/${E.MAX_SKILLS}</p><h3>Conhecidas</h3>`
        + known.map(a => card(a.icon, a.name, a.desc, h.known.includes(a.id) && a.id !== CLASSES[h.kind].abilities[0] ? `<button data-forget="${a.id}" ${mayEdit ? '' : 'disabled'}>Esquecer</button>` : '')).join('')
        + h.talents.map(id => card(TALENTS[id].icon, TALENTS[id].name, TALENTS[id].desc)).join('')
        + `<h3>Para aprender</h3>${cap ? '<p>Limite atingido: esqueça uma para trocar, ou gaste o ponto num talento.</p>' : ''}` + E.learnable(h).map(id => { const a = ABILITIES[id] || TALENTS[id]; return card(a.icon, a.name + (ABILITIES[id] ? '' : ' · talento'), a.desc, `<button class="primary" data-learn="${id}" ${h.points > 0 && mayEdit ? '' : 'disabled'}>Aprender</button>`); }).join('')
        + CLASSES[h.kind].abilities.filter(id => !h.known.includes(id) && ABILITIES[id].level > h.level).map(id => card('🔒', ABILITIES[id].name, `Disponível no nível ${ABILITIES[id].level}. ${ABILITIES[id].desc}`)).join('');
    }
    const scroll = m.querySelector('.box') ? m.querySelector('.box').scrollTop : 0;
    m.hidden = false;
    m.innerHTML = `<div class="box sheet">
      <div class="row">${[['shop', '🛒 Loja'], ['bag', '🎒 Mochila'], ['skills', '📖 Habilidades'], ['sheet', '🧙 Ficha'], ['beasts', '📕 Bestiário'], ['quests', '📜 Missões'], ['forge', '🔨 Ferreiro'], ['stable', '🐺 Companheiros'], ['tavern', '🍺 Taverna']].filter(([k]) => !SERVICE.includes(k) || services().includes(k)).map(([k, n]) => `<button data-tab="${k}" class="${k === sheet ? 'primary' : ''}">${n}</button>`).join('')}<b>💰 ${h.gold} de ${esc(h.name)}</b><button data-close>✕ Fechar</button></div>
      <div class="row">${s.heroes.map(q => `<button data-hero="${q.id}" class="${q.id === h.id ? 'sel' : ''}">${esc(q.name)}${mineHero(q) && q.points ? ' ⭐' : ''}</button>`).join('')}</div>
      ${body}</div>`;
    m.querySelector('.box').scrollTop = scroll;
    const on = (sel, fn) => { for (const b of m.querySelectorAll(sel)) click(b, () => fn(b.dataset)); };
    on('[data-tab]', d => { sheet = d.tab; drawSheet(); });
    on('[data-hero]', d => { sheetHero = d.hero; drawSheet(); });
    on('[data-close]', closeSheet);
    on('[data-buy]', d => doAction({ type: 'buy', item: d.buy, hero: sheetHero }));
    on('[data-equip]', d => doAction({ type: 'equip', item: d.equip, hero: sheetHero }));
    on('[data-sell]', d => doAction({ type: 'sell', item: d.sell, hero: sheetHero }));
    on('[data-forget]', d => doAction({ type: 'forget', hero: sheetHero, skill: d.forget }));
    on('[data-evolve]', d => doAction({ type: 'evolve', hero: sheetHero, id: d.evolve }));
    on('[data-attr]', d => doAction({ type: 'attr', hero: sheetHero, stat: d.attr }));
    on('[data-forge]', () => doAction({ type: 'forge', hero: sheetHero }));
    on('[data-pet]', d => doAction({ type: 'pet', hero: sheetHero, item: d.pet }));
    on('[data-mount]', d => doAction({ type: 'mount', hero: sheetHero, item: d.mount }));
    on('[data-contract]', d => doAction({ type: 'contract', hero: sheetHero, id: d.contract }));
    on('[data-learn]', d => doAction({ type: 'learn', hero: sheetHero, skill: d.learn }));
  }

  // ---------- tabuleiro ----------
  const board = $('#board'), bc = board.getContext('2d');
  const tileAt = e => { const r = board.getBoundingClientRect(); return { x: Math.floor((e.clientX - r.left) / r.width * W), y: Math.floor((e.clientY - r.top) / r.height * H) }; };
  board.addEventListener('mousemove', e => {
    hover = tileAt(e);
    const u = state && state.combat && E.unitAt(state, hover.x, hover.y);
    board.title = u ? `${u.name} — Vida ${u.hp}/${u.max} · CA ${u.ac + (u.side === 'h' ? E.bonus(u, 'ac') : 0)}` : '';
  });
  board.addEventListener('mouseleave', () => (hover = null));
  board.addEventListener('click', e => {
    S.init();
    const u = myTurn();
    if (!u) return;
    const t = tileAt(e);
    if (ITEMS[selected]) doAction({ type: 'item', id: selected, x: t.x, y: t.y });
    else if (selected) doAction({ type: 'ability', id: selected, x: t.x, y: t.y });
    else {
      const o = E.unitAt(state, t.x, t.y);
      if (o && o.side === 'm') { // clique direto no inimigo = melhor ataque básico
        const ab = E.abilitiesOf(u).find(a => a.type === 'atk' && !a.uses && a.target === 'enemy' && E.usable(u, a) && E.canTarget(state, u, a, t.x, t.y));
        if (ab) doAction({ type: 'ability', id: ab.id, x: t.x, y: t.y }); else hint('Fora de alcance. Mova-se ou escolha outra habilidade.');
      } else doAction({ type: 'move', x: t.x, y: t.y });
    }
  });
  document.addEventListener('keydown', e => {
    if (e.target.matches('input,select,button') || !myTurn()) return;
    if (e.key === 'Escape') { selected = null; renderActions(); }
    else if (e.key === ' ') { e.preventDefault(); doAction({ type: 'endTurn' }); }
    else if (/^[1-9]$/.test(e.key)) { const b = $('#actions').children[e.key - 1]; if (b) b.click(); }
  });

  function drawBoard(t, dt) {
    const s = state;
    bc.save();
    if (FX.shake > 0.5) { bc.translate((Math.random() - 0.5) * FX.shake, (Math.random() - 0.5) * FX.shake); FX.shake *= Math.pow(0.88, dt / 16.7); }
    const combat = !s.action && (s.combat || (busy && lastCombat));
    if (!combat) {
      A.scene(bc, CAMPAIGN[s.node].theme, t, 960, 640);
      s.heroes.forEach((h, i) => {
        const c = actors[i] || (actors[i] = Object.assign(document.createElement('canvas'), { width: 240, height: 280 }));
        if (Arena.portrait(c, h.kind, h.gear, { evo: h.evo, t: t / 1000 + i, yaw: Math.sin(t / 1400 + i * 2) * 0.4 })) bc.drawImage(c, 480 - s.heroes.length * 100 + i * 200, 20);
      });
    } else {
      lastCombat = combat;
      A.board(bc, combat, t, CELL, W, H);
      const u = myTurn();
      const tint = (x, y, f, st) => { bc.fillStyle = f; bc.fillRect(x * CELL + 3, y * CELL + 3, CELL - 6, CELL - 6); if (st) { bc.strokeStyle = st; bc.lineWidth = 2; bc.strokeRect(x * CELL + 4, y * CELL + 4, CELL - 8, CELL - 8); } };
      if (u) {
        const ab = selected && !ITEMS[selected] && E.abilitiesOf(u).find(a => a.id === selected);
        const pulse = 0.22 + 0.1 * Math.sin(t / 250);
        if (ab) {
          const ally = ab.type === 'heal';
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            if (E.dist(u, { x, y }) <= ab.range) tint(x, y, 'rgba(255,255,255,.07)');
            if (E.canTarget(s, u, ab, x, y)) tint(x, y, ally ? `rgba(80,255,140,${pulse})` : `rgba(255,70,50,${ab.target === 'tile' ? 0.12 : pulse})`);
          }
          if (hover && ab.radius && E.canTarget(s, u, ab, hover.x, hover.y)) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (E.dist(hover, { x, y }) <= ab.radius) tint(x, y, 'rgba(255,150,30,.35)', '#ffb347');
        } else if (ITEMS[selected] && selected !== 'bomb') { for (const o of s.heroes) if (E.dist(u, o) <= 1) tint(o.x, o.y, `rgba(80,255,140,${pulse})`); }
        else for (const [k, path] of E.reach(s, u)) if (path.length) { const [x, y] = k.split(',').map(Number); tint(x, y, `rgba(80,170,255,${pulse})`, 'rgba(150,210,255,.6)'); }
      }
      if (hover) tint(hover.x, hover.y, 'rgba(255,255,255,.1)', '#fff');
      const list = s.combat ? E.units(s) : lastUnits;
      lastUnits = list;
      const cur = s.combat && E.current(s);
      for (const o of list.slice().sort((a, b) => (view[a.id] ? view[a.id].y : 0) - (view[b.id] ? view[b.id].y : 0))) {
        const v = view[o.id];
        if (!v || (o.side === 'm' && v.hp <= 0)) continue;
        let [x, y] = center(v.x, v.y);
        if (v.lunge) { const p = (performance.now() - v.lunge.t0) / 320; if (p >= 1) v.lunge = null; else { x += v.lunge.dx * Math.sin(p * Math.PI); y += v.lunge.dy * Math.sin(p * Math.PI); } }
        const m = o.side === 'm' && MONSTERS[o.kind], big = (m && m.big) || 1;
        bc.strokeStyle = o.side === 'h' ? CLASSES[o.kind].color : '#c33';
        bc.lineWidth = o === cur ? 5 : 2;
        if (o === cur) { bc.shadowColor = '#ffd23f'; bc.shadowBlur = 18; bc.strokeStyle = '#ffd23f'; }
        bc.beginPath(); bc.ellipse(x, y + 29, 30 * Math.min(1.3, big), 10, 0, 0, 7); bc.stroke(); bc.shadowBlur = 0;
        bc.save();
        if (v.flash > 0) { v.flash -= dt; bc.filter = 'brightness(3)'; x += Math.sin(t / 15) * 4; }
        A.sprite(bc, o.kind, x, y - (big - 1) * 22, 74 * big, t, { down: v.hp <= 0, phase: o.x + o.y, flip: false });
        bc.restore();
        bc.fillStyle = '#000b'; bc.fillRect(x - 28, y + 32, 56, 7);
        const f = v.hp / o.max;
        bc.fillStyle = f > 0.5 ? '#4ddb6a' : f > 0.25 ? '#f0b32e' : '#e8402a'; bc.fillRect(x - 27, y + 33, 54 * f, 5);
        const icons = [o.bless && 'bênção', o.slowed && 'lento', cur && cur.mark === o.id && 'marcado', v.hp <= 0 && 'caído'].filter(Boolean).join(' · ');
        if (icons) { bc.font = '14px serif'; bc.textAlign = 'center'; bc.fillText(icons, x, y - 30); }
      }
    }
    FX.draw(bc, dt);
    bc.restore();
  }
  let lastCombat = null, lastUnits = [];
  const actors = [];

  // ---------- laço de animação ----------
  const bg = $('#bg').getContext('2d');
  let last = performance.now();
  function frame(t) {
    const dt = Math.min(50, t - last); last = t;
    if (!state) A.scene(bg, mode ? 'camp' : 'lair', t, 1280, 720);
    else { if (!busy && !state.combat) lastCombat = null; A.scene(bg, CAMPAIGN[state.node].theme, t, 1280, 720); drawBoard(t, dt); }
    requestAnimationFrame(frame);
  }

  $('#mute').textContent = S.muted ? '🔇' : '🔊';
  $('#mute').addEventListener('click', () => { S.init(); $('#mute').textContent = S.toggle() ? '🔇' : '🔊'; });
  document.addEventListener('pointerdown', () => S.init(), { once: true });
  let resume = false;
  try { resume = sessionStorage.getItem('cc-net') === '1' && location.protocol.startsWith('http'); } catch (e) { /* ignore */ }
  menu();
  if (resume) netSetup(); // recarregar a página volta direto para a mesa
  requestAnimationFrame(frame);
})();
