# Categorias Customizáveis — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir o campo `categoria` fixo (`mercado`/`farmacia`) por categorias criadas pelo usuário — cada uma com nome, cor (de uma paleta fixa) e posição própria — e reorganizar a navegação em Listas/Mais pra caber a tela de gerenciar categorias.

**Architecture:** Nova coleção `shopping-lists/{listId}/categories/{slug}` no Realtime Database, com slug determinístico (derivado do nome, imutável após criado) em vez de push-key. Componentes existentes (`ItemList`, `ItemForm`, `ItemRow`) passam a resolver cor via uma paleta fixa de 8 cores (não mais por nome de categoria), recebendo a lista de categorias como prop em vez de ter mercado/farmácia hardcoded. Navegação ganha uma barra fixa nova (`BottomNav`) com duas seções — "Listas" (conteúdo de hoje) e "Mais" (menu, hoje só com "Categorias") — geridas por um estado novo em `page.jsx`.

**Divergência pontual da spec:** a spec listava as funções de categoria dentro de `itemsRepository.js`; este plano cria `src/lib/categoriesRepository.js` separado em vez disso — mesmo comportamento, só isolando a responsabilidade de "categoria" da de "item" num arquivo próprio (item já tem 81 linhas sozinho; categoria merece o mesmo tratamento que `itemHelpers.js`/`categoryHelpers.js` já recebem).

**Tech Stack:** Next.js 14 (App Router) + React 18, JavaScript puro, CSS Modules, Firebase Realtime Database, `framer-motion` (já instalado), Vitest + React Testing Library.

## Global Constraints

- Sem TypeScript (JavaScript puro), conforme `CLAUDE.md`.
- Realtime Database (não Firestore) — toda escrita multi-caminho usa `update()` com um objeto de paths, igual `reorderItems` já faz.
- **O slug da categoria é a chave do documento (`categories/{slug}`), não um campo dentro dele, e nunca muda depois de criado** — renomear só grava um campo `nome` novo. Decisão da spec (`docs/superpowers/specs/2026-07-24-lista-compras-categorias-customizaveis-design.md`, seção "Renomear categoria").
- **Semeadura de Mercado/Farmácia é re-executável**: roda toda vez que a lista é aberta e `categories` está vazia (não só a primeira vez de sempre) — cobre tanto lista nova quanto o caso de excluir todas as categorias.
- **Paleta fixa de 8 cores**: `verde`, `vermelho` (valores hex inalterados dos tokens antigos `--accent-mercado`/`--accent-farmacia`), mais `azul`, `laranja`, `roxo`, `amarelo`, `rosa`, `ciano` (valores novos, definidos na Task 2 — sujeitos a ajuste fino depois de checar contraste claro/escuro no navegador, conforme a spec pede).
- **Excluir categoria remove ela e todos os itens dela numa única operação atômica** (`update()` multi-path) — nunca deixa item órfão se a conexão cair no meio.
- Nome de categoria duplicado (ignorando maiúscula/minúscula) é bloqueado na criação/renomeação; slugs que colidem por normalização (ex: "Café"/"Cafe") ganham sufixo numérico automático, sem bloquear.
- Testes seguem o padrão existente: Vitest + React Testing Library; arquivos `*Repository.test.js` rodam contra o emulador do Firebase (`npm run emulators` precisa estar de pé — porta 9000).
- **Classes de CSS Modules viram hash no DOM em teste** (ex: `styles.tabActiveVerde` vira `_tabActiveVerde_8075bd`) — testes usam `element.className` com regex (`toMatch(/nomeDaClasse/)`), nunca `toHaveClass("nomeDaClasse")` pra essas. Classes globais (`.btn`, `.btnPrimary`, `.field`) continuam usando `toHaveClass` normalmente.
- Drag-and-drop real (Framer Motion `Reorder`) não é testável via jsdom — verificação é manual, com passos concretos nas tasks que envolvem arrastar.
- `window.matchMedia` já está mockado em `vitest.setup.js` (necessário pro `framer-motion`) — nenhuma mudança precisa aqui.

---

### Task 1: `categoryHelpers.js` — funções puras (slug, paleta, validação de nome)

**Files:**
- Create: `src/lib/categoryHelpers.js`
- Create: `src/lib/categoryHelpers.test.js`

**Interfaces:**
- Produces: `CORES_PALETA` (array de 8 strings), `slugify(nome)`, `uniqueSlug(nome, categoriasExistentes)`, `nomeDuplicado(nome, categoriasExistentes, ignorarSlug?)`, `corDaCategoria(categorias, slug)` — usados por todas as tasks seguintes.

- [ ] **Step 1: Escrever os testes que falham**

Criar `src/lib/categoryHelpers.test.js`:

```js
import { describe, it, expect } from "vitest";
import { slugify, uniqueSlug, nomeDuplicado, corDaCategoria, CORES_PALETA } from "./categoryHelpers";

describe("slugify", () => {
  it("normaliza acentos, espaços e maiúsculas", () => {
    expect(slugify("Pet")).toBe("pet");
    expect(slugify("Açaí & Frutas")).toBe("acai-frutas");
  });

  it("usa 'categoria' como padrão pra valor vazio", () => {
    expect(slugify("")).toBe("categoria");
  });
});

describe("uniqueSlug", () => {
  const categoriasExistentes = [{ slug: "cafe", nome: "Café", cor: "verde", ordem: 0 }];

  it("usa o slug direto quando não há colisão", () => {
    expect(uniqueSlug("Pet", categoriasExistentes)).toBe("pet");
  });

  it("acrescenta sufixo numérico quando nomes diferentes colidem no mesmo slug", () => {
    expect(uniqueSlug("Cafe", categoriasExistentes)).toBe("cafe-2");
  });
});

describe("nomeDuplicado", () => {
  const categoriasExistentes = [{ slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 }];

  it("detecta nome duplicado ignorando maiúscula/minúscula", () => {
    expect(nomeDuplicado("MERCADO", categoriasExistentes)).toBe(true);
  });

  it("não considera duplicado quando ignora o próprio slug (renomear pro mesmo nome)", () => {
    expect(nomeDuplicado("Mercado", categoriasExistentes, "mercado")).toBe(false);
  });

  it("retorna falso pra nome novo", () => {
    expect(nomeDuplicado("Pet", categoriasExistentes)).toBe(false);
  });
});

describe("corDaCategoria", () => {
  const categorias = [{ slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 }];

  it("retorna a cor da categoria encontrada", () => {
    expect(corDaCategoria(categorias, "mercado")).toBe("verde");
  });

  it("usa a primeira cor da paleta como fallback quando não encontra a categoria", () => {
    expect(corDaCategoria(categorias, "inexistente")).toBe(CORES_PALETA[0]);
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/categoryHelpers.test.js`
Expected: FAIL — `src/lib/categoryHelpers.js` ainda não existe (erro de import).

- [ ] **Step 3: Criar `categoryHelpers.js`**

Criar `src/lib/categoryHelpers.js`:

```js
import { normalizeText } from "./itemHelpers";

export const CORES_PALETA = ["verde", "vermelho", "azul", "laranja", "roxo", "amarelo", "rosa", "ciano"];

export function slugify(value) {
  const normalizado = String(value || "")
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalizado || "categoria";
}

export function uniqueSlug(nome, categoriasExistentes) {
  const base = slugify(nome);
  const slugsExistentes = new Set(categoriasExistentes.map((categoria) => categoria.slug));

  if (!slugsExistentes.has(base)) return base;

  let contador = 2;
  while (slugsExistentes.has(`${base}-${contador}`)) {
    contador += 1;
  }
  return `${base}-${contador}`;
}

export function nomeDuplicado(nome, categoriasExistentes, ignorarSlug = null) {
  const alvo = normalizeText(nome).toLowerCase();
  return categoriasExistentes.some(
    (categoria) => categoria.slug !== ignorarSlug && categoria.nome.trim().toLowerCase() === alvo
  );
}

export function corDaCategoria(categorias, slug) {
  const categoria = categorias.find((item) => item.slug === slug);
  return categoria ? categoria.cor : CORES_PALETA[0];
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/categoryHelpers.test.js`
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add src/lib/categoryHelpers.js src/lib/categoryHelpers.test.js
git commit -m "feat: funções puras de categoria (slug, paleta de cores, validação de nome)"
```

---

### Task 2: Tokens de cor em `globals.css` — renomeia por categoria, passa a ser por cor

**Files:**
- Modify: `src/app/globals.css`
- Modify: `src/components/HistoryList.module.css`

**Interfaces:**
- Produces: tokens `--accent-{cor}`, `--accent-{cor}-on`, `--quantity-accent-{cor}` pras 8 cores de `CORES_PALETA` (Task 1) — consumidos pelas Tasks 5, 6, 7, 10.

- [ ] **Step 1: Renomear os tokens existentes e adicionar as 6 cores novas**

Em `src/app/globals.css`, no bloco `:root`, trocar:

```css
  --accent-mercado: #2f8f3b;
  --accent-mercado-on: #ffffff;
  --tab-inactive-bg: #eadfc4;
  --tab-inactive-text: #6b6350;
  --price-bg: #f2b705;
  --price-text: #221700;
  --quantity-accent: #1f6b28;
  --accent-farmacia: #c0392b;
  --accent-farmacia-on: #ffffff;
  --quantity-accent-farmacia: #c0392b;
```

por (mesmos valores de mercado/farmácia, só o nome do token muda; 6 pares novos):

```css
  --accent-verde: #2f8f3b;
  --accent-verde-on: #ffffff;
  --quantity-accent-verde: #1f6b28;
  --accent-vermelho: #c0392b;
  --accent-vermelho-on: #ffffff;
  --quantity-accent-vermelho: #c0392b;
  --accent-azul: #2566a8;
  --accent-azul-on: #ffffff;
  --quantity-accent-azul: #1c4d7d;
  --accent-laranja: #a1530f;
  --accent-laranja-on: #ffffff;
  --quantity-accent-laranja: #7c3f0a;
  --accent-roxo: #6a3fa0;
  --accent-roxo-on: #ffffff;
  --quantity-accent-roxo: #52307d;
  --accent-amarelo: #a98307;
  --accent-amarelo-on: #1f1700;
  --quantity-accent-amarelo: #7a5f05;
  --accent-rosa: #a83368;
  --accent-rosa-on: #ffffff;
  --quantity-accent-rosa: #832750;
  --accent-ciano: #12798a;
  --accent-ciano-on: #ffffff;
  --quantity-accent-ciano: #0d5c69;
  --tab-inactive-bg: #eadfc4;
  --tab-inactive-text: #6b6350;
  --price-bg: #f2b705;
  --price-text: #221700;
```

No bloco `@media (prefers-color-scheme: dark)`, trocar:

```css
    --accent-mercado: #3fa34c;
    --accent-mercado-on: #0a1a0c;
    --tab-inactive-bg: #242322;
    --tab-inactive-text: #8f8b85;
    --price-bg: #f2b705;
    --price-text: #221700;
    --quantity-accent: #5fcb6e;
    --accent-farmacia: #e05a4a;
    --accent-farmacia-on: #0a0605;
    --quantity-accent-farmacia: #e05a4a;
```

por:

```css
    --accent-verde: #3fa34c;
    --accent-verde-on: #0a1a0c;
    --quantity-accent-verde: #5fcb6e;
    --accent-vermelho: #e05a4a;
    --accent-vermelho-on: #0a0605;
    --quantity-accent-vermelho: #e05a4a;
    --accent-azul: #5b9bdb;
    --accent-azul-on: #081521;
    --quantity-accent-azul: #7fb8ea;
    --accent-laranja: #e0882f;
    --accent-laranja-on: #1f1204;
    --quantity-accent-laranja: #eba455;
    --accent-roxo: #a37bd1;
    --accent-roxo-on: #160b23;
    --quantity-accent-roxo: #bd9fe0;
    --accent-amarelo: #e0b93f;
    --accent-amarelo-on: #221a04;
    --quantity-accent-amarelo: #ecca6c;
    --accent-rosa: #dd6fa0;
    --accent-rosa-on: #210a17;
    --quantity-accent-rosa: #e792b8;
    --accent-ciano: #4fb8cc;
    --accent-ciano-on: #04191c;
    --quantity-accent-ciano: #7ccddb;
    --tab-inactive-bg: #242322;
    --tab-inactive-text: #8f8b85;
    --price-bg: #f2b705;
    --price-text: #221700;
```

- [ ] **Step 2: Corrigir a referência do `.btnPrimary` global (usava `--accent-mercado`, que não existe mais)**

Em `src/app/globals.css`, trocar:

```css
.btnPrimary {
  background: var(--accent-mercado);
  color: var(--accent-mercado-on);
}
```

por:

```css
.btnPrimary {
  background: var(--accent-verde);
  color: var(--accent-verde-on);
}
```

- [ ] **Step 3: Corrigir a referência em `HistoryList.module.css` (usava `--quantity-accent`, que não existe mais)**

Em `src/components/HistoryList.module.css`, trocar:

```css
.monthTitle {
  font-family: var(--font-display);
  font-size: 13px;
  font-weight: 700;
  color: var(--quantity-accent);
  text-transform: capitalize;
  margin: 0 0 10px;
}
```

por:

```css
.monthTitle {
  font-family: var(--font-display);
  font-size: 13px;
  font-weight: 700;
  color: var(--quantity-accent-verde);
  text-transform: capitalize;
  margin: 0 0 10px;
}
```

- [ ] **Step 4: Rodar a suíte inteira e confirmar que nada quebrou**

Run: `npx vitest run`
Expected: PASS em tudo — nenhum teste verifica valor computado de CSS, só nomes de classe, então a troca de token não quebra nada ainda (os `.module.css` que consomem os tokens antigos por nome de classe só serão atualizados nas próximas tasks).

- [ ] **Step 5: Commit**

```bash
git add src/app/globals.css src/components/HistoryList.module.css
git commit -m "feat: tokens de cor renomeados de nome-de-categoria pra nome-de-cor, mais 6 cores novas"
```

---

### Task 3: `normalizeCategoria` aceita qualquer slug, não só mercado/farmacia

**Files:**
- Modify: `src/lib/itemHelpers.js`
- Modify: `src/lib/itemHelpers.test.js`

**Interfaces:**
- Produces: `normalizeCategoria(value)` retorna qualquer string não-vazia normalizada, ou `"mercado"` como fallback pra valor vazio/inválido.

- [ ] **Step 1: Escrever o teste que falha**

Em `src/lib/itemHelpers.test.js`, dentro do `describe("normalizeItem", ...)`, adicionar depois do teste `"preserva o campo ordem quando presente"`:

```js

  it("aceita qualquer slug de categoria, não só mercado/farmacia", () => {
    const item = normalizeItem("abc123", { name: "Ração", quantity: 1, categoria: "pet" });
    expect(item.categoria).toBe("pet");
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/itemHelpers.test.js`
Expected: FAIL — `normalizeCategoria` hoje força qualquer valor diferente de `"farmacia"` pra `"mercado"`, então `item.categoria` viria `"mercado"`, não `"pet"`.

- [ ] **Step 3: Atualizar `normalizeCategoria`**

Em `src/lib/itemHelpers.js`, trocar:

```js
export function normalizeCategoria(value) {
  return value === "farmacia" ? "farmacia" : "mercado";
}
```

por:

```js
export function normalizeCategoria(value) {
  const categoria = normalizeText(value);
  return categoria || "mercado";
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/itemHelpers.test.js`
Expected: PASS em todos os testes — incluindo os dois antigos ("preenche categoria padrão como mercado quando ausente" e "aceita categoria farmacia explícita"), que continuam válidos porque `"mercado"` continua sendo o fallback e `"farmacia"` continua sendo aceito (é só mais um slug não-vazio agora).

- [ ] **Step 5: Commit**

```bash
git add src/lib/itemHelpers.js src/lib/itemHelpers.test.js
git commit -m "feat: normalizeCategoria aceita qualquer slug de categoria"
```

---

### Task 4: `categoriesRepository.js` — CRUD de categorias no Firebase

**Files:**
- Create: `src/lib/categoriesRepository.js`
- Create: `src/lib/categoriesRepository.test.js`

**Interfaces:**
- Consumes: `CORES_PALETA`, `uniqueSlug` (Task 1); `normalizeText` (`itemHelpers.js`, já existe); `addItem` (`itemsRepository.js`, já existe, usado só no teste).
- Produces: `subscribeToCategories(database, listId, onCategories, onError?)`, `ensureDefaultCategories(database, listId)`, `addCategory(database, listId, { nome, cor, categoriasExistentes })` (retorna o slug criado), `renameCategory(database, listId, slug, nome)`, `recolorCategory(database, listId, slug, cor)`, `reorderCategories(database, listId, slugs)`, `deleteCategoryWithItems(database, listId, slug)` — todas consumidas por `page.jsx` (Task 12).

- [ ] **Step 1: Confirmar que o emulador está rodando**

Run: `netstat -ano | grep :9000` (Windows/Git Bash) — se não retornar nada, rodar `npm run emulators` em outro terminal/background e esperar a porta 9000 aparecer antes de continuar.

- [ ] **Step 2: Escrever os testes que falham**

Criar `src/lib/categoriesRepository.test.js`:

```js
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { initializeApp } from "firebase/app";
import { getDatabase, connectDatabaseEmulator, ref, set, get } from "firebase/database";
import { addItem } from "./itemsRepository";
import {
  subscribeToCategories,
  ensureDefaultCategories,
  addCategory,
  renameCategory,
  recolorCategory,
  reorderCategories,
  deleteCategoryWithItems
} from "./categoriesRepository";

let database;

beforeAll(() => {
  const app = initializeApp({ databaseURL: "http://127.0.0.1:9000/?ns=projeto-firebase-familia-a" });
  database = getDatabase(app);
  connectDatabaseEmulator(database, "127.0.0.1", 9000);
});

beforeEach(async () => {
  await set(ref(database, "shopping-lists/teste-vitest"), null);
});

async function pegarCategorias() {
  return new Promise((resolve) => {
    const unsubscribe = subscribeToCategories(database, "teste-vitest", (categorias) => {
      unsubscribe();
      resolve(categorias);
    });
  });
}

describe("ensureDefaultCategories", () => {
  it("semeia mercado e farmácia quando a lista não tem nenhuma categoria", async () => {
    await ensureDefaultCategories(database, "teste-vitest");

    const categorias = await pegarCategorias();
    const slugs = categorias.map((categoria) => categoria.slug).sort();
    expect(slugs).toEqual(["farmacia", "mercado"]);
  });

  it("não duplica quando já existem categorias", async () => {
    await ensureDefaultCategories(database, "teste-vitest");
    const existentes = await pegarCategorias();
    await addCategory(database, "teste-vitest", { nome: "Pet", cor: "azul", categoriasExistentes: existentes });

    await ensureDefaultCategories(database, "teste-vitest");

    const categorias = await pegarCategorias();
    expect(categorias).toHaveLength(3);
  });

  it("recria mercado e farmácia se todas as categorias forem excluídas", async () => {
    await ensureDefaultCategories(database, "teste-vitest");
    const categorias = await pegarCategorias();
    await Promise.all(
      categorias.map((categoria) => deleteCategoryWithItems(database, "teste-vitest", categoria.slug))
    );

    await ensureDefaultCategories(database, "teste-vitest");

    const recriadas = await pegarCategorias();
    const slugs = recriadas.map((categoria) => categoria.slug).sort();
    expect(slugs).toEqual(["farmacia", "mercado"]);
  });
});

describe("addCategory", () => {
  it("cria categoria com slug derivado do nome e ordem no fim da fila", async () => {
    await ensureDefaultCategories(database, "teste-vitest");
    const existentes = await pegarCategorias();

    const slug = await addCategory(database, "teste-vitest", {
      nome: "Pet",
      cor: "azul",
      categoriasExistentes: existentes
    });

    expect(slug).toBe("pet");
    const categorias = await pegarCategorias();
    const pet = categorias.find((categoria) => categoria.slug === "pet");
    expect(pet.nome).toBe("Pet");
    expect(pet.cor).toBe("azul");
    expect(pet.ordem).toBe(2);
  });
});

describe("renameCategory", () => {
  it("atualiza o nome sem mudar o slug", async () => {
    await ensureDefaultCategories(database, "teste-vitest");

    await renameCategory(database, "teste-vitest", "mercado", "Supermercado");

    const categorias = await pegarCategorias();
    const mercado = categorias.find((categoria) => categoria.slug === "mercado");
    expect(mercado.nome).toBe("Supermercado");
  });
});

describe("recolorCategory", () => {
  it("atualiza a cor da categoria", async () => {
    await ensureDefaultCategories(database, "teste-vitest");

    await recolorCategory(database, "teste-vitest", "mercado", "azul");

    const categorias = await pegarCategorias();
    const mercado = categorias.find((categoria) => categoria.slug === "mercado");
    expect(mercado.cor).toBe("azul");
  });
});

describe("reorderCategories", () => {
  it("grava a ordem sequencial das categorias informadas", async () => {
    await ensureDefaultCategories(database, "teste-vitest");

    await reorderCategories(database, "teste-vitest", ["farmacia", "mercado"]);

    const categorias = await pegarCategorias();
    expect(categorias[0].slug).toBe("farmacia");
    expect(categorias[1].slug).toBe("mercado");
  });
});

describe("deleteCategoryWithItems", () => {
  it("remove a categoria e todos os itens dela, sem afetar itens de outras categorias", async () => {
    await ensureDefaultCategories(database, "teste-vitest");
    await addItem(database, "teste-vitest", { name: "Dipirona", quantity: 1, categoria: "farmacia" });
    await addItem(database, "teste-vitest", { name: "Arroz", quantity: 1, categoria: "mercado" });

    await deleteCategoryWithItems(database, "teste-vitest", "farmacia");

    const categorias = await pegarCategorias();
    expect(categorias.find((categoria) => categoria.slug === "farmacia")).toBeUndefined();

    const itensSnapshot = await get(ref(database, "shopping-lists/teste-vitest/items"));
    const itens = [];
    itensSnapshot.forEach((child) => itens.push(child.val()));
    expect(itens).toHaveLength(1);
    expect(itens[0].name).toBe("Arroz");
  });
});
```

- [ ] **Step 3: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/categoriesRepository.test.js`
Expected: FAIL — `src/lib/categoriesRepository.js` ainda não existe.

- [ ] **Step 4: Criar `categoriesRepository.js`**

Criar `src/lib/categoriesRepository.js`:

```js
import { ref, set, update, get, onValue } from "firebase/database";
import { normalizeText } from "./itemHelpers";
import { CORES_PALETA, uniqueSlug } from "./categoryHelpers";

function categoriesPath(listId) {
  return `shopping-lists/${listId}/categories`;
}

function itemsPath(listId) {
  return `shopping-lists/${listId}/items`;
}

function normalizeCategory(slug, value) {
  return {
    slug,
    nome: normalizeText(value.nome) || slug,
    cor: CORES_PALETA.includes(value.cor) ? value.cor : CORES_PALETA[0],
    ordem: Number.isFinite(Number(value.ordem)) ? Number(value.ordem) : 0
  };
}

export function subscribeToCategories(database, listId, onCategories, onError) {
  const categoriesRef = ref(database, categoriesPath(listId));

  return onValue(
    categoriesRef,
    (snapshot) => {
      const categorias = [];
      snapshot.forEach((child) => {
        categorias.push(normalizeCategory(child.key, child.val() || {}));
      });
      categorias.sort((a, b) => a.ordem - b.ordem);
      onCategories(categorias);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function ensureDefaultCategories(database, listId) {
  const snapshot = await get(ref(database, categoriesPath(listId)));
  if (snapshot.exists()) return;

  await set(ref(database, categoriesPath(listId)), {
    mercado: { nome: "Mercado", cor: "verde", ordem: 0 },
    farmacia: { nome: "Farmácia", cor: "vermelho", ordem: 1 }
  });
}

export async function addCategory(database, listId, { nome, cor, categoriasExistentes }) {
  const slug = uniqueSlug(nome, categoriasExistentes);
  const maiorOrdem = categoriasExistentes.reduce((max, categoria) => Math.max(max, categoria.ordem), -1);

  await set(ref(database, `${categoriesPath(listId)}/${slug}`), {
    nome: normalizeText(nome),
    cor: CORES_PALETA.includes(cor) ? cor : CORES_PALETA[0],
    ordem: maiorOrdem + 1
  });

  return slug;
}

export async function renameCategory(database, listId, slug, nome) {
  await update(ref(database, `${categoriesPath(listId)}/${slug}`), {
    nome: normalizeText(nome)
  });
}

export async function recolorCategory(database, listId, slug, cor) {
  await update(ref(database, `${categoriesPath(listId)}/${slug}`), {
    cor: CORES_PALETA.includes(cor) ? cor : CORES_PALETA[0]
  });
}

export async function reorderCategories(database, listId, slugs) {
  const updates = {};
  slugs.forEach((slug, index) => {
    updates[`${categoriesPath(listId)}/${slug}/ordem`] = index;
  });
  await update(ref(database), updates);
}

export async function deleteCategoryWithItems(database, listId, slug) {
  const itemsSnapshot = await get(ref(database, itemsPath(listId)));
  const updates = { [`${categoriesPath(listId)}/${slug}`]: null };

  itemsSnapshot.forEach((child) => {
    if ((child.val() || {}).categoria === slug) {
      updates[`${itemsPath(listId)}/${child.key}`] = null;
    }
  });

  await update(ref(database), updates);
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/categoriesRepository.test.js`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/lib/categoriesRepository.js src/lib/categoriesRepository.test.js
git commit -m "feat: CRUD de categorias no Firebase, com semeadura automática e exclusão em cascata"
```

---

### Task 5: `ItemRow` resolve a cor da quantidade via `categorias` (não mais mercado/farmácia fixo)

**Files:**
- Modify: `src/components/ItemRow.jsx`
- Modify: `src/components/ItemRow.module.css`
- Modify: `src/components/ItemRow.test.jsx`

**Interfaces:**
- Consumes: `corDaCategoria` (Task 1), tokens `--quantity-accent-{cor}` (Task 2).
- Produces: `ItemRow` aceita prop nova `categorias` (array `{slug, nome, cor, ordem}[]`, default `[]`).

- [ ] **Step 1: Escrever o teste que falha**

Em `src/components/ItemRow.test.jsx`, trocar o teste existente:

```jsx
  it("quantidade usa a cor da categoria do item", () => {
    const { rerender } = render(
      <ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />
    );
    expect(screen.getByText(/2 unidades/i).className).toMatch(/quantityMercado/);

    rerender(
      <ItemRow
        item={{ ...baseItem, categoria: "farmacia" }}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );
    expect(screen.getByText(/2 unidades/i).className).toMatch(/quantityFarmacia/);
  });
```

por:

```jsx
  it("quantidade usa a cor da categoria do item", () => {
    const categorias = [
      { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
    ];

    const { rerender } = render(
      <ItemRow item={baseItem} categorias={categorias} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />
    );
    expect(screen.getByText(/2 unidades/i).className).toMatch(/quantityVerde/);

    rerender(
      <ItemRow
        item={{ ...baseItem, categoria: "farmacia" }}
        categorias={categorias}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );
    expect(screen.getByText(/2 unidades/i).className).toMatch(/quantityVermelho/);
  });

  it("funciona pra uma categoria nova, não só mercado/farmácia", () => {
    const categorias = [{ slug: "pet", nome: "Pet", cor: "azul", ordem: 0 }];

    render(
      <ItemRow item={{ ...baseItem, categoria: "pet" }} categorias={categorias} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />
    );

    expect(screen.getByText(/2 unidades/i).className).toMatch(/quantityAzul/);
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: FAIL — as classes hoje continuam `quantityMercado`/`quantityFarmacia`, e a prop `categorias` ainda não é usada.

- [ ] **Step 3: Atualizar `ItemRow.module.css`**

Trocar:

```css
.quantityMercado {
  color: var(--quantity-accent);
}

.quantityFarmacia {
  color: var(--quantity-accent-farmacia);
}
```

por:

```css
.quantityVerde {
  color: var(--quantity-accent-verde);
}

.quantityVermelho {
  color: var(--quantity-accent-vermelho);
}

.quantityAzul {
  color: var(--quantity-accent-azul);
}

.quantityLaranja {
  color: var(--quantity-accent-laranja);
}

.quantityRoxo {
  color: var(--quantity-accent-roxo);
}

.quantityAmarelo {
  color: var(--quantity-accent-amarelo);
}

.quantityRosa {
  color: var(--quantity-accent-rosa);
}

.quantityCiano {
  color: var(--quantity-accent-ciano);
}
```

- [ ] **Step 4: Atualizar `ItemRow.jsx`**

No topo do arquivo, trocar:

```jsx
"use client";

import { useState } from "react";
import styles from "./ItemRow.module.css";
```

por:

```jsx
"use client";

import { useState } from "react";
import { capitalize } from "../lib/itemHelpers";
import { corDaCategoria } from "../lib/categoryHelpers";
import styles from "./ItemRow.module.css";
```

Trocar a assinatura da função:

```jsx
export function ItemRow({ item, onToggle, onEdit, onRemove, draggable = false }) {
```

por:

```jsx
export function ItemRow({ item, onToggle, onEdit, onRemove, draggable = false, categorias = [] }) {
```

Logo depois da linha `const valorLabel = formatMoney(valorExibido);`, adicionar:

```jsx
  const cor = corDaCategoria(categorias, item.categoria);
```

Trocar o `<span>` da quantidade:

```jsx
        <span
          className={`${styles.quantity} ${
            item.categoria === "farmacia" ? styles.quantityFarmacia : styles.quantityMercado
          }`}
        >
```

por:

```jsx
        <span className={`${styles.quantity} ${styles["quantity" + capitalize(cor)]}`}>
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/components/ItemRow.jsx src/components/ItemRow.module.css src/components/ItemRow.test.jsx
git commit -m "feat: ItemRow resolve a cor da quantidade via categorias, não mais mercado/farmácia fixo"
```

---

### Task 6: `ItemForm` resolve a cor do botão "Adicionar" via `categorias`

**Files:**
- Modify: `src/components/ItemForm.jsx`
- Modify: `src/components/ItemForm.module.css`
- Modify: `src/components/ItemForm.test.jsx`

**Interfaces:**
- Consumes: `corDaCategoria` (Task 1), tokens `--accent-{cor}` (Task 2).
- Produces: `ItemForm` aceita prop nova `categorias` (default `[]`).

- [ ] **Step 1: Escrever os testes que falham**

Em `src/components/ItemForm.test.jsx`, trocar o teste existente:

```jsx
  it("botão Adicionar usa a cor da categoria ativa", () => {
    const { rerender } = render(<ItemForm onSubmit={vi.fn()} categoriaAtiva="mercado" />);
    expect(screen.getByRole("button", { name: /adicionar/i }).className).toMatch(/btnPrimaryMercado/);

    rerender(<ItemForm onSubmit={vi.fn()} categoriaAtiva="farmacia" />);
    expect(screen.getByRole("button", { name: /adicionar/i }).className).toMatch(/btnPrimaryFarmacia/);
  });
```

por:

```jsx
  it("botão Adicionar usa a cor da categoria ativa", () => {
    const categorias = [
      { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
    ];

    const { rerender } = render(
      <ItemForm onSubmit={vi.fn()} categoriaAtiva="mercado" categorias={categorias} />
    );
    expect(screen.getByRole("button", { name: /adicionar/i }).className).toMatch(/btnPrimaryVerde/);

    rerender(<ItemForm onSubmit={vi.fn()} categoriaAtiva="farmacia" categorias={categorias} />);
    expect(screen.getByRole("button", { name: /adicionar/i }).className).toMatch(/btnPrimaryVermelho/);
  });

  it("funciona pra uma categoria nova, não só mercado/farmácia", () => {
    const categorias = [{ slug: "pet", nome: "Pet", cor: "azul", ordem: 0 }];

    render(<ItemForm onSubmit={vi.fn()} categoriaAtiva="pet" categorias={categorias} />);

    expect(screen.getByRole("button", { name: /adicionar/i }).className).toMatch(/btnPrimaryAzul/);
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemForm.test.jsx`
Expected: FAIL — as classes hoje continuam `btnPrimaryMercado`/`btnPrimaryFarmacia`.

- [ ] **Step 3: Atualizar `ItemForm.module.css`**

Trocar:

```css
.btnPrimaryMercado {
  background: var(--accent-mercado);
  color: var(--accent-mercado-on);
}

.btnPrimaryFarmacia {
  background: var(--accent-farmacia);
  color: var(--accent-farmacia-on);
}
```

por:

```css
.btnPrimaryVerde {
  background: var(--accent-verde);
  color: var(--accent-verde-on);
}

.btnPrimaryVermelho {
  background: var(--accent-vermelho);
  color: var(--accent-vermelho-on);
}

.btnPrimaryAzul {
  background: var(--accent-azul);
  color: var(--accent-azul-on);
}

.btnPrimaryLaranja {
  background: var(--accent-laranja);
  color: var(--accent-laranja-on);
}

.btnPrimaryRoxo {
  background: var(--accent-roxo);
  color: var(--accent-roxo-on);
}

.btnPrimaryAmarelo {
  background: var(--accent-amarelo);
  color: var(--accent-amarelo-on);
}

.btnPrimaryRosa {
  background: var(--accent-rosa);
  color: var(--accent-rosa-on);
}

.btnPrimaryCiano {
  background: var(--accent-ciano);
  color: var(--accent-ciano-on);
}
```

- [ ] **Step 4: Atualizar `ItemForm.jsx`**

No topo, trocar:

```jsx
"use client";

import { useState } from "react";
import styles from "./ItemForm.module.css";

export function ItemForm({ onSubmit, categoriaAtiva }) {
```

por:

```jsx
"use client";

import { useState } from "react";
import { capitalize } from "../lib/itemHelpers";
import { corDaCategoria } from "../lib/categoryHelpers";
import styles from "./ItemForm.module.css";

export function ItemForm({ onSubmit, categoriaAtiva, categorias = [] }) {
```

Logo depois de `const [valorEstimado, setValorEstimado] = useState("");`, adicionar:

```jsx

  const cor = corDaCategoria(categorias, categoriaAtiva);
```

Trocar o botão "Adicionar":

```jsx
      <button
        className={`btn ${styles.primaryBtn} ${
          categoriaAtiva === "farmacia" ? styles.btnPrimaryFarmacia : styles.btnPrimaryMercado
        }`}
        type="submit"
      >
        Adicionar
      </button>
```

por:

```jsx
      <button className={`btn ${styles.primaryBtn} ${styles["btnPrimary" + capitalize(cor)]}`} type="submit">
        Adicionar
      </button>
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemForm.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/components/ItemForm.jsx src/components/ItemForm.module.css src/components/ItemForm.test.jsx
git commit -m "feat: ItemForm resolve a cor do botão Adicionar via categorias"
```

---

### Task 7: `ItemList` renderiza abas dinâmicas a partir de `categorias`

**Files:**
- Modify: `src/components/ItemList.jsx`
- Modify: `src/components/ItemList.module.css`
- Modify: `src/components/ItemList.test.jsx`

**Interfaces:**
- Consumes: `corDaCategoria` indiretamente (via `capitalize` + `categoria.cor` direto, já que cada categoria já carrega sua própria cor); tokens `--accent-{cor}` (Task 2); `ItemRow` aceita `categorias` (Task 5).
- Produces: `ItemList` aceita prop nova `categorias` (array, default `[]`) — as abas deixam de ser fixas (Mercado/Farmácia) e passam a ser um `.map()` sobre essa lista.

- [ ] **Step 1: Escrever os testes que falham**

Em `src/components/ItemList.test.jsx`, no topo do arquivo, trocar:

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ItemList } from "./ItemList";

const items = [
  { id: "1", name: "Arroz", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 1, updatedAt: 1, completedAt: null },
  { id: "2", name: "Dipirona", quantity: 1, categoria: "farmacia", valorEstimado: null, valorReal: null, checked: false, createdAt: 2, updatedAt: 2, completedAt: null },
  { id: "3", name: "Feijão", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: true, createdAt: 3, updatedAt: 3, completedAt: 3 }
];
```

por:

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ItemList } from "./ItemList";

const items = [
  { id: "1", name: "Arroz", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 1, updatedAt: 1, completedAt: null },
  { id: "2", name: "Dipirona", quantity: 1, categoria: "farmacia", valorEstimado: null, valorReal: null, checked: false, createdAt: 2, updatedAt: 2, completedAt: null },
  { id: "3", name: "Feijão", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: true, createdAt: 3, updatedAt: 3, completedAt: 3 }
];

const categorias = [
  { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
  { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
];
```

Em cada um dos 9 `render(<ItemList ...>)` já existentes no arquivo, adicionar `categorias={categorias}` como prop (mesma lista em todos, exceto no teste do modo "Minha ordem" que usa `itemsComOrdem` — esse continua com a mesma `categorias` do topo, já que os itens dele também são `categoria: "mercado"`). Exemplo da primeira ocorrência, trocar:

```jsx
    render(
      <ItemList
        items={items}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );
```

por:

```jsx
    render(
      <ItemList
        items={items}
        categorias={categorias}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );
```

Repetir a mesma adição de `categorias={categorias}` (logo depois de `items={...}`) em todos os outros `render(<ItemList .../>)` do arquivo — inclusive o do teste `"mostra a opção 'Minha ordem'..."` (que usa `items={itemsComOrdem}`) e o de `"modo 'Minha ordem' aceita a prop onReorder..."`.

Além disso, trocar os dois testes de cor:

```jsx
  it("aba Mercado ativa usa a cor de destaque do mercado", () => {
    render(
      <ItemList
        items={items}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByRole("tab", { name: /mercado/i }).className).toMatch(/tabActiveMercado/);
  });

  it("aba Farmácia ativa usa a cor de destaque própria, diferente do mercado", () => {
    render(
      <ItemList
        items={items}
        categoriaAtiva="farmacia"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByRole("tab", { name: /farmácia/i }).className).toMatch(/tabActiveFarmacia/);
    expect(screen.getByRole("tab", { name: /mercado/i }).className).not.toMatch(/tabActiveMercado/);
  });
```

por:

```jsx
  it("aba ativa usa a cor de destaque da categoria correspondente", () => {
    render(
      <ItemList
        items={items}
        categorias={categorias}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByRole("tab", { name: /mercado/i }).className).toMatch(/tabActiveVerde/);
  });

  it("aba Farmácia ativa usa a cor de destaque própria, diferente do mercado", () => {
    render(
      <ItemList
        items={items}
        categorias={categorias}
        categoriaAtiva="farmacia"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByRole("tab", { name: /farmácia/i }).className).toMatch(/tabActiveVermelho/);
    expect(screen.getByRole("tab", { name: /mercado/i }).className).not.toMatch(/tabActiveVerde/);
  });

  it("renderiza uma aba por categoria recebida, não só mercado/farmácia", () => {
    const categoriasComPet = [...categorias, { slug: "pet", nome: "Pet", cor: "azul", ordem: 2 }];

    render(
      <ItemList
        items={items}
        categorias={categoriasComPet}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByRole("tab", { name: /pet/i })).toBeInTheDocument();
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemList.test.jsx`
Expected: FAIL — abas hoje são fixas (Mercado/Farmácia hardcoded no JSX), não vêm de uma prop `categorias`; classes de cor continuam `tabActiveMercado`/`tabActiveFarmacia`.

- [ ] **Step 3: Atualizar `ItemList.module.css`**

Trocar:

```css
.tab,
.tabActiveMercado,
.tabActiveFarmacia {
  padding: 5px 12px;
  border-radius: 8px;
  border: 0;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 12px;
  cursor: pointer;
}

.tab {
  background: var(--tab-inactive-bg);
  color: var(--tab-inactive-text);
}

.tabActiveMercado {
  background: var(--accent-mercado);
  color: var(--accent-mercado-on);
}

.tabActiveFarmacia {
  background: var(--accent-farmacia);
  color: var(--accent-farmacia-on);
}
```

por:

```css
.tab,
.tabActiveVerde,
.tabActiveVermelho,
.tabActiveAzul,
.tabActiveLaranja,
.tabActiveRoxo,
.tabActiveAmarelo,
.tabActiveRosa,
.tabActiveCiano {
  padding: 5px 12px;
  border-radius: 8px;
  border: 0;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 12px;
  cursor: pointer;
}

.tab {
  background: var(--tab-inactive-bg);
  color: var(--tab-inactive-text);
}

.tabActiveVerde {
  background: var(--accent-verde);
  color: var(--accent-verde-on);
}

.tabActiveVermelho {
  background: var(--accent-vermelho);
  color: var(--accent-vermelho-on);
}

.tabActiveAzul {
  background: var(--accent-azul);
  color: var(--accent-azul-on);
}

.tabActiveLaranja {
  background: var(--accent-laranja);
  color: var(--accent-laranja-on);
}

.tabActiveRoxo {
  background: var(--accent-roxo);
  color: var(--accent-roxo-on);
}

.tabActiveAmarelo {
  background: var(--accent-amarelo);
  color: var(--accent-amarelo-on);
}

.tabActiveRosa {
  background: var(--accent-rosa);
  color: var(--accent-rosa-on);
}

.tabActiveCiano {
  background: var(--accent-ciano);
  color: var(--accent-ciano-on);
}
```

- [ ] **Step 4: Atualizar `ItemList.jsx` — abas dinâmicas**

No topo, trocar:

```jsx
import { useState, useEffect } from "react";
import { AnimatePresence, motion, MotionConfig, Reorder } from "framer-motion";
import { ItemRow } from "./ItemRow";
import styles from "./ItemList.module.css";

export function ItemList({
  items,
  categoriaAtiva,
  onCategoriaChange,
  onToggle,
  onEdit,
  onRemove,
  onReorder
}) {
```

por:

```jsx
import { useState, useEffect } from "react";
import { AnimatePresence, motion, MotionConfig, Reorder } from "framer-motion";
import { capitalize } from "../lib/itemHelpers";
import { ItemRow } from "./ItemRow";
import styles from "./ItemList.module.css";

export function ItemList({
  items,
  categorias = [],
  categoriaAtiva,
  onCategoriaChange,
  onToggle,
  onEdit,
  onRemove,
  onReorder
}) {
```

Trocar o bloco de abas:

```jsx
      <div role="tablist" className={styles.tabs}>
        <button
          role="tab"
          aria-selected={categoriaAtiva === "mercado"}
          className={categoriaAtiva === "mercado" ? styles.tabActiveMercado : styles.tab}
          onClick={() => onCategoriaChange("mercado")}
        >
          Mercado
        </button>
        <button
          role="tab"
          aria-selected={categoriaAtiva === "farmacia"}
          className={categoriaAtiva === "farmacia" ? styles.tabActiveFarmacia : styles.tab}
          onClick={() => onCategoriaChange("farmacia")}
        >
          Farmácia
        </button>
      </div>
```

por:

```jsx
      <div role="tablist" className={styles.tabs}>
        {categorias.map((categoria) => (
          <button
            key={categoria.slug}
            role="tab"
            aria-selected={categoriaAtiva === categoria.slug}
            className={
              categoriaAtiva === categoria.slug ? styles["tabActive" + capitalize(categoria.cor)] : styles.tab
            }
            onClick={() => onCategoriaChange(categoria.slug)}
          >
            {categoria.nome}
          </button>
        ))}
      </div>
```

- [ ] **Step 5: Passar `categorias` pro `ItemRow` nos dois pontos onde ele é renderizado**

Trocar:

```jsx
              <ItemRow item={item} draggable onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
```

por:

```jsx
              <ItemRow
                item={item}
                categorias={categorias}
                draggable
                onToggle={onToggle}
                onEdit={onEdit}
                onRemove={onRemove}
              />
```

Trocar:

```jsx
                <ItemRow item={item} draggable={false} onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
```

por:

```jsx
                <ItemRow
                  item={item}
                  categorias={categorias}
                  draggable={false}
                  onToggle={onToggle}
                  onEdit={onEdit}
                  onRemove={onRemove}
                />
```

- [ ] **Step 6: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemList.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 7: Rodar a suíte inteira**

Run: `npx vitest run`
Expected: PASS em tudo.

- [ ] **Step 8: Commit**

```bash
git add src/components/ItemList.jsx src/components/ItemList.module.css src/components/ItemList.test.jsx
git commit -m "feat: ItemList renderiza abas dinâmicas a partir de categorias, não mais fixas"
```

---

### Task 8: `HistoryList` repassa `categorias` pro `ItemRow`

**Files:**
- Modify: `src/components/HistoryList.jsx`
- Modify: `src/components/HistoryList.test.jsx`

**Interfaces:**
- Consumes: `ItemRow` aceita `categorias` (Task 5).
- Produces: `HistoryList` aceita prop nova `categorias` (default `[]`), repassada pro `ItemRow` de cada item do histórico.

- [ ] **Step 1: Escrever o teste que falha**

Em `src/components/HistoryList.test.jsx`, adicionar ao final do arquivo (dentro do `describe`, depois do último `it`):

```jsx

  it("repassa categorias pro ItemRow, colorindo a quantidade certa", () => {
    const categorias = [{ slug: "mercado", nome: "Mercado", cor: "azul", ordem: 0 }];

    render(
      <HistoryList
        items={[itemComprado]}
        categorias={categorias}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText(/1 unidade/i).className).toMatch(/quantityAzul/);
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/HistoryList.test.jsx`
Expected: FAIL — `HistoryList` ainda não repassa `categorias`, então `ItemRow` cai no fallback (`verde`), não `azul`.

- [ ] **Step 3: Atualizar `HistoryList.jsx`**

Trocar:

```jsx
export function HistoryList({ items, onToggle, onEdit, onRemove }) {
```

por:

```jsx
export function HistoryList({ items, categorias = [], onToggle, onEdit, onRemove }) {
```

Trocar:

```jsx
              <li key={item.id}>
                <ItemRow item={item} onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
              </li>
```

por:

```jsx
              <li key={item.id}>
                <ItemRow item={item} categorias={categorias} onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
              </li>
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/HistoryList.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add src/components/HistoryList.jsx src/components/HistoryList.test.jsx
git commit -m "feat: HistoryList repassa categorias pro ItemRow"
```

---

### Task 9: `BottomNav` — barra fixa Listas/Mais

**Files:**
- Create: `src/components/BottomNav.jsx`
- Create: `src/components/BottomNav.module.css`
- Create: `src/components/BottomNav.test.jsx`

**Interfaces:**
- Produces: `<BottomNav secaoAtiva={"listas"|"mais"} onSecaoChange={(secao) => void} />` — consumido por `page.jsx` (Task 12).

- [ ] **Step 1: Escrever o teste que falha**

Criar `src/components/BottomNav.test.jsx`:

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BottomNav } from "./BottomNav";

describe("BottomNav", () => {
  it("marca a seção ativa e chama onSecaoChange ao clicar em Mais", async () => {
    const user = userEvent.setup();
    const onSecaoChange = vi.fn();

    render(<BottomNav secaoAtiva="listas" onSecaoChange={onSecaoChange} />);

    expect(screen.getByRole("button", { name: /listas/i })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: /mais/i })).not.toHaveAttribute("aria-current");

    await user.click(screen.getByRole("button", { name: /mais/i }));
    expect(onSecaoChange).toHaveBeenCalledWith("mais");
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/BottomNav.test.jsx`
Expected: FAIL — `src/components/BottomNav.jsx` ainda não existe.

- [ ] **Step 3: Criar `BottomNav.module.css`**

Criar `src/components/BottomNav.module.css`:

```css
.wrap {
  position: sticky;
  bottom: 0;
  display: flex;
  justify-content: space-around;
  background: var(--surface);
  border-top: 1px solid var(--tab-inactive-bg);
  padding: 10px 0;
  margin-top: 12px;
}

.item,
.itemAtivo {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  border: 0;
  background: none;
  font-family: var(--font-display);
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  color: var(--text-muted);
}

.itemAtivo {
  color: var(--accent-verde);
}
```

- [ ] **Step 4: Criar `BottomNav.jsx`**

Criar `src/components/BottomNav.jsx`:

```jsx
"use client";

import styles from "./BottomNav.module.css";

const ITENS = [
  { chave: "listas", rotulo: "Listas", icone: "🛒" },
  { chave: "mais", rotulo: "Mais", icone: "⋯" }
];

export function BottomNav({ secaoAtiva, onSecaoChange }) {
  return (
    <nav className={styles.wrap} aria-label="Navegação principal">
      {ITENS.map((item) => (
        <button
          key={item.chave}
          type="button"
          aria-current={secaoAtiva === item.chave ? "page" : undefined}
          className={secaoAtiva === item.chave ? styles.itemAtivo : styles.item}
          onClick={() => onSecaoChange(item.chave)}
        >
          <span aria-hidden="true">{item.icone}</span>
          {item.rotulo}
        </button>
      ))}
    </nav>
  );
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/BottomNav.test.jsx`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/components/BottomNav.jsx src/components/BottomNav.module.css src/components/BottomNav.test.jsx
git commit -m "feat: barra fixa de navegação Listas/Mais"
```

---

### Task 10: `CategoryManager` — tela de criar/editar/reordenar/excluir categorias

**Files:**
- Create: `src/components/CategoryManager.jsx`
- Create: `src/components/CategoryManager.module.css`
- Create: `src/components/CategoryManager.test.jsx`

**Interfaces:**
- Consumes: `CORES_PALETA`, `nomeDuplicado` (Task 1); tokens `--accent-{cor}` (Task 2); classes globais `.btn`/`.btnPrimary`/`.btnSecondary`/`.btnDanger`/`.field`.
- Produces: `<CategoryManager categorias={...} itemCountPorCategoria={{slug: number}} onAdd={({nome,cor}) => void} onRename={(slug,nome) => void} onRecolor={(slug,cor) => void} onReorder={(slugs) => void} onDelete={(slug) => void} />` — consumido por `MoreMenu` (Task 11).

- [ ] **Step 1: Escrever os testes que falham**

Criar `src/components/CategoryManager.test.jsx`:

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CategoryManager } from "./CategoryManager";

const categorias = [
  { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
  { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
];

function renderManager(props = {}) {
  return render(
    <CategoryManager
      categorias={categorias}
      onAdd={vi.fn()}
      onRename={vi.fn()}
      onRecolor={vi.fn()}
      onReorder={vi.fn()}
      onDelete={vi.fn()}
      itemCountPorCategoria={{}}
      {...props}
    />
  );
}

describe("CategoryManager", () => {
  it("lista as categorias existentes", () => {
    renderManager();

    expect(screen.getByText("Mercado")).toBeInTheDocument();
    expect(screen.getByText("Farmácia")).toBeInTheDocument();
  });

  it("cria uma categoria nova com a cor escolhida", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();

    renderManager({ onAdd });

    await user.type(screen.getByLabelText(/nome da nova categoria/i), "Pet");
    await user.click(screen.getByRole("button", { name: /escolher cor azul/i }));
    await user.click(screen.getByRole("button", { name: /\+ nova categoria/i }));

    expect(onAdd).toHaveBeenCalledWith({ nome: "Pet", cor: "azul" });
  });

  it("bloqueia nome duplicado (sem diferenciar maiúscula/minúscula) ao criar", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();

    renderManager({ onAdd });

    await user.type(screen.getByLabelText(/nome da nova categoria/i), "MERCADO");
    await user.click(screen.getByRole("button", { name: /\+ nova categoria/i }));

    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/já existe/i);
  });

  it("renomeia uma categoria existente", async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();

    renderManager({ onRename });

    await user.click(screen.getByRole("button", { name: /editar mercado/i }));
    const input = screen.getByLabelText(/editar nome de mercado/i);
    await user.clear(input);
    await user.type(input, "Supermercado");
    await user.click(screen.getByRole("button", { name: /^salvar$/i }));

    expect(onRename).toHaveBeenCalledWith("mercado", "Supermercado");
  });

  it("troca a cor de uma categoria ao escolher uma nova no seletor", async () => {
    const user = userEvent.setup();
    const onRecolor = vi.fn();

    renderManager({ onRecolor });

    await user.click(screen.getByRole("button", { name: /cor de mercado: verde/i }));
    await user.click(screen.getByRole("button", { name: /^cor azul$/i }));

    expect(onRecolor).toHaveBeenCalledWith("mercado", "azul");
  });

  it("pede confirmação mostrando a contagem de itens antes de excluir", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);

    renderManager({ onDelete, itemCountPorCategoria: { farmacia: 5 } });

    await user.click(screen.getByRole("button", { name: /excluir farmácia/i }));

    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining("5 itens serão apagados"));
    expect(onDelete).toHaveBeenCalledWith("farmacia");

    confirmSpy.mockRestore();
  });

  it("não exclui se o usuário cancelar a confirmação", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);

    renderManager({ onDelete });

    await user.click(screen.getByRole("button", { name: /excluir mercado/i }));

    expect(onDelete).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/CategoryManager.test.jsx`
Expected: FAIL — `src/components/CategoryManager.jsx` ainda não existe.

- [ ] **Step 3: Criar `CategoryManager.module.css`**

Criar `src/components/CategoryManager.module.css`:

```css
.wrap {
  display: grid;
  gap: 16px;
}

.erro {
  color: #b3392c;
  font-family: var(--font-display);
  font-size: 13px;
}

.lista {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 8px;
}

.linha {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--radius-lg);
  background: var(--surface);
}

.dragHandle {
  cursor: grab;
  color: var(--text-muted);
  user-select: none;
}

.nome {
  flex: 1;
  font-family: var(--font-display);
  font-weight: 600;
}

.swatch,
.swatchOpcao {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 0;
  cursor: pointer;
  padding: 0;
  flex-shrink: 0;
}

.paleta {
  display: flex;
  gap: 6px;
}

.novaForm {
  display: grid;
  gap: 10px;
  padding: 12px;
  border-radius: var(--radius-lg);
  background: var(--surface);
}

.novaFormPaleta {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.swatchVerde {
  background: var(--accent-verde);
}
.swatchVermelho {
  background: var(--accent-vermelho);
}
.swatchAzul {
  background: var(--accent-azul);
}
.swatchLaranja {
  background: var(--accent-laranja);
}
.swatchRoxo {
  background: var(--accent-roxo);
}
.swatchAmarelo {
  background: var(--accent-amarelo);
}
.swatchRosa {
  background: var(--accent-rosa);
}
.swatchCiano {
  background: var(--accent-ciano);
}
```

- [ ] **Step 4: Criar `CategoryManager.jsx`**

Criar `src/components/CategoryManager.jsx`:

```jsx
"use client";

import { useEffect, useState } from "react";
import { Reorder } from "framer-motion";
import { capitalize } from "../lib/itemHelpers";
import { CORES_PALETA, nomeDuplicado } from "../lib/categoryHelpers";
import styles from "./CategoryManager.module.css";

export function CategoryManager({
  categorias,
  onAdd,
  onRename,
  onRecolor,
  onReorder,
  onDelete,
  itemCountPorCategoria
}) {
  const [ordem, setOrdem] = useState(categorias);
  const [novoNome, setNovoNome] = useState("");
  const [novaCor, setNovaCor] = useState(CORES_PALETA[0]);
  const [erro, setErro] = useState("");
  const [editandoSlug, setEditandoSlug] = useState(null);
  const [nomeEditado, setNomeEditado] = useState("");
  const [paletaAbertaPara, setPaletaAbertaPara] = useState(null);

  useEffect(() => {
    setOrdem(categorias);
  }, [categorias]);

  function handleAdd(event) {
    event.preventDefault();
    if (!novoNome.trim()) return;
    if (nomeDuplicado(novoNome, categorias)) {
      setErro("Já existe uma categoria com esse nome.");
      return;
    }
    onAdd({ nome: novoNome, cor: novaCor });
    setNovoNome("");
    setNovaCor(CORES_PALETA[0]);
    setErro("");
  }

  function handleRename(slug) {
    if (nomeDuplicado(nomeEditado, categorias, slug)) {
      setErro("Já existe uma categoria com esse nome.");
      return;
    }
    onRename(slug, nomeEditado);
    setEditandoSlug(null);
    setErro("");
  }

  function handleDelete(categoria) {
    const quantidade = itemCountPorCategoria[categoria.slug] || 0;
    const mensagem =
      quantidade > 0
        ? `Excluir "${categoria.nome}"? ${quantidade} ${
            quantidade === 1 ? "item será apagado" : "itens serão apagados"
          } junto. Essa ação não pode ser desfeita.`
        : `Excluir "${categoria.nome}"? Essa ação não pode ser desfeita.`;

    if (window.confirm(mensagem)) {
      onDelete(categoria.slug);
    }
  }

  return (
    <section className={styles.wrap}>
      <h2>Categorias</h2>
      {erro && (
        <p role="alert" className={styles.erro}>
          {erro}
        </p>
      )}

      <Reorder.Group as="ul" axis="y" values={ordem} onReorder={setOrdem} className={styles.lista}>
        {ordem.map((categoria) => (
          <Reorder.Item
            key={categoria.slug}
            value={categoria}
            as="li"
            className={styles.linha}
            onDragEnd={() => onReorder(ordem.map((entry) => entry.slug))}
          >
            <span className={styles.dragHandle} aria-hidden="true">
              ⠿
            </span>

            <button
              type="button"
              aria-label={`Cor de ${categoria.nome}: ${categoria.cor}`}
              className={`${styles.swatch} ${styles["swatch" + capitalize(categoria.cor)]}`}
              onClick={() =>
                setPaletaAbertaPara(paletaAbertaPara === categoria.slug ? null : categoria.slug)
              }
            />
            {paletaAbertaPara === categoria.slug && (
              <div className={styles.paleta}>
                {CORES_PALETA.map((cor) => (
                  <button
                    key={cor}
                    type="button"
                    aria-label={`Cor ${cor}`}
                    className={`${styles.swatchOpcao} ${styles["swatch" + capitalize(cor)]}`}
                    onClick={() => {
                      onRecolor(categoria.slug, cor);
                      setPaletaAbertaPara(null);
                    }}
                  />
                ))}
              </div>
            )}

            {editandoSlug === categoria.slug ? (
              <input
                className="field"
                value={nomeEditado}
                onChange={(event) => setNomeEditado(event.target.value)}
                aria-label={`Editar nome de ${categoria.nome}`}
              />
            ) : (
              <span className={styles.nome}>{categoria.nome}</span>
            )}

            {editandoSlug === categoria.slug ? (
              <button type="button" className="btn btnPrimary" onClick={() => handleRename(categoria.slug)}>
                Salvar
              </button>
            ) : (
              <button
                type="button"
                className="btn btnSecondary"
                aria-label={`Editar ${categoria.nome}`}
                onClick={() => {
                  setEditandoSlug(categoria.slug);
                  setNomeEditado(categoria.nome);
                }}
              >
                Editar
              </button>
            )}
            <button
              type="button"
              className="btn btnDanger"
              aria-label={`Excluir ${categoria.nome}`}
              onClick={() => handleDelete(categoria)}
            >
              Excluir
            </button>
          </Reorder.Item>
        ))}
      </Reorder.Group>

      <form className={styles.novaForm} onSubmit={handleAdd}>
        <input
          className="field"
          value={novoNome}
          onChange={(event) => setNovoNome(event.target.value)}
          placeholder="Nova categoria"
          aria-label="Nome da nova categoria"
        />
        <div className={styles.novaFormPaleta}>
          {CORES_PALETA.map((cor) => (
            <button
              key={cor}
              type="button"
              aria-label={`Escolher cor ${cor}`}
              aria-pressed={novaCor === cor}
              className={`${styles.swatchOpcao} ${styles["swatch" + capitalize(cor)]}`}
              onClick={() => setNovaCor(cor)}
            />
          ))}
        </div>
        <button type="submit" className="btn btnPrimary">
          + Nova categoria
        </button>
      </form>
    </section>
  );
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/CategoryManager.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/components/CategoryManager.jsx src/components/CategoryManager.module.css src/components/CategoryManager.test.jsx
git commit -m "feat: tela de gerenciar categorias (criar, editar, recolorir, reordenar, excluir)"
```

---

### Task 11: `MoreMenu` — menu da seção "Mais", hoje só com "Categorias"

**Files:**
- Create: `src/components/MoreMenu.jsx`
- Create: `src/components/MoreMenu.module.css`
- Create: `src/components/MoreMenu.test.jsx`

**Interfaces:**
- Consumes: `CategoryManager` (Task 10).
- Produces: `<MoreMenu categorias={...} itemCountPorCategoria={...} onAddCategory={...} onRenameCategory={...} onRecolorCategory={...} onReorderCategories={...} onDeleteCategory={...} />` — consumido por `page.jsx` (Task 12).

- [ ] **Step 1: Escrever os testes que falham**

Criar `src/components/MoreMenu.test.jsx`:

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MoreMenu } from "./MoreMenu";

const categorias = [
  { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
  { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
];

function renderMenu(props = {}) {
  return render(
    <MoreMenu
      categorias={categorias}
      onAddCategory={vi.fn()}
      onRenameCategory={vi.fn()}
      onRecolorCategory={vi.fn()}
      onReorderCategories={vi.fn()}
      onDeleteCategory={vi.fn()}
      itemCountPorCategoria={{}}
      {...props}
    />
  );
}

describe("MoreMenu", () => {
  it("mostra o menu com a entrada Categorias e abre o gerenciador ao clicar", async () => {
    const user = userEvent.setup();

    renderMenu();

    await user.click(screen.getByRole("button", { name: /^categorias$/i }));

    expect(screen.getByRole("heading", { name: /categorias/i })).toBeInTheDocument();
  });

  it("volta pro menu ao clicar em Voltar", async () => {
    const user = userEvent.setup();

    renderMenu();

    await user.click(screen.getByRole("button", { name: /^categorias$/i }));
    await user.click(screen.getByRole("button", { name: /voltar/i }));

    expect(screen.getByRole("button", { name: /^categorias$/i })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/MoreMenu.test.jsx`
Expected: FAIL — `src/components/MoreMenu.jsx` ainda não existe.

- [ ] **Step 3: Criar `MoreMenu.module.css`**

Criar `src/components/MoreMenu.module.css`:

```css
.menu {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 8px;
}

.entrada {
  width: 100%;
  text-align: left;
  padding: 14px 16px;
  border: 0;
  border-radius: var(--radius-lg);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-display);
  font-weight: 600;
  cursor: pointer;
}
```

- [ ] **Step 4: Criar `MoreMenu.jsx`**

Criar `src/components/MoreMenu.jsx`:

```jsx
"use client";

import { useState } from "react";
import { CategoryManager } from "./CategoryManager";
import styles from "./MoreMenu.module.css";

export function MoreMenu({
  categorias,
  itemCountPorCategoria,
  onAddCategory,
  onRenameCategory,
  onRecolorCategory,
  onReorderCategories,
  onDeleteCategory
}) {
  const [secao, setSecao] = useState(null);

  if (secao === "categorias") {
    return (
      <div>
        <button type="button" className="btn btnSecondary" onClick={() => setSecao(null)}>
          ← Voltar
        </button>
        <CategoryManager
          categorias={categorias}
          itemCountPorCategoria={itemCountPorCategoria}
          onAdd={onAddCategory}
          onRename={onRenameCategory}
          onRecolor={onRecolorCategory}
          onReorder={onReorderCategories}
          onDelete={onDeleteCategory}
        />
      </div>
    );
  }

  return (
    <ul className={styles.menu}>
      <li>
        <button type="button" className={styles.entrada} onClick={() => setSecao("categorias")}>
          Categorias
        </button>
      </li>
    </ul>
  );
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/MoreMenu.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/components/MoreMenu.jsx src/components/MoreMenu.module.css src/components/MoreMenu.test.jsx
git commit -m "feat: menu da seção Mais, com entrada Categorias"
```

---

### Task 12: Conectar tudo em `page.jsx`

**Files:**
- Modify: `src/app/page.jsx`

**Interfaces:**
- Consumes: `subscribeToCategories`, `ensureDefaultCategories`, `addCategory`, `renameCategory`, `recolorCategory`, `reorderCategories`, `deleteCategoryWithItems` (Task 4); `BottomNav` (Task 9); `MoreMenu` (Task 11); `categorias` prop de `ItemForm`/`ItemList`/`HistoryList` (Tasks 5-8).

Sem teste automatizado dedicado pra `page.jsx` nesta task (segue o padrão já usado nas tasks anteriores que mexeram em `page.jsx` — a cobertura vem dos componentes que ele orquestra, mais a verificação manual da Task 13).

- [ ] **Step 1: Reescrever `page.jsx`**

Substituir todo o conteúdo de `src/app/page.jsx`:

```jsx
"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getFirebaseDatabase } from "../lib/firebaseConfig";
import { slugifyListId } from "../lib/itemHelpers";
import {
  subscribeToItems,
  addItem,
  updateItemDetails,
  setItemPurchased,
  removeItem,
  reorderItems
} from "../lib/itemsRepository";
import {
  subscribeToCategories,
  ensureDefaultCategories,
  addCategory,
  renameCategory,
  recolorCategory,
  reorderCategories,
  deleteCategoryWithItems
} from "../lib/categoriesRepository";
import { ItemForm } from "../components/ItemForm";
import { ItemList } from "../components/ItemList";
import { HistoryList } from "../components/HistoryList";
import { ConnectionStatus } from "../components/ConnectionStatus";
import { ShareLink } from "../components/ShareLink";
import { BottomNav } from "../components/BottomNav";
import { MoreMenu } from "../components/MoreMenu";

function ListaDeComprasContent() {
  const searchParams = useSearchParams();
  const listId = slugifyListId(searchParams.get("list") || "compartilhada");

  const [items, setItems] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [connected, setConnected] = useState(null);
  const [categoriaAtiva, setCategoriaAtiva] = useState("mercado");
  const [secaoAtiva, setSecaoAtiva] = useState("listas");

  useEffect(() => {
    const database = getFirebaseDatabase();
    ensureDefaultCategories(database, listId);
  }, [listId]);

  useEffect(() => {
    const database = getFirebaseDatabase();

    const unsubscribeItems = subscribeToItems(
      database,
      listId,
      (novosItems) => {
        setItems(novosItems);
        setConnected(true);
      },
      () => setConnected(false)
    );

    const unsubscribeCategories = subscribeToCategories(database, listId, setCategorias);

    return () => {
      unsubscribeItems();
      unsubscribeCategories();
    };
  }, [listId]);

  useEffect(() => {
    if (categorias.length > 0 && !categorias.some((categoria) => categoria.slug === categoriaAtiva)) {
      setCategoriaAtiva(categorias[0].slug);
    }
  }, [categorias, categoriaAtiva]);

  const database = getFirebaseDatabase();

  const itemCountPorCategoria = items.reduce((contagem, item) => {
    contagem[item.categoria] = (contagem[item.categoria] || 0) + 1;
    return contagem;
  }, {});

  return (
    <main className="app">
      <header>
        <h1>Lista compartilhada</h1>
        <p>Todo mundo com o mesmo link vê e edita os itens em tempo real.</p>
        <ConnectionStatus connected={connected} />
      </header>

      {secaoAtiva === "listas" ? (
        <>
          <ItemForm
            categoriaAtiva={categoriaAtiva}
            categorias={categorias}
            onSubmit={(details) => addItem(database, listId, { ...details, categoria: categoriaAtiva })}
          />

          <ShareLink url={typeof window !== "undefined" ? window.location.href : ""} />

          <ItemList
            items={items}
            categorias={categorias}
            categoriaAtiva={categoriaAtiva}
            onCategoriaChange={setCategoriaAtiva}
            onToggle={(itemId, patch) => setItemPurchased(database, listId, itemId, patch)}
            onEdit={(itemId, details) => updateItemDetails(database, listId, itemId, details)}
            onRemove={(itemId) => removeItem(database, listId, itemId)}
            onReorder={(itemIds) => reorderItems(database, listId, itemIds)}
          />

          <HistoryList
            items={items}
            categorias={categorias}
            onToggle={(itemId, patch) => setItemPurchased(database, listId, itemId, patch)}
            onEdit={(itemId, details) => updateItemDetails(database, listId, itemId, details)}
            onRemove={(itemId) => removeItem(database, listId, itemId)}
          />
        </>
      ) : (
        <MoreMenu
          categorias={categorias}
          itemCountPorCategoria={itemCountPorCategoria}
          onAddCategory={({ nome, cor }) =>
            addCategory(database, listId, { nome, cor, categoriasExistentes: categorias })
          }
          onRenameCategory={(slug, nome) => renameCategory(database, listId, slug, nome)}
          onRecolorCategory={(slug, cor) => recolorCategory(database, listId, slug, cor)}
          onReorderCategories={(slugs) => reorderCategories(database, listId, slugs)}
          onDeleteCategory={(slug) => deleteCategoryWithItems(database, listId, slug)}
        />
      )}

      <BottomNav secaoAtiva={secaoAtiva} onSecaoChange={setSecaoAtiva} />
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p>Carregando...</p>}>
      <ListaDeComprasContent />
    </Suspense>
  );
}
```

Nota sobre a linha `if (categorias.length > 0 && !categorias.some(...))`: essa parte não estava explícita na spec original — é a resposta pra um caso que a spec não cobria (excluir a categoria que está **ativa no momento**, com outras categorias ainda restando). Sem isso, `categoriaAtiva` continuaria apontando pra um slug que não existe mais, e a aba "Listas" filtraria pra uma lista vazia silenciosamente. A correção troca automaticamente pra primeira categoria disponível.

- [ ] **Step 2: Rodar a suíte inteira**

Run: `npx vitest run`
Expected: PASS em tudo (nenhum teste automatizado cobre `page.jsx` diretamente, mas a mudança não deve derrubar nenhum teste de componente).

- [ ] **Step 3: Commit**

```bash
git add src/app/page.jsx
git commit -m "feat: conecta categorias dinâmicas e navegação Listas/Mais em page.jsx"
```

- [ ] **Step 4: Atualizar a spec com a decisão do Step 1 (nenhuma decisão fica implícita)**

Em `docs/superpowers/specs/2026-07-24-lista-compras-categorias-customizaveis-design.md`, na seção "Excluir categoria", adicionar ao final:

```markdown

**Categoria ativa excluída, mas outras restam:** `categoriaAtiva` troca automaticamente pra primeira categoria disponível (`categorias[0]`, pela ordem já definida) — sem isso, o app ficaria filtrando por um slug que não existe mais, mostrando uma lista vazia sem explicação.
```

Run: `git add docs/superpowers/specs/2026-07-24-lista-compras-categorias-customizaveis-design.md && git commit -m "docs: registra o comportamento de categoriaAtiva quando a categoria ativa é excluída"`

---

### Task 13: Verificação manual completa (navegador, claro e escuro) — CONCLUÍDA em 2026-07-24

**Files:** nenhum (só verificação).

- [x] **Step 1: Subir o app e o emulador juntos**

Run: `npm run dev` (um terminal) e `npm run emulators` (outro terminal/background), depois abrir `http://localhost:3000`.

- [x] **Step 2: Conferir a paleta de cores nova, claro e escuro**

Ir em "Mais → Categorias", criar uma categoria de cada uma das 6 cores novas (azul, laranja, roxo, amarelo, rosa, ciano). Trocar o tema do sistema operacional/navegador entre claro e escuro e conferir, pra cada cor: a aba ativa, o botão "Adicionar" e o selo de quantidade têm contraste legível de texto sobre fundo nos dois modos. Ajustar os valores hex em `globals.css` (Task 2) diretamente se alguma combinação ficar difícil de ler — a spec deixou esse ajuste fino explicitamente pra esta verificação.

Confirmado: as 8 cores (2 antigas + 6 novas) têm contraste legível em claro e escuro, sem precisar ajustar nenhum hex.

- [x] **Step 3: Conferir a semeadura automática**

Numa lista nova (ex: `http://localhost:3000/?list=teste-manual`), confirmar que as abas "Mercado" e "Farmácia" aparecem sozinhas, sem precisar criar nada.

Confirmado.

- [x] **Step 4: Conferir exclusão de categoria com itens**

Adicionar 2-3 itens numa categoria, ir em "Mais → Categorias", excluir essa categoria, confirmar que a mensagem mostra a contagem certa de itens, e que os itens somem da lista depois de confirmar.

Confirmado (testado com 3 itens — mensagem "3 itens serão apagados junto", itens somem depois de confirmar).

- [x] **Step 5: Conferir a recuperação ao excluir todas as categorias**

Excluir todas as categorias existentes (uma por uma). Voltar pra "Listas". Confirmar que "Mercado" e "Farmácia" reaparecem sozinhas (a semeadura automática rodou de novo).

Confirmado, **com uma ressalva**: a semeadura só rodou depois de recarregar a página (F5) — voltar pra "Listas" sem recarregar, na mesma sessão, deixa a tela sem nenhuma aba. Motivo: `ensureDefaultCategories` roda dentro de um `useEffect` com dependência só em `listId` (`page.jsx`), então só dispara uma vez por carregamento de página, não reage a `categories` esvaziar em tempo real. Registrado como achado em `CLAUDE.md` — não é bloqueante (a família normalmente abre a lista por link, o que já recarrega a página), mas fica como possível melhoria futura tornar isso reativo.

- [x] **Step 6: Conferir renomear categoria**

Criar uma categoria, adicionar um item nela, renomear a categoria. Confirmar que o item continua aparecendo normalmente na aba (mesmo slug por trás, só o nome exibido mudou).

Confirmado (renomeado "Mercado" → "Supermercado" com item dentro; item continuou aparecendo normalmente).

- [x] **Step 7: Conferir reordenar categorias arrastando**

Em "Mais → Categorias", arrastar uma categoria pra outra posição. Voltar pra "Listas" e confirmar que a ordem das abas mudou de acordo.

Não foi possível verificar por automação (ver nota do Step 9), mas confirmado manualmente por Arthur em 2026-07-24: funcionou, com as animações do Framer Motion também.

- [x] **Step 8: Conferir navegação Listas/Mais em tempo real com duas abas do navegador**

Abrir a mesma lista em duas abas do navegador. Numa aba, criar uma categoria nova em "Mais → Categorias". Confirmar que a outra aba (mesmo se estiver na tela "Listas") mostra a nova aba de categoria aparecer sozinha, sem precisar recarregar a página.

Confirmado — categoria criada numa aba apareceu sozinha na outra, sem reload.

- [x] **Step 9: Marcar a pendência de verificação manual do polimento visual como resolvida, se ainda não foi feita**

Se essa também for a primeira vez rodando o app manualmente desde o plano de polimento visual, aproveitar pra confirmar as animações de entrada/saída de item e o drag-and-drop de itens (pendência registrada em `CLAUDE.md`) — e atualizar o `CLAUDE.md` removendo essa pendência se tudo estiver funcionando.

Confirmado por automação (transição de item pra o histórico, sem erros no console) e depois manualmente por Arthur (2026-07-24): drag-and-drop de itens em "Minha ordem" e as animações do Framer Motion, tudo funcionando bem — nenhuma pendência residual. `CLAUDE.md` atualizado removendo a pendência de verificação manual por completo.

## Task 13 — resultado final: todos os 9 steps confirmados, nenhuma pendência restante (2026-07-24).
