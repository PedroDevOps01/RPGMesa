// Servidor para rede local. Sem dependências: node server.js
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Engine: E } = require('./public/engine.js');
const { World } = require('./public/world.js');
const { CLASSES } = require('./public/data.js').DATA;

const PORT = Number(process.env.PORT) || 3000;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const FILES = ['index.html', 'style.css', 'data.js', 'engine.js', 'world.js', 'models.js', 'arena.js', 'art.js', 'audio.js', 'app.js'];

const SAVE = path.join(__dirname, 'save.json'); // campanha em rede (fora de public: não é servida)
const readSave = () => { try { return JSON.parse(fs.readFileSync(SAVE, 'utf8')); } catch (e) { return null; } };
let players = [];          // { pid, name, cls }
let game = null;
let aiTimer = null;
let inputs = {};           // comandos do modo Ação, por herói
const clients = new Map(); // res -> pid

const urls = () => Object.values(os.networkInterfaces()).flat()
  .filter(n => n.family === 'IPv4' && !n.internal).map(n => `http://${n.address}:${PORT}`)
  .concat(`http://localhost:${PORT}`);

const lobbyFor = pid => ({ urls: urls(), saved: savedInfo(), players: players.map((p, i) => ({ name: p.name, cls: p.cls, host: i === 0, you: p.pid === pid })) });
function savedInfo() {
  const g = readSave();
  return g ? { level: g.level, heroes: g.heroes.map(h => ({ name: h.name, cls: h.kind })) } : null;
}
// só salva fora do combate; ao terminar a campanha o arquivo é apagado
function persist() {
  if (!game || game.phase === 'combat' || game.arena || game.duel) return;
  if (game.phase === 'end') return fs.rm(SAVE, { force: true }, () => {});
  try { // grava num temporário e troca: uma queda no meio não corrompe o save
    fs.writeFileSync(SAVE + '.tmp', JSON.stringify(game));
    fs.renameSync(SAVE + '.tmp', SAVE);
  } catch (e) { console.error('Não salvou:', e.message); }
}
const online = pid => [...clients.values()].includes(pid);
// no lobby, quem fechou a aba libera o lugar (e a coroa de anfitrião)
function dropGhost(pid) {
  const i = players.findIndex(p => p.pid === pid);
  if (game || i < 0 || online(pid)) return;
  players.splice(i, 1);
  broadcast();
}

// Cada cliente só recebe o próprio id como dono; os demais ficam anônimos.
function view(state, pid) {
  return Object.assign({}, state, { retry: null, heroes: state.heroes.map(h => Object.assign({}, h, { owner: h.owner === pid ? pid : h.owner ? 'outro' : null })) });
}
function push(res, pid, events = []) {
  res.write('data: ' + JSON.stringify(game ? { state: view(game, pid), events } : { lobby: lobbyFor(pid) }) + '\n\n');
}
function broadcast(events) { persist(); for (const [res, pid] of clients) push(res, pid, events); }

function scheduleAI(events = []) {
  clearTimeout(aiTimer);
  if (!game || !E.isAITurn(game)) return;
  const delay = 700 + events.reduce((t, e) => t + ({ roll: e.big ? 1600 : 0, cast: 700, damage: 250, move: 100 * (e.path || []).length, banner: 1500 }[e.t] || 100), 0);
  aiTimer = setTimeout(() => { const ev = E.aiStep(game); broadcast(ev); scheduleAI(ev); }, delay);
}

// Se quem controla o herói atual caiu da rede, a IA assume até voltar.
function updateAbsent() {
  if (!game) return;
  let changed = false;
  for (const h of game.heroes) {
    if (!h.owner) continue;
    const ai = !online(h.owner);
    if (h.ai !== ai) { h.ai = ai; changed = true; }
  }
  if (changed) {
    const ev = [];
    E.settle(game, ev); // quem caiu não trava a cena
    broadcast(ev); scheduleAI();
  }
}

function handle(body) {
  const { pid, type } = body;
  if (typeof pid !== 'string' || pid.length < 8 || pid.length > 64) return false;
  const idx = players.findIndex(p => p.pid === pid);
  if (!game) {
    if (type === 'join') {
      const cls = Object.prototype.hasOwnProperty.call(CLASSES, body.cls) ? body.cls : 'guerreiro';
      const name = String(body.name || '').trim().slice(0, 16) || CLASSES[cls].name;
      if (idx >= 0) Object.assign(players[idx], { name, cls });
      else if (players.length < 4) players.push({ pid, name, cls });
      else return false;
    } else if (type === 'leave') { if (idx >= 0) players.splice(idx, 1); }
    else if (type === 'start' && idx === 0) {
      if (+body.phases === -2) { if (players.length !== 2) return false; body.fill = false; }
      const defs = players.map(p => ({ name: p.name, cls: p.cls, owner: p.pid }));
      if (body.fill) for (const cls of ['guerreiro', 'clerigo', 'mago', 'ladino', 'patrulheiro']) {
        if (defs.length >= 4) break;
        if (!defs.some(d => d.cls === cls)) defs.push({ cls, name: CLASSES[cls].name, ai: true });
      }
      game = E.create(defs, body.diff, !!body.action, body.phases, Object.assign({}, body.duel, { foe: 'jogador' })); // na rede o rival é sempre gente
      inputs = {};
      const ev = [{ t: 'banner', text: 'Coroa de Cinzas', sub: 'A aventura começa' }];
      broadcast(ev);
      return true;
    } else if (type === 'resume' && idx === 0) {
      const saved = readSave();
      if (!saved) return false;
      const free = players.slice();
      for (const h of saved.heroes) { // cada um recupera o herói da mesma classe (de preferência o mesmo nome)
        let i = free.findIndex(p => p.cls === h.kind && p.name === h.name);
        if (i < 0) i = free.findIndex(p => p.cls === h.kind);
        const p = i >= 0 ? free.splice(i, 1)[0] : null;
        h.owner = p ? p.pid : null; h.ai = !p;
      }
      game = saved;
      inputs = {};
      broadcast([{ t: 'banner', text: 'Coroa de Cinzas', sub: 'A aventura continua' }]);
      return true;
    } else return false;
    broadcast();
    return true;
  }
  if (idx < 0) return false; // espectadores não agem
  if (type === 'reset') { game = null; clearTimeout(aiTimer); players = players.filter(p => online(p.pid)); broadcast(); return true; }
  if (type === 'input') {
    const h = game.heroes.find(q => q.owner === pid), i = body.input;
    if (!h || !i || typeof i !== 'object') return false;
    const n = x => Math.max(-1, Math.min(1, Number(x) || 0));
    const prev = inputs[h.id] || {};
    // apertos (pulo, habilidade, poção) ficam guardados até o próximo quadro
    inputs[h.id] = { mx: n(i.mx), mz: n(i.mz), down: !!i.attack, tap: !!i.attack || prev.tap, sprint: !!i.sprint, guard: !!i.guard,
      aim: i.aim && Number.isFinite(i.aim.x) && Number.isFinite(i.aim.z) ? { x: Math.max(-10, Math.min(46, i.aim.x)), z: Math.max(-10, Math.min(34, i.aim.z)) } : null, jump: !!i.jump || prev.jump, dodge: !!i.dodge || prev.dodge, ult: !!i.ult || prev.ult, item: typeof i.item === 'string' ? i.item.slice(0, 12) : prev.item, skill: Number.isInteger(i.skill) ? i.skill : prev.skill, at: Date.now() };
    return true;
  }
  if (type !== 'act' || !body.action || typeof body.action !== 'object') return false;
  if (game.phase === 'combat' && !game.action) {
    const u = E.current(game);
    if (u.side !== 'h' || u.owner !== pid) return false;
  }
  // no duelo em rede, ninguém decide pelo outro: cada um confirma e sorteia só o seu herói
  if (game.duel) {
    const h = game.heroes.find(q => q.owner === pid);
    if (!h || !['ready', 'reroll', 'pick', 'class'].includes(body.action.type)) return false;
    body.action = { type: body.action.type, hero: h.id, slot: body.action.slot, id: body.action.id, cls: body.action.cls };
  }
  // cada um só gerencia o próprio herói (ou um companheiro da IA)
  if (['buy', 'learn', 'equip', 'sell', 'forget', 'evolve', 'attr', 'pet', 'mount', 'forge', 'contract'].includes(body.action.type)) {
    const h = game.heroes.find(q => q.id === body.action.hero);
    if (!h || h.owner !== pid) return false;
  }
  // na cena, cada jogador só escolhe a ação dos próprios heróis
  if (body.action.type === 'choose' && game.phase === 'scene') {
    const own = E.toAct(game).filter(q => q.owner === pid && E.canPick(game, q, body.action.i));
    const mine = own.find(q => q.id === body.action.who) || own[0];
    if (!mine) return false;
    body.action.who = mine.id;
  }
  const ev = E.act(game, body.action);
  if (!ev) return false;
  broadcast(ev);
  scheduleAI(ev);
  return true;
}

const server = http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch (e) { res.writeHead(400); return res.end(); }
  if (req.method === 'GET' && url.pathname === '/events') {
    const pid = url.searchParams.get('pid') || '';
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    clients.set(res, pid);
    push(res, pid);
    updateAbsent();
    req.on('close', () => { clients.delete(res); setTimeout(() => { dropGhost(pid); updateAbsent(); }, 8000); });
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api') {
    // exige JSON para impedir que outros sites enviem comandos pelo navegador
    if (!String(req.headers['content-type']).startsWith('application/json')) { res.writeHead(415); return res.end(); }
    let raw = '';
    req.on('data', c => { raw += c; if (raw.length > 4096) req.destroy(); });
    req.on('end', () => {
      let ok = false;
      try { ok = handle(JSON.parse(raw) || {}); } catch (e) { console.error('Pedido inválido:', e.message); }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok }));
    });
    return;
  }
  const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (req.method !== 'GET' || !FILES.includes(name)) { res.writeHead(404); return res.end('Não encontrado'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(name)] + '; charset=utf-8', 'Cache-Control': 'no-cache' });
  fs.createReadStream(path.join(__dirname, 'public', name)).pipe(res);
});

// Laço do modo Ação (20 quadros por segundo).
// um erro num quadro não pode derrubar o servidor e a partida de todos
process.on('uncaughtException', e => console.error('Erro ignorado:', e.stack || e.message));
let sentCombat = 0;
setInterval(() => {
  if (!game || !game.action || game.phase !== 'combat') return;
  for (const k in inputs) if (Date.now() - inputs[k].at > 500) delete inputs[k];
  const ev = [];
  for (let i = 0; i < 3 && game.phase === 'combat'; i++) {
    for (const k in inputs) inputs[k].attack = inputs[k].down || inputs[k].tap; // um clique rápido não se perde
    ev.push(...World.tick(game, 1 / 60, inputs));
    for (const k in inputs) Object.assign(inputs[k], { tap: false, jump: false, dodge: false, ult: false, item: undefined, skill: undefined });
  }
  if (game.phase !== 'combat' || game.combat.id !== sentCombat) { sentCombat = game.combat && game.combat.id; return broadcast(ev); }
  const msg = 'data: ' + JSON.stringify({ rt: World.snapshot(game), events: ev }) + '\n\n';
  for (const res of clients.keys()) res.write(msg);
}, 50);

setInterval(() => { for (const res of clients.keys()) res.write('event: ping\ndata: 1\n\n'); }, 4000);
server.listen(PORT, '0.0.0.0', () => console.log('🐉 Coroa de Cinzas no ar:\n  ' + urls().join('\n  ')));
