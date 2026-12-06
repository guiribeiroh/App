// Leitura de etiqueta/embalagem pela câmera.
// A imagem NUNCA é salva: o quadro da câmera vai para um <canvas> em memória,
// é lido pelo OCR (Tesseract, roda no próprio celular) e descartado em seguida.

import { ehCongelado } from './categorias.js';

const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@7/dist/tesseract.min.js';
let workerPromise = null;

function carregarScript(src) {
  return new Promise((ok, erro) => {
    if (window.Tesseract) return ok();
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => erro(new Error('Falha ao carregar o leitor de imagem'));
    document.head.appendChild(s);
  });
}

export function prepararOCR(onProgresso) {
  if (!workerPromise) {
    workerPromise = (async () => {
      await carregarScript(TESSERACT_URL);
      const w = await window.Tesseract.createWorker(['por'], 1, {
        logger: (m) => onProgresso && onProgresso(m),
      });
      return w;
    })().catch((e) => {
      workerPromise = null;
      throw e;
    });
  }
  return workerPromise;
}

/** Pré-processa (escala + cinza + contraste) em um canvas temporário. */
function preprocessar(origem) {
  const larg = origem.videoWidth || origem.width;
  const alt = origem.videoHeight || origem.height;
  const escala = Math.min(1, 1800 / Math.max(larg, alt));
  const c = document.createElement('canvas');
  c.width = Math.round(larg * escala);
  c.height = Math.round(alt * escala);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(origem, 0, 0, c.width, c.height);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    let g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    g = Math.max(0, Math.min(255, (g - 128) * 1.35 + 128));
    d[i] = d[i + 1] = d[i + 2] = g;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function descartarCanvas(c) {
  if (!c) return;
  try {
    c.getContext('2d').clearRect(0, 0, c.width, c.height);
  } catch {}
  c.width = 0;
  c.height = 0;
}

/** Lê a imagem (video/canvas/ImageBitmap) e devolve {nome, marca, preco, detalhes, congelado, texto}. */
export async function lerImagem(origem, onProgresso) {
  const worker = await prepararOCR(onProgresso);
  let c = preprocessar(origem);
  try {
    const { data } = await worker.recognize(c, {}, { text: true, blocks: true });
    return interpretar(data);
  } finally {
    descartarCanvas(c);
    c = null;
  }
}

const MARCAS = [
  'Nestlé', 'Sadia', 'Perdigão', 'Seara', 'Aurora', 'Ypê', 'Omo', 'Coca-Cola', 'Pepsi', 'Antarctica', 'Italac',
  'Piracanjuba', 'Camil', 'Tio João', 'Kicaldo', 'Pilão', '3 Corações', 'Melitta', 'Qualy', 'Doriana', 'Tirolez',
  'Vigor', 'Danone', 'Batavo', 'Elegê', 'Itambé', 'Parmalat', 'Bauducco', 'Pullman', 'Wickbold', 'Visconti',
  'Marilan', 'Piraquê', 'Mabel', 'Elma Chips', 'Lacta', 'Garoto', 'Ferrero', 'Kinder', 'Colgate', 'Oral-B',
  'Sensodyne', 'Dove', 'Rexona', 'Nivea', 'Palmolive', 'Protex', 'Lux', 'Pantene', 'Seda', 'Elseve', 'Neve',
  'Personal', 'Scott', 'Pampers', 'Huggies', 'Veja', 'Ajax', 'Pinho Sol', 'Bombril', 'Comfort', 'Downy',
  'Minuano', 'Limpol', 'Swift', 'Friboi', 'Maturatta', 'Liza', 'Soya', "Hellmann's", 'Heinz', 'Quero', 'Fugini',
  'Elefante', 'Knorr', 'Maggi', 'Sazón', 'Kitano', 'Dona Benta', 'Renata', 'Adria', 'Barilla', 'Galo',
  'Fleischmann', 'Yoki', 'União', 'Guarani', 'Native', 'Toddy', 'Nescau', 'Ninho', 'Molico', 'Moça', 'Mococa',
  'Forno de Minas', 'Pif Paf', 'Activia', 'Yakult', 'Brahma', 'Skol', 'Heineken', 'Itaipava', 'Del Valle',
  'Tang', 'Crystal', 'Minalba', 'Bonafont', 'Lindoya', 'Red Bull', 'Monster', 'Fanta', 'Schweppes', 'Pringles',
  'Ruffles', 'Doritos', 'Cheetos', 'Fandangos', 'Trento', 'Oreo', 'Club Social', 'Trakinas', 'Passatempo',
  'Negresco', 'Tostines', 'Nissin', 'Vitarella', 'Fofura', 'Massa Leve', 'Predilecta', 'Quaker', 'Mavalério',
  'Kellogg', 'Sucrilhos', 'Polenghi', 'Président', 'Catupiry', 'Pão de Açúcar', 'Taeq', 'Qualitá', 'Great Value',
  'Carrefour', 'Assaí', 'Atacadão', 'Brilhante', 'Tixan', 'Ariel', 'Vanish', 'Sanol', 'Harpic', 'Sapólio',
  'Baygon', 'SBP', 'Raid', 'Johnson', "Johnson's", 'Granado', 'Natura', 'Boticário', 'Above', 'Axe', 'Gillette',
  'Bic', 'Always', 'Intimus', 'Carefree', 'Sempre Livre', 'Cotonete', 'Jontex', 'Sonho de Valsa', 'Ouro Branco',
  'Bis', 'Kit Kat', 'Twix', 'Snickers', 'M&M', 'Hershey', 'Arcor', 'Fini', 'Dori', 'Peccin', 'Cacau Show',
];

function semAcento(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function linhasComAltura(data) {
  const linhas = [];
  for (const b of data.blocks || []) {
    for (const p of b.paragraphs || []) {
      for (const l of p.lines || []) {
        const texto = (l.text || '').replace(/\s+/g, ' ').trim();
        if (!texto) continue;
        const alturas = (l.words || []).map((w) => w.bbox.y1 - w.bbox.y0).filter((h) => h > 0);
        const altura = alturas.length ? Math.max(...alturas) : l.bbox.y1 - l.bbox.y0;
        linhas.push({ texto, altura, conf: l.confidence ?? 50, words: l.words || [] });
      }
    }
  }
  if (!linhas.length && data.text) {
    for (const t of data.text.split('\n')) if (t.trim()) linhas.push({ texto: t.trim(), altura: 10, conf: 50, words: [] });
  }
  return linhas;
}

export function extrairPreco(linhas) {
  const cands = [];
  for (const l of linhas) {
    const t = l.texto.replace(/(\d)[oO]/g, '$10').replace(/[oO](\d)/g, '0$1').replace(/[Il|](\d)/g, '1$1');
    const porUnid = /\/\s*(kg|k9|l|lt|un|100\s*g|g)\b|por\s+(kg|quilo|litro)|pre[çc]o\s+(do|por)\s+(kg|litro|l)\b/i.test(t);
    const re = /(R\s*\$|RS|R5)?\s*(\d{1,4})\s*[,.]\s*(\d{2})(?!\d)/g;
    let m;
    while ((m = re.exec(t))) {
      const valor = parseFloat(m[2] + '.' + m[3]);
      if (!(valor > 0 && valor < 5000)) continue;
      // altura do "pedaço" com o número: as letras grandes da etiqueta são o preço principal
      let altura = l.altura;
      const w = l.words.find((w) => w.text && w.text.includes(m[2]));
      if (w) altura = w.bbox.y1 - w.bbox.y0;
      cands.push({ valor, altura, rs: !!m[1], porUnid });
    }
    // preço com centavos sobrescritos e separados: "R$ 12 90"
    const m2 = /(R\s*\$|RS)\s*(\d{1,4})\s+(\d{2})\b/.exec(t);
    if (m2) cands.push({ valor: parseFloat(m2[2] + '.' + m2[3]), altura: l.altura, rs: true, porUnid });
  }
  if (!cands.length) return null;
  const pontuar = (c) => c.altura * (c.rs ? 1.3 : 1) * (c.porUnid ? 0.5 : 1);
  cands.sort((a, b) => pontuar(b) - pontuar(a));
  return cands[0].valor;
}

function ehLinhaDeNome(t) {
  const letras = (t.match(/[A-Za-zÀ-ÿ]/g) || []).length;
  const digitos = (t.match(/\d/g) || []).length;
  if (letras < 3) return false;
  if (digitos > letras) return false;
  const n = semAcento(t);
  if (/^(r\s*\$|preco|oferta|promocao|leve|pague|cod|codigo|ean|validade|un\b|unid|kg\b|cada|valor|economize|clube|cartao|apenas|somente|de:|por:|a vista)/.test(n)) return false;
  if (/(preco por|preco do kg|r\$\s*\/|\/kg|codigo|ean|data|www\.|\.com)/.test(n)) return false;
  return true;
}

function limparNome(t) {
  return t
    .replace(/R\s*\$.*$/i, '')
    .replace(/[|_*#@~^<>{}[\]\\=+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function capitalizar(t) {
  const minus = ['de', 'da', 'do', 'das', 'dos', 'e', 'com', 'em', 'sem', 'para'];
  return t
    .toLowerCase()
    .split(' ')
    .map((p, i) => (i > 0 && minus.includes(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(' ');
}

export function interpretar(data) {
  const linhas = linhasComAltura(data);
  const textoTodo = linhas.map((l) => l.texto).join('\n');
  const preco = extrairPreco(linhas);

  // marca conhecida
  let marca = '';
  const tn = ' ' + semAcento(textoTodo).replace(/[^a-z0-9& ]+/g, ' ') + ' ';
  for (const m of MARCAS) {
    const mn = semAcento(m).replace(/[^a-z0-9& ]+/g, ' ').trim();
    if (mn.length >= 2 && tn.includes(' ' + mn + ' ')) {
      if (mn.length > semAcento(marca).length) marca = m;
    }
  }

  // tamanho da embalagem (500g, 1kg, 2L, 12un)
  const emb = /(\d+(?:[.,]\d+)?)\s*(kg|g|gr|ml|l|lt|litros?|un|unid|unidades)\b/i.exec(textoTodo);
  let detalhes = '';
  if (emb) detalhes = emb[1].replace('.', ',') + ' ' + emb[2].toLowerCase().replace(/^gr$/, 'g').replace(/^lt$/, 'L').replace(/^l$/, 'L');

  // nome = linhas de texto mais altas que não são preço/código
  const nomeLinhas = linhas
    .filter((l) => ehLinhaDeNome(l.texto) && l.conf > 35)
    .map((l) => ({ ...l, texto: limparNome(l.texto) }))
    .filter((l) => l.texto.length >= 3);
  let nome = '';
  if (nomeLinhas.length) {
    const maxAlt = Math.max(...nomeLinhas.map((l) => l.altura));
    const fortes = nomeLinhas.filter((l) => l.altura >= maxAlt * 0.6).slice(0, 2);
    nome = fortes.map((l) => l.texto).join(' ');
  }
  // tira a marca e o tamanho do nome (marca vai para a descrição)
  if (marca) nome = nome.replace(new RegExp(marca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), ' ');
  if (emb) nome = nome.replace(emb[0], ' ');
  nome = nome.replace(/\s+/g, ' ').replace(/^[^A-Za-zÀ-ÿ]+|[^A-Za-zÀ-ÿ0-9)]+$/g, '').trim();
  if (nome.length > 48) nome = nome.slice(0, 48).replace(/\s+\S*$/, '');
  nome = nome ? capitalizar(nome) : '';

  return {
    nome,
    marca,
    preco,
    detalhes,
    congelado: ehCongelado(textoTodo) || /-\s*18\s*[°º]?\s*c/i.test(textoTodo),
    texto: textoTodo,
  };
}
