// Categorias e sugestão automática pelo nome do item.
// A sugestão leva em conta se o produto é congelado ou fresco, não só o nome.

export const CATEGORIAS = [
  { id: 'mercearia', nome: 'Mercearia', icone: '🥫' },
  { id: 'hortifruti', nome: 'Hortifruti', icone: '🍎' },
  { id: 'acougue', nome: 'Mistura / Açougue', icone: '🥩' },
  { id: 'laticinios', nome: 'Laticínios e frios', icone: '🧀' },
  { id: 'padaria', nome: 'Padaria', icone: '🥖' },
  { id: 'bebidas', nome: 'Bebidas', icone: '🧃' },
  { id: 'congelados', nome: 'Congelados', icone: '🧊' },
  { id: 'higiene', nome: 'Higiene', icone: '🧴' },
  { id: 'limpeza', nome: 'Limpeza', icone: '🧽' },
  { id: 'lanchinhos', nome: 'Lanchinhos', icone: '🍪' },
  { id: 'outros', nome: 'Outros', icone: '🛒' },
];

export const CAT_POR_ID = Object.fromEntries(CATEGORIAS.map((c) => [c.id, c]));

export function normalizar(txt) {
  return String(txt || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Palavras que indicam produto congelado (no nome, na etiqueta ou no detalhe).
const SINAIS_CONGELADO = [
  'congelad', 'congelar', 'frozen', 'manter congelado', 'ultracongelad', 'pre frit', 'pre assad',
  'sorvete', 'picole', 'acai', 'polpa', 'nuggets', 'nugget', 'empanad', 'lasanha', 'pizza',
  'hamburguer', 'hamburger', 'batata frita', 'batata palito', 'steak', 'iscas de peixe',
  'file de merluza', 'file de tilapia', 'merluza', 'camarao', 'gelo', 'vegetais congelados',
  'seleta de legumes', 'ervilha congelada', 'brocolis congelado', 'mandioca congelada',
  'escondidinho', 'pao de queijo congelado', 'massa de pastel congelada',
];

// Ordem importa: a primeira regra que bater vence.
const REGRAS = [
  ['limpeza', [
    'detergente', 'sabao em po', 'sabao liquido', 'sabao em barra', 'lava roupa', 'amaciante', 'agua sanitaria',
    'alvejante', 'desinfetante', 'multiuso', 'limpa vidro', 'lustra moveis', 'esponja', 'palha de aco', 'bombril',
    'saco de lixo', 'sacos de lixo', 'vassoura', 'rodo', 'pano de chao', 'pano de prato', 'flanela', 'cloro',
    'tira manchas', 'limpador', 'veja', 'pinho sol', 'ype', 'omo', 'comfort', 'downy', 'lava loucas', 'inseticida',
    'repelente', 'desentupidor', 'sapolio', 'saponaceo', 'luva de limpeza', 'odorizador', 'bom ar', 'aromatizador',
    'papel aluminio', 'filme pvc', 'pregador', 'prendedor', 'fosforo', 'vela', 'pilha', 'lampada', 'guardanapo',
    'papel toalha', 'copo descartavel', 'prato descartavel',
  ]],
  ['higiene', [
    'papel higienico', 'sabonete', 'shampoo', 'xampu', 'condicionador', 'creme dental', 'pasta de dente',
    'escova de dente', 'fio dental', 'enxaguante', 'desodorante', 'absorvente', 'fralda', 'lenco umedecido',
    'cotonete', 'algodao', 'protetor solar', 'hidratante', 'aparelho de barbear', 'barbeador', 'gilete',
    'espuma de barbear', 'creme de pentear', 'gel de cabelo', 'escova de cabelo', 'pente', 'band aid', 'curativo',
    'alcool em gel', 'talco', 'colgate', 'oral b', 'sensodyne', 'rexona', 'nivea', 'dove', 'protex', 'listerine',
    'esmalte', 'acetona', 'perfume', 'colonia', 'lamina',
  ]],
  ['congelados', SINAIS_CONGELADO],
  ['bebidas', [
    'agua mineral', 'agua com gas', 'agua de coco', 'refrigerante', 'refri', 'coca cola', 'coca', 'guarana',
    'pepsi', 'fanta', 'sprite', 'sukita', 'suco', 'nectar', 'cerveja', 'vinho', 'espumante', 'cachaca', 'vodka',
    'whisky', 'gin', 'energetico', 'cha gelado', 'ice tea', 'isotonico', 'gatorade', 'h2oh', 'tonica', 'kombucha',
    'del valle', 'tang', 'refresco em po', 'agua',
  ]],
  ['lanchinhos', [
    'biscoito', 'bolacha', 'salgadinho', 'chips', 'batata chips', 'doritos', 'ruffles', 'cheetos', 'fandangos',
    'pringles', 'chocolate', 'bombom', 'bala', 'chiclete', 'pirulito', 'pipoca', 'amendoim', 'paçoca', 'pacoca',
    'wafer', 'cookie', 'cookies', 'bis', 'kitkat', 'kit kat', 'trento', 'oreo', 'negresco', 'passatempo',
    'trakinas', 'club social', 'barra de cereal', 'barrinha', 'gelatina', 'pudim', 'mousse', 'doce de leite',
    'goiabada', 'marshmallow', 'jujuba', 'bolinho', 'ana maria', 'toddynho', 'danoninho', 'kinder', 'nutella',
    'snack', 'torcida', 'fofura', 'cereal matinal', 'sucrilhos', 'nescau cereal', 'granola',
  ]],
  ['padaria', [
    'pao frances', 'pao de forma', 'pao integral', 'pao de queijo', 'pao doce', 'pao de leite', 'pao sirio',
    'pao de hamburguer', 'pao de hot dog', 'pao', 'paes', 'bisnaguinha', 'baguete', 'croissant', 'sonho',
    'rosca', 'bolo', 'torrada', 'broa', 'ciabatta', 'focaccia', 'sanduiche', 'salgado', 'coxinha', 'esfiha',
    'empada', 'pastel', 'cuca', 'panetone', 'chocotone',
  ]],
  ['laticinios', [
    'leite', 'iogurte', 'queijo', 'mussarela', 'mucarela', 'muçarela', 'parmesao', 'requeijao', 'manteiga',
    'margarina', 'creme de leite', 'leite condensado', 'nata', 'coalhada', 'ricota', 'cream cheese',
    'presunto', 'apresuntado', 'mortadela', 'salame', 'peito de peru', 'blanquet', 'frios', 'provolone',
    'gorgonzola', 'prato', 'minas', 'catupiry', 'petit suisse', 'kefir', 'bebida lactea', 'ovo', 'ovos',
  ]],
  ['acougue', [
    'carne', 'frango', 'peito de frango', 'coxa', 'sobrecoxa', 'asa', 'file', 'bife', 'alcatra', 'picanha',
    'patinho', 'acem', 'musculo', 'costela', 'contrafile', 'maminha', 'fraldinha', 'cupim', 'lagarto', 'coxao',
    'carne moida', 'moida', 'linguica', 'salsicha', 'bacon', 'calabresa', 'paio', 'porco', 'suino', 'lombo',
    'pernil', 'bisteca', 'panceta', 'peixe', 'tilapia', 'salmao', 'sardinha fresca', 'figado', 'cordeiro',
    'mistura', 'charque', 'carne seca', 'kafta', 'almondega', 'hamburguer artesanal',
  ]],
  ['hortifruti', [
    'banana', 'maca', 'laranja', 'limao', 'mamao', 'melancia', 'melao', 'uva', 'morango', 'abacaxi', 'manga',
    'pera', 'kiwi', 'goiaba', 'maracuja', 'abacate', 'tangerina', 'mexerica', 'ponkan', 'caqui', 'ameixa',
    'pessego', 'coco', 'tomate', 'cebola', 'alho', 'batata', 'cenoura', 'beterraba', 'abobrinha', 'abobora',
    'pepino', 'pimentao', 'berinjela', 'chuchu', 'quiabo', 'jilo', 'mandioca', 'aipim', 'macaxeira', 'inhame',
    'alface', 'rucula', 'agriao', 'couve', 'repolho', 'brocolis', 'couve flor', 'espinafre', 'cheiro verde',
    'salsinha', 'cebolinha', 'coentro', 'hortela', 'manjericao', 'gengibre', 'vagem', 'milho verde', 'fruta',
    'frutas', 'verdura', 'legume', 'legumes', 'salada', 'cogumelo', 'champignon',
  ]],
  ['mercearia', [
    'arroz', 'feijao', 'acucar', 'sal', 'cafe', 'oleo', 'azeite', 'farinha', 'fuba', 'macarrao', 'espaguete',
    'massa', 'molho de tomate', 'extrato de tomate', 'catchup', 'ketchup', 'maionese', 'mostarda', 'vinagre',
    'tempero', 'sazon', 'caldo', 'knorr', 'maggi', 'miojo', 'lamen', 'atum', 'sardinha', 'milho', 'ervilha',
    'seleta', 'azeitona', 'palmito', 'aveia', 'tapioca', 'goma', 'polvilho', 'fermento', 'achocolatado',
    'nescau', 'toddy', 'cha', 'adocante', 'gelatina em po', 'leite em po', 'farofa', 'lentilha', 'grao de bico',
    'canjica', 'pipoca de panela', 'oregano', 'pimenta', 'colorau', 'cominho', 'canela', 'cravo', 'shoyu',
    'mel', 'geleia', 'creme de amendoim', 'biscoito de polvilho', 'racao', 'mistura para bolo',
  ]],
];

function contem(texto, termo) {
  // casa início de palavra; aceita até 2 letras a mais (plural/gênero: congelad-o, ovo-s)
  const re = new RegExp('(^| )' + termo + '[a-z]{0,2}( |$)');
  return re.test(texto);
}

export function ehCongelado(...textos) {
  const t = normalizar(textos.join(' '));
  if (!t) return false;
  return ['congelad', 'ultracongelad', 'frozen', 'manter congelado', 'pre frit', 'sorvete', 'picole']
    .some((s) => contem(t, s));
}

/**
 * Sugere a categoria. `congelado` = marcado no formulário (ou lido na etiqueta).
 * Ex.: "pão de queijo" -> Padaria; "pão de queijo congelado" ou congelado=true -> Congelados.
 */
export function sugerirCategoria(nome, { congelado = false, detalhes = '', marca = '' } = {}) {
  const t = normalizar(nome);
  if (!t) return 'outros';
  if (congelado || ehCongelado(nome, detalhes)) return 'congelados';
  // regras específicas por expressão completa primeiro (termos mais longos vencem)
  let melhor = null;
  for (const [cat, termos] of REGRAS) {
    for (const termo of termos) {
      const tn = normalizar(termo);
      if (tn && contem(t, tn)) {
        if (!melhor || tn.length > melhor.len) melhor = { cat, len: tn.length };
      }
    }
  }
  if (melhor) return melhor.cat;
  const m = normalizar(marca);
  if (m) {
    for (const [cat, termos] of REGRAS) if (termos.some((x) => normalizar(x) === m)) return cat;
  }
  return 'outros';
}

export function categoriaDoItem(item) {
  if (item.cat && item.cat !== 'auto' && CAT_POR_ID[item.cat]) return item.cat;
  return sugerirCategoria(item.nome, { congelado: !!item.congelado, detalhes: item.obs, marca: item.marca });
}
