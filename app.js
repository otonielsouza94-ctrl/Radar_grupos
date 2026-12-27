/* Radar de Grupos — V1 (Achados e Promoções)
   Organizador de grupos + publicação assistida manual.
   Sem API do Facebook, sem raspagem, sem postagem automática. Dados ficam só neste aparelho. */
'use strict';

/* ---------- Constantes ---------- */
const KEY = 'radar-grupos-v1';
const KEY_PENDING = 'radar-grupos-pendente'; // post aberto no Facebook, aguardando o "Publicou?"
const APP_VERSION = '1.1.0';
const DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DAYS_FULL = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const STORES = { amazon: 'Amazon', ml: 'Mercado Livre', shopee: 'Shopee', outra: 'Outra loja' };
const STORE_PREP = { amazon: 'na Amazon', ml: 'no Mercado Livre', shopee: 'na Shopee', outra: 'na loja' };
const VOLT = { na: 'Não se aplica', '220': '220V', bivolt: 'Bivolt', '127': '127V (não divulgar)' };
const ACT = { alta: 'Alta', media: 'Média', baixa: 'Baixa', nsei: 'Não sei' };
const GSTATUS = { ativo: 'Ativo', pendente: 'Aguardando aprovação', pausado: 'Pausado', fora: 'Saí / fui removido' };
const AFF = { sim: 'Sim', nao: 'Não', dias: 'Só em dias certos' };
const DEFAULT_INVITE = 'Pessoal, criei um canal só de achados e promoções que eu mesmo confiro antes de mandar. Sem spam, pode sair quando quiser.\n{canais}\n(As ofertas do canal usam links de afiliado.)';

/* ---------- Estado / armazenamento ---------- */
function blankState() {
  return {
    v: 1, products: [], groups: [], posts: [],
    settings: { dailyCap: 4, planDays: 7, whatsapp: '', telegram: '', inviteTemplate: DEFAULT_INVITE, city: '', lastBackup: null }
  };
}
let S = load();
function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (!raw) return blankState();
    return normalizeState(JSON.parse(raw));
  } catch (e) {
    console.error(e);
    // guarda uma cópia antes que o próximo save() escreva por cima
    try { if (raw) localStorage.setItem(KEY + '-corrompido', raw); } catch (_) { /* sem espaço */ }
    return blankState();
  }
}
function normalizeState(d) {
  const b = blankState();
  if (!d || typeof d !== 'object') return b;
  return {
    v: 1,
    products: Array.isArray(d.products) ? d.products : [],
    groups: Array.isArray(d.groups) ? d.groups : [],
    posts: Array.isArray(d.posts) ? d.posts : [],
    settings: Object.assign(b.settings, d.settings || {})
  };
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('Não consegui salvar: memória do navegador cheia. Faça um backup.'); }
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

/* ---------- Utilidades ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const tagsOf = s => Array.from(new Set(String(s || '').split(/[,;#\n]/).map(norm).filter(Boolean)));
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => iso(new Date());
const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
const wday = s => parseISO(s).getDay();
const weekStart = s => { const w = wday(s); return addDays(s, w === 0 ? -6 : 1 - w); }; // semana seg–dom
const fmtDate = s => { const d = parseISO(s); return DAYS[d.getDay()].toLowerCase() + ', ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1); };
const dayLabel = s => s === today() ? 'Hoje' : s === addDays(today(), 1) ? 'Amanhã' : s === addDays(today(), -1) ? 'Ontem' : fmtDate(s);
const brl = v => (v === '' || v == null || isNaN(v)) ? '' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = v => { if (v === '' || v == null) return ''; let s = String(v).trim().replace(/[R$\s]/g, ''); if (s.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); const n = Number(s); return isNaN(n) ? '' : n; };
const numIn = v => v === '' || v == null ? '' : String(v).replace('.', ',');
const pick = a => a[Math.floor(Math.random() * a.length)];
const normText = t => norm(t).replace(/https?:\/\/\S+/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const byId = (arr, id) => arr.find(x => x.id === id);
const G = id => byId(S.groups, id);
const P = id => byId(S.products, id);
const activePost = p => p.status !== 'pulado';
function cleanUrl(u) { u = String(u || '').trim(); if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u; return u; }

/* ---------- Gerador de texto ---------- */
const OPEN = ['Olha esse achado:', 'Vi esse aqui e lembrei do grupo:', 'Pra quem tava procurando:', 'Dica de hoje:', 'Achei esse preço bom:', 'Deixando essa dica aqui:', 'Esse aqui vale dar uma olhada:', 'Passando pra compartilhar:'];
const CLOSE = ['Confere o preço na hora, que muda rápido.', 'O preço pode mudar a qualquer momento, então confere antes.', 'Se alguém pegar, depois me conta o que achou.', 'Vale olhar as avaliações antes de comprar.', 'Quem tiver dúvida pode perguntar aqui.', 'Preço visto hoje, pode mudar.'];
const EMO = ['👉', '🔗', '➡️', '🛒'];
const TEMPLATES = [
  { id: 'achado', nome: 'Achado direto', fn: v => `${v.abre}\n\n${v.nome}${v.volt}\n${v.precoLinha}${v.emo} ${v.link}\n\n${v.fecha}\n#publi` },
  { id: 'conversa', nome: 'Conversa', fn: v => `Gente, ${v.nomeMin}${v.precoFrase} ${v.loja}${v.voltTxt ? ' (' + v.voltTxt + ')' : ''}. ${v.fecha}\n\nLink: ${v.link}\n#publi` },
  { id: 'pergunta', nome: 'Pergunta', fn: v => `Alguém aí tava procurando ${v.nomeMin}? Achei ${v.loja}${v.precoFrase ? ',' + v.precoFrase : ''}.${v.voltTxt ? '\nVoltagem: ' + v.voltTxt : ''}\n\n${v.emo} ${v.link}\n#publi (link de afiliado)` },
  { id: 'lista', nome: 'Lista curta', fn: v => `🔎 ${pick(['Achado do dia', 'Achadinho', 'Dica de compra'])}\n• ${v.nome}\n• ${v.precoVal ? v.precoVal + ' ' + v.loja : v.lojaNome}\n${v.voltTxt ? '• ' + v.voltTxt + '\n' : ''}${v.obs ? '• ' + v.obs + '\n' : ''}\n${v.link}\n\n${v.fecha}\n#publi` },
  { id: 'curto', nome: 'Bem curto', fn: v => `${v.nome}${v.precoVal ? ' — ' + v.precoVal : ''} ${v.loja}${v.volt}\n${v.link}\n#publi` }
];
function textVars(p) {
  const voltTxt = p.voltage === '220' ? '220V' : p.voltage === 'bivolt' ? 'bivolt' : '';
  const precoVal = brl(p.price);
  const nome = String(p.name || '').trim();
  return {
    nome, nomeMin: /^\p{Lu}\p{Ll}/u.test(nome) ? nome.charAt(0).toLowerCase() + nome.slice(1) : nome, precoVal, voltTxt,
    precoLinha: precoVal ? `💰 ${precoVal} ${STORE_PREP[p.store] || 'na loja'}\n` : `🛍️ ${STORES[p.store] || 'Loja'}\n`,
    precoFrase: precoVal ? ` por ${precoVal}` : '',
    loja: STORE_PREP[p.store] || 'na loja', lojaNome: STORES[p.store] || 'Loja',
    volt: voltTxt ? ' · ' + voltTxt : '',
    obs: (p.pitch || '').trim(),
    link: (p.link || '').trim() || '[cole o link de afiliado]',
    abre: pick(OPEN), fecha: pick(CLOSE), emo: pick(EMO)
  };
}
function ensurePubli(t) { return /#publi\b/i.test(t) ? t : String(t || '').replace(/\s+$/, '') + '\n#publi'; }
function genText(p, opts = {}) {
  const avoid = new Set((opts.avoid || []).map(normText));
  let last = '';
  for (let i = 0; i < 30; i++) {
    const tpl = (opts.template && TEMPLATES.find(t => t.id === opts.template)) || pick(TEMPLATES);
    let t = tpl.fn(textVars(p)).replace(/\n{3,}/g, '\n\n').replace(/[ \t]+\n/g, '\n').trim();
    if (p.pitch && tpl.id !== 'lista' && Math.random() < 0.6) t = t.replace(/\n(#publi.*)$/, `\n${p.pitch.trim()}\n$1`);
    t = ensurePubli(t);
    last = t;
    if (!avoid.has(normText(t)) && t !== opts.not) return t;
  }
  return last;
}
function inviteText() {
  const st = S.settings, lines = [];
  if (st.whatsapp) lines.push('WhatsApp: ' + st.whatsapp);
  if (st.telegram) lines.push('Telegram: ' + st.telegram);
  return (st.inviteTemplate || DEFAULT_INVITE).replace('{canais}', lines.join('\n')).replace('{whatsapp}', st.whatsapp || '').replace('{telegram}', st.telegram || '').trim();
}

/* ---------- Combinação produto × grupo ---------- */
function matchScore(p, g) {
  const pt = tagsOf(p.tags), gt = tagsOf(g.tags);
  let s = 0;
  pt.forEach(t => { if (gt.includes(t)) s += 2; else if (gt.some(x => x.length > 3 && t.length > 3 && (x.includes(t) || t.includes(x)))) s += 1; });
  if (!s && gt.some(t => ['geral', 'variados', 'ofertas', 'promocoes', 'achados'].includes(t))) s = 0.5;
  return s;
}
function productOk(p) { return p.voltage !== '127'; }
function suggestionsFor(g, limit = 6) {
  return S.products.filter(productOk).map(p => ({ p, s: matchScore(p, g), n: S.posts.filter(x => x.groupId === g.id && x.productId === p.id && activePost(x)).length }))
    .filter(x => x.s > 0).sort((a, b) => b.s - a.s || a.n - b.n).slice(0, limit);
}

/* ---------- Regras de segurança ---------- */
function postsOn(date, exceptId) { return S.posts.filter(x => x.date === date && x.id !== exceptId && activePost(x)); }
function check(post, exceptId) {
  const errors = [], warns = [];
  const g = G(post.groupId), p = post.productId ? P(post.productId) : null;
  if (!g) { errors.push('Escolha um grupo.'); return { errors, warns }; }
  if (!post.date) { errors.push('Escolha o dia.'); return { errors, warns }; }
  if (post.type !== 'convite' && !p) errors.push('Escolha um produto.');
  if (g.status !== 'ativo') errors.push(`O grupo está como "${GSTATUS[g.status] || g.status}". Só dá pra agendar em grupo ativo.`);
  const wd = wday(post.date);
  if (g.days && g.days.length && !g.days.includes(wd)) errors.push(`Esse grupo não permite postar ${DAYS_FULL[wd]}. Dias liberados: ${g.days.map(d => DAYS[d]).join(', ')}.`);
  if (post.type === 'convite') {
    if (!g.allowsInvite) errors.push('Esse grupo não permite convite pra WhatsApp/Telegram.');
    if (!S.settings.whatsapp && !S.settings.telegram) errors.push('Cadastre o link do seu WhatsApp ou Telegram em Ajustes.');
  } else {
    if (g.affiliate === 'nao') errors.push('Esse grupo não aceita link de afiliado.');
    if (g.affiliate === 'dias' && !(g.affDays || []).includes(wd)) errors.push(`Link de afiliado nesse grupo só ${(g.affDays || []).map(d => DAYS_FULL[d]).join(', ') || '(dias não cadastrados)'}.`);
    if (p && p.voltage === '127') errors.push('Produto 127V: não divulgar (só 220V ou bivolt).');
    if (p && !p.link) warns.push('Produto sem link de afiliado cadastrado.');
  }
  const same = postsOn(post.date, exceptId);
  const sameGroupDay = same.filter(x => x.groupId === g.id).length;
  if (g.maxDay && sameGroupDay >= g.maxDay) errors.push(`Limite do grupo: ${g.maxDay} post(s) por dia.`);
  const ws = weekStart(post.date), we = addDays(ws, 6);
  const weekCount = S.posts.filter(x => x.groupId === g.id && x.id !== exceptId && activePost(x) && x.date >= ws && x.date <= we).length;
  if (g.maxWeek && weekCount >= g.maxWeek) errors.push(`Limite do grupo: ${g.maxWeek} post(s) por semana (seg a dom).`);
  const groupsDay = new Set(same.map(x => x.groupId)); groupsDay.add(g.id);
  const cap = Number(S.settings.dailyCap) || 4;
  if (groupsDay.size > cap) errors.push(`Limite de segurança: no máximo ${cap} grupos por dia (mude em Ajustes).`);
  else if (groupsDay.size > 5) warns.push('Mais de 5 grupos no mesmo dia aumenta o risco de bloqueio por spam.');
  if (post.text) {
    const nt = normText(post.text);
    if (same.some(x => x.groupId !== g.id && normText(x.text) === nt)) errors.push('Texto igual a outro post desse dia. Toque em "Outro texto".');
    if (!/#publi\b/i.test(post.text)) warns.push('Sem #publi no texto. Vou incluir automaticamente ao salvar e ao copiar.');
  }
  if (p) {
    const sameProd = same.filter(x => x.productId === p.id && x.groupId !== g.id).length;
    if (sameProd >= 2) warns.push(`Esse produto já está em ${sameProd} grupos nesse dia. Mesmo link em muitos grupos parece spam.`);
    const recent = S.posts.find(x => x.id !== exceptId && x.groupId === g.id && x.productId === p.id && activePost(x) && Math.abs(parseISO(x.date) - parseISO(post.date)) < 7 * 864e5);
    if (recent) warns.push(`Esse produto já foi (ou será) postado nesse grupo em ${fmtDate(recent.date)}.`);
  }
  return { errors, warns };
}
function nextAllowedDate(g, type, from) {
  let d = from || today();
  for (let i = 0; i < 28; i++, d = addDays(d, 1)) {
    const c = check({ groupId: g.id, type, productId: null, date: d, text: '' });
    if (!c.errors.filter(e => !e.startsWith('Escolha um produto')).length) return d;
  }
  return null;
}

/* ---------- Planejador automático ---------- */
const ACT_RANK = { alta: 0, media: 1, nsei: 2, baixa: 3 };
function autoPlan(days) {
  let added = 0; const notes = [];
  const start = today();
  const cap = Number(S.settings.dailyCap) || 4;
  for (let i = 0; i < days; i++) {
    const date = addDays(start, i);
    const groups = S.groups.filter(g => g.status === 'ativo' && g.affiliate !== 'nao').map(g => {
      const last = S.posts.filter(x => x.groupId === g.id && activePost(x) && x.date <= date).map(x => x.date).sort().pop() || '0000';
      return { g, last };
    }).sort((a, b) => a.last.localeCompare(b.last) || (ACT_RANK[a.g.activity] ?? 2) - (ACT_RANK[b.g.activity] ?? 2) || (Number(b.g.members) || 0) - (Number(a.g.members) || 0));
    for (const { g } of groups) {
      if (new Set(postsOn(date).map(x => x.groupId)).size >= cap) break;
      if (postsOn(date).some(x => x.groupId === g.id)) continue;
      const dayProducts = postsOn(date).map(x => x.productId);
      const uses = id => dayProducts.filter(x => x === id).length;
      const sug = suggestionsFor(g, 50).sort((a, b) => uses(a.p.id) - uses(b.p.id) || b.s - a.s || a.n - b.n);
      for (const { p } of sug) {
        const post = { id: uid(), type: 'produto', groupId: g.id, productId: p.id, date, time: g.time || '', status: 'planejado', created: Date.now() };
        post.text = genText(p, { avoid: postsOn(date).map(x => x.text) });
        const c = check(post);
        if (!c.errors.length && !c.warns.some(w => w.includes('já foi (ou será)') || w.includes('grupos nesse dia'))) { S.posts.push(post); added++; break; }
      }
    }
  }
  const noMatch = S.groups.filter(g => g.status === 'ativo' && g.affiliate !== 'nao' && !suggestionsFor(g, 1).length);
  if (noMatch.length) notes.push(`Sem produto com nicho combinando: ${noMatch.map(g => g.name).join(', ')}.`);
  const noAff = S.groups.filter(g => g.status === 'ativo' && g.affiliate === 'nao');
  if (noAff.length) notes.push(`Não entram no planejamento (não aceitam link): ${noAff.map(g => g.name).join(', ')}.`);
  save();
  return { added, notes };
}

/* ---------- UI básica ---------- */
let toastT;
function toast(msg, ms = 2600) {
  const t = $('#toast');
  // com a janela aberta, o aviso precisa estar dentro dela; fora, fica escondido atrás
  const host = sheet.open ? sheet : document.body;
  if (t.parentNode !== host) host.appendChild(t);
  t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}
const sheet = $('#sheet');
sheet.addEventListener('close', () => document.body.appendChild($('#toast')));
function openSheet(title, html, onReady) {
  $('#sheetBody').innerHTML = `<div class="sheethead"><h2>${esc(title)}</h2><button class="x" data-act="close" aria-label="Fechar">×</button></div>${html}`;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  if (onReady) onReady($('#sheetBody'));
}
function closeSheet() { if (sheet.open) sheet.close(); }
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
function confirmBox(msg) { return window.confirm(msg); }
const chipsHtml = (list, cls = '') => list.length ? `<div class="chips">${list.map(t => `<span class="chip ${cls}">${esc(t)}</span>`).join('')}</div>` : '';
const exBadge = x => x && x.isExample ? '<span class="ex">EXEMPLO</span>' : '';
const thumb = p => p && p.image ? `<img class="thumb" src="${esc(p.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'thumb',textContent:'🛍️'}))">` : `<div class="thumb">${p ? '🛍️' : '📣'}</div>`;
function daysPicker(name, sel) {
  return `<div class="days">${[1, 2, 3, 4, 5, 6, 0].map(d => `<label><input type="checkbox" name="${name}" value="${d}" ${sel.includes(d) ? 'checked' : ''}><span>${DAYS[d]}</span></label>`).join('')}</div>`;
}
function seg(name, opts, val, disabled) {
  return `<div class="seg">${Object.entries(opts).map(([k, v]) => `<label><input type="radio" name="${name}" value="${k}" ${String(val) === k ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span>${esc(v)}</span></label>`).join('')}</div>`;
}
const options = (opts, val) => Object.entries(opts).map(([k, v]) => `<option value="${k}" ${String(val) === k ? 'selected' : ''}>${esc(v)}</option>`).join('');
function formData(form) {
  const o = {};
  new FormData(form).forEach((v, k) => { if (k in o) { if (!Array.isArray(o[k])) o[k] = [o[k]]; o[k].push(v); } else o[k] = v; });
  return o;
}
const arr = v => v == null ? [] : Array.isArray(v) ? v : [v];
const sumRes = l => l.reduce((a, x) => ({ n: a.n + 1, c: a.c + (+x.clicks || 0), v: a.v + (+x.sales || 0), m: a.m + (+x.commission || 0) }), { n: 0, c: 0, v: 0, m: 0 });

/* ---------- Roteador ---------- */
const VIEWS = {};
let route = { name: 'hoje', arg: null };
function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name, arg] = h.split('/');
  route = { name: VIEWS[name] ? name : 'hoje', arg: arg || null };
}
function render(keepScroll) {
  parseRoute();
  $$('#tabbar a').forEach(a => a.classList.toggle('on', a.dataset.tab === route.name));
  $('#view').innerHTML = VIEWS[route.name](route.arg);
  if (!keepScroll) window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => { closeSheet(); render(); });

/* ---------- Cartão de post ---------- */
function postCard(x, opts = {}) {
  const g = G(x.groupId), p = x.productId ? P(x.productId) : null;
  const st = x.status === 'publicado' ? '<span class="chip ok">✓ Publicado</span>' : x.status === 'pulado' ? '<span class="chip">Pulado</span>' : x.date < today() ? '<span class="chip bad">Atrasado</span>' : '<span class="chip pri">Planejado</span>';
  const res = x.status === 'publicado' && (x.clicks || x.sales || x.commission) ? `<div class="small muted">${x.clicks || 0} cliques · ${x.sales || 0} vendas · ${brl(x.commission || 0)}</div>` : '';
  const full = opts.full && x.status === 'planejado';
  return `<div class="card post ${x.status === 'publicado' ? 'done' : ''}">
    <div class="row">${thumb(p)}<div class="grow">
      <div class="row between"><strong class="ellipsis">${esc(g ? g.name : '(grupo apagado)')}</strong>${st}</div>
      <div class="small muted ellipsis">${x.type === 'convite' ? '📣 Convite pro canal' : esc(p ? p.name : '(produto apagado)')}${opts.showDate ? ' · ' + dayLabel(x.date) : ''}${x.time ? ' · ' + esc(x.time) : ''}</div>${res}
    </div></div>
    ${full ? `<div class="txt">${esc(x.text)}</div><div class="btns">
      <button class="btn" data-act="copyopen" data-id="${x.id}">📋 Copiar e abrir grupo</button>
      <button class="btn sec" data-act="share" data-id="${x.id}">↗ Compartilhar</button>
      <button class="btn ok" data-act="published" data-id="${x.id}">✓ Marcar publicado</button>
      <button class="btn ghost" data-act="post" data-id="${x.id}">Editar / outro texto</button></div>` :
      `<div class="btns one"><button class="btn ghost sm" data-act="post" data-id="${x.id}">${x.status === 'publicado' ? 'Ver / anotar resultados' : 'Abrir'}</button></div>`}
  </div>`;
}

/* ---------- HOJE ---------- */
VIEWS.hoje = () => {
  const t = today(), cap = Number(S.settings.dailyCap) || 4;
  const todays = S.posts.filter(x => x.date === t && x.status !== 'pulado').sort((a, b) => (a.status === 'publicado') - (b.status === 'publicado') || (a.time || '').localeCompare(b.time || ''));
  const late = S.posts.filter(x => x.date < t && x.status === 'planejado').sort((a, b) => a.date.localeCompare(b.date));
  const used = new Set(todays.map(x => x.groupId)).size;
  const done = todays.filter(x => x.status === 'publicado').length;
  let h = `<h1>Hoje, ${fmtDate(t)}</h1>`;
  if (!S.products.length || !S.groups.length) {
    h += `<div class="card"><h3>Comece por aqui</h3><ol class="list-plain">
      <li>${S.products.length ? '✅' : '⬜'} Cadastre seus <a class="link" href="#/produtos">produtos</a> com o link de afiliado.</li>
      <li>${S.groups.length ? '✅' : '⬜'} Cadastre os <a class="link" href="#/grupos">grupos</a> e as regras de cada um.</li>
      <li>⬜ Na <a class="link" href="#/fila">Fila</a>, toque em "Planejar automático".</li>
      <li>⬜ Volte aqui todo dia e publique em 1 toque.</li></ol>
      <p class="small muted">Quer ver como fica? Em <a class="link" href="#/ajustes">Ajustes</a> dá pra criar um exemplo e apagar depois.</p></div>`;
  }
  const lb = S.settings.lastBackup;
  if ((S.products.length + S.groups.length) > 3 && (!lb || Date.now() - lb > 7 * 864e5))
    h += `<div class="alert">💾 ${lb ? 'Último backup há mais de 7 dias.' : 'Você ainda não fez backup.'} Os dados ficam só neste celular. <a class="link" href="#/ajustes">Fazer backup</a></div>`;
  h += `<div class="card"><div class="row between"><strong>Grupos hoje</strong><span>${used} de ${cap}</span></div>
    <div class="bar ${used > cap ? 'bad' : used === cap ? 'warn' : ''}"><i style="width:${Math.min(100, used / cap * 100)}%"></i></div>
    <p class="small muted">${done} publicado(s) · limite de segurança: ${cap} grupos por dia</p></div>`;
  if (late.length) {
    h += `<h2>Atrasados (${late.length})</h2><div class="alert">Posts de dias que já passaram. Traga pra hoje (se couber nas regras) ou pule.</div>
      <div class="btns"><button class="btn sec" data-act="lateToday">Trazer pra hoje</button><button class="btn ghost" data-act="lateSkip">Pular atrasados</button></div>`;
    h += late.slice(0, 10).map(x => postCard(x, { showDate: true })).join('');
  }
  h += `<h2>Pra publicar hoje</h2>`;
  if (!todays.length) h += `<div class="empty"><div class="big">🗓️</div><p>Nada planejado pra hoje.</p><button class="btn" data-act="plan">Planejar próximos ${S.settings.planDays || 7} dias</button></div>`;
  else h += todays.map(x => postCard(x, { full: true })).join('');
  return h;
};

/* ---------- FILA ---------- */
let filaTab = 'proximos';
VIEWS.fila = () => {
  const t = today();
  let list;
  if (filaTab === 'proximos') list = S.posts.filter(x => x.status === 'planejado' && x.date >= t);
  else if (filaTab === 'publicados') list = S.posts.filter(x => x.status === 'publicado');
  else list = S.posts.filter(x => x.status === 'pulado' || (x.status === 'planejado' && x.date < t));
  list.sort((a, b) => filaTab === 'proximos' ? a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '') : b.date.localeCompare(a.date));
  let h = `<h1>Fila de publicações</h1>
    <div class="btns"><button class="btn" data-act="plan">⚡ Planejar automático</button><button class="btn sec" data-act="newpost">+ Post manual</button></div>
    <p class="small muted">O planejamento respeita os dias e limites de cada grupo, o limite de ${S.settings.dailyCap} grupos por dia e não repete texto no mesmo dia.</p>
    <div class="tabs">${[['proximos', 'Próximos'], ['publicados', 'Publicados'], ['outros', 'Atrasados / pulados']].map(([k, v]) => `<button class="${filaTab === k ? 'on' : ''}" data-act="filaTab" data-id="${k}">${v}</button>`).join('')}</div>`;
  if (!list.length) return h + `<div class="empty"><div class="big">📭</div><p>Nada aqui ainda.</p></div>`;
  const byDay = {};
  list.forEach(x => (byDay[x.date] = byDay[x.date] || []).push(x));
  const cap = Number(S.settings.dailyCap) || 4;
  Object.keys(byDay).forEach(d => {
    const n = new Set(postsOn(d).map(x => x.groupId)).size;
    const lbl = dayLabel(d);
    h += `<div class="daybox"><div class="dayhead"><span>${esc(lbl)}${lbl !== fmtDate(d) ? ' · ' + fmtDate(d) : ''}</span>${filaTab === 'proximos' ? `<span class="chip ${n > cap ? 'bad' : n === cap ? 'warn' : ''}">${n}/${cap} grupos</span>` : ''}</div>${byDay[d].map(x => postCard(x)).join('')}</div>`;
  });
  if (filaTab === 'proximos') h += `<button class="btn danger block" data-act="clearPlanned">Apagar todos os planejados futuros</button>`;
  return h;
};

/* ---------- PRODUTOS ---------- */
let prodQ = '';
VIEWS.produtos = () => {
  const q = norm(prodQ);
  const list = S.products.filter(p => !q || norm(p.name + ' ' + p.tags + ' ' + STORES[p.store]).includes(q)).sort((a, b) => (b.created || 0) - (a.created || 0));
  let h = `<h1>Produtos <span class="muted small">(${S.products.length})</span></h1>
    <input class="search" type="search" placeholder="Buscar produto ou nicho…" value="${esc(prodQ)}" data-input="prodQ">`;
  if (!S.products.length) h += `<div class="empty"><div class="big">🛍️</div><p>Nenhum produto ainda.<br>Toque em "+ Produto" pra cadastrar o primeiro.</p></div>`;
  else if (!list.length) h += `<div class="empty"><p>Nada encontrado.</p></div>`;
  h += list.map(p => {
    const nG = S.groups.filter(g => g.status === 'ativo' && g.affiliate !== 'nao' && matchScore(p, g) > 0).length;
    return `<div class="card tap" data-act="product" data-id="${p.id}"><div class="row">${thumb(p)}<div class="grow">
      <strong class="ellipsis" style="display:block">${esc(p.name)}${exBadge(p)}</strong>
      <div class="small muted">${esc(brl(p.price) || 'sem preço')} · ${esc(STORES[p.store] || '')}${p.voltage && p.voltage !== 'na' ? ' · ' + esc(VOLT[p.voltage]) : ''}</div>
      ${chipsHtml(tagsOf(p.tags).slice(0, 4))}
      ${p.voltage === '127' ? '<div class="small" style="color:var(--bad)">127V: não será divulgado</div>' : `<div class="small" style="color:${nG ? 'var(--muted)' : 'var(--warn)'}">${nG ? nG + ' grupo(s) combinam' : 'Nenhum grupo combina com o nicho'}</div>`}
    </div></div></div>`;
  }).join('');
  return h + `<button class="btn fab" data-act="editProduct">+ Produto</button>`;
};
function productForm(p) {
  p = p || { store: 'shopee', voltage: 'na' };
  openSheet(p.id ? 'Editar produto' : 'Novo produto', `<form id="fProd" autocomplete="off">
    ${p.shared ? '<div class="alert">Confira o link: ele só gera comissão se foi criado na sua conta de afiliado. O link comum da loja não conta.</div>' : ''}
    <label>Nome do produto *</label><input name="name" required value="${esc(p.name)}" placeholder="Ex.: Air fryer 4L">
    <label>Nicho / categoria <span class="hint">separe por vírgula: cozinha, casa, pet…</span></label><input name="tags" value="${esc(p.tags)}" placeholder="cozinha, casa">
    <div class="grid2"><div><label>Preço (R$)</label><input name="price" inputmode="decimal" value="${esc(numIn(p.price))}" placeholder="199,90"></div>
    <div><label>Loja</label><select name="store">${options(STORES, p.store)}</select></div></div>
    <label>Link de afiliado *</label><input name="link" type="url" inputmode="url" required value="${esc(p.link)}" placeholder="https://…">
    <label>Link da imagem <span class="hint">foto real do anúncio (toque e segure na foto › copiar endereço)</span></label><input name="image" type="url" inputmode="url" value="${esc(p.image)}" placeholder="https://…jpg">
    <label>Voltagem <span class="hint">eletrônicos: só 220V ou bivolt</span></label>${seg('voltage', VOLT, p.voltage || 'na')}
    <label>Frase de destaque <span class="hint">opcional, entra em alguns textos</span></label><input name="pitch" value="${esc(p.pitch)}" placeholder="Ex.: cabe 4 litros, ótimo pra família">
    <label>Observações internas</label><textarea name="notes" placeholder="Só você vê">${esc(p.notes)}</textarea>
    <div class="alert info small">Todo texto gerado sai com <b>#publi</b> visível. Use preço real do anúncio, sem "desconto" inventado.</div>
    <div class="btns ${p.id ? '' : 'one'}">${p.id ? `<button type="button" class="btn danger" data-act="delProduct" data-id="${p.id}">Apagar</button>` : ''}<button class="btn" type="submit">Salvar</button></div>
  </form>`, b => {
    $('#fProd', b).addEventListener('submit', e => {
      e.preventDefault();
      const d = formData(e.target);
      if (d.voltage === '127' && !confirmBox('Produto 127V não será divulgado (regra: só 220V ou bivolt). Salvar assim mesmo?')) return;
      const o = Object.assign(p.id ? P(p.id) : { id: uid(), created: Date.now() }, {
        name: d.name.trim(), tags: d.tags.trim(), price: num(d.price), store: d.store, link: cleanUrl(d.link), image: cleanUrl(d.image),
        voltage: d.voltage || 'na', pitch: d.pitch.trim(), notes: d.notes.trim()
      });
      if (!p.id) S.products.push(o);
      save(); toast('Produto salvo'); render(true);
      productDetail(o.id);
    });
  });
}
function productDetail(id) {
  const p = P(id); if (!p) return;
  const groups = S.groups.filter(g => g.status === 'ativo' && g.affiliate !== 'nao').map(g => ({ g, s: matchScore(p, g) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
  const tot = sumRes(S.posts.filter(x => x.productId === id && x.status === 'publicado'));
  openSheet(p.name, `<div class="card"><div class="row">${thumb(p)}<div class="grow">
      <div><b>${esc(brl(p.price) || 'Sem preço')}</b> ${esc(STORE_PREP[p.store] || '')} ${exBadge(p)}</div>
      <div class="small muted">${esc(VOLT[p.voltage] || '')}</div>${chipsHtml(tagsOf(p.tags))}</div></div>
      ${p.link ? `<a class="link small" href="${esc(p.link)}" target="_blank" rel="noopener">${esc(p.link)}</a>` : '<div class="alert bad">Sem link de afiliado.</div>'}
      ${p.image ? `<p class="small"><a class="link" href="${esc(p.image)}" target="_blank" rel="noopener">Abrir imagem</a> <span class="muted">(toque e segure pra salvar e anexar no post)</span></p>` : ''}
      ${p.notes ? `<p class="small muted">📝 ${esc(p.notes)}</p>` : ''}
      <div class="small muted">${tot.n} publicação(ões) · ${tot.c} cliques · ${tot.v} vendas · ${brl(tot.m)}</div></div>
    <h3>Grupos que combinam</h3>
    ${p.voltage === '127' ? '<div class="alert bad">Produto 127V não é divulgado.</div>' : groups.length ? groups.map(({ g }) => `<div class="card"><div class="row between"><div class="grow"><strong class="ellipsis" style="display:block">${esc(g.name)}</strong><span class="small muted">Afiliado: ${esc(AFF[g.affiliate])} · ${g.maxWeek ? g.maxWeek + ' por semana' : 'sem limite semanal'}</span></div>
      <button class="btn sm" data-act="schedule" data-g="${g.id}" data-p="${p.id}">Agendar</button></div></div>`).join('')
      : '<p class="muted small">Nenhum grupo ativo com nicho parecido. Ajuste os nichos do produto ou dos grupos.</p>'}
    <div class="btns"><button class="btn sec" data-act="previewText" data-id="${p.id}">Ver texto exemplo</button><button class="btn ghost" data-act="editProduct" data-id="${p.id}">Editar</button></div>`);
}

/* ---------- GRUPOS ---------- */
let grpQ = '', grpF = 'todos';
VIEWS.grupos = () => {
  const q = norm(grpQ);
  const list = S.groups.filter(g => (grpF === 'todos' || g.status === grpF) && (!q || norm(g.name + ' ' + g.tags).includes(q)))
    .sort((a, b) => (a.status === 'ativo' ? 0 : 1) - (b.status === 'ativo' ? 0 : 1) || a.name.localeCompare(b.name));
  let h = `<h1>Grupos <span class="muted small">(${S.groups.length})</span></h1>
    <input class="search" type="search" placeholder="Buscar grupo ou nicho…" value="${esc(grpQ)}" data-input="grpQ">
    <div class="tabs">${[['todos', 'Todos'], ...Object.entries(GSTATUS)].map(([k, v]) => `<button class="${grpF === k ? 'on' : ''}" data-act="grpF" data-id="${k}">${v}</button>`).join('')}</div>
    <div class="btns one" style="margin:0 0 10px"><button class="btn sec" data-act="findGroups">🔎 Encontrar grupos novos</button></div>`;
  if (!list.length) h += `<div class="empty"><div class="big">👥</div><p>${S.groups.length ? 'Nenhum grupo nesse filtro.' : 'Nenhum grupo ainda.<br>Toque em "+ Grupo".'}</p></div>`;
  const ws = weekStart(today()), we = addDays(ws, 6);
  h += list.map(g => {
    const wk = S.posts.filter(x => x.groupId === g.id && activePost(x) && x.date >= ws && x.date <= we).length;
    const affCls = g.affiliate === 'sim' ? 'ok' : g.affiliate === 'nao' ? 'bad' : 'warn';
    return `<div class="card tap" data-act="group" data-id="${g.id}"><div class="row between"><strong class="ellipsis grow">${esc(g.name)}${exBadge(g)}</strong>
      <span class="chip ${g.status === 'ativo' ? 'ok' : g.status === 'fora' ? 'bad' : 'warn'}">${esc(GSTATUS[g.status])}</span></div>
      <div class="small muted">${g.members ? Number(g.members).toLocaleString('pt-BR') + ' membros · ' : ''}atividade ${esc((ACT[g.activity] || '').toLowerCase())} · ${wk}${g.maxWeek ? '/' + g.maxWeek : ''} post(s) nesta semana</div>
      <div class="chips"><span class="chip ${affCls}">Afiliado: ${esc(AFF[g.affiliate])}</span>${g.allowsInvite ? '<span class="chip ok">Aceita convite</span>' : ''}${tagsOf(g.tags).slice(0, 3).map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div></div>`;
  }).join('');
  return h + `<button class="btn fab" data-act="editGroup">+ Grupo</button>`;
};
function groupForm(g) {
  if (!g || !g.id) g = Object.assign({ status: 'ativo', activity: 'nsei', affiliate: 'sim', days: [0, 1, 2, 3, 4, 5, 6], affDays: [], maxWeek: 2, maxDay: 1, allowsInvite: false }, g);
  openSheet(g.id ? 'Editar grupo' : 'Novo grupo', `<form id="fGrp" autocomplete="off">
    <label>Link do grupo no Facebook *</label><input name="url" type="url" inputmode="url" required value="${esc(g.url)}" placeholder="https://facebook.com/groups/…">
    <label>Nome do grupo *</label><input name="name" required value="${esc(g.name)}" placeholder="Ex.: Achadinhos Cozinha Juazeiro">
    <label>Nichos <span class="hint">separe por vírgula. Use "geral" se aceita de tudo</span></label><input name="tags" value="${esc(g.tags)}" placeholder="cozinha, casa">
    <div class="grid2"><div><label>Membros</label><input name="members" inputmode="numeric" value="${esc(g.members)}" placeholder="12000"></div>
    <div><label>Situação</label><select name="status">${options(GSTATUS, g.status)}</select></div></div>
    <label>Atividade do grupo</label>${seg('activity', ACT, g.activity)}
    <label>Regras do grupo <span class="hint">cole aqui o texto das regras</span></label><textarea name="rules" placeholder="Ex.: Divulgação só aos sábados…">${esc(g.rules)}</textarea>
    <label>Aceita link de afiliado?</label>${seg('affiliate', AFF, g.affiliate)}
    <div id="affDaysBox" class="${g.affiliate === 'dias' ? '' : 'hidden'}"><label>Dias em que aceita link</label>${daysPicker('affDays', g.affDays || [])}</div>
    <label>Dias em que dá pra postar</label>${daysPicker('days', g.days || [])}
    <div class="grid2"><div><label>Máx. por semana</label><input name="maxWeek" inputmode="numeric" value="${esc(g.maxWeek)}" placeholder="2"></div>
    <div><label>Máx. por dia</label><input name="maxDay" inputmode="numeric" value="${esc(g.maxDay)}" placeholder="1"></div></div>
    <label>Melhor horário <span class="hint">opcional</span></label><input name="time" type="time" value="${esc(g.time)}">
    <div class="switch">Permite convite pro WhatsApp/Telegram<input type="checkbox" name="allowsInvite" ${g.allowsInvite ? 'checked' : ''}></div>
    <label>Anotações</label><textarea name="notes" placeholder="Ex.: admin é a Maria, aprova em 1 dia">${esc(g.notes)}</textarea>
    <div class="btns ${g.id ? '' : 'one'}">${g.id ? `<button type="button" class="btn danger" data-act="delGroup" data-id="${g.id}">Apagar</button>` : ''}<button class="btn" type="submit">Salvar</button></div>
  </form>`, b => {
    const f = $('#fGrp', b);
    f.addEventListener('change', () => $('#affDaysBox', b).classList.toggle('hidden', f.affiliate.value !== 'dias'));
    f.addEventListener('submit', e => {
      e.preventDefault();
      const d = formData(f);
      const days = arr(d.days).map(Number), affDays = arr(d.affDays).map(Number);
      if (!days.length) return toast('Marque pelo menos um dia pra postar.');
      if (d.affiliate === 'dias' && !affDays.length) return toast('Marque os dias em que o grupo aceita link.');
      const url = cleanUrl(d.url);
      const dup = S.groups.find(x => x.id !== g.id && x.url && sameUrl(x.url, url));
      if (dup && !confirmBox(`Já existe um grupo com esse link: "${dup.name}". Salvar mesmo assim?`)) return;
      const o = Object.assign(g.id ? G(g.id) : { id: uid(), created: Date.now() }, {
        url, name: d.name.trim(), tags: d.tags.trim(), members: num(d.members), status: d.status, activity: d.activity || 'nsei',
        rules: d.rules.trim(), affiliate: d.affiliate || 'sim', affDays, days, maxWeek: num(d.maxWeek) || '', maxDay: num(d.maxDay) || '',
        time: d.time || '', allowsInvite: !!d.allowsInvite, notes: d.notes.trim()
      });
      if (!g.id) S.groups.push(o);
      save(); toast('Grupo salvo'); render(true);
      groupDetail(o.id);
    });
  });
}
function groupDetail(id) {
  const g = G(id); if (!g) return;
  const sug = suggestionsFor(g, 6);
  const tot = sumRes(S.posts.filter(x => x.groupId === id && x.status === 'publicado'));
  const next = S.posts.filter(x => x.groupId === id && x.status === 'planejado' && x.date >= today()).sort((a, b) => a.date.localeCompare(b.date));
  const canProd = g.affiliate !== 'nao';
  openSheet(g.name, `<div class="card">
      <div class="chips"><span class="chip">${esc(GSTATUS[g.status])}</span><span class="chip">Afiliado: ${esc(AFF[g.affiliate])}${g.affiliate === 'dias' ? ' (' + (g.affDays || []).map(d => DAYS[d]).join(', ') + ')' : ''}</span>${g.allowsInvite ? '<span class="chip ok">Aceita convite</span>' : '<span class="chip">Sem convite</span>'}${exBadge(g)}</div>
      <p class="small">📅 Dias: ${(g.days || []).map(d => DAYS[d]).join(', ') || '—'} · Máx. ${g.maxWeek || '∞'} por semana, ${g.maxDay || '∞'} por dia${g.time ? ' · melhor horário ' + esc(g.time) : ''}</p>
      <p class="small muted">${g.members ? Number(g.members).toLocaleString('pt-BR') + ' membros · ' : ''}atividade ${esc((ACT[g.activity] || '').toLowerCase())}${chipsHtml(tagsOf(g.tags))}</p>
      ${g.rules ? `<details><summary class="small"><b>Regras do grupo</b></summary><p class="small" style="white-space:pre-wrap">${esc(g.rules)}</p></details>` : '<p class="small muted">Regras não cadastradas.</p>'}
      ${g.notes ? `<p class="small muted">📝 ${esc(g.notes)}</p>` : ''}
      <p class="small muted">${tot.n} publicação(ões) · ${tot.c} cliques · ${tot.v} vendas · ${brl(tot.m)}</p>
      <div class="btns"><a class="btn sec" href="${esc(g.url)}" target="_blank" rel="noopener">Abrir grupo</a><button class="btn ghost" data-act="editGroup" data-id="${g.id}">Editar</button></div></div>
    ${next.length ? `<h3>Próximos posts</h3>${next.slice(0, 5).map(x => postCard(x, { showDate: true })).join('')}` : ''}
    <h3>Produtos sugeridos</h3>
    ${!canProd ? '<p class="small muted">Esse grupo não aceita link de afiliado. Participe, ajude e (se a regra deixar) convide pro seu canal.</p>' :
      sug.length ? sug.map(({ p, n }) => `<div class="card"><div class="row">${thumb(p)}<div class="grow"><strong class="ellipsis" style="display:block">${esc(p.name)}</strong><span class="small muted">${esc(brl(p.price))} · ${n ? 'já usado ' + n + 'x aqui' : 'nunca postado aqui'}</span></div>
        <button class="btn sm" data-act="schedule" data-g="${g.id}" data-p="${p.id}">Agendar</button></div></div>`).join('')
      : '<p class="small muted">Nenhum produto com nicho parecido. Confira os nichos do grupo e dos produtos.</p>'}
    ${g.allowsInvite ? `<div class="btns one"><button class="btn sec" data-act="schedule" data-g="${g.id}" data-type="convite">📣 Agendar convite pro meu canal</button></div>` : ''}`);
}

/* ---------- Encontrar grupos (abre a busca do próprio Facebook) ---------- */
const searchUrl = q => 'https://www.facebook.com/search/groups/?q=' + encodeURIComponent(q);
function searchTerms(city) {
  const count = {};
  S.products.filter(productOk).forEach(p => tagsOf(p.tags).forEach(t => { count[t] = (count[t] || 0) + 1; }));
  const niches = Object.keys(count).sort((a, b) => count[b] - count[a]).slice(0, 6);
  const terms = ['achadinhos', 'promoções e ofertas'].concat(...niches.map(n => ['achadinhos ' + n, 'promoções ' + n]));
  return city ? [...terms.slice(0, 2).map(t => t + ' ' + city), 'compra e venda ' + city, ...terms] : terms;
}
function findGroups() {
  const linksHtml = city => searchTerms(city).map(t => `<a class="btn ghost" href="${esc(searchUrl(t))}" target="_blank" rel="noopener">${esc(t)}</a>`).join('');
  openSheet('Encontrar grupos', `<p class="small">Toque em um termo para abrir a busca de grupos do Facebook.</p>
    <form id="fFind" autocomplete="off"><label>Buscar outro termo</label><div class="row"><input name="q" type="search" required placeholder="Ex.: utilidades domésticas"><button class="btn" type="submit">Buscar</button></div></form>
    <label for="findCity">Sua cidade <span class="hint">opcional, mostra grupos da região</span></label><input id="findCity" value="${esc(S.settings.city)}" placeholder="Ex.: Juazeiro">
    <h3 style="margin-top:16px">Termos sugeridos</h3>
    ${S.products.length ? '' : '<p class="small muted">Cadastre produtos com nicho para receber mais sugestões.</p>'}
    <div class="btns" id="findTerms">${linksHtml(S.settings.city)}</div>
    <div class="alert info small"><b>Achou um grupo bom?</b> Entre, leia as regras e toque em Compartilhar › Mais › Radar Grupos (com o app instalado). Ou copie o link e cadastre aqui.</div>
    <div class="btns one"><button class="btn" data-act="editGroup">+ Cadastrar grupo</button></div>`, b => {
    $('#fFind', b).addEventListener('submit', e => { e.preventDefault(); openExternal(searchUrl(e.target.elements.q.value.trim())); });
    $('#findCity', b).addEventListener('input', e => {
      S.settings.city = e.target.value.trim(); save();
      $('#findTerms', b).innerHTML = linksHtml(S.settings.city);
    });
  });
}

/* ---------- Receber links pelo "Compartilhar" do Android ---------- */
const sameUrl = (a, b) => String(a).replace(/\/+$/, '') === String(b).replace(/\/+$/, '');
function storeOf(host) {
  if (/(^|\.)(amazon\.|amzn\.|a\.co$)/.test(host)) return 'amazon';
  if (/(^|\.)(mercadolivre\.|mercadolibre\.|meli\.)/.test(host)) return 'ml';
  if (/(^|\.)(shopee\.|shp\.ee$)/.test(host)) return 'shopee';
  return 'outra';
}
function parseShared(params) {
  const title = params.get('title') || '', text = params.get('text') || '';
  const found = [params.get('url'), text, title].join(' ').match(/https?:\/\/[^\s<>"]+/i);
  if (!found) return null;
  let u; try { u = new URL(found[0]); } catch (e) { return null; }
  const clean = s => s.replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const name = clean(title) || clean(text), host = u.hostname.toLowerCase();
  if (/(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(host)) {
    const m = u.pathname.match(/^\/groups\/([^/]+)/);
    return { kind: 'group', name, url: m ? 'https://www.facebook.com/groups/' + m[1] : u.href };
  }
  return { kind: 'product', name, url: u.href, store: storeOf(host) };
}
function receiveShared() {
  const params = new URLSearchParams(location.search);
  if (!['title', 'text', 'url'].some(k => params.has(k))) return false;
  const d = parseShared(params);
  history.replaceState(null, '', location.pathname + (d && d.kind === 'group' ? '#/grupos' : '#/produtos'));
  render();
  if (!d) { toast('Não encontrei um link no que foi compartilhado.', 4000); return true; }
  if (d.kind === 'group') {
    const old = S.groups.find(g => sameUrl(g.url, d.url));
    if (old) { groupDetail(old.id); toast('Esse grupo já está cadastrado.'); } else groupForm({ name: d.name, url: d.url });
  } else {
    const old = S.products.find(p => sameUrl(p.link, d.url));
    if (old) { productDetail(old.id); toast('Esse produto já está cadastrado.'); } else productForm({ name: d.name, link: d.url, store: d.store, voltage: 'na', shared: true });
  }
  return true;
}

/* ---------- POST (criar / editar / publicar) ---------- */
function postForm(x) {
  if (!x) return;
  const isNew = !x.id;
  const post = Object.assign({ type: 'produto', status: 'planejado', date: today(), time: '' }, x);
  const groups = S.groups.filter(g => g.status === 'ativo' || g.id === post.groupId).sort((a, b) => a.name.localeCompare(b.name));
  if (!groups.length) { toast('Cadastre um grupo ativo primeiro.'); return; }
  if (!post.groupId) post.groupId = groups[0].id;
  const g0 = G(post.groupId);
  if (isNew && g0 && !post.time) post.time = g0.time || '';
  const prodOpts = gid => {
    const g = G(gid);
    return S.products.filter(p => productOk(p) || p.id === post.productId).map(p => ({ p, s: g ? matchScore(p, g) : 0 })).sort((a, b) => b.s - a.s || a.p.name.localeCompare(b.p.name))
      .map(({ p, s }) => `<option value="${p.id}" ${p.id === post.productId ? 'selected' : ''}>${s > 0 ? '★ ' : ''}${esc(p.name)}${p.isExample ? ' (exemplo)' : ''}</option>`).join('');
  };
  if (post.type === 'produto' && !post.productId) { const s = suggestionsFor(g0, 1)[0]; post.productId = s ? s.p.id : (S.products.find(productOk) || {}).id; }
  if (!post.text) post.text = post.type === 'convite' ? inviteText() : (P(post.productId) ? genText(P(post.productId), { avoid: postsOn(post.date).map(y => y.text) }) : '');
  const locked = post.status !== 'planejado';
  const title = isNew ? 'Novo post' : post.status === 'publicado' ? 'Post publicado' : post.status === 'pulado' ? 'Post pulado' : 'Post planejado';
  openSheet(title, `<form id="fPost" autocomplete="off">
    <label>Grupo</label><select name="groupId" ${locked ? 'disabled' : ''}>${groups.map(g => `<option value="${g.id}" ${g.id === post.groupId ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
    <label>Tipo</label>${seg('type', { produto: 'Produto', convite: 'Convite pro canal' }, post.type, locked)}
    <div id="prodBox" class="${post.type === 'convite' ? 'hidden' : ''}"><label>Produto <span class="hint">★ = combina com o grupo</span></label><select name="productId" ${locked ? 'disabled' : ''}>${prodOpts(post.groupId) || '<option value="">(cadastre um produto)</option>'}</select></div>
    <div class="grid2"><div><label>Dia</label><input type="date" name="date" value="${post.date}" ${locked ? 'disabled' : ''}></div><div><label>Horário</label><input type="time" name="time" value="${esc(post.time)}" ${locked ? 'disabled' : ''}></div></div>
    <label>Texto do post <span class="hint">${locked ? '' : 'pode editar à vontade'}</span></label>
    <textarea name="text" rows="9" ${locked ? 'readonly' : ''}>${esc(post.text)}</textarea>
    ${!locked ? `<div class="row wrap" style="margin-top:8px"><select name="tpl" style="flex:1;min-width:150px"><option value="">Estilo aleatório</option>${TEMPLATES.map(t => `<option value="${t.id}">${esc(t.nome)}</option>`).join('')}</select><button type="button" class="btn sec" id="btnRegen">🔄 Outro texto</button></div>` : ''}
    <div id="checkBox"></div>
    ${post.status === 'publicado' ? `<h3 style="margin-top:16px">Resultados <span class="hint">veja nos relatórios da Amazon / ML / Shopee</span></h3>
      <div class="grid2"><div><label>Cliques</label><input name="clicks" inputmode="numeric" value="${esc(post.clicks)}"></div><div><label>Vendas</label><input name="sales" inputmode="numeric" value="${esc(post.sales)}"></div></div>
      <label>Comissão (R$)</label><input name="commission" inputmode="decimal" value="${esc(numIn(post.commission))}" placeholder="0,00">
      <p class="small muted">Publicado em ${post.publishedAt ? new Date(post.publishedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : fmtDate(post.date)}</p>
      <div class="btns"><button type="button" class="btn ghost" data-act="unpublish" data-id="${post.id}">Desfazer publicado</button><button class="btn" type="submit">Salvar resultados</button></div>
      <div class="btns one"><button type="button" class="btn sec" data-act="copyonly" data-id="${post.id}">📋 Copiar texto de novo</button></div>` : ''}
    ${post.status === 'planejado' ? `${isNew ? '' : `<div class="btns"><button type="button" class="btn" data-act="copyopen" data-id="${post.id}">📋 Copiar e abrir grupo</button><button type="button" class="btn sec" data-act="share" data-id="${post.id}">↗ Compartilhar</button></div>`}
      <div class="btns ${isNew ? 'one' : ''}">${isNew ? '' : `<button type="button" class="btn ok" data-act="published" data-id="${post.id}">✓ Marcar publicado</button>`}<button class="btn ${isNew ? '' : 'ghost'}" type="submit">${isNew ? 'Agendar' : 'Salvar alterações'}</button></div>
      ${isNew ? '' : `<div class="btns"><button type="button" class="btn ghost" data-act="skip" data-id="${post.id}">Pular</button><button type="button" class="btn danger" data-act="delPost" data-id="${post.id}">Apagar</button></div>`}` : ''}
    ${post.status === 'pulado' ? `<div class="btns"><button type="button" class="btn sec" data-act="unskip" data-id="${post.id}">Voltar pra fila</button><button type="button" class="btn danger" data-act="delPost" data-id="${post.id}">Apagar</button></div>` : ''}
  </form>`, b => {
    const f = $('#fPost', b);
    const val = n => { const el = f.elements[n]; return el ? el.value : ''; };
    const cur = () => ({ id: post.id, groupId: val('groupId'), type: val('type') || 'produto', productId: val('type') === 'convite' ? null : (val('productId') || null), date: val('date'), time: val('time'), text: val('text') });
    const refresh = () => {
      if (locked) { $('#checkBox', b).innerHTML = ''; return; }
      const c = check(cur(), post.id);
      $('#checkBox', b).innerHTML = c.errors.map(e => `<div class="alert bad">⛔ ${esc(e)}</div>`).join('') + c.warns.map(w => `<div class="alert">⚠️ ${esc(w)}</div>`).join('') + (!c.errors.length && !c.warns.length ? '<div class="alert ok">✓ Dentro das regras do grupo e do limite diário.</div>' : '');
    };
    const regen = () => {
      const c = cur();
      if (c.type === 'convite') f.elements.text.value = inviteText();
      else { const p = P(c.productId); if (p) f.elements.text.value = genText(p, { avoid: postsOn(c.date, post.id).map(y => y.text), template: val('tpl'), not: c.text }); }
      refresh();
    };
    f.addEventListener('change', e => {
      const n = e.target.name;
      if (n === 'groupId') {
        const g = G(val('groupId'));
        if (f.elements.productId) {
          post.productId = val('productId');
          if (isNew && g) { const s = suggestionsFor(g, 1)[0]; if (s) post.productId = s.p.id; }
          f.elements.productId.innerHTML = prodOpts(val('groupId'));
        }
        if (g && (isNew || !val('time'))) f.elements.time.value = g.time || '';
        if (isNew) { regen(); return; }
      }
      if (n === 'type') { $('#prodBox', b).classList.toggle('hidden', val('type') === 'convite'); regen(); return; }
      if (n === 'productId' || n === 'tpl') { regen(); return; }
      refresh();
    });
    f.elements.text.addEventListener('input', refresh);
    const rb = $('#btnRegen', b); if (rb) rb.addEventListener('click', regen);
    refresh();
    f.addEventListener('submit', e => {
      e.preventDefault();
      if (post.status === 'publicado') {
        const o = byId(S.posts, post.id);
        o.clicks = num(val('clicks')); o.sales = num(val('sales')); o.commission = num(val('commission'));
        save(); closeSheet(); toast('Resultados salvos'); render(true); return;
      }
      const c = cur();
      const ch = check(c, post.id);
      if (ch.errors.length) { toast('Não dá pra agendar: ' + ch.errors[0], 4000); return; }
      const w = ch.warns.filter(x => !x.startsWith('Sem #publi'));
      if (w.length && !confirmBox('Atenção:\n• ' + w.join('\n• ') + '\n\nSalvar mesmo assim?')) return;
      c.text = ensurePubli(c.text);
      if (isNew) S.posts.push(Object.assign({}, c, { id: uid(), status: 'planejado', created: Date.now() }));
      else Object.assign(byId(S.posts, post.id), c);
      save(); closeSheet(); toast(isNew ? 'Post agendado pra ' + dayLabel(c.date).toLowerCase() : 'Post atualizado'); render(true);
    });
  });
}

/* ---------- Publicação assistida ---------- */
function setPending(id) {
  try { if (id) localStorage.setItem(KEY_PENDING, JSON.stringify({ id, at: Date.now() })); else localStorage.removeItem(KEY_PENDING); } catch (e) { /* ok */ }
}
// Fica salvo porque o Android pode fechar o app enquanto o Facebook está aberto.
function takePending() {
  let p = null;
  try { p = JSON.parse(localStorage.getItem(KEY_PENDING)); } catch (e) { /* ok */ }
  setPending(null);
  return p && Date.now() - p.at < 12 * 36e5 ? p.id : null;
}
function openExternal(url) {
  const a = document.createElement('a');
  a.href = url; a.target = '_blank'; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
}
function copyText(t) {
  let ok = false;
  try {
    const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    (sheet.open ? sheet : document.body).appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length); ok = document.execCommand('copy'); ta.remove();
  } catch (e) { /* segue pro clipboard API */ }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).catch(() => {});
  return ok;
}
function syncTextFromSheet(id) {
  const f = $('#fPost'); const x = byId(S.posts, id);
  if (f && x && x.status === 'planejado' && f.elements.text && f.elements.text.value.trim() && f.elements.text.value !== x.text) { x.text = f.elements.text.value; save(); }
}
function copyOpen(id) {
  syncTextFromSheet(id);
  const x = byId(S.posts, id), g = x && G(x.groupId); if (!x || !g) return;
  x.text = ensurePubli(x.text); save();
  copyText(x.text);
  setPending(id);
  toast('Texto copiado! No grupo, toque em "Escreva algo…" e cole.', 4000);
  openExternal(g.url);
}
async function sharePost(id) {
  syncTextFromSheet(id);
  const x = byId(S.posts, id); if (!x) return;
  x.text = ensurePubli(x.text); save();
  if (navigator.share) {
    try { await navigator.share({ text: x.text }); askPublished(id); }
    catch (e) { if (e.name !== 'AbortError') { copyText(x.text); toast('Não deu pra compartilhar; texto copiado.'); } }
  } else { copyText(x.text); toast('Compartilhar não disponível aqui. Texto copiado.'); }
}
function markPublished(id) {
  const x = byId(S.posts, id); if (!x) return;
  x.status = 'publicado'; x.publishedAt = Date.now();
  x.date = today();
  setPending(null);
  save(); closeSheet(); toast('✓ Marcado como publicado'); render(true);
}
function askPublished(id) {
  const x = byId(S.posts, id); if (!x || x.status !== 'planejado') return;
  const g = G(x.groupId);
  openSheet('Publicou?', `<p>Conseguiu publicar no grupo <b>${esc(g ? g.name : '')}</b>?</p>
    <div class="btns"><button class="btn ok" data-act="published" data-id="${id}">✓ Sim, publiquei</button><button class="btn ghost" data-act="close">Ainda não</button></div>
    <div class="btns one"><button class="btn sec" data-act="copyopen" data-id="${id}">📋 Copiar e abrir de novo</button></div>
    <p class="small muted">Se o grupo pede aprovação do admin, marque como publicado mesmo assim.</p>`);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const id = takePending();
  if (id) setTimeout(() => askPublished(id), 300);
});

/* ---------- PAINEL ---------- */
let painelPer = 30;
VIEWS.painel = () => {
  const from = painelPer ? addDays(today(), -painelPer + 1) : '0000';
  const pub = S.posts.filter(x => x.status === 'publicado' && x.date >= from);
  const T = sumRes(pub);
  const agg = (key, name) => {
    const m = {};
    pub.forEach(x => { const k = x[key] || '_convite'; (m[k] = m[k] || []).push(x); });
    return Object.entries(m).map(([k, l]) => Object.assign({ k, name: name(k) }, sumRes(l))).sort((a, b) => b.m - a.m || b.v - a.v || b.c - a.c);
  };
  const byG = agg('groupId', k => (G(k) || {}).name || '(apagado)');
  const byP = agg('productId', k => k === '_convite' ? '📣 Convites' : (P(k) || {}).name || '(apagado)');
  const missing = pub.filter(x => x.clicks === undefined || x.clicks === '').length;
  const table = (rows, label) => rows.length ? `<div class="card" style="padding:6px 10px;overflow-x:auto"><table><thead><tr><th>${label}</th><th class="n">Posts</th><th class="n">Cliques</th><th class="n">Vendas</th><th class="n">Comissão</th><th class="n">R$/post</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${esc(r.name)}</td><td class="n">${r.n}</td><td class="n">${r.c}</td><td class="n">${r.v}</td><td class="n">${esc(brl(r.m))}</td><td class="n"><b style="color:${r.m > 0 ? 'var(--ok)' : 'var(--muted)'}">${esc(brl(r.m / r.n))}</b></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">Sem publicações nesse período.</p>';
  const best = byG.filter(r => r.m > 0).slice(0, 3), zero = byG.filter(r => r.n >= 3 && r.c === 0);
  return `<h1>Painel de resultados</h1>
    <div class="tabs">${[[7, '7 dias'], [30, '30 dias'], [90, '90 dias'], [0, 'Tudo']].map(([k, v]) => `<button class="${painelPer === k ? 'on' : ''}" data-act="per" data-id="${k}">${v}</button>`).join('')}</div>
    <div class="stats"><div class="stat"><b>${T.n}</b><span>publicações</span></div><div class="stat"><b>${T.c}</b><span>cliques</span></div><div class="stat"><b>${T.v}</b><span>vendas</span></div></div>
    <div class="card row between"><span>Comissão no período</span><b style="font-size:22px;color:var(--ok)">${esc(brl(T.m))}</b></div>
    ${missing ? `<div class="alert">📝 ${missing} publicação(ões) sem resultado anotado. Abra em Fila › Publicados e preencha cliques, vendas e comissão.</div>` : ''}
    ${best.length ? `<div class="alert ok">🏆 Grupos que mais deram retorno: ${best.map(r => esc(r.name)).join(', ')}.</div>` : ''}
    ${zero.length ? `<div class="alert">🤔 3 ou mais posts e nenhum clique: ${zero.map(r => esc(r.name)).join(', ')}. Vale repensar esses grupos.</div>` : ''}
    <h2>Por grupo</h2>${table(byG, 'Grupo')}
    <h2>Por produto</h2>${table(byP, 'Produto')}
    <p class="small muted">Cliques e vendas vêm dos relatórios de afiliado (Amazon, Mercado Livre, Shopee). Dica: use um ID de rastreio diferente por grupo, quando a loja deixar, pra saber de onde veio cada venda.</p>`;
};

/* ---------- AJUSTES / BACKUP ---------- */
VIEWS.ajustes = () => {
  const st = S.settings;
  const lb = st.lastBackup ? new Date(st.lastBackup).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca';
  const hasEx = S.products.some(p => p.isExample) || S.groups.some(g => g.isExample);
  return `<h1>Ajustes</h1>
  <form id="fSet" class="card" autocomplete="off">
    <h3>Segurança da conta</h3>
    <label>Máximo de grupos por dia <span class="hint">recomendado: 3 a 4</span></label>
    <input name="dailyCap" type="number" min="1" max="20" inputmode="numeric" value="${esc(st.dailyCap)}">
    ${st.dailyCap > 5 ? '<div class="alert bad">Acima de 5 grupos por dia o risco de bloqueio por spam sobe bastante.</div>' : ''}
    <label>Planejar quantos dias de uma vez</label><select name="planDays">${options({ 3: '3 dias', 7: '7 dias', 14: '14 dias' }, st.planDays)}</select>
    <h3 style="margin-top:18px">Meus canais</h3>
    <label>Link do grupo/canal no WhatsApp</label><input name="whatsapp" type="url" inputmode="url" value="${esc(st.whatsapp)}" placeholder="https://chat.whatsapp.com/…">
    <label>Link do canal no Telegram</label><input name="telegram" type="url" inputmode="url" value="${esc(st.telegram)}" placeholder="https://t.me/…">
    <label>Texto do convite <span class="hint">{canais} vira os links acima</span></label><textarea name="inviteTemplate">${esc(st.inviteTemplate)}</textarea>
    <p class="small muted">O convite só pode ser agendado em grupos marcados como "Permite convite".</p>
    <div class="btns one"><button class="btn" type="submit">Salvar ajustes</button></div>
  </form>
  <div class="card"><h3>Backup</h3>
    <p class="small muted">Tudo fica guardado só neste celular, neste navegador. Se limpar os dados do Chrome ou trocar de celular, perde tudo. Faça backup toda semana e guarde no Drive ou mande pra você no WhatsApp.</p>
    <p class="small">Último backup: <b>${esc(lb)}</b></p>
    <div class="btns"><button class="btn" data-act="export">⬇ Baixar backup</button><button class="btn sec" data-act="shareBackup">↗ Enviar backup</button></div>
    <div class="btns one"><label class="btn ghost" style="margin:0">⬆ Restaurar backup<input type="file" id="importFile" accept="application/json,.json" hidden></label></div>
  </div>
  <div class="card"><h3>Exemplo</h3><p class="small muted">Cria 1 produto e 1 grupo marcados como EXEMPLO, pra ver como funciona. Apague depois.</p>
    <div class="btns">${hasEx ? '<button class="btn danger" data-act="delExamples">Apagar exemplos</button>' : '<button class="btn sec" data-act="addExamples">Criar exemplo</button>'}<button class="btn ghost" data-act="installHelp">Como instalar</button></div></div>
  <div class="card"><h3>Regras da operação</h3><ul class="list-plain small">
    <li>#publi sempre visível (o app coloca sozinho).</li><li>Eletrônicos só 220V ou bivolt.</li>
    <li>Nada +18, política, remédio ou pirataria. Sem desconto falso nem promessa de renda.</li>
    <li>Nunca o mesmo texto em vários grupos no mesmo dia.</li><li>Respeite as regras de cada grupo. Quem publica é você, sempre à mão.</li></ul></div>
  <div class="card"><h3>Zona de perigo</h3><div class="btns one"><button class="btn danger" data-act="wipe">Apagar todos os dados</button></div></div>
  <p class="small muted" style="text-align:center">Radar de Grupos v${APP_VERSION} · uso interno Achados e Promoções</p>`;
};
function backupBlob() {
  const data = JSON.stringify({ app: 'radar-grupos', version: APP_VERSION, exportedAt: new Date().toISOString(), data: S }, null, 1);
  return new Blob([data], { type: 'application/json' });
}
const backupName = () => `radar-grupos-backup-${today()}.json`;
function exportBackup() {
  const a = document.createElement('a'); a.href = URL.createObjectURL(backupBlob()); a.download = backupName();
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  S.settings.lastBackup = Date.now(); save(); toast('Backup baixado (pasta Downloads)'); render(true);
}
async function shareBackup() {
  const file = new File([backupBlob()], backupName(), { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Backup Radar de Grupos' }); S.settings.lastBackup = Date.now(); save(); render(true); toast('Backup enviado'); }
    catch (e) { if (e.name !== 'AbortError') exportBackup(); }
  } else exportBackup();
}
function importBackup(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const j = JSON.parse(r.result); const d = j && j.data ? j.data : j;
      if (!d || !Array.isArray(d.products) || !Array.isArray(d.groups)) throw new Error('formato');
      if (!confirmBox(`Restaurar backup com ${d.products.length} produto(s), ${d.groups.length} grupo(s) e ${(d.posts || []).length} post(s)?\n\nIsso SUBSTITUI os dados atuais deste celular.`)) return;
      S = normalizeState(d); save(); toast('Backup restaurado'); go('#/hoje');
    } catch (e) { toast('Arquivo inválido. Escolha um backup do Radar de Grupos (.json).'); }
  };
  r.readAsText(file);
}
function addExamples() {
  const p = { id: uid(), created: Date.now(), isExample: true, name: 'EXEMPLO — Mixer de mão (apague depois)', tags: 'cozinha, casa', price: 99.9, store: 'shopee', link: 'https://exemplo.invalid/link-de-afiliado', image: '', voltage: '220', pitch: 'Bate, tritura e faz vitamina', notes: 'Item de exemplo — não é um produto real.' };
  const g = { id: uid(), created: Date.now(), isExample: true, name: 'EXEMPLO — Grupo de cozinha (apague depois)', url: 'https://www.facebook.com/groups/', tags: 'cozinha, receitas, casa', members: 5000, status: 'ativo', activity: 'media', rules: 'Exemplo de regra: divulgação só aos sábados e domingos, 1 post por semana.', affiliate: 'dias', affDays: [6, 0], days: [6, 0], maxWeek: 1, maxDay: 1, time: '19:00', allowsInvite: false, notes: 'Grupo de exemplo — não é real.' };
  S.products.push(p); S.groups.push(g); save(); toast('Exemplo criado. Veja em Produtos e Grupos.'); render(true);
}
function delExamples() {
  const pids = new Set(S.products.filter(p => p.isExample).map(p => p.id)), gids = new Set(S.groups.filter(g => g.isExample).map(g => g.id));
  S.products = S.products.filter(p => !pids.has(p.id)); S.groups = S.groups.filter(g => !gids.has(g.id));
  S.posts = S.posts.filter(x => !pids.has(x.productId) && !gids.has(x.groupId)); save(); toast('Exemplos apagados'); render(true);
}

/* ---------- Ações (delegação de cliques) ---------- */
const ACTIONS = {
  close: closeSheet,
  editProduct: id => productForm(id ? P(id) : null),
  product: productDetail,
  delProduct: id => {
    const n = S.posts.filter(x => x.productId === id && x.status === 'planejado').length;
    if (!confirmBox('Apagar este produto?' + (n ? `\n${n} post(s) planejado(s) com ele também serão apagados.` : ''))) return;
    S.products = S.products.filter(p => p.id !== id); S.posts = S.posts.filter(x => !(x.productId === id && x.status === 'planejado'));
    save(); closeSheet(); toast('Produto apagado'); render(true);
  },
  editGroup: id => groupForm(id ? G(id) : null),
  group: groupDetail,
  findGroups,
  delGroup: id => {
    if (!confirmBox('Apagar este grupo?\nPosts planejados nele também serão apagados. O histórico de publicados fica.')) return;
    S.groups = S.groups.filter(g => g.id !== id); S.posts = S.posts.filter(x => !(x.groupId === id && x.status === 'planejado'));
    save(); closeSheet(); toast('Grupo apagado'); render(true);
  },
  schedule: (_, el) => {
    const g = G(el.dataset.g), type = el.dataset.type || 'produto';
    const date = nextAllowedDate(g, type);
    if (!date) toast('Esse grupo não tem dia livre nas próximas 4 semanas (limites ou dias). Escolha outro dia.', 4000);
    postForm({ groupId: g.id, productId: el.dataset.p || null, type, date: date || today() });
  },
  newpost: () => postForm({}),
  post: id => postForm(byId(S.posts, id)),
  copyopen: copyOpen,
  copyonly: id => { const x = byId(S.posts, id); copyText(ensurePubli(x.text)); toast('Texto copiado'); },
  share: sharePost, published: markPublished,
  unpublish: id => { const x = byId(S.posts, id); x.status = 'planejado'; delete x.publishedAt; save(); closeSheet(); render(true); },
  skip: id => { byId(S.posts, id).status = 'pulado'; save(); closeSheet(); toast('Post pulado'); render(true); },
  unskip: id => { const x = byId(S.posts, id); x.status = 'planejado'; if (x.date < today()) x.date = today(); save(); closeSheet(); render(true); },
  delPost: id => { if (!confirmBox('Apagar este post?')) return; S.posts = S.posts.filter(x => x.id !== id); save(); closeSheet(); render(true); },
  plan: () => {
    if (!S.groups.some(g => g.status === 'ativo')) return toast('Cadastre pelo menos um grupo ativo.');
    if (!S.products.some(productOk)) return toast('Cadastre pelo menos um produto.');
    const days = Number(S.settings.planDays) || 7;
    const r = autoPlan(days);
    render(true);
    openSheet('Planejamento', `<div class="alert ${r.added ? 'ok' : ''}">${r.added ? `✓ ${r.added} post(s) planejado(s) nos próximos ${days} dias.` : 'Nenhum post novo coube nas regras (dias, limites e nichos dos grupos).'}</div>
      ${r.notes.map(n => `<div class="alert">${esc(n)}</div>`).join('')}
      <p class="small muted">Cada texto saiu diferente. Confira na Fila e edite o que quiser.</p>
      <div class="btns"><button class="btn" data-act="gofila">Ver fila</button><button class="btn ghost" data-act="close">Fechar</button></div>`);
  },
  gofila: () => { closeSheet(); filaTab = 'proximos'; go('#/fila'); },
  filaTab: id => { filaTab = id; render(true); },
  grpF: id => { grpF = id; render(true); },
  per: id => { painelPer = Number(id); render(true); },
  clearPlanned: () => {
    const n = S.posts.filter(x => x.status === 'planejado' && x.date >= today()).length;
    if (!n || !confirmBox(`Apagar ${n} post(s) planejado(s)?`)) return;
    S.posts = S.posts.filter(x => !(x.status === 'planejado' && x.date >= today())); save(); render();
  },
  lateToday: () => {
    let moved = 0, kept = 0;
    S.posts.filter(x => x.status === 'planejado' && x.date < today()).forEach(x => {
      const c = check(Object.assign({}, x, { date: today() }), x.id);
      if (!c.errors.length) { x.date = today(); moved++; } else kept++;
    });
    save(); render(); toast(`${moved} trazido(s) pra hoje${kept ? `, ${kept} não cabem hoje (regras ou limite)` : ''}.`, 4000);
  },
  lateSkip: () => { S.posts.filter(x => x.status === 'planejado' && x.date < today()).forEach(x => { x.status = 'pulado'; }); save(); render(); },
  previewText: id => { const p = P(id); openSheet('Texto exemplo', `<div class="post"><div class="txt">${esc(genText(p))}</div></div><div class="btns"><button class="btn sec" data-act="previewText" data-id="${id}">🔄 Outro</button><button class="btn ghost" data-act="product" data-id="${id}">Voltar</button></div>`); },
  export: exportBackup, shareBackup,
  addExamples, delExamples,
  wipe: () => {
    if (!confirmBox('Apagar TODOS os produtos, grupos e posts deste celular?')) return;
    if (!confirmBox('Tem certeza? Sem backup não tem como recuperar.')) return;
    S = blankState(); save(); go('#/hoje');
  },
  installHelp: () => openSheet('Instalar no celular', `<ol class="list-plain"><li>Abra este link no <b>Chrome</b> do Android.</li><li>Toque nos <b>3 pontinhos</b> (canto de cima).</li><li>Toque em <b>"Adicionar à tela inicial"</b> ou <b>"Instalar app"</b>.</li><li>Pronto: o ícone do Radar aparece junto dos outros apps e abre até sem internet.</li></ol>`)
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = ACTIONS[el.dataset.act]; if (!fn) return;
  e.preventDefault();
  fn(el.dataset.id, el);
});
document.addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.input; if (!k) return;
  if (k === 'prodQ') prodQ = e.target.value;
  if (k === 'grpQ') grpQ = e.target.value;
  const pos = e.target.selectionStart;
  $('#view').innerHTML = VIEWS[route.name](route.arg);
  const n = $(`[data-input="${k}"]`); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) { /* ok */ } }
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'fSet') return;
  e.preventDefault();
  const d = formData(e.target), cap = Math.max(1, Math.min(20, Number(d.dailyCap) || 4));
  if (cap > 5 && !confirmBox(`${cap} grupos por dia é acima do recomendado (até 5). Mais grupos = mais risco de bloqueio. Salvar assim mesmo?`)) return;
  Object.assign(S.settings, { dailyCap: cap, planDays: Number(d.planDays) || 7, whatsapp: cleanUrl(d.whatsapp), telegram: cleanUrl(d.telegram), inviteTemplate: d.inviteTemplate.trim() || DEFAULT_INVITE });
  save(); toast('Ajustes salvos'); render(true);
});
document.addEventListener('change', e => { if (e.target.id === 'importFile' && e.target.files[0]) { importBackup(e.target.files[0]); e.target.value = ''; } });

/* ---------- Instalação / offline ---------- */
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('#btnInstall').classList.remove('hidden'); });
$('#btnInstall').addEventListener('click', async () => { if (!installEvt) return ACTIONS.installHelp(); installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#btnInstall').classList.add('hidden'); });
window.addEventListener('appinstalled', () => { $('#btnInstall').classList.add('hidden'); toast('App instalado!'); });
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
window.addEventListener('storage', e => { if (e.key === KEY) { S = load(); render(true); } });

if (!receiveShared()) {
  render();
  const id = takePending();
  if (id) askPublished(id);
}
