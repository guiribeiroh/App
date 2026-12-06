// Gráficos em SVG puro, com dica ao tocar/passar o dedo.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function escalaBonita(max) {
  if (max <= 0) return { topo: 1, passos: [0, 1] };
  const bruto = max / 4;
  const pot = Math.pow(10, Math.floor(Math.log10(bruto)));
  const n = bruto / pot;
  const passo = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pot;
  const topo = Math.ceil(max / passo) * passo;
  const passos = [];
  for (let v = 0; v <= topo + 1e-9; v += passo) passos.push(v);
  return { topo, passos };
}

/** Barras verticais. dados: [{rot, valor, dica, atual}] ; fmtEixo(v) para o eixo Y */
export function barras(dados, fmtEixo) {
  const L = 340, A = 170, me = 40, md = 6, mt = 10, mb = 22;
  const larg = L - me - md, alt = A - mt - mb;
  const max = Math.max(0, ...dados.map((d) => d.valor));
  const { topo, passos } = escalaBonita(max);
  const bw = larg / dados.length;
  const barraW = Math.max(6, Math.min(18, bw - 6));
  let s = `<svg viewBox="0 0 ${L} ${A}" role="img">`;
  for (const p of passos) {
    const y = mt + alt - (p / topo) * alt;
    s += `<line class="grade" x1="${me}" x2="${L - md}" y1="${y}" y2="${y}"/>`;
    s += `<text class="eixo" x="${me - 6}" y="${y + 3.5}" text-anchor="end">${esc(fmtEixo(p))}</text>`;
  }
  dados.forEach((d, i) => {
    const cx = me + bw * i + bw / 2;
    const h = topo ? (d.valor / topo) * alt : 0;
    const y = mt + alt - h;
    const x = cx - barraW / 2;
    s += `<text class="eixo" x="${cx}" y="${A - 6}" text-anchor="middle">${esc(d.rot)}</text>`;
    if (h > 0) {
      const r = Math.min(4, h, barraW / 2);
      // topo arredondado, base reta
      s += `<path class="barra${d.atual ? ' atual' : ''}" data-i="${i}" d="M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + barraW - r} Q${x + barraW},${y} ${x + barraW},${y + r} V${y + h} Z"/>`;
    }
    s += `<rect class="alvo" data-i="${i}" data-x="${cx}" data-y="${Math.min(y, mt + alt - 2)}" x="${me + bw * i}" y="${mt}" width="${bw}" height="${alt + mb}" fill="transparent"/>`;
  });
  s += `<line class="grade" x1="${me}" x2="${L - md}" y1="${mt + alt}" y2="${mt + alt}" style="stroke:#d6e0f5"/>`;
  s += `</svg>`;
  return { html: `<div class="grafico" data-larg="${L}">${s}</div>`, dicas: dados.map((d) => d.dica) };
}

const CORES = ['#1d4ed8', '#0ea5e9'];

/** Linhas. series: [{nome, valores:[num|null]}], rotulos: [str] */
export function linhas(series, rotulos, fmtEixo, fmtValor) {
  const L = 340, A = 180, me = 46, md = 10, mt = 12, mb = 22;
  const larg = L - me - md, alt = A - mt - mb;
  const todos = series.flatMap((s) => s.valores).filter((v) => v != null);
  const max = Math.max(0, ...todos);
  const { topo, passos } = escalaBonita(max * 1.08);
  const n = rotulos.length;
  const xDe = (i) => me + (n === 1 ? larg / 2 : (larg * i) / (n - 1));
  const yDe = (v) => mt + alt - (v / topo) * alt;
  let s = `<svg viewBox="0 0 ${L} ${A}" role="img"><defs><linearGradient id="gradArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3b82f6" stop-opacity=".22"/><stop offset="1" stop-color="#3b82f6" stop-opacity="0"/></linearGradient></defs>`;
  for (const p of passos) {
    const y = yDe(p);
    s += `<line class="grade" x1="${me}" x2="${L - md}" y1="${y}" y2="${y}"/>`;
    s += `<text class="eixo" x="${me - 6}" y="${y + 3.5}" text-anchor="end">${esc(fmtEixo(p))}</text>`;
  }
  const passoRot = Math.ceil(n / 6);
  rotulos.forEach((r, i) => {
    if (i % passoRot === 0 || i === n - 1) s += `<text class="eixo" x="${xDe(i)}" y="${A - 6}" text-anchor="middle">${esc(r)}</text>`;
  });
  series.forEach((se, k) => {
    const cor = CORES[k % CORES.length];
    const pts = se.valores.map((v, i) => (v == null ? null : [xDe(i), yDe(v)])).filter(Boolean);
    if (!pts.length) return;
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    if (series.length === 1 && pts.length > 1) {
      s += `<path class="area" d="${d} L${pts[pts.length - 1][0]},${mt + alt} L${pts[0][0]},${mt + alt} Z"/>`;
    }
    s += `<path class="linha" style="stroke:${cor}" d="${d}"/>`;
    for (const p of pts) {
      if (k === 0) s += `<circle class="ponto" style="stroke:${cor}" cx="${p[0]}" cy="${p[1]}" r="4.5"/>`;
      else s += `<rect class="ponto" style="stroke:${cor}" x="${p[0] - 4}" y="${p[1] - 4}" width="8" height="8" rx="1.5"/>`;
    }
  });
  s += `<line class="cruz" x1="0" x2="0" y1="${mt}" y2="${mt + alt}" stroke="#94a3b8" stroke-dasharray="3 3" visibility="hidden"/>`;
  rotulos.forEach((r, i) => {
    const w = n === 1 ? larg : larg / (n - 1);
    const vals = series.map((se) => se.valores[i]).filter((v) => v != null);
    const yTopo = vals.length ? Math.min(...vals.map(yDe)) : mt + alt;
    s += `<rect class="alvo" data-i="${i}" data-x="${xDe(i)}" data-y="${yTopo - 6}" data-cruz="1" x="${xDe(i) - w / 2}" y="${mt}" width="${w}" height="${alt + mb}" fill="transparent"/>`;
  });
  s += `</svg>`;
  const dicas = rotulos.map((r, i) => {
    const linhasD = series
      .map((se, k) => (se.valores[i] == null ? '' : `<span style="color:${k ? '#7dd3fc' : '#bfdbfe'}">${k ? '■' : '●'}</span> ${esc(series.length > 1 ? se.nome + ': ' : '')}<b style="display:inline">${esc(fmtValor(se.valores[i]))}</b>`))
      .filter(Boolean);
    return linhasD.length ? `${esc(r)}<br>${linhasD.join('<br>')}` : '';
  });
  const legenda = series.length > 1
    ? `<div style="display:flex;gap:14px;font-size:13px;margin-bottom:6px;color:var(--tinta-2)">${series.map((se, k) => `<span><span style="color:${CORES[k]}">${k ? '■' : '●'}</span> ${esc(se.nome)}</span>`).join('')}</div>`
    : '';
  return { html: `${legenda}<div class="grafico" data-larg="${L}">${s}</div>`, dicas };
}

/** Liga as dicas (tooltip) a um gráfico já inserido no DOM. `dicas` são HTML já escapado. */
export function ligarDicas(container, dicas) {
  const g = container.querySelector('.grafico');
  if (!g) return;
  const svg = g.querySelector('svg');
  const L = +g.dataset.larg;
  const dica = document.createElement('div');
  dica.className = 'dica';
  dica.hidden = true;
  g.appendChild(dica);
  const cruz = svg.querySelector('.cruz');
  let ativa = null;
  const mostrar = (alvo) => {
    const i = +alvo.dataset.i;
    if (!dicas[i]) return esconder();
    const esc = svg.getBoundingClientRect().width / L;
    dica.innerHTML = dicas[i];
    dica.hidden = false;
    let x = +alvo.dataset.x * esc;
    const larg = g.clientWidth;
    x = Math.max(70, Math.min(larg - 70, x));
    dica.style.left = x + 'px';
    dica.style.top = Math.max(+alvo.dataset.y * esc, 40) + 'px';
    if (ativa) svg.querySelectorAll(`.barra[data-i="${ativa}"]`).forEach((b) => b.classList.remove('hover'));
    svg.querySelectorAll(`.barra[data-i="${i}"]`).forEach((b) => b.classList.add('hover'));
    ativa = String(i);
    if (cruz && alvo.dataset.cruz) {
      cruz.setAttribute('x1', alvo.dataset.x);
      cruz.setAttribute('x2', alvo.dataset.x);
      cruz.setAttribute('visibility', 'visible');
    }
  };
  const esconder = () => {
    dica.hidden = true;
    if (cruz) cruz.setAttribute('visibility', 'hidden');
    if (ativa) svg.querySelectorAll(`.barra[data-i="${ativa}"]`).forEach((b) => b.classList.remove('hover'));
    ativa = null;
  };
  svg.addEventListener('pointerover', (e) => e.target.classList.contains('alvo') && mostrar(e.target));
  svg.addEventListener('pointerdown', (e) => e.target.classList.contains('alvo') && mostrar(e.target));
  svg.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && esconder());
}
