# Diagnóstico Pré-Deploy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produzir um documento único de achados (`docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md`) cobrindo bugs de lógica, consistência de dados/arquitetura, segurança pré-deploy e qualidade de código no app inteiro construído até aqui — sem corrigir nada.

**Architecture:** Sem mudança de arquitetura do app. Uma dependência de desenvolvimento nova (nenhuma lib nova, só um script Node avulso) pra popular o emulador com dado sintético, usada só durante esta sessão e a de debugging seguinte.

**Tech Stack:** Next.js/React/Firebase Realtime Database já existentes. O script de seed usa só o SDK client do Firebase (`firebase/app`, `firebase/database`), já uma dependência do projeto — nenhuma dependência nova.

## Global Constraints

- Nenhuma mudança de código de produto nesta sessão — nem achados Critical são corrigidos aqui (spec, seção "Formato de saída"). Achados só são documentados.
- Todo teste (manual ou script) roda **só contra o emulador** (porta 9000, ver `firebase.json`), nunca contra produção. Antes de qualquer teste manual, confirmar `NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true` está ativo (já está em `.env.local`, mas reconferir é obrigatório — ver memória `project_lista_compras_dev_aponta_producao`).
- O script de seed é **descartável**: fica no repositório até o deploy, depois é removido (spec, seção "Dados de seed" — pendência já registrada nos "Próximos passos" da spec, fora do escopo deste plano).
- JavaScript puro, sem TypeScript (convenção do projeto).
- Achados usam sempre o mesmo template de severidade: **Critical** (quebra funcionalidade ou corrompe dado) / **Important** (comportamento errado ou risco real, sem quebrar o app) / **Minor** (cosmético, código morto, manutenibilidade).
- A ordem de execução das tasks abaixo **não segue a numeração das dimensões da spec** (1 a 4) — dimensões que só exigem leitura de código (2, 3, 4) rodam antes da que depende do dado semeado (1, testada via navegador). A numeração das seções do documento de achados continua 1-4, só a ordem de preenchimento muda.

---

## Contexto de dados (pra quem for executar este plano)

- **listId usado pelo app em dev:** `compartilhada` (default de `slugifyListId` em `src/lib/itemHelpers.js:62-73`, quando a URL não tem `?list=`). O seed escreve nesse listId.
- **Namespace do emulador que o app realmente usa:** `projeto-firebase-familia-a-default-rtdb` — **não** `projeto-firebase-familia-a`. Isso é diferente do namespace que os testes Vitest usam (`projeto-firebase-familia-a`, ver `src/lib/itemsRepository.test.js:12`). O motivo: `src/lib/firebaseConfig.js:4-11` inicializa o Firebase com o `databaseURL` de produção (`https://projeto-firebase-familia-a-default-rtdb.firebaseio.com`), e o SDK deriva o namespace do emulador a partir desse host **antes** de `connectDatabaseEmulator` redirecionar a conexão — só o host muda, o namespace já ficou resolvido. Essa pegadinha já foi descoberta e documentada numa sessão anterior (memória `project_lista_compras_dev_aponta_producao`); usar o namespace errado faz o app (ou uma checagem via REST) parecer "vazio" mesmo com o seed rodado com sucesso. **O script de seed deste plano usa deliberadamente o mesmo `databaseURL` de produção + `connectDatabaseEmulator`, exatamente como `firebaseConfig.js` faz, pra garantir que cai no namespace certo.**

---

### Task 1: Script de seed sintético pro emulador

**Files:**
- Create: `scripts/seed-emulador-diagnostico.mjs`

**Interfaces:**
- Consumes: nada (script standalone, só a API do SDK client do Firebase).
- Produces: dado no emulador (`shopping-lists/compartilhada`, namespace `projeto-firebase-familia-a-default-rtdb`) — categorias `mercado`/`farmacia`/`pet`, tags `promocao`/`hortifruti`, 6 itens comprados espalhados em 5 dos últimos 6 meses (1 mês fica vazio de propósito) e 2 itens em aberto. Usado pela Task 5 (teste manual do Dashboard e dos fluxos gerais).

Extensão `.mjs` (não `.js`) é proposital: o `package.json` deste projeto não tem `"type": "module"`, então um `.js` rodado direto com `node` seria interpretado como CommonJS e o `import` quebraria. `.mjs` força o Node a tratar o arquivo como ES module, sem precisar mudar a config do projeto.

- [ ] **Step 1: Escrever o script**

```js
// scripts/seed-emulador-diagnostico.mjs
//
// Popula o emulador do Firebase (nunca produção) com dado SINTÉTICO pra
// testar o Dashboard de gastos e os fluxos gerais durante o diagnóstico
// pré-deploy. Não existe histórico real da família nesta versão do app
// ainda — ver docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-pre-deploy-design.md,
// seção "Dados de seed".
//
// Descartável: este script sai do repositório antes do deploy (ver
// "Próximos passos" da spec acima) — não é uma ferramenta permanente.
//
// Pré-requisito: rodar `npm run emulators` numa aba separada antes de
// executar este script.
//
// Uso: node scripts/seed-emulador-diagnostico.mjs

import { initializeApp } from "firebase/app";
import { getDatabase, connectDatabaseEmulator, ref, set, get, push } from "firebase/database";

const LIST_ID = "compartilhada";

// Mesmo databaseURL de produção que src/lib/firebaseConfig.js usa — é o
// que faz o SDK derivar o namespace "projeto-firebase-familia-a-default-rtdb"
// (o mesmo que o app em dev usa). connectDatabaseEmulator() redireciona
// a CONEXÃO pro emulador local; o NAMESPACE já foi resolvido a partir
// desta URL. Ver "Contexto de dados" no topo do plano.
const app = initializeApp({
  databaseURL: "https://projeto-firebase-familia-a-default-rtdb.firebaseio.com"
});
const database = getDatabase(app);
connectDatabaseEmulator(database, "127.0.0.1", 9000);

function timestampMonthsAgo(monthsAgo, day = 10) {
  const data = new Date();
  data.setDate(1); // evita bug de overflow de mês (ex: rodar dia 31 e subtrair mês)
  data.setMonth(data.getMonth() - monthsAgo);
  data.setDate(day);
  data.setHours(12, 0, 0, 0);
  return data.getTime();
}

function itemComprado({ name, quantity, categoria, valorEstimado, valorReal, tags = {}, monthsAgo }) {
  const completedAt = timestampMonthsAgo(monthsAgo);
  return {
    name,
    quantity,
    categoria,
    valorEstimado,
    valorReal,
    tags,
    checked: true,
    createdAt: completedAt,
    updatedAt: completedAt,
    completedAt
  };
}

function itemAberto({ name, quantity, categoria, valorEstimado, tags = {} }) {
  const now = Date.now();
  return {
    name,
    quantity,
    categoria,
    valorEstimado,
    valorReal: null,
    tags,
    checked: false,
    createdAt: now,
    updatedAt: now,
    completedAt: null
  };
}

async function main() {
  const existentes = await get(ref(database, `shopping-lists/${LIST_ID}/items`));
  if (existentes.exists()) {
    throw new Error(
      `shopping-lists/${LIST_ID} já tem itens no emulador. Reinicie o emulador com estado limpo ` +
      `("npm run emulators", sem --import de dado antigo) antes de rodar este seed, pra não misturar ` +
      "com dado de outra sessão de teste."
    );
  }

  await set(ref(database, `shopping-lists/${LIST_ID}/categories`), {
    mercado: { nome: "Mercado", cor: "verde", ordem: 0 },
    farmacia: { nome: "Farmácia", cor: "vermelho", ordem: 1 },
    pet: { nome: "Pet", cor: "roxo", ordem: 2 }
  });

  await set(ref(database, `shopping-lists/${LIST_ID}/tags`), {
    promocao: { nome: "Promoção" },
    hortifruti: { nome: "Hortifruti" }
  });

  const itensComprados = [
    itemComprado({ name: "Arroz 5kg", quantity: 1, categoria: "mercado", valorEstimado: 28, valorReal: 25.5, tags: { promocao: true }, monthsAgo: 0 }),
    itemComprado({ name: "Dipirona", quantity: 1, categoria: "farmacia", valorEstimado: 12, valorReal: 0, monthsAgo: 0 }),
    itemComprado({ name: "Feijão 1kg", quantity: 2, categoria: "mercado", valorEstimado: 10, valorReal: null, tags: { hortifruti: true }, monthsAgo: 1 }),
    itemComprado({ name: "Ração de gato", quantity: 1, categoria: "pet", valorEstimado: null, valorReal: null, monthsAgo: 2 }),
    itemComprado({ name: "Sabonete", quantity: 3, categoria: "mercado", valorEstimado: 15, valorReal: 40, monthsAgo: 3 }),
    // monthsAgo: 4 fica sem nenhum item de propósito — testa "mês vazio" no gráfico do Dashboard
    itemComprado({ name: "Protetor solar", quantity: 1, categoria: "farmacia", valorEstimado: 35, valorReal: 15, monthsAgo: 5 })
  ];

  const itensAbertos = [
    itemAberto({ name: "Leite", quantity: 2, categoria: "mercado", valorEstimado: 6 }),
    itemAberto({ name: "Vitamina C", quantity: 1, categoria: "farmacia", valorEstimado: 20, tags: { promocao: true } })
  ];

  const itemsRef = ref(database, `shopping-lists/${LIST_ID}/items`);
  for (const item of [...itensComprados, ...itensAbertos]) {
    await set(push(itemsRef), item);
  }

  console.log(`Seed concluído em shopping-lists/${LIST_ID} (emulador, namespace projeto-firebase-familia-a-default-rtdb).`);
  console.log(`${itensComprados.length} itens comprados (5 meses com dado, 1 mês vazio de propósito) + ${itensAbertos.length} itens em aberto.`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Seed falhou:", err);
    process.exit(1);
  });
```

- [ ] **Step 2: Iniciar o emulador numa aba separada**

Run: `npm run emulators`
Expected: log confirmando `database: ... on 127.0.0.1:9000` e `View Emulator UI at http://127.0.0.1:4000`. Deixar rodando, não fechar essa aba.

- [ ] **Step 3: Rodar o script de seed**

Run: `node scripts/seed-emulador-diagnostico.mjs`
Expected:
```
Seed concluído em shopping-lists/compartilhada (emulador, namespace projeto-firebase-familia-a-default-rtdb).
6 itens comprados (5 meses com dado, 1 mês vazio de propósito) + 2 itens em aberto.
```

- [ ] **Step 4: Verificar via REST que o dado caiu no namespace certo**

Run: `curl "http://127.0.0.1:9000/shopping-lists/compartilhada/items.json?ns=projeto-firebase-familia-a-default-rtdb"`
Expected: um JSON com 8 chaves (uma por item), cada valor com os campos `name`, `categoria`, `valorEstimado`, `valorReal`, `checked`, `completedAt`. Se vier `null`, o namespace usado está errado — reconferir a Step 1 (não usar `?ns=projeto-firebase-familia-a` aqui, esse é o namespace do Vitest, não o do app).

- [ ] **Step 5: Commit**

```bash
git add scripts/seed-emulador-diagnostico.mjs
git commit -m "chore: adiciona script de seed sintetico para diagnostico pre-deploy"
```

---

### Task 2: Diagnóstico — Consistência de dados/arquitetura

**Files:**
- Create: `docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md`
- Read: `src/lib/categoriesRepository.js`, `src/lib/categoryHelpers.js`, `src/lib/slugHelpers.js`, `src/lib/tagsRepository.js`, `src/lib/tagHelpers.js`, `src/lib/itemsRepository.js`, `src/lib/itemHelpers.js`, `src/lib/dashboardHelpers.js`, `src/components/BottomNav.jsx`, `src/app/page.jsx`, `docs/superpowers/specs/2026-07-23-lista-compras-roadmap-design.md` (seção "Navegação mobile")

**Interfaces:**
- Consumes: nada.
- Produces: `docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md` criado com o esqueleto completo (todas as seções) e a seção 2 preenchida. Tasks 3-6 acrescentam texto nesse mesmo arquivo.

- [ ] **Step 1: Criar o esqueleto do documento de achados**

```markdown
# Diagnóstico Pré-Deploy — Achados

Baseado em `docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-pre-deploy-design.md`. Nenhuma correção acontece neste documento — achados alimentam a sessão de debugging pré-deploy seguinte (spec própria, ainda não escrita).

Severidade: **Critical** (quebra funcionalidade ou corrompe dado) / **Important** (comportamento errado ou risco real, sem quebrar o app) / **Minor** (cosmético, código morto, manutenibilidade).

Template de achado:

> #### [Severidade] Título curto
> - **Onde:** `caminho/arquivo.js:linha`
> - **O quê:** descrição objetiva.
> - **Por quê importa:** consequência prática.
> - **Como confirmar:** passos (se aplicável).

## Resumo executivo

_(preenchido por último, Task 6)_

## 1. Bugs de lógica/comportamento

_(preenchido na Task 5)_

## 2. Consistência de dados/arquitetura

## 3. Segurança pré-deploy

_(preenchido na Task 3)_

## 4. Qualidade de código/manutenibilidade

_(preenchido na Task 4)_

## Itens do "Ponto de partida conhecido" reconferidos

_(preenchido na Task 6)_
```

- [ ] **Step 2: Ler os arquivos listados acima e responder, por escrito, cada pergunta abaixo — toda resposta "sim, tem problema" vira um achado no template; toda resposta "não, está correto" fica só como nota interna, não precisa virar achado**

1. **Categoria órfã:** um item pode acabar com um `categoria` que não existe mais em `shopping-lists/{listId}/categories`? Ler `deleteCategoryWithItems` (`categoriesRepository.js:84-95` — já apaga os itens da categoria excluída) e `addItem`/`updateItemDetails` (`itemsRepository.js`) — eles conferem se a categoria existe antes de gravar, ou um cliente com o formulário aberto numa categoria que outro cliente acabou de excluir consegue criar um item órfão? `totalPorCategoria` (`dashboardHelpers.js:33-54`) já tem um fallback pra categoria não encontrada (mostra o slug cru, cor verde) — isso é suficiente ou merece virar achado (Minor, já que não quebra nada, só exibe estranho)?
2. **Tag órfã:** quando `deleteCategoryWithItems` apaga itens em cascata, as tags que só eram usadas por esses itens continuam listadas em "Mais → Tags" mesmo sem nenhum item usando elas (`tags/` é um pool independente de `categories/`, ver `tagsRepository.js`). Isso é esperado (spec do item ② documenta isso) ou confunde o usuário o suficiente pra virar achado Minor?
3. **Reordenação concorrente:** `reorderCategories`/`reorderItems` (`categoriesRepository.js:76-82`, `itemsRepository.js:89-95`) escrevem via `update()` multi-path, sem transação. Duas pessoas da família reordenando ao mesmo tempo em telas diferentes — o resultado é "o último a soltar o dedo vence" sem aviso? Isso já é um risco aceito (app pra poucos usuários simultâneos) ou vale documentar como achado Important?
4. **Navegação:** ler `BottomNav.jsx` (28 linhas) e comparar com a decisão registrada em `2026-07-23-lista-compras-roadmap-design.md` (seção "Navegação mobile" — Listas | Dashboard | Mais). Bate exatamente?
5. **Orquestração em `page.jsx`:** o `listId` (linha 37, `slugifyListId(searchParams.get("list") || "compartilhada")`) é usado de forma consistente em todos os `subscribeTo*`/repositório chamados nesse arquivo (linhas 49-155)? Algum path Firebase hardcoded que diverge do padrão `shopping-lists/{listId}/...` usado nos repositórios?
6. **Slugs entre categorias e tags:** `slugify`/`uniqueSlug` (`slugHelpers.js`) recebem um `fallback` diferente pra cada tipo (`"categoria"` vs o usado em `tagHelpers.js`). Categorias e tags vivem em paths Firebase diferentes, então o mesmo slug nos dois não deveria causar conflito — confirmar lendo o código que nada assume unicidade global entre os dois tipos (ex: nenhum lookup que busca só por slug sem saber se é categoria ou tag).

- [ ] **Step 3: Preencher a seção "2. Consistência de dados/arquitetura" do achados.md com os achados encontrados (ou "Nenhum achado nesta dimensão." se nenhuma das 6 perguntas virou achado)**

- [ ] **Step 4: Commit**

```bash
git add docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md
git commit -m "docs: diagnostico pre-deploy - dimensao 2 (consistencia de dados/arquitetura)"
```

---

### Task 3: Diagnóstico — Segurança pré-deploy

**Files:**
- Modify: `docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md`
- Read: `database.rules.json`, `firebase.json`, `.firebaserc`, `.env.local`, `.gitignore`, `src/lib/firebaseConfig.js`, `src/app/` (confirmar que não existe subpasta `api/`)

**Interfaces:**
- Consumes: `docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md` (criado na Task 2).
- Produces: seção 3 do mesmo arquivo preenchida.

- [ ] **Step 1: Reconferir as regras do Firebase**

Ler `database.rules.json` e confirmar que ainda é:
```json
{
  "rules": {
    "shopping-lists": {
      "$listId": { ".read": true, ".write": true, ".indexOn": ["createdAt"] }
    },
    ".read": false,
    ".write": false
  }
}
```
Isso já foi confirmado seguro em 2026-07-24 (memória `project_lista_compras_firebase_regras_seguras`) — o objetivo aqui é reconferir que **continua** assim agora, não assumir que a memória ainda vale. Se divergir, é achado Critical (regra de segurança é o tipo de coisa que não pode regredir silenciosamente).

- [ ] **Step 2: Confirmar que `.env.local` nunca foi commitado**

Run: `git log --all --full-history -- .env.local`
Expected: nenhuma saída (arquivo nunca existiu no histórico do git). Se aparecer algum commit, é achado Critical (chave/URL de produção vazada no histórico, mesmo que o arquivo tenha sido removido depois).

Run: `grep -n "\.env\.local" .gitignore`
Expected: uma linha confirmando que `.env.local` está no `.gitignore`.

- [ ] **Step 3: Procurar segredo hardcoded fora de `.env.local`**

Run: `grep -rn "AIzaSy" --include="*.js" --include="*.jsx" src/ scripts/`
Expected: nenhuma ocorrência (a API key só deve existir em `.env.local`, lida via `process.env.NEXT_PUBLIC_FIREBASE_API_KEY` em `firebaseConfig.js:5`). Se aparecer uma chave literal em algum `.js`/`.jsx`, é achado Important (não é secreta de fato — é uma API key client-side pública do Firebase — mas indica um padrão ruim que pode esconder outros hardcodes piores).

- [ ] **Step 4: Reconferir o guard do emulador**

Ler `src/lib/firebaseConfig.js:22-24` — confirmar que `connectDatabaseEmulator` só roda quando `NEXT_PUBLIC_USE_FIREBASE_EMULATOR === "true"`, e que não existe nenhum outro ponto do código (buscar `connectDatabaseEmulator` em todo `src/`) chamando isso de outro jeito ou com uma condição diferente que poderia divergir.

Run: `grep -rn "connectDatabaseEmulator" src/`
Expected: uma única ocorrência, em `firebaseConfig.js`.

- [ ] **Step 5: Confirmar que não existe rota de servidor exposta**

Run: `find src/app -type d`
Expected: só `src/app` (sem subpasta `api/` ou outra rota — o app é 100% client-side, sem lógica de servidor own).

- [ ] **Step 6: Confirmar o projeto Firebase apontado**

Ler `.firebaserc` — confirmar `"default": "projeto-firebase-familia-a"`, o mesmo projeto de sempre (não um projeto de teste esquecido apontando pra outro lugar).

- [ ] **Step 7: Preencher a seção "3. Segurança pré-deploy" do achados.md**

- [ ] **Step 8: Commit**

```bash
git add docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md
git commit -m "docs: diagnostico pre-deploy - dimensao 3 (seguranca)"
```

---

### Task 4: Diagnóstico — Qualidade de código/manutenibilidade

**Files:**
- Modify: `docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md`
- Read: `src/app/page.jsx`, `src/components/ItemList.jsx`, `src/components/ItemRow.jsx`, `src/components/CategoryManager.jsx`, `src/components/HistoryList.jsx`, `src/lib/dashboardHelpers.test.js`, `src/lib/itemHelpers.test.js`, `src/components/ItemRow.test.jsx`

**Interfaces:**
- Consumes: `docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md` (Task 2).
- Produces: seção 4 do mesmo arquivo preenchida.

- [ ] **Step 1: Avaliar os arquivos maiores do projeto**

Os maiores arquivos de código-fonte (não-teste) são `src/components/ItemRow.jsx` (204 linhas), `src/components/ItemList.jsx` (200 linhas), `src/app/page.jsx` (173 linhas) e `src/components/CategoryManager.jsx` (181 linhas) — cresceram ao longo de sessões diferentes (porte, polimento visual, tags, valor real, categorias). Ler cada um e responder: ainda tem uma responsabilidade clara, ou acumulou lógica que já daria pra extrair (handlers repetidos, formatação misturada com JSX, múltiplos `useState` que poderiam ser um reducer)? Achado só se houver um ganho real de manutenibilidade em extrair algo — YAGNI: não sugerir refactor especulativo sem motivo concreto.

- [ ] **Step 2: Checar duplicação entre `ItemList.jsx` e `HistoryList.jsx`**

Os dois renderizam listas de item (aberto vs. comprado). Quanto de JSX/lógica de exibição é duplicado entre eles que poderia reaproveitar algo de `itemHelpers.js` (ex: `formatMoney`, `formatMonthLabel`) mas hoje reimplementa localmente?

- [ ] **Step 3: Procurar código morto**

Run: `grep -rn "^export function\|^export async function" src/lib/*.js`

Pra cada função exportada listada, confirmar que ela é importada em pelo menos um outro arquivo (`grep -rn "nomeDaFuncao" src/` deve aparecer em mais de um lugar: a definição + pelo menos um uso). Qualquer export sem nenhum uso fora do próprio arquivo (e fora do `.test.js` correspondente) é achado Minor.

- [ ] **Step 4: Comparar o padrão dos três repositórios**

Ler `categoriesRepository.js`, `tagsRepository.js`, `itemsRepository.js` lado a lado — mesma convenção de nome de função (`database` sempre primeiro parâmetro, sufixo `Path` pra helper de path, etc.), mesmo tratamento pra operação que não existe (ex: renomear algo que já foi excluído por outro cliente)? Qualquer divergência de padrão sem motivo aparente é achado Minor.

- [ ] **Step 5: Reler os testes centrais de valor/data por lacunas de casos de borda**

O projeto não tem ferramenta de cobertura configurada (`package.json` só tem `"test": "vitest run"`, sem `--coverage`) — esta checagem é manual, lendo os arquivos de teste, não um relatório automático. Ler `dashboardHelpers.test.js`, `itemHelpers.test.js` e `ItemRow.test.jsx` e confirmar se cobrem: mês sem nenhuma compra em `totalsPorMes`, `valorReal = 0` vs. `valorReal` ausente em `valorGastoItem`, quantidade digitada com vírgula/string em `normalizeQuantity`. Qualquer um desses casos sem teste correspondente é achado Minor (lacuna de cobertura, não bug confirmado).

- [ ] **Step 6: Preencher a seção "4. Qualidade de código/manutenibilidade" do achados.md**

- [ ] **Step 7: Commit**

```bash
git add docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md
git commit -m "docs: diagnostico pre-deploy - dimensao 4 (qualidade de codigo)"
```

---

### Task 5: Diagnóstico — Bugs de lógica/comportamento (teste manual exploratório)

**Files:**
- Modify: `docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md`

**Interfaces:**
- Consumes: dado semeado pela Task 1 (`shopping-lists/compartilhada` no emulador); `docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md` (Task 2).
- Produces: seção 1 do achados.md preenchida.

- [ ] **Step 1: Confirmar que o dev server está usando o emulador**

Conferir `.env.local` tem `NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true` (já confirmado nesta sessão de planejamento, reconferir antes de testar — ver memória `project_lista_compras_dev_aponta_producao`). Confirmar o emulador ainda está rodando (Task 1, Step 2) e o seed ainda está lá (Task 1, Step 4).

- [ ] **Step 2: Iniciar o app**

Run: `npm run dev`
Acessar `http://localhost:3000` (sem `?list=` — cai no listId `compartilhada`, o mesmo que o seed populou).

- [ ] **Step 3: Passada exploratória guiada**

Não é um roteiro fechado de "passou/falhou" — é uma exploração ativa procurando comportamento inesperado, cobrindo pelo menos:

1. Adicionar um item novo em cada categoria (Mercado, Farmácia, Pet).
2. Editar um item aberto (nome, quantidade, valor estimado — testar vírgula decimal "12,50").
3. Marcar um item como comprado, confirmar valor real no balão (testar vírgula decimal também), desmarcar e remarcar em seguida (janela de 5 min não deve reabrir o balão — usar `updatedAt` recente pra isso, é o comportamento esperado).
4. Navegar Listas → Dashboard → Mais pela barra fixa.
5. No Dashboard: navegar entre os 6 meses (‹/›). Confirmar: o item "Ração de gato" (sem nenhum valor) mostra o pontinho de pendente no mês dele; o mês semeado como vazio de propósito (Task 1) renderiza sem quebrar o gráfico (barra zerada, não erro/crash); o total do mês bate com a soma manual dos itens daquele mês.
6. Criar uma categoria nova, renomeá-la, excluí-la com itens dentro — confirmar a cascata (itens somem, tags desses itens continuam no pool — comparar com o achado da Task 2, pergunta 2, se houver).
7. Criar uma tag nova, renomeá-la, excluí-la — confirmar que os itens que usavam ela perdem só a tag, não são removidos.
8. Filtrar por mais de uma tag ao mesmo tempo (comportamento AND).
9. Arrastar pra reordenar itens/categorias — **gestos de arrastar (Framer Motion `Reorder`) não são automatizáveis por ferramenta de navegador** (ver memória `project_lista_compras_drag_nao_automatavel`); se essa parte entrar na passada, é o Arthur quem testa essa etapa especificamente, o resto da passada pode ser conduzido via automação de navegador.

- [ ] **Step 4: Registrar qualquer comportamento inesperado**

Cada bug encontrado vira um achado no template padrão na seção 1. Se um achado Critical travar a continuação de algum fluxo específico, registrar isso explicitamente no achado e seguir testando as outras partes da passada (spec, seção "Formato de saída" — não pausa a sessão inteira).

- [ ] **Step 5: Preencher a seção "1. Bugs de lógica/comportamento" do achados.md**

- [ ] **Step 6: Commit**

```bash
git add docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md
git commit -m "docs: diagnostico pre-deploy - dimensao 1 (bugs de logica/comportamento)"
```

---

### Task 6: Consolidação final

**Files:**
- Modify: `docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md`
- Modify: `CLAUDE.md`
- Modify (Obsidian, fora do git): `E:\lista-financas\Projeto Lista de Compras\Lista de Compras - Diagnóstico Pré-Deploy.md`

**Interfaces:**
- Consumes: `docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md` com as 4 seções preenchidas (Tasks 2-5).
- Produces: documento de achados fechado, `CLAUDE.md` e o espelho Obsidian apontando pro resultado.

- [ ] **Step 1: Reconferir os itens do "Ponto de partida conhecido" da spec**

Pra cada um dos 3 itens listados na spec (`docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-pre-deploy-design.md`, seção "Ponto de partida conhecido"), confirmar se ainda reproduz:
1. Semeadura automática de categorias não reaparece sem F5.
2. Inputs `type="number"` de valor fora do balão de confirmação não aceitam vírgula.
3. Pontinho de pendente em massa nos itens legados (não aplicável ainda — não existe uso real em produção pra confirmar, registrar como "não verificável nesta versão, sem histórico real ainda").

Preencher a seção "Itens do 'Ponto de partida conhecido' reconferidos" com o status atual de cada um (ainda reproduz / não reproduz mais / não verificável).

- [ ] **Step 2: Escrever o resumo executivo**

Contar os achados por severidade em cada uma das 4 seções e escrever um resumo no topo (quantos Critical, Important, Minor no total; quais dimensões tiveram mais achados). Preencher a seção "Resumo executivo".

- [ ] **Step 3: Self-review do documento inteiro**

Reler o `achados.md` de ponta a ponta: nenhuma seção pode ficar com o placeholder `_(preenchido na Task N)_` esquecido; todo achado segue o template (Onde/O quê/Por quê importa); nenhuma seção vazia sem a frase explícita "Nenhum achado nesta dimensão.". Corrigir inline o que faltar.

- [ ] **Step 4: Atualizar `CLAUDE.md`**

Adicionar uma entrada nova na lista numerada de "Leia isto antes de codar" apontando pro achados.md, e atualizar a seção "Prioridade ativa" confirmando que o diagnóstico terminou e o próximo passo é a sessão de debugging pré-deploy (brainstorming da spec dela, ainda não escrita).

- [ ] **Step 5: Atualizar o espelho no Obsidian**

Atualizar `E:\lista-financas\Projeto Lista de Compras\Lista de Compras - Diagnóstico Pré-Deploy.md`, seção "Status", com o resumo executivo e o link pro achados.md.

- [ ] **Step 6: Commit final**

```bash
git add docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md CLAUDE.md
git commit -m "docs: fecha diagnostico pre-deploy - resumo executivo e proximos passos"
```
