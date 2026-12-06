import { FIREBASE_CONFIG } from './config.js';
import { CATEGORIAS, CAT_POR_ID, categoriaDoItem, sugerirCategoria, normalizar, ehCongelado } from './categorias.js';
import * as nuvem from './nuvem.js';
import { lerImagem, prepararOCR } from './ocr.js';
import { barras, linhas, ligarDicas } from './graficos.js';

// ---------------------------------------------------------------- utilidades
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const brl = (reais) => fmtBRL.format(reais || 0).replace(/ /g, ' ');
const brlC = (centavos) => brl((centavos || 0) / 100);
const centavos = (reais) => Math.round((Number(reais) || 0) * 100);
const fmtNum = (n, casas = 2) => (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas });
const fmtDecimal = (n) => (n == null || n === '' ? '' : (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const MES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function lerValor(txt) {
  if (txt == null) return null;
  let s = String(txt).replace(/[^\d,.-]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\.(?=.*\.)/g, '');
  const v = parseFloat(s);
  return Number.isFinite(v) ? v : null;
}

const PESSOAS = {
  G: { nome: 'Guilherme', cor: 'var(--pessoa-G)' },
  A: { nome: 'Ariane', cor: 'var(--pessoa-A)' },
  P: { nome: 'Pedro', cor: 'var(--pessoa-P)' },
};
const UNIDADES = { un: 'un', kg: 'kg', L: 'L', pct: 'pct', cx: 'cx', dz: 'dz' };

const avatar = (p, peq = true) => (PESSOAS[p] ? `<span class="av${peq ? ' p' : ''}" style="--cor:${PESSOAS[p].cor};background:${PESSOAS[p].cor}" title="Adicionado por ${PESSOAS[p].nome}">${p}</span>` : '');

const subtotal = (i) => (Number(i.preco) || 0) * (Number(i.qtd) || 1);
const textoQtd = (i) => `${fmtNum(i.qtd || 1, 3)} ${UNIDADES[i.un] || 'un'}`;

// ---------------------------------------------------------------- estado
const LS = {
  get: (k, d = null) => {
    try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; }
  },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

const estado = {
  eu: LS.get('lm-eu'),
  itens: [],
  lista: {},
  compras: [],
  precos: [],
  aberto: null,
  fechadas: new Set(LS.get('lm-fechadas', [])),
  aba: 'lista',
  ano: new Date().getFullYear(),
  mesAberto: null,
  carregou: false,
  meta: { fromCache: true, pend: false },
  evolSel: [],
};
const ehPais = () => estado.eu === 'G' || estado.eu === 'A';
const meusItens = () => (estado.eu === 'P' ? estado.itens.filter((i) => i.por === 'P') : estado.itens);

// ---------------------------------------------------------------- configuração / link da família
function b64url(str) {
  return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function deB64url(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return decodeURIComponent(escape(atob(s)));
}
function lerHash() {
  const p = new URLSearchParams(location.hash.replace(/^#/, ''));
  return { l: p.get('l'), c: p.get('c') };
}
function lerCookie() {
  const m = document.cookie.match(/(?:^|; )lm=([^;]+)/);
  if (!m) return {};
  try { return JSON.parse(decodeURIComponent(m[1])); } catch { return {}; }
}
function guardar(cfg, lista) {
  LS.set('lm-cfg', cfg);
  LS.set('lm-lista', lista);
  // cookie: o iPhone copia cookies ao instalar na Tela de Início
  const v = encodeURIComponent(JSON.stringify({ l: lista, c: FIREBASE_CONFIG ? null : b64url(JSON.stringify(cfg)) }));
  document.cookie = `lm=${v}; max-age=${60 * 60 * 24 * 3650}; path=/; SameSite=Lax; Secure`;
}

export function interpretarConfig(txt) {
  if (!txt) return null;
  const s = String(txt);
  try {
    const j = JSON.parse(s);
    if (j && j.apiKey && j.projectId) return j;
  } catch {}
  const cfg = {};
  for (const k of ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId']) {
    const m = new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`).exec(s);
    if (m) cfg[k] = m[1];
  }
  return cfg.apiKey && cfg.projectId ? cfg : null;
}

function linkDaFamilia() {
  const cfg = estado.cfg;
  const base = location.origin + location.pathname.replace(/index\.html$/, '');
  let h = `#l=${estado.listaId}`;
  if (!FIREBASE_CONFIG) h += `&c=${b64url(JSON.stringify(cfg))}`;
  return base + h;
}

function novoIdLista() {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('') + Date.now().toString(36).slice(-4);
}

// ---------------------------------------------------------------- início
async function iniciar() {
  registrarSW();
  const h = lerHash();
  const ck = lerCookie();
  let cfg = FIREBASE_CONFIG;
  if (!cfg && h.c) try { cfg = JSON.parse(deB64url(h.c)); } catch {}
  if (!cfg) cfg = LS.get('lm-cfg');
  if (!cfg && ck.c) try { cfg = JSON.parse(deB64url(ck.c)); } catch {}
  let lista = h.l || LS.get('lm-lista') || ck.l || null;

  if (!cfg) return telaConfigurar();
  estado.cfg = cfg;
  if (!lista) return telaCriarLista();
  estado.listaId = lista;
  guardar(cfg, lista);
  // limpa a configuração da barra de endereço, mantém só a lista
  history.replaceState(null, '', `#l=${lista}`);
  await abrirApp();
}

function telaConfigurar(erro) {
  $('#inicio-status').textContent = 'Primeira vez: conectar a nuvem da família';
  $('#inicio-conteudo').innerHTML = `
    ${erro ? `<div class="aviso laranja">${esc(erro)}</div>` : ''}
    <div class="passo">
      <h2>Já recebeu o link da família?</h2>
      <p>Abra o link que o Guilherme ou a Ariane enviou. Se preferir, cole aqui:</p>
      <div class="com-botao"><input class="entrada" id="colar-link" placeholder="Cole o link da família" /><button class="btn-sec" id="usar-link">Abrir</button></div>
    </div>
    <div class="passo">
      <h2>Criar a nuvem da família (uma vez só)</h2>
      <ol>
        <li>Entre em <b>console.firebase.google.com</b> com uma conta Google e crie um projeto (ex.: <code>lista-mercado</code>). Pode desativar o Analytics.</li>
        <li>No menu <b>Criação → Firestore Database</b>, clique em <b>Criar banco de dados</b> (local <code>southamerica-east1</code>, modo <b>produção</b>).</li>
        <li>Na aba <b>Regras</b> do Firestore, cole as regras do arquivo <code>firestore.rules</code> do projeto e clique em <b>Publicar</b>.</li>
        <li>Em <b>Configurações do projeto → Seus apps</b>, adicione um app <b>Web (&lt;/&gt;)</b> e copie o bloco <code>firebaseConfig</code>.</li>
        <li>Cole o bloco abaixo e toque em <b>Conectar</b>.</li>
      </ol>
      <textarea id="cfg-txt" placeholder="const firebaseConfig = { apiKey: &quot;...&quot;, projectId: &quot;...&quot;, ... };"></textarea>
      <button class="btn largo grande" id="cfg-ok" style="margin-top:12px">Conectar</button>
    </div>`;
  $('#cfg-ok').onclick = () => {
    const cfg = interpretarConfig($('#cfg-txt').value);
    if (!cfg) return telaConfigurar('Não reconheci a configuração. Cole o bloco inteiro do firebaseConfig.');
    estado.cfg = cfg;
    LS.set('lm-cfg', cfg);
    telaCriarLista();
  };
  $('#usar-link').onclick = () => abrirLinkColado($('#colar-link').value);
}

function abrirLinkColado(v) {
  const i = String(v || '').indexOf('#');
  if (i < 0) return toast('Esse não parece o link da família');
  location.hash = v.slice(i + 1);
  location.reload();
}

function telaCriarLista() {
  $('#inicio-status').textContent = 'Nuvem conectada. Falta criar a lista da família.';
  $('#inicio-conteudo').innerHTML = `
    <div class="passo">
      <h2>Criar a lista da família</h2>
      <p>Cria uma lista nova, vazia, na nuvem. Depois é só mandar o link para a Ariane e o Pedro.</p>
      <button class="btn largo grande" id="criar">Criar lista da família</button>
    </div>
    <div class="passo">
      <h2>Já existe uma lista?</h2>
      <div class="com-botao"><input class="entrada" id="colar-link" placeholder="Cole o link da família" /><button class="btn-sec" id="usar-link">Abrir</button></div>
    </div>`;
  $('#criar').onclick = async () => {
    estado.listaId = novoIdLista();
    guardar(estado.cfg, estado.listaId);
    history.replaceState(null, '', `#l=${estado.listaId}`);
    await abrirApp(true);
  };
  $('#usar-link').onclick = () => abrirLinkColado($('#colar-link').value);
}

async function abrirApp(nova = false) {
  $('#inicio-status').textContent = 'Conectando à nuvem…';
  $('#inicio-conteudo').innerHTML = '';
  try {
    const emul = new URLSearchParams(location.search).get('emulador');
    await nuvem.conectar(estado.cfg, estado.listaId, emul ? { emulador: { host: emul.split(':')[0], port: +emul.split(':')[1] } } : {});
  } catch (e) {
    console.error(e);
    $('#inicio-status').textContent = 'Não foi possível carregar a conexão com a nuvem.';
    $('#inicio-conteudo').innerHTML = `<div class="passo"><p>Verifique a internet e tente de novo.</p><button class="btn largo" onclick="location.reload()">Tentar de novo</button></div>`;
    return;
  }
  nuvem.garantirLista().catch(tratarErroNuvem);
  $('#tela-inicio').hidden = true;
  $('#app').hidden = false;
  montarEstrutura();
  nuvem.ouvir({
    onLista: (d, meta) => { estado.lista = d; marcarMeta(meta); renderVA(); renderCarrinho(); },
    onItens: (itens, meta) => { estado.itens = itens; estado.carregou = true; marcarMeta(meta); renderLista(); renderCarrinho(); renderVA(); },
    onCompras: (c) => { estado.compras = c; if (estado.aba === 'historico') renderHistorico(); atualizarSugestoes(); },
    onPrecos: (p) => { estado.precos = p; if (estado.aba === 'comparar') renderEvolucao(); atualizarSugestoes(); },
    onErro: tratarErroNuvem,
  });
  setTimeout(() => {
    if (!estado.carregou) {
      estado.carregou = true;
      renderLista();
      setSync('off', 'Sem conexão — o que fizer fica salvo e sincroniza depois');
    }
  }, 10000);
  if (!estado.eu) escolherPessoa();
  if (nova) setTimeout(abrirCompartilhar, 300);
}

function tratarErroNuvem(e) {
  console.error(e);
  const cod = e && (e.code || '');
  if (String(cod).includes('permission-denied')) {
    setSync('off', 'Sem permissão no banco');
    toast('A nuvem recusou o acesso. Confira as regras do Firestore (arquivo firestore.rules).', 8000);
  } else if (String(cod).includes('not-found') || String(cod).includes('failed-precondition')) {
    toast('Banco de dados não encontrado. Crie o Firestore Database no projeto Firebase.', 8000);
  } else {
    toast('Problema de conexão com a nuvem. Tentando de novo…');
  }
}
window.addEventListener('erro-nuvem', (e) => tratarErroNuvem(e.detail));

function marcarMeta(meta) {
  if (!meta) return;
  estado.meta = { fromCache: meta.fromCache, pend: meta.hasPendingWrites };
  if (!navigator.onLine) setSync('off', 'Offline — salvo no celular, sincroniza ao voltar');
  else if (meta.hasPendingWrites) setSync('on', 'Salvando na nuvem…');
  else if (meta.fromCache) setSync('', 'Conectando…');
  else setSync('on', 'Ao vivo · sincronizado');
}
function setSync(cls, txt) {
  const el = $('#sync');
  if (!el) return;
  el.className = 'sync ' + cls;
  el.querySelector('span').textContent = txt;
}
window.addEventListener('offline', () => setSync('off', 'Offline — salvo no celular, sincroniza ao voltar'));
window.addEventListener('online', () => setSync('on', 'Ao vivo · sincronizado'));

// ---------------------------------------------------------------- estrutura fixa
function montarEstrutura() {
  renderPessoas();
  const topo = $('.topo');
  const ajusta = () => document.documentElement.style.setProperty('--topo-h', topo.offsetHeight + 'px');
  ajusta();
  if (window.ResizeObserver) new ResizeObserver(ajusta).observe(topo);
  const rod = $('.rodape');
  const ajustaRod = () => document.documentElement.style.setProperty('--altura-rodape', rod.offsetHeight + 'px');
  if (window.ResizeObserver) new ResizeObserver(ajustaRod).observe(rod);

  document.querySelectorAll('.abas button').forEach((b) => (b.onclick = () => trocarAba(b.dataset.aba)));
  $('#btn-compartilhar').onclick = abrirCompartilhar;
  $('#form-rapido').onsubmit = (e) => {
    e.preventDefault();
    const nome = $('#rapido-nome').value.trim();
    const preco = lerValor($('#rapido-preco').value);
    if (!nome) return abrirFormItem(null, preco ? { _base: { preco } } : null);
    adicionarRapido(nome, preco);
    $('#rapido-nome').value = '';
    $('#rapido-preco').value = '';
    $('#rapido-nome').focus();
  };
  $('#btn-foto-item').onclick = () => abrirCamera('item', (r) => abrirFormItem(null, { _lido: r, modo: 'item' }));
  $('#lista').addEventListener('click', cliqueLista);
  $('#modal').addEventListener('click', (e) => { if (e.target.hasAttribute('data-fechar')) fecharModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { fecharModal(); fecharCamera(); } });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); estado.instalar = e; });
  renderLista();
  renderCarrinho();
  renderVA();
}

function renderPessoas() {
  $('#pessoas').innerHTML = Object.entries(PESSOAS)
    .map(([k, p]) => `<button class="pessoa${estado.eu === k ? ' ativa' : ''}" data-p="${k}" style="--cor:${p.cor}" aria-pressed="${estado.eu === k}">${avatar(k, false)}<span>${p.nome}</span></button>`)
    .join('');
  $('#pessoas').querySelectorAll('button').forEach((b) => (b.onclick = () => definirPessoa(b.dataset.p)));
}

function definirPessoa(p) {
  estado.eu = p;
  LS.set('lm-eu', p);
  renderPessoas();
  renderTudo();
}

function escolherPessoa() {
  abrirModal(`
    <h2>Quem está usando este celular?</h2>
    <p style="color:var(--tinta-2);margin-top:-6px">O app lembra neste aparelho. Dá para trocar a qualquer momento no topo.</p>
    <div style="display:grid;gap:10px;margin-top:12px">
      ${Object.entries(PESSOAS).map(([k, p]) => `<button class="pessoa" style="--cor:${p.cor};min-height:64px;font-size:17px" data-p="${k}">${avatar(k, false)}<span>${p.nome}</span></button>`).join('')}
    </div>`, { semFechar: true });
  $('#folha').querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { definirPessoa(b.dataset.p); fecharModal(true); }));
}

function trocarAba(aba) {
  estado.aba = aba;
  document.querySelectorAll('.abas button').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === aba));
  ['lista', 'comparar', 'historico'].forEach((a) => ($('#aba-' + a).hidden = a !== aba));
  if (aba === 'comparar') renderComparar();
  if (aba === 'historico') renderHistorico();
  window.scrollTo({ top: 0 });
}

function renderTudo() {
  renderVA();
  renderLista();
  renderCarrinho();
  if (estado.aba === 'historico') renderHistorico();
  if (estado.aba === 'comparar') renderComparar();
}

// ---------------------------------------------------------------- LISTA
function renderLista() {
  const el = $('#lista');
  if (!el) return;
  if (!estado.carregou) {
    el.innerHTML = `<div class="vazio"><div class="grande">⏳</div><p>Carregando a lista da nuvem…</p></div>`;
    return;
  }
  const itens = meusItens();
  if (!itens.length) {
    el.innerHTML = `<div class="vazio"><div class="grande">🛒</div><h3>${estado.eu === 'P' ? 'Sua lista está vazia' : 'Lista vazia'}</h3>
      <p>Escreva o nome do item acima e toque em <b>+</b>,<br>ou use <b>Foto</b> para ler a etiqueta.</p></div>`;
    return;
  }
  const grupos = new Map();
  for (const i of itens) {
    const c = categoriaDoItem(i);
    if (!grupos.has(c)) grupos.set(c, []);
    grupos.get(c).push(i);
  }
  const ordemT = (i) => i.criadoEm || 0;
  let html = '';
  for (const cat of CATEGORIAS) {
    const g = grupos.get(cat.id);
    if (!g) continue;
    g.sort((a, b) => (a.pego === b.pego ? ordemT(a) - ordemT(b) : a.pego ? 1 : -1));
    const pegos = g.filter((i) => i.pego).length;
    const soma = g.reduce((s, i) => s + subtotal(i), 0);
    const fechada = estado.fechadas.has(cat.id);
    html += `<section class="secao${fechada ? ' fechada' : ''}" data-cat="${cat.id}">
      <button class="secao-cab" data-acao="secao" aria-expanded="${!fechada}">
        <span class="ic">${cat.icone}</span>
        <span class="nome">${cat.nome}<small>${g.length} ${g.length === 1 ? 'item' : 'itens'} · ${pegos} no carrinho</small></span>
        <span class="soma">${soma ? brl(soma) : ''}</span>
        <svg class="seta" width="20" height="20" viewBox="0 0 24 24"><path fill="currentColor" d="m7 10 5 5 5-5z"/></svg>
      </button>
      <ul class="itens">${g.map(itemHTML).join('')}</ul>
    </section>`;
  }
  el.innerHTML = html;
}

function itemHTML(i) {
  const aberto = estado.aberto === i.id;
  const cat = CAT_POR_ID[categoriaDoItem(i)];
  const preco = Number(i.preco) || 0;
  return `<li class="item${i.pego ? ' pego' : ''}${aberto ? ' aberto' : ''}" data-id="${esc(i.id)}">
    <div class="item-linha">
      <button class="check" data-acao="marcar" aria-label="${i.pego ? 'Desmarcar' : 'Marcar como pego'}: ${esc(i.nome)}" aria-pressed="${!!i.pego}">
        <svg viewBox="0 0 24 24"><path fill="currentColor" d="M9.5 16.2 5.3 12l-1.4 1.4 5.6 5.6L20.1 8.4 18.7 7z"/></svg>
      </button>
      <button class="item-info" data-acao="abrir" aria-expanded="${aberto}">
        <span class="item-nome">${i.congelado && cat.id === 'congelados' ? '<span class="ico-gelo">❄️</span> ' : ''}${esc(i.nome)}</span>
        <span class="item-qtd">${esc(textoQtd(i))}</span>
        <span class="item-preco${preco ? '' : ' sem'}">${preco ? brl(subtotal(i)) : 'sem preço'}</span>
        ${avatar(i.por)}
      </button>
    </div>
    <div class="item-det">
      <dl class="det-grade">
        <dt>Marca</dt><dd>${esc(i.marca) || '—'}</dd>
        ${i.obs ? `<dt>Detalhes</dt><dd>${esc(i.obs)}</dd>` : ''}
        <dt>Preço</dt><dd>${preco ? `${brl(preco)} / ${UNIDADES[i.un] || 'un'}` : '—'}</dd>
        <dt>Categoria</dt><dd>${cat.icone} ${cat.nome}${!i.cat || i.cat === 'auto' ? ' <small style="color:var(--tinta-3)">(automática)</small>' : ''}</dd>
        <dt>Adicionado</dt><dd>${PESSOAS[i.por]?.nome || '—'}${i.pego && i.pegoPor ? ` · pego por ${PESSOAS[i.pegoPor]?.nome}` : ''}</dd>
      </dl>
      <div class="det-acoes">
        <button class="btn" data-acao="editar">Editar</button>
        <button class="btn-sec" data-acao="foto-preco">📷 Preço por foto</button>
        <button class="btn-sec perigo" data-acao="remover">Remover</button>
      </div>
    </div>
  </li>`;
}

function cliqueLista(e) {
  const b = e.target.closest('[data-acao]');
  if (!b) return;
  const acao = b.dataset.acao;
  if (acao === 'secao') {
    const cat = b.closest('.secao').dataset.cat;
    estado.fechadas.has(cat) ? estado.fechadas.delete(cat) : estado.fechadas.add(cat);
    LS.set('lm-fechadas', [...estado.fechadas]);
    b.closest('.secao').classList.toggle('fechada');
    b.setAttribute('aria-expanded', !estado.fechadas.has(cat));
    return;
  }
  const li = b.closest('.item');
  const item = estado.itens.find((i) => i.id === li?.dataset.id);
  if (!item) return;
  if (acao === 'marcar') {
    const pego = !item.pego;
    item.pego = pego; // otimista
    if (navigator.vibrate) navigator.vibrate(pego ? 18 : 8);
    nuvem.atualizarItem(item.id, { pego, pegoPor: pego ? estado.eu : null });
    renderLista();
    renderCarrinho(true);
    renderVA();
  } else if (acao === 'abrir') {
    estado.aberto = estado.aberto === item.id ? null : item.id;
    renderLista();
  } else if (acao === 'editar') {
    abrirFormItem(item);
  } else if (acao === 'foto-preco') {
    abrirCamera('preco', (r) => abrirFormItem(item, { _lido: r, modo: 'preco' }));
  } else if (acao === 'remover') {
    removerComDesfazer(item);
  }
}

function removerComDesfazer(item) {
  const copia = { ...item };
  nuvem.removerItem(item.id);
  estado.aberto = null;
  toast(`“${item.nome}” removido`, 5000, { rotulo: 'Desfazer', fn: () => nuvem.salvarItem(copia) });
}

function adicionarRapido(nome, preco = null) {
  const congelado = ehCongelado(nome);
  const item = {
    id: nuvem.novoId(),
    nome: nome.charAt(0).toUpperCase() + nome.slice(1),
    qtd: 1,
    un: 'un',
    preco: preco > 0 ? preco : null,
    marca: '',
    obs: '',
    cat: 'auto',
    congelado,
    por: estado.eu || 'G',
    pego: false,
    criadoEm: Date.now(),
  };
  nuvem.salvarItem(item);
  const cat = CAT_POR_ID[categoriaDoItem(item)];
  toast(`${cat.icone} Em ${cat.nome}`, 3500, { rotulo: 'Detalhes', fn: () => abrirFormItem(estado.itens.find((i) => i.id === item.id) || item) });
}

function ultimoPreco(nome) {
  const ch = normalizar(nome);
  const regs = estado.precos.filter((p) => p.chave === ch && p.fonte === 'compra').sort((a, b) => b.data - a.data);
  return regs[0] || null;
}

// ---------------------------------------------------------------- formulário de item
function abrirFormItem(item, lido = null) {
  const novo = !item;
  const base = item ? { ...item } : { id: nuvem.novoId(), nome: '', qtd: 1, un: 'un', preco: null, marca: '', obs: '', cat: 'auto', congelado: false, por: estado.eu || 'G', pego: false, criadoEm: Date.now() };
  // lido = { _base: rascunho do formulário, _lido: resultado da câmera, modo: 'item' | 'preco' }
  if (lido && lido._base) Object.assign(base, lido._base);
  let aviso = '';
  const r = lido && lido._lido;
  if (r) {
    if (r.erro) {
      aviso = `<div class="aviso laranja">Não consegui ler a imagem${r.erro !== true ? ` (${esc(r.erro)})` : ''}. Preencha os campos abaixo.</div>`;
    } else {
      if (lido.modo === 'item') {
        if (r.nome) base.nome = r.nome;
        if (r.marca) base.marca = r.marca;
        if (r.detalhes) base.obs = r.detalhes;
        if (r.congelado) base.congelado = true;
      } else if (r.marca && !base.marca) base.marca = r.marca;
      if (r.preco != null) base.preco = r.preco;
      const faltou = [!base.nome && 'nome', r.preco == null && 'preço'].filter(Boolean);
      aviso = faltou.length
        ? `<div class="aviso laranja">Li parte da imagem, mas não encontrei: <b>${faltou.join(' e ')}</b>. Confira e complete antes de salvar.</div>`
        : `<div class="aviso">📷 Lido da imagem. Confira os campos e toque em <b>Salvar</b>. (A foto já foi descartada.)</div>`;
    }
  }
  const ult = !novo || base.nome ? ultimoPreco(base.nome) : null;
  abrirModal(`
    <h2>${novo ? 'Novo item' : 'Editar item'}</h2>
    ${aviso}
    <form id="form-item" autocomplete="off">
      <div class="campo"><label for="f-nome">Nome do item</label>
        <input id="f-nome" required value="${esc(base.nome)}" placeholder="ex.: Pão de queijo" list="sugestoes" enterkeyhint="next" /></div>
      <div class="duas">
        <div class="campo"><label for="f-qtd">Quantidade</label>
          <div class="stepper"><button type="button" data-q="-1" aria-label="Menos">−</button><input id="f-qtd" inputmode="decimal" value="${esc(fmtNum(base.qtd || 1, 3))}" /><button type="button" data-q="1" aria-label="Mais">+</button></div></div>
        <div class="campo"><label for="f-un">Unidade</label>
          <select id="f-un">${Object.entries({ un: 'unidade', kg: 'kg', L: 'litro', pct: 'pacote', cx: 'caixa', dz: 'dúzia' }).map(([k, v]) => `<option value="${k}"${base.un === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
      </div>
      <div class="campo"><label for="f-preco">Preço <span id="f-preco-un">por ${UNIDADES[base.un] || 'un'}</span></label>
        <div class="com-botao"><input id="f-preco" inputmode="decimal" placeholder="0,00" value="${base.preco != null ? esc(fmtDecimal(base.preco)) : ''}" />
          <button type="button" class="btn-sec" id="f-foto-preco">📷 Etiqueta</button></div>
        ${ult ? `<div class="sugerida">Última compra: ${brl(ult.preco)} (${MES_CURTO[new Date(ult.data).getMonth()]}/${String(new Date(ult.data).getFullYear()).slice(2)})</div>` : ''}
      </div>
      <div class="campo"><label for="f-marca">Marca</label><input id="f-marca" value="${esc(base.marca)}" placeholder="opcional" /></div>
      <div class="campo"><label for="f-obs">Detalhes</label><input id="f-obs" value="${esc(base.obs)}" placeholder="ex.: 500 g, integral, sem lactose" /></div>
      <label class="alternar"><span>❄️ Congelado<small>Produto do freezer (vai para Congelados)</small></span>
        <span class="chave"><input type="checkbox" id="f-cong"${base.congelado ? ' checked' : ''} /><i></i></span></label>
      <div class="campo"><label for="f-cat">Categoria</label>
        <select id="f-cat"><option value="auto">Automática</option>${CATEGORIAS.map((c) => `<option value="${c.id}"${base.cat === c.id ? ' selected' : ''}>${c.icone} ${c.nome}</option>`).join('')}</select>
        <div class="sugerida" id="f-sug"></div></div>
      <div class="acoes-folha">
        ${novo ? '<button type="button" class="btn-sec" data-fechar>Cancelar</button>' : '<button type="button" class="btn-sec perigo" id="f-remover">Remover</button>'}
        <button type="submit" class="btn grande">Salvar</button>
      </div>
    </form>`);
  const f = $('#form-item');
  const atualizaSug = () => {
    const sug = sugerirCategoria($('#f-nome').value, { congelado: $('#f-cong').checked, detalhes: $('#f-obs').value, marca: $('#f-marca').value });
    const c = CAT_POR_ID[sug];
    $('#f-cat').options[0].textContent = `Automática (${c.nome})`;
    $('#f-sug').textContent = $('#f-cat').value === 'auto' ? `Sugestão automática: ${c.icone} ${c.nome}` : '';
  };
  atualizaSug();
  ['f-nome', 'f-obs', 'f-marca'].forEach((id) => $('#' + id).addEventListener('input', atualizaSug));
  $('#f-cong').onchange = atualizaSug;
  $('#f-cat').onchange = atualizaSug;
  $('#f-un').onchange = () => ($('#f-preco-un').textContent = 'por ' + UNIDADES[$('#f-un').value]);
  f.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => {
    const un = $('#f-un').value;
    const passo = un === 'kg' || un === 'L' ? 0.5 : 1;
    const v = Math.max(passo, (lerValor($('#f-qtd').value) || 0) + passo * +b.dataset.q);
    $('#f-qtd').value = fmtNum(v, 3);
  }));
  $('#f-foto-preco').onclick = () => {
    const rascunho = coletar();
    abrirCamera('preco', (r) => abrirFormItem(novo ? null : item, { _base: rascunho, _lido: r, modo: 'preco' }), () => abrirFormItem(novo ? null : item, { _base: rascunho }));
  };
  if ($('#f-remover')) $('#f-remover').onclick = () => { fecharModal(); removerComDesfazer(item); };
  function coletar() {
    return {
      ...base,
      nome: $('#f-nome').value.trim(),
      qtd: lerValor($('#f-qtd').value) || 1,
      un: $('#f-un').value,
      preco: lerValor($('#f-preco').value),
      marca: $('#f-marca').value.trim(),
      obs: $('#f-obs').value.trim(),
      cat: $('#f-cat').value,
      congelado: $('#f-cong').checked,
    };
  }
  f.onsubmit = (e) => {
    e.preventDefault();
    const d = coletar();
    if (!d.nome) return $('#f-nome').focus();
    d.nome = d.nome.charAt(0).toUpperCase() + d.nome.slice(1);
    nuvem.salvarItem(d);
    fecharModal();
    if (novo) {
      const c = CAT_POR_ID[categoriaDoItem(d)];
      toast(`${c.icone} “${d.nome}” em ${c.nome}`);
    }
  };
  if (novo && !base.nome) setTimeout(() => $('#f-nome').focus(), 250);
}

// ---------------------------------------------------------------- carrinho + VA
function totais() {
  const itens = meusItens();
  const noCarrinho = itens.filter((i) => i.pego);
  return {
    carrinho: noCarrinho.reduce((s, i) => s + centavos(subtotal(i)), 0),
    lista: itens.reduce((s, i) => s + centavos(subtotal(i)), 0),
    nCarrinho: noCarrinho.length,
    n: itens.length,
    semPreco: noCarrinho.filter((i) => !(Number(i.preco) > 0)).length,
  };
}

function renderCarrinho(pulsar) {
  const el = $('#carrinho');
  if (!el) return;
  const t = totais();
  el.innerHTML = `
    <div class="info">
      <p class="rot">${estado.eu === 'P' ? 'Meu carrinho' : 'Carrinho'} · ${t.nCarrinho}/${t.n}</p>
      <p class="valor">${brlC(t.carrinho)}</p>
    </div>
    <div class="info-lista">
      <p class="rot">Lista toda</p>
      <p class="valor-lista">${brlC(t.lista)}</p>
    </div>
    ${ehPais() ? `<button class="btn" id="btn-finalizar"${t.nCarrinho ? '' : ' disabled'}>Finalizar</button>` : ''}`;
  if ($('#btn-finalizar')) $('#btn-finalizar').onclick = abrirFinalizar;
  if (pulsar) { el.classList.remove('pulso'); void el.offsetWidth; el.classList.add('pulso'); }
}

function saldoVA() {
  const g = Math.max(0, Number(estado.lista.vaG) || 0);
  const a = Math.max(0, Number(estado.lista.vaA) || 0);
  return { g, a, total: g + a };
}

// Painel do topo: o GASTO em destaque (carrinho e lista); o VA fica como controle, menor.
function renderVA() {
  const el = $('#va-card');
  if (!el) return;
  const pais = ehPais();
  if (!el.firstElementChild || el.dataset.modo !== String(pais)) {
    el.dataset.modo = String(pais);
    el.innerHTML = `<div class="va">
      <div class="gasto">
        <div class="gasto-carr"><p class="va-rotulo">${pais ? 'No carrinho' : 'Meu carrinho'}</p><p class="gasto-valor" id="pn-carr"></p><p class="gasto-sub" id="pn-qtd"></p></div>
        <div class="gasto-lista"><p class="va-rotulo">Lista toda</p><p class="gasto-lista-valor" id="pn-lista"></p><p class="gasto-sub" id="pn-sempreco"></p></div>
      </div>
      ${pais ? `
      <div class="va-barra" id="va-barra" role="progressbar" aria-label="Quanto do VA o carrinho usa"><i></i></div>
      <p class="va-msg" id="va-msg"></p>
      <button class="va-linha" id="va-toggle" aria-expanded="false">
        <span class="va-chip"></span>
        <span class="va-linha-txt">Disponível no VA <b id="va-total"></b></span>
        <span class="va-editar">Saldos <svg width="16" height="16" viewBox="0 0 24 24"><path fill="currentColor" d="m7 10 5 5 5-5z"/></svg></span>
      </button>
      <div class="va-campos" id="va-campos" hidden>
        <div class="va-campo"><label for="va-g">VA Guilherme</label><div><span>R$</span><input id="va-g" inputmode="decimal" placeholder="0,00" data-campo="vaG" /></div></div>
        <div class="va-campo"><label for="va-a">VA Ariane</label><div><span>R$</span><input id="va-a" inputmode="decimal" placeholder="0,00" data-campo="vaA" /></div></div>
      </div>` : ''}
    </div>`;
    if (pais) {
      $('#va-toggle').onclick = () => {
        estado.vaAberto = !estado.vaAberto;
        renderVA();
        if (estado.vaAberto) $('#va-g').focus();
      };
      el.querySelectorAll('input').forEach((inp) => {
        const salvar = () => {
          const v = lerValor(inp.value);
          const c = v == null ? 0 : centavos(v);
          if (c !== (Number(estado.lista[inp.dataset.campo]) || 0)) {
            estado.lista[inp.dataset.campo] = c;
            nuvem.salvarVA(inp.dataset.campo, c);
          }
          inp.value = c ? fmtDecimal(c / 100) : '';
          renderVA();
        };
        inp.addEventListener('change', salvar);
        inp.addEventListener('blur', () => {
          salvar();
          // saiu dos dois campos: recolhe o VA (fica só a linha de controle)
          setTimeout(() => {
            if (!document.activeElement?.dataset?.campo && saldoVA().total) { estado.vaAberto = false; renderVA(); }
          }, 200);
        });
        inp.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          inp.id === 'va-g' ? $('#va-a').focus() : inp.blur();
        });
        inp.addEventListener('input', () => renderVAResumo(true));
        inp.addEventListener('focus', () => (estado.vaAberto = true));
      });
    }
  }
  if (pais) {
    // sem saldo informado: campos já abertos para preencher
    const aberto = estado.vaAberto || (!saldoVA().total && estado.vaAberto !== false);
    $('#va-campos').hidden = !aberto;
    $('#va-toggle').setAttribute('aria-expanded', aberto);
    $('#va-toggle').classList.toggle('aberto', aberto);
    for (const [id, campo] of [['va-g', 'vaG'], ['va-a', 'vaA']]) {
      const inp = $('#' + id);
      if (document.activeElement !== inp) {
        const c = Number(estado.lista[campo]) || 0;
        inp.value = c ? fmtDecimal(c / 100) : '';
      }
    }
  }
  renderVAResumo();
}

function renderVAResumo(digitando) {
  const t = totais();
  const carr = t.carrinho;
  $('#pn-carr').textContent = brlC(carr);
  $('#pn-qtd').textContent = `${t.nCarrinho} de ${t.n} ${t.n === 1 ? 'item' : 'itens'}`;
  $('#pn-lista').textContent = brlC(t.lista);
  const semPrecoLista = meusItens().filter((i) => !(Number(i.preco) > 0)).length;
  $('#pn-sempreco').textContent = semPrecoLista ? `${semPrecoLista} sem preço` : 'estimado';
  if (!ehPais()) return;
  let { total } = saldoVA();
  if (digitando) {
    const g = centavos(lerValor($('#va-g').value) || 0);
    const a = centavos(lerValor($('#va-a').value) || 0);
    total = g + a;
  }
  $('#va-total').textContent = brlC(total);
  const pct = total ? Math.min(100, (carr / total) * 100) : carr ? 100 : 0;
  const barra = $('#va-barra');
  barra.querySelector('i').style.width = pct + '%';
  barra.classList.toggle('estourou', carr > total);
  barra.setAttribute('aria-valuenow', Math.round(pct));
  const msg = $('#va-msg');
  if (!total && !carr) msg.innerHTML = `<span>Informe o saldo dos dois cartões de VA</span>`;
  else if (carr <= total) msg.innerHTML = `✅ <span>O VA cobre, sobram <b>${brlC(total - carr)}</b> <small>· carrinho usa ${fmtNum(pct, 0)}%</small></span>`;
  else msg.innerHTML = `⚠️ <span>Faltam <b>${brlC(carr - total)}</b>, vai precisar inteirar com débito ou crédito</span>`;
}

// ---------------------------------------------------------------- finalizar compra
function divisaoVA(total) {
  const { g, a } = saldoVA();
  const usoG = Math.min(g, total);
  const usoA = Math.min(a, total - usoG);
  return { usoG, usoA, inteirar: total - usoG - usoA, g, a };
}

function abrirFinalizar() {
  const t = totais();
  const pegos = estado.itens.filter((i) => i.pego);
  const total = pegos.reduce((s, i) => s + centavos(subtotal(i)), 0);
  const d = divisaoVA(total);
  const resto = estado.itens.length - pegos.length;
  abrirModal(`
    <h2>Finalizar compra</h2>
    ${t.semPreco ? `<div class="aviso laranja">${t.semPreco} ${t.semPreco === 1 ? 'item no carrinho está' : 'itens no carrinho estão'} sem preço e não entram no total.</div>` : ''}
    <div class="resumo">
      <div class="forte"><span>Total da compra</span><span>${brlC(total)}</span></div>
      <div><span>${pegos.length} ${pegos.length === 1 ? 'item' : 'itens'} no carrinho</span><span></span></div>
      <div><span>VA Guilherme <small style="color:var(--tinta-3)">(saldo ${brlC(d.g)})</small></span><span>− ${brlC(d.usoG)}</span></div>
      <div><span>VA Ariane <small style="color:var(--tinta-3)">(saldo ${brlC(d.a)})</small></span><span>− ${brlC(d.usoA)}</span></div>
      <div class="${d.inteirar ? 'destaque' : ''}"><span>Inteirar no débito/crédito</span><span>${brlC(d.inteirar)}</span></div>
      <div><span>Sobra no VA depois</span><span>${brlC(d.g - d.usoG + d.a - d.usoA)}</span></div>
    </div>
    <p style="font-size:14px;color:var(--tinta-2)">O valor sai primeiro do cartão do Guilherme e depois do da Ariane. ${resto ? `Os ${resto} ${resto === 1 ? 'item não marcado continua' : 'itens não marcados continuam'} na lista.` : ''}</p>
    <div class="acoes-folha"><button class="btn-sec" data-fechar>Voltar</button><button class="btn grande" id="confirmar">Confirmar compra</button></div>`);
  $('#confirmar').onclick = () => {
    const agora = new Date();
    const compra = {
      data: agora.getTime(),
      ano: agora.getFullYear(),
      mes: agora.getMonth() + 1,
      total,
      vaG: d.usoG,
      vaA: d.usoA,
      va: d.usoG + d.usoA,
      inteirado: d.inteirar,
      por: estado.eu,
      itens: pegos.map((i) => ({ nome: i.nome, marca: i.marca || '', qtd: Number(i.qtd) || 1, un: i.un || 'un', preco: Number(i.preco) || 0, cat: categoriaDoItem(i), por: i.por || '', congelado: !!i.congelado })),
    };
    const precos = pegos.filter((i) => Number(i.preco) > 0).map((i) => ({
      chave: normalizar(i.nome), nome: i.nome, marca: i.marca || '', preco: Number(i.preco), un: i.un || 'un', data: compra.data, fonte: 'compra',
    }));
    nuvem.finalizarCompra({ compra, itensIds: pegos.map((i) => i.id), usoG: d.usoG, usoA: d.usoA, precos })
      .catch((e) => tratarErroNuvem(e));
    fecharModal();
    toast(`🎉 Compra de ${brlC(total)} salva no histórico`, 5000, { rotulo: 'Ver', fn: () => trocarAba('historico') });
  };
}

// ---------------------------------------------------------------- COMPARAR
const cmp = LS.get('lm-cmp', { a: { nome: '', preco: '', qtd: '', un: 'g' }, b: { nome: '', preco: '', qtd: '', un: 'g' } });
const FATOR = { g: ['kg', 0.001], kg: ['kg', 1], ml: ['L', 0.001], L: ['L', 1], un: ['un', 1] };

function ppu(p) {
  const preco = lerValor(p.preco);
  const qtd = lerValor(p.qtd);
  if (!(preco > 0) || !(qtd > 0)) return null;
  const [base, f] = FATOR[p.un] || ['un', 1];
  return { valor: preco / (qtd * f), base };
}

function renderComparar() {
  const el = $('#aba-comparar');
  const prod = (k, rot) => `<div class="produto" id="prod-${k}"><span class="tag">PRODUTO ${rot}</span>
    <div class="campo"><input data-k="${k}" data-f="nome" placeholder="Nome / marca" value="${esc(cmp[k].nome)}" list="sugestoes" /></div>
    <div class="campo"><label class="rotulo">Preço</label><input data-k="${k}" data-f="preco" inputmode="decimal" placeholder="R$ 0,00" value="${esc(cmp[k].preco)}" /></div>
    <div class="campo"><label class="rotulo">Tamanho</label><div class="duas" style="gap:6px"><input data-k="${k}" data-f="qtd" inputmode="decimal" placeholder="500" value="${esc(cmp[k].qtd)}" />
      <select data-k="${k}" data-f="un">${['g', 'kg', 'ml', 'L', 'un'].map((u) => `<option${cmp[k].un === u ? ' selected' : ''}>${u}</option>`).join('')}</select></div></div>
    <button class="btn-sec" style="width:100%;min-height:40px;font-size:13.5px" data-foto="${k}">📷 Ler etiqueta</button>
    <div class="ppu" id="ppu-${k}"></div></div>`;
  el.innerHTML = `
    <div class="cartao">
      <h2>Qual vale mais a pena?</h2>
      <p class="desc">Compare dois produtos: o app calcula o preço por kg, por litro ou por unidade.</p>
      <div class="lado-a-lado">${prod('a', 'A')}${prod('b', 'B')}</div>
      <div id="veredito"></div>
      <div class="acoes-folha" style="margin-top:12px">
        <button class="btn-sec" id="cmp-limpar">Limpar</button>
        <button class="btn" id="cmp-salvar">Salvar preços</button>
      </div>
      <button class="btn-sec" id="cmp-add" style="width:100%;margin-top:8px">+ Adicionar o melhor à lista</button>
    </div>
    <div class="cartao" id="evolucao"></div>`;
  el.querySelectorAll('[data-k]').forEach((inp) => inp.addEventListener('input', () => {
    cmp[inp.dataset.k][inp.dataset.f] = inp.value;
    LS.set('lm-cmp', cmp);
    calcularComparacao();
  }));
  el.querySelectorAll('[data-foto]').forEach((b) => (b.onclick = () => abrirCamera('preco', (r) => {
    const k = b.dataset.foto;
    if (r.erro) toast('Não consegui ler a etiqueta. Digite o preço.');
    if (r.preco != null) cmp[k].preco = fmtDecimal(r.preco);
    const nome = [r.nome, r.marca].filter(Boolean).join(' ');
    if (nome && !cmp[k].nome) cmp[k].nome = nome;
    const m = /([\d.,]+)\s*(kg|g|ml|L)/i.exec(r.detalhes || r.texto || '');
    if (m && !cmp[k].qtd) { cmp[k].qtd = m[1]; cmp[k].un = m[2].toLowerCase() === 'l' ? 'L' : m[2].toLowerCase(); }
    LS.set('lm-cmp', cmp);
    renderComparar();
  })));
  $('#cmp-limpar').onclick = () => {
    for (const k of ['a', 'b']) cmp[k] = { nome: '', preco: '', qtd: '', un: 'g' };
    LS.set('lm-cmp', cmp);
    renderComparar();
  };
  $('#cmp-salvar').onclick = () => {
    const regs = [];
    for (const k of ['a', 'b']) {
      const u = ppu(cmp[k]);
      if (!u || !cmp[k].nome.trim()) continue;
      regs.push({ chave: normalizar(cmp[k].nome), nome: cmp[k].nome.trim(), marca: '', preco: lerValor(cmp[k].preco), un: 'emb', ppu: u.valor, ppuUn: u.base, data: Date.now(), fonte: 'comparar' });
    }
    if (!regs.length) return toast('Preencha nome, preço e tamanho para salvar');
    nuvem.registrarPrecos(regs);
    toast(`Preço${regs.length > 1 ? 's' : ''} salvo${regs.length > 1 ? 's' : ''} na evolução mês a mês`);
  };
  $('#cmp-add').onclick = () => {
    const r = calcularComparacao();
    const k = r?.melhor || (cmp.a.nome ? 'a' : cmp.b.nome ? 'b' : null);
    if (!k || !cmp[k].nome.trim()) return toast('Preencha o nome do produto');
    const preco = lerValor(cmp[k].preco);
    nuvem.salvarItem({
      id: nuvem.novoId(), nome: cmp[k].nome.trim(), qtd: 1, un: 'un', preco: preco || null, marca: '', obs: cmp[k].qtd ? `${cmp[k].qtd} ${cmp[k].un}` : '',
      cat: 'auto', congelado: ehCongelado(cmp[k].nome), por: estado.eu || 'G', pego: false, criadoEm: Date.now(),
    });
    toast(`“${cmp[k].nome.trim()}” adicionado à lista`);
  };
  calcularComparacao();
  renderEvolucao();
}

function calcularComparacao() {
  const ua = ppu(cmp.a), ub = ppu(cmp.b);
  const rotUn = { kg: 'kg', L: 'litro', un: 'unidade' };
  for (const [k, u] of [['a', ua], ['b', ub]]) {
    $('#ppu-' + k).innerHTML = u ? `Preço por ${rotUn[u.base]}<b>${brl(u.valor)}</b>` : '<span style="color:var(--tinta-3)">Preencha preço e tamanho</span>';
    $('#prod-' + k).classList.remove('vence');
    $('#prod-' + k).querySelector('.selo')?.remove();
  }
  const v = $('#veredito');
  if (!ua || !ub) { v.innerHTML = ''; return null; }
  if (ua.base !== ub.base) {
    v.innerHTML = `<div class="veredito">⚠️ Unidades diferentes (${rotUn[ua.base]} × ${rotUn[ub.base]}). Use a mesma medida nos dois para comparar.</div>`;
    return null;
  }
  if (Math.abs(ua.valor - ub.valor) < 0.005) {
    v.innerHTML = `<div class="veredito">Empate: os dois custam <b>${brl(ua.valor)}</b> por ${rotUn[ua.base]}.</div>`;
    return null;
  }
  const melhor = ua.valor < ub.valor ? 'a' : 'b';
  const [m, p] = melhor === 'a' ? [ua, ub] : [ub, ua];
  const pct = ((p.valor - m.valor) / p.valor) * 100;
  $('#prod-' + melhor).classList.add('vence');
  $('#prod-' + melhor).insertAdjacentHTML('afterbegin', '<span class="selo">★ Vale mais a pena</span>');
  const nomeM = cmp[melhor].nome.trim() || `Produto ${melhor.toUpperCase()}`;
  // economia na quantidade do produto mais caro
  const outro = melhor === 'a' ? 'b' : 'a';
  const qOutro = lerValor(cmp[outro].qtd) * (FATOR[cmp[outro].un]?.[1] || 1);
  const economia = (p.valor - m.valor) * qOutro;
  v.innerHTML = `<div class="veredito"><b>${esc(nomeM)}</b> tem o <b>melhor custo-benefício</b>: sai <b>${fmtNum(pct, 1)}% mais barato</b> por ${rotUn[m.base]} (${brl(m.valor)} × ${brl(p.valor)}).${economia >= 0.01 ? ` Na mesma quantidade do outro, você economiza <b>${brl(economia)}</b>.` : ''}</div>`;
  return { melhor };
}

function gruposDePreco() {
  const g = new Map();
  for (const r of estado.precos) {
    const usaPpu = r.ppu != null;
    const un = usaPpu ? r.ppuUn : r.un || 'un';
    const k = r.chave + '|' + un;
    if (!g.has(k)) g.set(k, { k, nome: r.nome, un, regs: [] });
    const e = g.get(k);
    e.regs.push({ data: r.data, v: usaPpu ? r.ppu : r.preco });
    if (r.data >= Math.max(...e.regs.map((x) => x.data))) e.nome = r.nome;
  }
  return [...g.values()].sort((a, b) => Math.max(...b.regs.map((x) => x.data)) - Math.max(...a.regs.map((x) => x.data)));
}

function renderEvolucao() {
  const el = $('#evolucao');
  if (!el) return;
  const grupos = gruposDePreco();
  if (!grupos.length) {
    el.innerHTML = `<h2>Evolução de preços</h2><p class="desc">Quando você finalizar compras ou salvar uma comparação, o preço de cada produto aparece aqui, mês a mês.</p>`;
    return;
  }
  estado.evolSel = estado.evolSel.filter((k) => grupos.some((g) => g.k === k));
  if (!estado.evolSel.length) estado.evolSel = [grupos[0].k];
  const rotUn = (u) => ({ kg: 'por kg', L: 'por litro', un: 'por unidade', emb: 'por embalagem', pct: 'por pacote', cx: 'por caixa', dz: 'por dúzia' }[u] || 'por ' + u);
  const sel = estado.evolSel.map((k) => grupos.find((g) => g.k === k));
  // últimos 12 meses
  const hoje = new Date();
  const meses = [];
  for (let i = 11; i >= 0; i--) { const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1); meses.push([d.getFullYear(), d.getMonth()]); }
  const serie = (g) => meses.map(([a, m]) => {
    const r = g.regs.filter((x) => { const d = new Date(x.data); return d.getFullYear() === a && d.getMonth() === m; });
    return r.length ? r.reduce((s, x) => s + x.v, 0) / r.length : null;
  });
  const series = sel.map((g) => ({ nome: `${g.nome}`, valores: serie(g) }));
  const primeiro = series[0].valores.findIndex((v) => v != null);
  const corte = Math.max(0, Math.min(primeiro, meses.length - 6));
  const rot = meses.slice(corte).map(([a, m]) => `${MES_CURTO[m]}/${String(a).slice(2)}`);
  series.forEach((s) => (s.valores = s.valores.slice(corte)));
  const g = linhas(series, rot, (v) => (v >= 100 ? 'R$' + fmtNum(v, 0) : fmtNum(v, 2)), (v) => brl(v));
  const linhasTab = rot.map((r, i) => `<tr><td>${r}</td>${series.map((s) => `<td class="num">${s.valores[i] == null ? '—' : brl(s.valores[i])}</td>`).join('')}</tr>`).filter((_, i) => series.some((s) => s.valores[i] != null));
  const v0 = series[0].valores.filter((v) => v != null);
  let tendencia = '';
  if (v0.length >= 2) {
    const d = ((v0[v0.length - 1] - v0[0]) / v0[0]) * 100;
    tendencia = `<p style="font-size:14px;margin:8px 0 0">${esc(sel[0].nome)}: ${Math.abs(d) < 0.5 ? 'preço estável' : d > 0 ? `<b style="color:var(--alerta)">subiu ${fmtNum(d, 1)}%</b>` : `<b style="color:var(--azul-700)">caiu ${fmtNum(-d, 1)}%</b>`} no período.</p>`;
  }
  el.innerHTML = `<h2>Evolução de preços</h2><p class="desc">Preço médio por mês. Toque em até 2 produtos para comparar.</p>
    <div class="chips">${grupos.map((x) => `<button class="chip${estado.evolSel.includes(x.k) ? ' ativa' : ''}" data-k="${esc(x.k)}">${esc(x.nome)} · ${rotUn(x.un)}</button>`).join('')}</div>
    <div id="evol-graf">${g.html}</div>${tendencia}
    <details class="ver-tabela"><summary>Ver tabela</summary><table class="tabela"><thead><tr><th>Mês</th>${sel.map((s) => `<th class="num">${esc(s.nome)} (${rotUn(s.un)})</th>`).join('')}</tr></thead><tbody>${linhasTab.join('')}</tbody></table></details>`;
  ligarDicas($('#evol-graf'), g.dicas);
  el.querySelectorAll('.chip').forEach((c) => (c.onclick = () => {
    const k = c.dataset.k;
    if (estado.evolSel.includes(k)) { if (estado.evolSel.length > 1) estado.evolSel = estado.evolSel.filter((x) => x !== k); }
    else estado.evolSel = [...estado.evolSel, k].slice(-2);
    renderEvolucao();
  }));
}

// ---------------------------------------------------------------- HISTÓRICO
function comprasVisiveis() {
  if (estado.eu !== 'P') return estado.compras;
  return estado.compras
    .map((c) => {
      const itens = (c.itens || []).filter((i) => i.por === 'P');
      return { ...c, itens, total: itens.reduce((s, i) => s + centavos(i.preco * i.qtd), 0), soPedro: true };
    })
    .filter((c) => c.itens.length);
}

function renderHistorico() {
  const el = $('#aba-historico');
  const todas = comprasVisiveis();
  const ano = estado.ano;
  const doAno = todas.filter((c) => new Date(c.data).getFullYear() === ano);
  const porMes = Array.from({ length: 12 }, () => []);
  doAno.forEach((c) => porMes[new Date(c.data).getMonth()].push(c));
  const totMes = porMes.map((l) => l.reduce((s, c) => s + (c.total || 0), 0));
  const totalAno = totMes.reduce((a, b) => a + b, 0);
  const vaAno = doAno.reduce((s, c) => s + (c.va || 0), 0);
  const intAno = doAno.reduce((s, c) => s + (c.inteirado || 0), 0);
  const mesesCom = totMes.filter((v) => v > 0).length;
  const hoje = new Date();
  const anos = new Set(todas.map((c) => new Date(c.data).getFullYear()));
  anos.add(hoje.getFullYear());
  const minAno = Math.min(...anos), maxAno = Math.max(...anos);

  const g = barras(
    totMes.map((v, i) => ({ rot: MES_CURTO[i].slice(0, 1).toUpperCase(), valor: v / 100, atual: ano === hoje.getFullYear() && i === hoje.getMonth(), dica: v ? `${MESES[i]}<b>${brlC(v)}</b>${porMes[i].length} ${porMes[i].length === 1 ? 'compra' : 'compras'}` : '' })),
    (v) => (v >= 1000 ? fmtNum(v / 1000, 1) + 'k' : fmtNum(v, 0)),
  );

  let mesesHTML = '';
  for (let m = 11; m >= 0; m--) {
    if (!porMes[m].length) continue;
    let ant = null;
    for (let k = m - 1; k >= 0; k--) if (totMes[k]) { ant = k; break; }
    let varH = '';
    if (ant != null) {
      const d = ((totMes[m] - totMes[ant]) / totMes[ant]) * 100;
      varH = `<span class="var ${d > 0 ? 'sobe' : 'desce'}">${d > 0 ? '▲' : '▼'} ${fmtNum(Math.abs(d), 0)}%</span>`;
    }
    const aberto = estado.mesAberto === `${ano}-${m}`;
    mesesHTML += `<div class="mes"><button class="mes-cab" data-mes="${ano}-${m}" aria-expanded="${aberto}">
      <span class="n">${MESES[m]}<small>${porMes[m].length} ${porMes[m].length === 1 ? 'compra' : 'compras'}${ant != null ? ` · vs ${MES_CURTO[ant]}` : ''}</small></span>${varH}<span class="v">${brlC(totMes[m])}</span></button>
      ${aberto ? porMes[m].map(compraHTML).join('') : ''}</div>`;
  }

  el.innerHTML = `
    <div class="cartao">
      <div class="ano-nav"><button id="ano-ant" aria-label="Ano anterior"${ano <= minAno ? ' disabled style="opacity:.35"' : ''}>‹</button><h2>${ano}</h2><button id="ano-prox" aria-label="Próximo ano"${ano >= maxAno ? ' disabled style="opacity:.35"' : ''}>›</button></div>
      <div class="kpis">
        <div class="kpi hero"><p>${estado.eu === 'P' ? 'Meus itens no ano' : 'Total do ano'}</p><b>${brlC(totalAno)}</b></div>
        <div class="kpi"><p>Média por mês</p><b>${brlC(mesesCom ? totalAno / mesesCom : 0)}</b></div>
        <div class="kpi"><p>Compras</p><b>${doAno.length}</b></div>
        ${estado.eu !== 'P' ? `<div class="kpi"><p>Pago com VA</p><b>${brlC(vaAno)}</b></div><div class="kpi"><p>Inteirado</p><b>${brlC(intAno)}</b></div>` : ''}
      </div>
      <p class="rotulo" style="margin:4px 0 6px">Total por mês</p>
      <div id="graf-meses">${g.html}</div>
      <details class="ver-tabela"><summary>Ver tabela</summary><table class="tabela"><thead><tr><th>Mês</th><th class="num">Compras</th><th class="num">Total</th></tr></thead><tbody>
        ${totMes.map((v, i) => `<tr><td>${MESES[i]}</td><td class="num">${porMes[i].length}</td><td class="num">${brlC(v)}</td></tr>`).join('')}
        <tr><td><b>Ano</b></td><td class="num"><b>${doAno.length}</b></td><td class="num"><b>${brlC(totalAno)}</b></td></tr></tbody></table></details>
    </div>
    <div class="cartao">
      <h2>Compras por mês</h2>
      ${mesesHTML || `<p class="desc" style="margin-top:8px">Nenhuma compra finalizada em ${ano}. Ao tocar em <b>Finalizar</b> na lista, a compra aparece aqui.</p>`}
    </div>`;
  ligarDicas($('#graf-meses'), g.dicas);
  $('#ano-ant').onclick = () => { if (ano > minAno) { estado.ano--; renderHistorico(); } };
  $('#ano-prox').onclick = () => { if (ano < maxAno) { estado.ano++; renderHistorico(); } };
  el.querySelectorAll('[data-mes]').forEach((b) => (b.onclick = () => { estado.mesAberto = estado.mesAberto === b.dataset.mes ? null : b.dataset.mes; renderHistorico(); }));
  el.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => {
    if (confirm('Excluir esta compra do histórico? (O saldo do VA não é devolvido.)')) nuvem.removerCompra(b.dataset.del);
  }));
}

function compraHTML(c) {
  const d = new Date(c.data);
  const dataTxt = d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }) + ' · ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `<div class="compra">
    <div class="compra-cab"><span>${esc(dataTxt)}</span><span>${brlC(c.total)}</span></div>
    ${c.soPedro ? '<div class="compra-split"><span class="pill">Só os meus itens</span></div>' : `<div class="compra-split">
      <span class="pill">VA ${brlC(c.va)}${c.vaG && c.vaA ? ` (G ${brlC(c.vaG)} + A ${brlC(c.vaA)})` : c.vaA ? ' (Ariane)' : c.vaG ? ' (Guilherme)' : ''}</span>
      <span class="pill${c.inteirado ? ' laranja' : ''}">Inteirado ${brlC(c.inteirado)}</span>
      ${c.por ? `<span class="pill">Finalizada por ${esc(PESSOAS[c.por]?.nome || '')}</span>` : ''}</div>`}
    <details><summary style="font-size:13.5px;color:var(--azul-700);font-weight:600;cursor:pointer">${(c.itens || []).length} itens</summary>
      <ul>${(c.itens || []).map((i) => `<li>${avatar(i.por)}<span>${esc(i.nome)}${i.marca ? ` <small style="color:var(--tinta-3)">${esc(i.marca)}</small>` : ''} <small style="color:var(--tinta-3)">· ${esc(textoQtd(i))}</small></span><span>${brl(i.preco * i.qtd)}</span></li>`).join('')}</ul>
      ${ehPais() ? `<button class="btn-sec perigo" style="margin-top:8px;min-height:40px;font-size:13.5px" data-del="${esc(c.id)}">Excluir compra</button>` : ''}
    </details>
  </div>`;
}

function atualizarSugestoes() {
  const nomes = new Set();
  estado.compras.forEach((c) => (c.itens || []).forEach((i) => nomes.add(i.nome)));
  estado.precos.forEach((p) => nomes.add(p.nome));
  $('#sugestoes').innerHTML = [...nomes].slice(0, 300).map((n) => `<option value="${esc(n)}">`).join('');
}

// ---------------------------------------------------------------- compartilhar / instalar
function abrirCompartilhar() {
  const link = linkDaFamilia();
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  abrirModal(`
    <h2>Link da família</h2>
    <p style="color:var(--tinta-2);margin-top:-6px;font-size:14.5px">Mande este link para a Ariane e o Pedro. Quem abrir vê a mesma lista, ao vivo. <b>O link é a chave</b>: compartilhe só com a família.</p>
    <div class="campo"><input class="entrada" readonly value="${esc(link)}" id="link-fam" style="font-size:13px" /></div>
    <div class="acoes-folha"><button class="btn-sec" id="copiar">Copiar</button>${navigator.share ? '<button class="btn" id="enviar">Enviar…</button>' : ''}</div>
    <div class="passo" style="margin-top:16px">
      <h2>📲 Instalar na tela inicial</h2>
      ${estado.instalar ? '<button class="btn largo" id="instalar" style="margin-bottom:8px">Instalar agora</button>' : ''}
      ${ios
        ? '<p>No iPhone, pelo <b>Safari</b>: toque em <b>Compartilhar</b> (quadrado com seta) → <b>Adicionar à Tela de Início</b>.</p>'
        : '<p>No Android, pelo <b>Chrome</b>: toque no menu <b>⋮</b> → <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>).</p>'}
    </div>
    <button class="btn-sec" style="width:100%;margin-top:4px" data-fechar>Fechar</button>`);
  $('#copiar').onclick = async () => {
    try { await navigator.clipboard.writeText(link); toast('Link copiado'); } catch { $('#link-fam').select(); document.execCommand('copy'); toast('Link copiado'); }
  };
  if ($('#enviar')) $('#enviar').onclick = () => navigator.share({ title: 'Lista de Mercado da família', text: 'Nossa lista de mercado (ao vivo):', url: link }).catch(() => {});
  if ($('#instalar')) $('#instalar').onclick = async () => { estado.instalar.prompt(); await estado.instalar.userChoice; estado.instalar = null; fecharModal(); };
}

// ---------------------------------------------------------------- modal / toast
let modalTravado = false;
function abrirModal(html, { semFechar } = {}) {
  modalTravado = !!semFechar;
  $('#folha').innerHTML = html;
  $('#modal').hidden = false;
  document.body.style.overflow = 'hidden';
}
function fecharModal(forcar) {
  if (modalTravado && !forcar) return;
  modalTravado = false;
  $('#modal').hidden = true;
  $('#folha').innerHTML = '';
  document.body.style.overflow = '';
}

let toastTimer;
function toast(msg, ms = 3000, acao) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${acao ? `<button>${esc(acao.rotulo)}</button>` : ''}`;
  t.hidden = false;
  if (acao) t.querySelector('button').onclick = () => { t.hidden = true; acao.fn(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}

// ---------------------------------------------------------------- câmera (imagem só temporária)
let stream = null;
let cbCamera = null;
let cbCancelar = null;

async function abrirCamera(modo, cb, cancelar) {
  cbCamera = cb;
  cbCancelar = cancelar || null;
  fecharModal(true);
  $('#camera-dica').textContent = modo === 'preco' ? 'Enquadre a etiqueta de preço' : 'Enquadre a embalagem ou a etiqueta do produto';
  $('#camera-lendo').hidden = true;
  $('#camera').hidden = false;
  prepararOCR().catch(() => {}); // já vai baixando o leitor enquanto a pessoa enquadra
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('sem câmera ao vivo');
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    const v = $('#camera-video');
    v.srcObject = stream;
    await v.play().catch(() => {});
  } catch (e) {
    // sem permissão / sem câmera ao vivo: usa a câmera do sistema (a foto não é salva na galeria)
    $('#camera-dica').textContent = 'Toque em “Câmera do celular” para tirar a foto';
  }
}

function pararStream() {
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
  const v = $('#camera-video');
  v.pause();
  v.srcObject = null;
}

function fecharCamera() {
  pararStream();
  $('#camera').hidden = true;
}

async function processar(origem, liberar) {
  $('#camera-lendo').hidden = false;
  $('#camera-progresso').textContent = 'Lendo a imagem…';
  let r;
  try {
    r = await Promise.race([
      lerImagem(origem, (m) => {
        if (m.status && m.progress != null) {
          const st = /loading|load/i.test(m.status) ? 'Preparando o leitor' : 'Lendo';
          $('#camera-progresso').textContent = `${st}… ${Math.round(m.progress * 100)}%`;
        }
      }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('demorou demais')), 60000)),
    ]);
  } catch (e) {
    console.warn(e);
    r = { erro: e.message || true };
  } finally {
    liberar && liberar();
  }
  fecharCamera();
  const cb = cbCamera;
  cbCamera = null;
  cb && cb(r);
}

$('#camera-cancelar').onclick = () => { cbCamera = null; fecharCamera(); const c = cbCancelar; cbCancelar = null; c && c(); };
$('#camera-ler').onclick = () => {
  const v = $('#camera-video');
  if (!stream || !v.videoWidth) { $('#camera-input').click(); return; }
  // copia o quadro atual (recorte central) para um canvas em memória e desliga a câmera
  const vw = v.videoWidth, vh = v.videoHeight;
  const cw = Math.round(vw * 0.9), ch = Math.min(vh, Math.round(cw * 0.75));
  const c = document.createElement('canvas');
  c.width = cw; c.height = ch;
  c.getContext('2d').drawImage(v, (vw - cw) / 2, (vh - ch) / 2, cw, ch, 0, 0, cw, ch);
  pararStream();
  processar(c, () => { c.width = 0; c.height = 0; });
};
$('#camera-input').onchange = async (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = ''; // não guarda referência ao arquivo
  if (!f) return;
  pararStream();
  let bmp;
  try {
    bmp = await createImageBitmap(f);
  } catch {
    const img = new Image();
    const url = URL.createObjectURL(f);
    img.src = url;
    await img.decode().catch(() => {});
    bmp = img;
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  processar(bmp, () => { bmp.close && bmp.close(); });
};

// ---------------------------------------------------------------- service worker
function registrarSW() {
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

iniciar();
