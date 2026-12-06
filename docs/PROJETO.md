# Lista de Mercado: registro do projeto e visão comercial

> Documento para retomar o projeto no futuro: o que existe hoje (versão da família) e o plano para transformar o app em produto comercial (Play Store, login Google, várias famílias).
> Última atualização: dezembro de 2026.

---

## 1. Situação atual (versão da família, em uso)

**Status:** em produção e usado pela família (Guilherme, Ariane e Pedro). Testado em nuvem nos celulares do Guilherme e da Ariane, funcionando.

| Item | Valor |
|---|---|
| Site (PWA) | https://guiribeiroh.github.io/App/ |
| Repositório | github.com/guiribeiroh/App, branch `claude/lista-mercado-pwa-2urxug` |
| Hospedagem | GitHub Pages (Settings → Pages → branch acima, pasta raiz) |
| Banco | Firebase Firestore, projeto `lista-mercado-c13c8`, plano Spark (gratuito) |
| Configuração Firebase | `js/config.js` (não é segredo: só identifica o projeto) |
| Regras do banco | `firestore.rules` (publicadas no console do Firebase) |

### Como funciona hoje
- **Acesso:** o "link da família" (`…/App/#l=<código>`) é a chave. O código é aleatório e longo (~36 caracteres) e as regras impedem listar ou procurar listas. Não há login.
- **Pessoas fixas no código:** Guilherme (G), Ariane (A) e Pedro (P), definidas em `js/app.js` (`PESSOAS`). Cada aparelho lembra quem é (localStorage + cookie).
- **Regras de visão:** os pais veem todos os itens e o total geral. O Pedro vê só os itens dele, não vê o VA e não finaliza compra.
- **Dados no Firestore:**
  - `listas/{lista}`: `vaG` e `vaA` (saldos do VA em centavos);
  - `listas/{lista}/itens/{id}`: itens da lista atual;
  - `listas/{lista}/compras/{id}`: histórico (total, VA por cartão e valor inteirado, em centavos);
  - `listas/{lista}/precos/{id}`: registros de preço para a evolução mês a mês.
- **Tempo real e offline:** `onSnapshot` + cache persistente do Firestore (funciona sem sinal e sincroniza depois).
- **Funcionalidades entregues:**
  - lista por categorias (11 categorias, sugestão automática pelo nome, diferenciando congelado e fresco, com correção manual e opção "Automática");
  - carrinho com total sempre visível;
  - cartão "Disponível no VA": soma dos dois cartões, barra de uso e aviso "sobram / faltam";
  - finalizar compra: desconta o VA (primeiro Guilherme, depois Ariane) e registra no histórico quanto saiu do VA e quanto foi inteirado;
  - comparador de preço por kg, litro e unidade, com o melhor custo-benefício;
  - evolução de preços mês a mês;
  - histórico com total por mês, total do ano e gráfico;
  - adicionar item e preço por foto.
- **Leitura de foto (OCR):** Tesseract.js rodando no próprio celular (gratuito, sem servidor). A imagem fica só num canvas em memória e é descartada; nada vai para a galeria. O formulário sempre abre preenchido para conferência.
- **Testes:** um teste automatizado (Playwright) com 3 aparelhos simultâneos rodou contra o emulador do Firestore, e um teste de sincronização rodou contra o Firestore real. Os scripts ficaram fora do repositório; recriar se necessário.

### Limitações conhecidas
- O OCR foi validado com etiqueta sintética. Com etiqueta real, pode errar com reflexo, letra pequena ou preço "de/por". Melhoria possível: visão por IA (Claude ou Google Cloud Vision) via backend.
- Não há login: quem tem o link entra. Pessoas e cartões de VA estão fixos no código.
- O site e o código são públicos (GitHub Pages gratuito). Os dados ficam protegidos pelo código da lista.

---

## 2. Visão comercial (próxima fase)

**Objetivo:** vender o app para outras famílias, com download pela Play Store (e depois App Store).
- Cada família cria a sua conta com **login Google**.
- Dentro da família há **perfis de adulto e de criança**.
- O app é configurável: sem nomes nem cartões fixos.

### 2.1 Mudanças de produto
- **Login Google** (Firebase Authentication) no lugar do "link é a chave".
- **Família como entidade:** criar família, convidar membros (link ou código de convite com validade) e remover membros.
- **Perfis:**
  - adulto: vê tudo, finaliza compras, gerencia cartões e membros;
  - criança: lista própria e visão restrita, como o Pedro hoje.
  - A criança pode usar um perfil gerenciado no aparelho do adulto ou conta Google infantil (Family Link).
- **Cartões / formas de pagamento configuráveis:** quantos cartões de VA ou VR quiser, com nome e ordem de desconto.
- **Categorias configuráveis** (manter as 11 atuais como padrão).
- **Várias listas por família** (mercado, feira, farmácia…).
- **OCR melhor:** leitura por IA no servidor (Cloud Function), com limite por plano.
- **Notificações:** por exemplo, "Ariane finalizou a compra" ou "Pedro adicionou 3 itens".
- **Exportar** o histórico (planilha ou PDF).

### 2.2 Mudanças técnicas
- **Regras do Firestore por membro autenticado** (`request.auth.uid` dentro de `familias/{id}/membros`), em vez do código no link.
- **Estrutura sugerida:**
  - `familias/{familia}` com `membros/{uid}` (papel: adulto / criança);
  - `listas/{lista}`, com itens, compras, precos e cartoes;
  - `usuarios/{uid}`.
- **Migração:** importar a lista atual da família para a nova estrutura, sem perder histórico.
- **Empacotamento para a Play Store:**
  - **TWA (Trusted Web Activity)** via Bubblewrap/PWABuilder: reaproveita o PWA quase inteiro e exige um domínio próprio com Digital Asset Links;
  - ou **Capacitor**: mais acesso nativo (câmera, notificações, compras).
- **Domínio próprio** (ex.: `listademercado.app`), em vez de `github.io`.
- **Hospedagem:** Firebase Hosting (mesmo projeto, CI no GitHub Actions).
- **Ambientes separados:** projeto Firebase de desenvolvimento e de produção. Não usar o projeto da família para testes do produto.
- Plano **Blaze** do Firebase quando houver Cloud Functions ou IA (pagamento por uso; configurar alertas de orçamento).

### 2.3 Monetização
- **Modelos possíveis:**
  - freemium: 1 lista e OCR limitado no grátis; plano família pago com várias listas, OCR por IA, histórico ilimitado e exportação;
  - ou compra única.
- **Na Play Store, a venda de recursos digitais tem que usar o Google Play Billing** (assinatura ou compra no app). A Google fica com uma taxa sobre as vendas.
- Validar preço com famílias reais antes de lançar (beta fechado na Play Console).

### 2.4 Obrigações legais e de loja (checar antes de publicar)
- **LGPD:**
  - política de privacidade;
  - consentimento;
  - exclusão de conta e dados;
  - indicar onde os dados ficam (Firestore em São Paulo, se for o caso).
- **Dados de crianças:**
  - consentimento dos pais;
  - coleta mínima;
  - regras da Play Store para apps com público infantil (Families Policy / "Designed for Families").
- **Play Console:**
  - conta de desenvolvedor (taxa única);
  - formulário de segurança de dados;
  - classificação indicativa;
  - teste fechado antes da produção.
- **Marca:** checar disponibilidade do nome no INPI e na loja antes de investir em identidade visual.

### 2.5 Próximos passos sugeridos (quando retomar)
1. Definir nome, público-alvo e modelo de cobrança.
2. Criar um novo projeto Firebase "produto" (dev + prod) e um repositório próprio para o produto.
3. Implementar login Google, família, membros e perfis, com as novas regras de segurança.
4. Tornar pessoas, cartões e categorias configuráveis.
5. Empacotar com TWA ou Capacitor e fazer um beta fechado na Play Store com algumas famílias.
6. Assinatura via Google Play Billing, política de privacidade e lançamento.
