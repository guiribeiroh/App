# Lista de Mercado 🛒

Aplicativo web (PWA) da lista de mercado da família: Guilherme, Ariane e Pedro usam ao mesmo tempo, cada um no seu celular, com **sincronização em tempo real na nuvem** (Firebase Firestore).

- Lista compartilhada, separada em categorias que abrem e fecham. A categoria é sugerida pelo nome e o app diferencia congelado de fresco (ex.: *pão de queijo congelado* vai para Congelados).
- Cada item mostra quem adicionou (G / A / P). O Pedro vê só os itens dele; Guilherme e Ariane veem tudo.
- Marcar o que já está no carrinho, com o total do carrinho sempre visível.
- Cartão **"Disponível no VA"**: soma o saldo do Guilherme e o da Ariane e compara ao vivo com o carrinho.
- **Adicionar por foto**: lê nome, marca e preço da etiqueta. A imagem fica só na memória, não é salva no celular e é descartada logo depois da leitura.
- **Comparar**: preço por kg, por litro ou por unidade, qual tem melhor custo-benefício e a evolução do preço mês a mês.
- **Histórico**: totais por mês, total do ano, quanto saiu do VA e quanto foi inteirado.
- Funciona com sinal fraco: o que for feito fica salvo no celular e sincroniza assim que a conexão voltar.

## Como funciona o link da família

O link tem o formato `https://…/#l=<código longo>`. Quem tem o link abre a lista da família, então **o link é a chave**: mande só para a família.
Os dados ficam no Firestore (nuvem do Google). Fechou o app ou trocou de celular? É só abrir o link de novo e a lista, o histórico e os saldos continuam lá.

## Configuração (uma vez só, uns 5 minutos)

### 1. Colocar o site no ar (GitHub Pages)
No repositório do GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**. Escolha o branch `claude/lista-mercado-pwa-2urxug` (ou `main`, depois do merge), pasta `/ (root)`, e clique em **Save**.
O endereço do site vai ser `https://guiribeiroh.github.io/app/`.

### 2. Criar o banco da família (Firebase, gratuito)
1. Entre em <https://console.firebase.google.com> → **Criar projeto**. Pode desativar o Analytics.
2. **Criação → Firestore Database → Criar banco de dados**: local `southamerica-east1 (São Paulo)`, **modo produção**.
3. Na aba **Regras** do Firestore, cole o conteúdo de [`firestore.rules`](firestore.rules) e clique em **Publicar**.
4. **⚙️ Configurações do projeto → Seus apps → Web (`</>`)**: registre o app (não precisa de Hosting) e copie o bloco `firebaseConfig`.

### 3. Conectar e criar a lista
Abra `https://guiribeiroh.github.io/app/` no celular, cole o bloco `firebaseConfig`, toque em **Conectar** e depois em **Criar lista da família**.
O app mostra o **link da família**. Mande para a Ariane e o Pedro (pelo WhatsApp, por exemplo).

> Opcional: para o link ficar mais curto, coloque a configuração em `js/config.js` (`export const FIREBASE_CONFIG = { ... }`). A configuração web do Firebase não é segredo: ela só identifica o projeto. Quem controla o acesso são as regras e o código da lista.

### 4. Instalar na tela inicial
- **Android (Chrome)**: menu ⋮ → **Instalar app**.
- **iPhone (Safari)**: Compartilhar → **Adicionar à Tela de Início**.

## Estrutura

```
index.html            estrutura do app
css/app.css           visual (branco + tons de azul)
js/app.js             telas: lista, VA, comparar, histórico, câmera
js/nuvem.js           Firestore (tempo real, cache offline)
js/categorias.js      sugestão automática de categoria (congelado × fresco)
js/ocr.js             leitura da etiqueta no próprio celular (Tesseract), sem salvar foto
js/graficos.js        gráficos em SVG
sw.js                 service worker (abre rápido e com sinal fraco)
firestore.rules       regras de segurança do banco
docs/PROJETO.md       registro do projeto e plano para versão comercial (Play Store)
```
