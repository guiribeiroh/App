// Camada de nuvem: Firebase Firestore (banco compartilhado com sincronização em tempo real).
// Estrutura:
//   listas/{lista}                 -> { criadaEm, vaG, vaA }  (saldos do VA em centavos)
//   listas/{lista}/itens/{id}      -> itens da lista atual
//   listas/{lista}/compras/{id}    -> histórico de compras finalizadas
//   listas/{lista}/precos/{id}     -> registros de preço (evolução mês a mês)

const V = '13.4.0';
const BASE = `https://www.gstatic.com/firebasejs/${V}`;

let fs = null; // módulo firestore
let db = null;
let listaId = null;

export async function conectar(config, id, { emulador } = {}) {
  const appMod = await import(`${BASE}/firebase-app.js`);
  fs = await import(`${BASE}/firebase-firestore.js`);
  const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(config);
  try {
    db = fs.initializeFirestore(app, {
      localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }),
      ignoreUndefinedProperties: true,
    });
  } catch (e) {
    // navegador sem IndexedDB (ex.: aba anônima) -> cache em memória
    try {
      db = fs.initializeFirestore(app, { ignoreUndefinedProperties: true });
    } catch {
      db = fs.getFirestore(app);
    }
  }
  if (emulador) {
    try { fs.connectFirestoreEmulator(db, emulador.host, emulador.port); } catch {}
  }
  listaId = id;
  return db;
}

const refLista = () => fs.doc(db, 'listas', listaId);
const col = (nome) => fs.collection(db, 'listas', listaId, nome);

export function novoId() {
  return fs.doc(col('itens')).id;
}

export async function garantirLista() {
  // cria o documento da lista se ainda não existir (não sobrescreve saldos)
  await fs.setDoc(refLista(), { versao: 1 }, { merge: true });
}

export function ouvir({ onLista, onItens, onCompras, onPrecos, onErro }) {
  const meta = { includeMetadataChanges: true };
  const subs = [
    fs.onSnapshot(refLista(), meta, (s) => onLista(s.data() || {}, s.metadata), onErro),
    fs.onSnapshot(col('itens'), meta, (s) => onItens(s.docs.map((d) => ({ id: d.id, ...d.data() })), s.metadata), onErro),
    fs.onSnapshot(fs.query(col('compras'), fs.orderBy('data', 'desc')), (s) => onCompras(s.docs.map((d) => ({ id: d.id, ...d.data() }))), onErro),
    fs.onSnapshot(col('precos'), (s) => onPrecos(s.docs.map((d) => ({ id: d.id, ...d.data() }))), onErro),
  ];
  return () => subs.forEach((u) => u());
}

// Escritas não esperam o servidor: o Firestore aplica na hora (offline também) e sincroniza.
function semEsperar(p) {
  p.catch((e) => window.dispatchEvent(new CustomEvent('erro-nuvem', { detail: e })));
}

export function salvarItem(item) {
  const { id, ...dados } = item;
  dados.atualizadoEm = Date.now();
  semEsperar(fs.setDoc(fs.doc(col('itens'), id), dados, { merge: true }));
}

export function atualizarItem(id, campos) {
  semEsperar(fs.updateDoc(fs.doc(col('itens'), id), { ...campos, atualizadoEm: Date.now() }));
}

export function removerItem(id) {
  semEsperar(fs.deleteDoc(fs.doc(col('itens'), id)));
}

export function salvarVA(campo, centavos) {
  semEsperar(fs.setDoc(refLista(), { [campo]: Math.max(0, Math.round(centavos)) }, { merge: true }));
}

export function registrarPrecos(registros) {
  const b = fs.writeBatch(db);
  for (const r of registros) b.set(fs.doc(col('precos')), r);
  semEsperar(b.commit());
}

export function removerCompra(id) {
  semEsperar(fs.deleteDoc(fs.doc(col('compras'), id)));
}

/**
 * Finaliza a compra numa única operação atômica:
 * grava no histórico, desconta o VA (Guilherme primeiro, depois Ariane),
 * registra os preços e tira da lista os itens que estavam no carrinho.
 */
export function finalizarCompra({ compra, itensIds, usoG, usoA, precos }) {
  const b = fs.writeBatch(db);
  b.set(fs.doc(col('compras')), compra);
  if (usoG > 0) b.set(refLista(), { vaG: fs.increment(-usoG) }, { merge: true });
  if (usoA > 0) b.set(refLista(), { vaA: fs.increment(-usoA) }, { merge: true });
  for (const r of precos) b.set(fs.doc(col('precos')), r);
  for (const id of itensIds) b.delete(fs.doc(col('itens'), id));
  return b.commit();
}
