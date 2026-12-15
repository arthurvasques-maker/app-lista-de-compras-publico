# Nota Fiscal (copiar/colar) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the family paste the pasted text of a scanned NFC-e receipt into the app, parse it exactly (no OCR/AI), match items against purchase history, categorize what doesn't match, save an auditable `notasFiscais` record, and feed the Dashboard with real spending data across four new time granularities.

**Architecture:** Pure parsing/matching functions (no Firebase) feed a two-screen UI flow (`ColarNotaFiscal` → `ConferenciaNotaFiscal`) orchestrated from `page.jsx`, exactly like every other feature in this app. Matched items get `valorReal` via two new narrow partial-update functions; unmatched items become ordinary `compras` records (reusing the Dashboard's existing `items`+`compras` aggregation, extended with a swappable period-key function instead of being hardcoded to months).

**Tech Stack:** Next.js (App Router) + React, JavaScript (no TypeScript), Firebase Realtime Database, Vitest + React Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-04-lista-compras-nota-fiscal-design.md`

## Global Constraints

- Never capture, store, or display the consumer's CPF, even though it appears in the pasted text.
- The nota's category (chosen once per note) only ever sets the `categoria` of **unmatched** items; matched items keep whatever `categoria` they already had.
- `"Não especificado"` is a reserved sentinel (`NAO_ESPECIFICADO`), not a real registered category — it must never be offered for creation/rename/delete anywhere categories are managed.
- Brazilian number format in the pasted text uses `.` as thousands separator and `,` as decimal separator (e.g. `"1.202,29"` = 1202.29) — this is a **different** format assumption from the existing `normalizeValor` helper (which only swaps a single `,` for `.`, with no thousands separator handling), so nota-fiscal values need their own parser, not `normalizeValor`.
- The week granularity starts on **Sunday**.
- The granularity selector (Semana/Mês/Semestre/Ano) **replaces** the Dashboard's current always-combined "selected month" view; the existing 6-month `MonthlyBarChart` trend stays untouched.
- Despesa avulsa records appear in `HistoryList` mixed with ordinary purchases, by design (fidelity to real spending) — no filtering needed there.

## Review Focus

- Pasting a receipt with a fractional quantity (e.g. `"Qtde.: 0.4260 UN: KG"`, a real line from the test fixture — vegetables sold by weight) — the parser must preserve the decimal quantity, not round/clamp it the way `normalizeQuantity` (built for family-typed list quantities) would.
- The same product name appearing on multiple separate lines of one nota (e.g. `"SALG RUFFLES 68G CEBOLA E SALSA"` appears 4 times in the test fixture, each a distinct purchased unit) — each line must be treated as its own item instance, not deduplicated or merged.
- A nota whose summed item values don't match its own declared `"Valor total R$:"` (truncated paste, or a future receipt format the parser mis-reads) — must block saving with a clear message, never save a partially-parsed note silently.
- Pasting the exact same nota twice (same CNPJ + Emissão + valor total) — must warn and let the family cancel, never silently create a second `notasFiscais` record or double-count a despesa avulsa in the Dashboard.
- A CPF line present in the pasted text — the parser must never surface it in its returned structure, confirmed by a fixture that includes one.

---

## File Structure

**New files:**
- `src/lib/notaFiscalParser.js` — pure text parsing (no Firebase).
- `src/lib/notaFiscalParser.test.js`
- `src/lib/notaFiscalMatching.js` — pure date+name matching (no Firebase).
- `src/lib/notaFiscalMatching.test.js`
- `src/lib/notasFiscaisRepository.js` — Firebase reads/writes for saving a nota.
- `src/lib/notasFiscaisRepository.test.js`
- `src/components/ColarNotaFiscal.jsx` — paste + parse + integrity-check screen.
- `src/components/ColarNotaFiscal.module.css`
- `src/components/ColarNotaFiscal.test.jsx`
- `src/components/ConferenciaNotaFiscal.jsx` — categoria-da-nota question + per-item match review + confirm.
- `src/components/ConferenciaNotaFiscal.module.css`
- `src/components/ConferenciaNotaFiscal.test.jsx`

**Modified files:**
- `src/lib/dbPaths.js` — add `notasFiscaisPath`.
- `src/lib/itemHelpers.js` — add `NAO_ESPECIFICADO`, `weekKeyFromTime`/`formatWeekLabel`, `semesterKeyFromTime`/`formatSemesterLabel`, `yearKeyFromTime`/`formatYearLabel`.
- `src/lib/itemsRepository.js` — add `setItemValorReal`.
- `src/lib/comprasRepository.js` — add `setCompraValorReal`, `archiveCompraAvulsa`.
- `src/lib/dashboardHelpers.js` — generalize `totalPorCategoria` → `totalPorCategoriaNoPeriodo`, add `deslocarSemana`/`deslocarSemestre`/`deslocarAno`, add `GRANULARIDADES` lookup table, handle `NAO_ESPECIFICADO` label.
- `src/components/Dashboard.jsx` — add granularity selector + categoria/total toggle, replacing the fixed month view (6-month trend chart untouched).
- `src/components/Dashboard.module.css`, `src/components/CategoryBreakdown.module.css` — extend as needed.
- `src/components/MoreMenu.jsx` — add "Nota fiscal" entry.
- `src/app/page.jsx` — wire the paste → conferência → save flow.
- `src/lib/dashboardHelpers.test.js` — update existing `totalPorCategoria` tests to the new signature.

---

## Task 1: `notaFiscalParser.js` — parse pasted text into a structured note

**Files:**
- Create: `src/lib/notaFiscalParser.js`
- Test: `src/lib/notaFiscalParser.test.js`

**Interfaces:**
- Produces: `parseNotaFiscal(texto: string) -> { estabelecimento: { nome: string, cnpj: string }, emissao: number (epoch ms), itens: [{ nome: string, codigo: string, quantidade: number, unidade: string, valorUnitario: number, valorTotal: number }], qtdTotalItensDeclarado: number, valorTotalDeclarado: number }` and `somaItens(itens) -> number`.

- [ ] **Step 1: Write the failing test using the real fixture text**

Save the full real pasted text captured during brainstorming (99 items, `S.A. ATACADISTA DE ALIMENTOS LTDA 02- TAG SUL`, CNPJ `07.738.069/0002-47`, `Emissão: 28/11/2026 17:11:30`, `Qtd. total de itens: 99`, `Valor total R$: 1.202,29`, and a `CPF: 000.000.000-00` line) as a fixture constant or a `.txt` file loaded in the test. Include these assertions:

```js
import { describe, it, expect } from "vitest";
import { parseNotaFiscal, somaItens } from "./notaFiscalParser";

describe("parseNotaFiscal", () => {
  it("extrai estabelecimento, cnpj e emissão", () => {
    const nota = parseNotaFiscal(TEXTO_NOTA_REAL);
    expect(nota.estabelecimento.nome).toBe("S.A. ATACADISTA DE ALIMENTOS LTDA 02- TAG SUL");
    expect(nota.estabelecimento.cnpj).toBe("07.738.069/0002-47");
    expect(nota.emissao).toBe(new Date(2026, 10, 28, 17, 11, 30).getTime());
  });

  it("extrai 99 itens, batendo com os totais declarados", () => {
    const nota = parseNotaFiscal(TEXTO_NOTA_REAL);
    expect(nota.itens).toHaveLength(99);
    expect(nota.qtdTotalItensDeclarado).toBe(99);
    expect(nota.valorTotalDeclarado).toBeCloseTo(1202.29, 2);
    expect(somaItens(nota.itens)).toBeCloseTo(1202.29, 2);
  });

  it("preserva quantidade fracionária (item vendido por peso)", () => {
    const nota = parseNotaFiscal(TEXTO_NOTA_REAL);
    const pimentao = nota.itens.find((item) => item.nome.includes("PIMENTAO VERMELHO"));
    expect(pimentao.quantidade).toBeCloseTo(0.426, 3);
    expect(pimentao.unidade).toBe("KG");
  });

  it("trata cada linha repetida do mesmo produto como um item distinto", () => {
    const nota = parseNotaFiscal(TEXTO_NOTA_REAL);
    const ruffles = nota.itens.filter((item) => item.nome === "SALG RUFFLES 68G CEBOLA E SALSA");
    expect(ruffles).toHaveLength(4);
  });

  it("nunca inclui o CPF do consumidor na estrutura retornada", () => {
    const nota = parseNotaFiscal(TEXTO_NOTA_REAL);
    expect(JSON.stringify(nota)).not.toMatch(/755\.448\.146-00/);
    expect(JSON.stringify(nota)).not.toMatch(/\bCPF\b/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/notaFiscalParser.test.js`
Expected: FAIL with "Cannot find module './notaFiscalParser'" or similar.

- [ ] **Step 3: Implement `parseNotaFiscal`/`somaItens` in `src/lib/notaFiscalParser.js`**

Reuse the exact item-line regex already validated in this project's brainstorming session: `/([^\n]+?)\s*\(Cód: (\d+)\)[\s\S]*?Qtde\.:\s*([\d.]+)\s*UN:\s*(\S+)\s*Vl\. Unit\.:\s*([\d.,]+)\n([\d.,]+)/g` — groups are nome, codigo, quantidade (parse as float, do **not** use `normalizeQuantity`), unidade, valorUnitario, valorTotal. For header fields: match `"DOCUMENTO AUXILIAR DA NOTA FISCAL DE CONSUMIDOR ELETRÔNICA\n([^\n]+)\nCNPJ:\s*([\d./-]+)"` for estabelecimento+cnpj, `"Qtd\. total de itens:\s*\n*(\d+)"` for qtdTotalItensDeclarado, `"Valor total R\$:\s*\n*([\d.,]+)"` for valorTotalDeclarado, `"Emissão:\s*(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})"` for emissao (build via `new Date(ano, mes-1, dia, hora, min, seg).getTime()`). Write an internal helper to convert Brazilian-formatted money strings (`"1.202,29"`) to numbers: strip `.`, then replace `,` with `.`, then `parseFloat`. Never write any code that extracts or stores a `CPF` value — simply don't match against that part of the text.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/notaFiscalParser.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/notaFiscalParser.js src/lib/notaFiscalParser.test.js
git commit -m "feat: adiciona parser do texto colado da nota fiscal"
```

---

## Task 2: `dbPaths.js` — path for the new collection

**Files:**
- Modify: `src/lib/dbPaths.js`
- Test: `src/lib/dbPaths.test.js` (**correction, found during execution: this file already exists**, with tests for `itemsPath`/`comprasPath`/`listMetaPath` — add the new `notasFiscaisPath` test alongside them, don't replace the file or touch the existing three)

**Interfaces:**
- Produces: `notasFiscaisPath(listId: string) -> string`, returning `` `shopping-lists/${listId}/notasFiscais` ``.

- [ ] **Step 1: Write the failing test**

```js
import { describe, it, expect } from "vitest";
import { notasFiscaisPath } from "./dbPaths";

describe("notasFiscaisPath", () => {
  it("monta o caminho da coleção de notas fiscais", () => {
    expect(notasFiscaisPath("minha-lista")).toBe("shopping-lists/minha-lista/notasFiscais");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/dbPaths.test.js`
Expected: FAIL — function not defined.

- [ ] **Step 3: Implement `notasFiscaisPath` in `src/lib/dbPaths.js`**

Follow the exact pattern of `comprasPath`/`itemsPath` already in the file.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/dbPaths.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/dbPaths.js src/lib/dbPaths.test.js
git commit -m "feat: adiciona notasFiscaisPath"
```

---

## Task 3: `NAO_ESPECIFICADO` sentinel + partial-update functions

**Files:**
- Modify: `src/lib/itemHelpers.js`, `src/lib/itemsRepository.js`, `src/lib/comprasRepository.js`
- Test: `src/lib/itemsRepository.test.js`, `src/lib/comprasRepository.test.js` (add cases to existing files)

**Interfaces:**
- Produces: `NAO_ESPECIFICADO` (exported string constant, value `"nao_especificado"`) from `itemHelpers.js`; `setItemValorReal(database, listId, itemId, valorReal) -> Promise<void>` from `itemsRepository.js`; `setCompraValorReal(database, listId, compraId, valorReal) -> Promise<void>` and `archiveCompraAvulsa(database, listId, { name, quantity, categoria, valorReal, completedAt, notaFiscalId }) -> Promise<string>` (returns new key) from `comprasRepository.js`.

- [ ] **Step 1: Write the failing tests**

In `itemsRepository.test.js`, follow the exact pattern already in the file (`beforeAll` connects to the emulator at `shopping-lists/teste-vitest`, `beforeEach` resets that path to `null`, reads happen via `subscribeToItems` wrapped in a `new Promise` that resolves on first callback then unsubscribes):

```js
it("setItemValorReal atualiza só o valorReal, sem tocar em name/quantity/tags", async () => {
  await addItem(database, "teste-vitest", { name: "Leite", quantity: 2, categoria: "mercado", tags: { promocao: true } });
  const [antes] = await new Promise((resolve) => {
    const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => { unsubscribe(); resolve(items); });
  });

  await setItemValorReal(database, "teste-vitest", antes.id, 12.5);

  const [depois] = await new Promise((resolve) => {
    const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => { unsubscribe(); resolve(items); });
  });
  expect(depois.valorReal).toBe(12.5);
  expect(depois.name).toBe("Leite");
  expect(depois.quantity).toBe(2);
  expect(depois.tags.promocao).toBe(true);
});
```

In `comprasRepository.test.js`, mirror whichever read-back pattern that file already uses for `subscribeToCompras` (check the file — it follows the same `beforeAll`/`beforeEach`/Promise-wrapped-subscribe shape as `itemsRepository.test.js`):

```js
it("setCompraValorReal atualiza só o valorReal", async () => { /* same shape as the itemsRepository test above, against a compra created via archiveCompra, reading back via subscribeToCompras */ });

it("archiveCompraAvulsa grava uma despesa avulsa com a categoria e a origem da nota", async () => {
  await archiveCompraAvulsa(database, "teste-vitest", {
    name: "BOMBOM LACTA OURO BRANCO 1KG",
    quantity: 1,
    categoria: NAO_ESPECIFICADO,
    valorReal: 39.9,
    completedAt: new Date(2026, 10, 28).getTime(),
    notaFiscalId: "nota-1"
  });
  const [compra] = await new Promise((resolve) => {
    const unsubscribe = subscribeToCompras(database, "teste-vitest", (compras) => { unsubscribe(); resolve(compras); });
  });
  expect(compra.categoria).toBe(NAO_ESPECIFICADO);
  expect(compra.valorReal).toBe(39.9);
  expect(compra.checked).toBe(true);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/itemsRepository.test.js src/lib/comprasRepository.test.js`
Expected: FAIL — functions not defined.

- [ ] **Step 3: Implement**

`NAO_ESPECIFICADO = "nao_especificado"` in `itemHelpers.js`, next to `normalizeCategoria`.

`setItemValorReal(database, listId, itemId, valorReal)` in `itemsRepository.js`: `update(ref(database, \`${itemsPath(listId)}/${itemId}\`), { valorReal: normalizeValor(valorReal), updatedAt: Date.now() })` — nothing else.

`setCompraValorReal(database, listId, compraId, valorReal)` in `comprasRepository.js`: same shape, against the compra ref.

`archiveCompraAvulsa(database, listId, { name, quantity, categoria, valorReal, completedAt, notaFiscalId })`: `push` + `set` into `comprasPath(listId)`, mirroring `archiveCompra`'s write shape (`name` via `normalizeText`, `quantity` via `normalizeQuantity`, `categoria` via `normalizeCategoria`, `valorEstimado: null`, `valorReal` via `normalizeValor`, `tags: {}`, `checked: true`, `completedAt`, `archivedAt: Date.now()`, plus `origemNotaFiscalId: notaFiscalId`). Return the new key.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/itemsRepository.test.js src/lib/comprasRepository.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/itemHelpers.js src/lib/itemsRepository.js src/lib/comprasRepository.js src/lib/itemsRepository.test.js src/lib/comprasRepository.test.js
git commit -m "feat: adiciona atualizacao parcial de valorReal e registro de despesa avulsa"
```

---

## Task 4: `notaFiscalMatching.js` — matching por data + nome

**Files:**
- Create: `src/lib/notaFiscalMatching.js`
- Test: `src/lib/notaFiscalMatching.test.js`

**Interfaces:**
- Consumes: item shape from Task 1 (`{ nome, codigo, quantidade, unidade, valorUnitario, valorTotal }`); history entries shaped like `items`/`compras` records (`{ id, name, completedAt, ... }`).
- Produces: `casarItensDaNota(itensDaNota, historico, emissao) -> [{ itemNota, sugestao: historicoEntry | null }]`.

- [ ] **Step 1: Write the failing test**

```js
import { describe, it, expect } from "vitest";
import { casarItensDaNota } from "./notaFiscalMatching";

function itemNota(overrides) {
  return { nome: "SALG RUFFLES 68G CEBOLA E SALSA", codigo: "377201", quantidade: 1, unidade: "UN", valorUnitario: 6.99, valorTotal: 6.99, ...overrides };
}
function historicoEntry(overrides) {
  return { id: "h1", name: "Ruffles", completedAt: new Date(2026, 10, 28, 10, 0).getTime(), ...overrides };
}

describe("casarItensDaNota", () => {
  it("casa por nome quando a data é o mesmo dia da emissão", () => {
    const emissao = new Date(2026, 10, 28, 17, 11, 30).getTime();
    const resultado = casarItensDaNota([itemNota()], [historicoEntry()], emissao);
    expect(resultado[0].sugestao.id).toBe("h1");
  });

  it("não sugere nada quando não há candidato nem no mesmo dia nem no dia seguinte/anterior", () => {
    const emissao = new Date(2026, 10, 28, 17, 11, 30).getTime();
    const foraDaJanela = historicoEntry({ completedAt: new Date(2026, 10, 20, 10, 0).getTime() });
    const resultado = casarItensDaNota([itemNota()], [foraDaJanela], emissao);
    expect(resultado[0].sugestao).toBeNull();
  });

  it("relaxa pra janela de ±1 dia quando não há candidato no mesmo dia", () => {
    const emissao = new Date(2026, 10, 28, 0, 30).getTime(); // madrugada, compra pode ter ficado registrada no dia anterior
    const diaAnterior = historicoEntry({ completedAt: new Date(2026, 10, 27, 22, 0).getTime() });
    const resultado = casarItensDaNota([itemNota()], [diaAnterior], emissao);
    expect(resultado[0].sugestao.id).toBe("h1");
  });

  it("não casa quando os nomes não têm nenhuma palavra em comum", () => {
    const emissao = new Date(2026, 10, 28, 17, 11, 30).getTime();
    const semRelacao = historicoEntry({ name: "Sabão em pó" });
    const resultado = casarItensDaNota([itemNota()], [semRelacao], emissao);
    expect(resultado[0].sugestao).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/notaFiscalMatching.test.js`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `casarItensDaNota` in `src/lib/notaFiscalMatching.js`**

Two internal helpers: a date-window filter (same calendar day first, falling back to a ±1-day window only if the same-day set is empty) and a name-overlap scorer (uppercase + strip diacritics via `.normalize("NFKD").replace(/[̀-ͯ]/g, "")` + split on non-alphanumeric + count words shared between the nota name and the candidate's `name`, 0 shared words = no match). For each `itemNota`, filter history by date, then pick the candidate with the highest positive word-overlap score (ties: first found); `null` if none scores above 0.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/notaFiscalMatching.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/notaFiscalMatching.js src/lib/notaFiscalMatching.test.js
git commit -m "feat: adiciona correspondencia de itens da nota por data e nome"
```

---

## Task 5: `notasFiscaisRepository.js` — duplicate check + save

**Files:**
- Create: `src/lib/notasFiscaisRepository.js`
- Test: `src/lib/notasFiscaisRepository.test.js`

**Interfaces:**
- Consumes: `notasFiscaisPath` (Task 2), `setItemValorReal`/`setCompraValorReal` (Task 3), `archiveCompraAvulsa` (Task 3), `NAO_ESPECIFICADO` (Task 3), the `nota` shape produced by `parseNotaFiscal` (Task 1 — note the whole-note declared total is called `valorTotalDeclarado` there, not `valorTotal`; keep that name here too).
- Produces: `existeNotaDuplicada(database, listId, { cnpj, emissao, valorTotalDeclarado }) -> Promise<boolean>`; `salvarNotaFiscal(database, listId, { estabelecimento, emissao, itens, valorTotalDeclarado, categoriaDaNota, decisoesPorItem }) -> Promise<string>` where `decisoesPorItem` is `[{ itemNota, matchId: string|null, matchArquivado: boolean }]` (`matchArquivado` tells `salvarNotaFiscal` whether `matchId` refers to an active `items` entry or an archived `compras` entry, so it knows whether to call `setItemValorReal` or `setCompraValorReal`). `itemNota` here is one entry from `nota.itens` (Task 1's shape — `valorTotal` on an **item** is that line's own total, unrelated to the note-level `valorTotalDeclarado`).

- [ ] **Step 1: Write the failing tests**

Use the same `beforeAll`/`beforeEach` emulator setup, `"teste-vitest"` listId, and Promise-wrapped-subscribe read-back pattern as `itemsRepository.test.js`/`comprasRepository.test.js` (imported here from `itemsRepository`/`comprasRepository` as needed). `notaDeTeste()`/`itemNotaDeTeste()` are local fixture-builder helpers in this test file, not exported from production code.

```js
describe("existeNotaDuplicada", () => {
  it("retorna true quando já existe uma nota com o mesmo cnpj+emissão+valor total", async () => {
    await salvarNotaFiscal(database, "teste-vitest", notaDeTeste());
    const duplicada = await existeNotaDuplicada(database, "teste-vitest", {
      cnpj: "07.738.069/0002-47", emissao: EMISSAO_FIXA, valorTotalDeclarado: 1202.29
    });
    expect(duplicada).toBe(true);
  });

  it("retorna false quando o valor total difere (nota diferente do mesmo estabelecimento)", async () => {
    await salvarNotaFiscal(database, "teste-vitest", notaDeTeste());
    const duplicada = await existeNotaDuplicada(database, "teste-vitest", {
      cnpj: "07.738.069/0002-47", emissao: EMISSAO_FIXA, valorTotalDeclarado: 50
    });
    expect(duplicada).toBe(false);
  });
});

describe("salvarNotaFiscal", () => {
  it("grava o registro da nota e atualiza valorReal de item casado", async () => {
    await addItem(database, "teste-vitest", { name: "Ruffles", quantity: 1, categoria: "mercado" });
    const [itemCriado] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => { unsubscribe(); resolve(items); });
    });
    await setItemPurchased(database, "teste-vitest", itemCriado.id, { checked: true });

    await salvarNotaFiscal(database, "teste-vitest", notaDeTeste({
      decisoesPorItem: [{ itemNota: itemNotaDeTeste(), matchId: itemCriado.id, matchArquivado: false }]
    }));

    const [itemAtualizado] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => { unsubscribe(); resolve(items); });
    });
    expect(itemAtualizado.valorReal).toBe(6.99);
  });

  it("grava item não casado como despesa avulsa com a categoria da nota", async () => {
    await salvarNotaFiscal(database, "teste-vitest", notaDeTeste({
      categoriaDaNota: "farmacia",
      decisoesPorItem: [{ itemNota: itemNotaDeTeste(), matchId: null, matchArquivado: false }]
    }));
    const compras = await new Promise((resolve) => {
      const unsubscribe = subscribeToCompras(database, "teste-vitest", (compras) => { unsubscribe(); resolve(compras); });
    });
    expect(compras.some((c) => c.categoria === "farmacia" && c.valorReal === 6.99)).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/notasFiscaisRepository.test.js`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `existeNotaDuplicada`/`salvarNotaFiscal` in `src/lib/notasFiscaisRepository.js`**

`existeNotaDuplicada`: `get()` the whole `notasFiscaisPath` once, check if any existing record's `cnpj`+`emissao`+`valorTotalDeclarado` all match the given ones.

`salvarNotaFiscal`: (1) `push`+`set` the `notasFiscais` record (estabelecimento, cnpj, emissao, itens, valorTotalDeclarado, categoriaDaNota, and which itens matched which ids — enough to reconstruct what happened, per the spec); never include a CPF field. (2) For each entry in `decisoesPorItem` with a non-null `matchId`, call `setItemValorReal` or `setCompraValorReal` depending on `matchArquivado`, with that entry's `itemNota.valorTotal` (the item's own line total). (3) For each entry with `matchId: null`, call `archiveCompraAvulsa` with `name: itemNota.nome`, `quantity: itemNota.quantidade`, `categoria: categoriaDaNota`, `valorReal: itemNota.valorTotal`, `completedAt: emissao`, `notaFiscalId` = the key from step 1. Return that key.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/notasFiscaisRepository.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/notasFiscaisRepository.js src/lib/notasFiscaisRepository.test.js
git commit -m "feat: adiciona gravacao e deteccao de duplicidade de nota fiscal"
```

---

## Task 6: `ColarNotaFiscal.jsx` — paste + parse + integrity check

**Files:**
- Create: `src/components/ColarNotaFiscal.jsx`, `src/components/ColarNotaFiscal.module.css`
- Test: `src/components/ColarNotaFiscal.test.jsx`

**Interfaces:**
- Consumes: `parseNotaFiscal`/`somaItens` (Task 1).
- Produces: component with props `{ onNotaParseada(nota) }` — calls `onNotaParseada` only when the pasted text parses and the summed item values match `valorTotalDeclarado` (small rounding tolerance, e.g. 0.01).

**Plan author's call:** use a plain `<textarea>` the family pastes into with the OS/browser's own native paste gesture (Ctrl+V on desktop, long-press → Colar on mobile), not `navigator.clipboard.readText()`. This reaches the same one-extra-tap outcome the spec describes, without the Clipboard API's permission dialog (which this project's own research found Safari re-prompts for on every call) — simpler and more robust across both target platforms.

- [ ] **Step 1: Write the failing tests**

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ColarNotaFiscal } from "./ColarNotaFiscal";

it("chama onNotaParseada quando o texto colado bate com o total declarado", () => {
  const onNotaParseada = vi.fn();
  render(<ColarNotaFiscal onNotaParseada={onNotaParseada} />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: TEXTO_NOTA_VALIDA } });
  fireEvent.click(screen.getByRole("button", { name: /processar/i }));
  expect(onNotaParseada).toHaveBeenCalledWith(expect.objectContaining({ valorTotalDeclarado: expect.any(Number) }));
});

it("mostra um aviso e não chama onNotaParseada quando a soma dos itens não bate com o total declarado", () => {
  const onNotaParseada = vi.fn();
  render(<ColarNotaFiscal onNotaParseada={onNotaParseada} />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: TEXTO_NOTA_TRUNCADA } });
  fireEvent.click(screen.getByRole("button", { name: /processar/i }));
  expect(screen.getByRole("alert")).toBeInTheDocument();
  expect(onNotaParseada).not.toHaveBeenCalled();
});
```

(`TEXTO_NOTA_VALIDA` = the real fixture text from Task 1; `TEXTO_NOTA_TRUNCADA` = that same text with the last item line deleted, so the declared total no longer matches the sum.)

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/components/ColarNotaFiscal.test.jsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `ColarNotaFiscal` in `src/components/ColarNotaFiscal.jsx`**

A `<textarea>` + "Processar" button. On click: `parseNotaFiscal(texto)`, compare `somaItens(nota.itens)` to `nota.valorTotalDeclarado` within a small tolerance; on mismatch render a `role="alert"` message and don't call `onNotaParseada`; on match, call `onNotaParseada(nota)`. Follow the existing form styling conventions (`"field"`/`"btn btnPrimary"` classes already used elsewhere in the app).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/ColarNotaFiscal.test.jsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/ColarNotaFiscal.jsx src/components/ColarNotaFiscal.module.css src/components/ColarNotaFiscal.test.jsx
git commit -m "feat: adiciona tela de colar nota fiscal com validacao de integridade"
```

---

## Task 7: `ConferenciaNotaFiscal.jsx` — categoria da nota + revisão de correspondências

**Files:**
- Create: `src/components/ConferenciaNotaFiscal.jsx`, `src/components/ConferenciaNotaFiscal.module.css`
- Test: `src/components/ConferenciaNotaFiscal.test.jsx`

**Interfaces:**
- Consumes: `casarItensDaNota` output shape (Task 4), `NAO_ESPECIFICADO` (Task 3), `categorias` prop shaped like elsewhere in the app (`{ slug, nome, cor }[]`).
- Produces: component with props `{ nota, correspondencias, historico, categorias, onConfirmar({ categoriaDaNota, decisoesPorItem }), onCancelar() }`. `decisoesPorItem` matches the shape `salvarNotaFiscal` (Task 5) expects.

- [ ] **Step 1: Write the failing tests**

```jsx
it("pede a categoria da nota, incluindo a opção Não especificado", () => {
  render(<ConferenciaNotaFiscal {...propsDeTeste()} />);
  expect(screen.getByRole("combobox", { name: /categoria da nota/i })).toBeInTheDocument();
  expect(screen.getByRole("option", { name: "Não especificado" })).toBeInTheDocument();
});

it("mostra a sugestão de correspondência pré-selecionada pra cada item", () => {
  render(<ConferenciaNotaFiscal {...propsDeTeste()} />);
  expect(screen.getByText(/ruffles/i)).toBeInTheDocument(); // nome do histórico sugerido
});

it("ao confirmar, chama onConfirmar com a categoria escolhida e as decisões por item", () => {
  const onConfirmar = vi.fn();
  render(<ConferenciaNotaFiscal {...propsDeTeste({ onConfirmar })} />);
  fireEvent.click(screen.getByRole("button", { name: /confirmar e salvar/i }));
  expect(onConfirmar).toHaveBeenCalledWith(expect.objectContaining({
    categoriaDaNota: expect.any(String),
    decisoesPorItem: expect.any(Array)
  }));
});

it("permite marcar um item como 'não corresponde a nenhum item'", () => {
  render(<ConferenciaNotaFiscal {...propsDeTeste()} />);
  fireEvent.click(screen.getByRole("button", { name: /não corresponde/i }));
  // a decisão daquele item passa a ter matchId: null — verificar via onConfirmar como no teste acima
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/components/ConferenciaNotaFiscal.test.jsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `ConferenciaNotaFiscal` in `src/components/ConferenciaNotaFiscal.jsx`**

A `<select>` for categoria da nota (categorias + `NAO_ESPECIFICADO` labeled "Não especificado"), defaulting to unselected (force a choice, don't default to a real category). A list of `correspondencias`, each showing the nota's item name + value, a `<select>` of `historico` entries (labeled by `name`) pre-selected to `sugestao` when present, plus a "Não corresponde a nenhum item" option that sets that item's decision to `matchId: null`. A "Confirmar e salvar" button disabled until a categoria da nota is chosen, calling `onConfirmar({ categoriaDaNota, decisoesPorItem })` built from current local state.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/ConferenciaNotaFiscal.test.jsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/ConferenciaNotaFiscal.jsx src/components/ConferenciaNotaFiscal.module.css src/components/ConferenciaNotaFiscal.test.jsx
git commit -m "feat: adiciona tela de conferencia da nota fiscal"
```

---

## Task 8: Wire the flow into `page.jsx` + `MoreMenu.jsx`

**Files:**
- Modify: `src/app/page.jsx`, `src/components/MoreMenu.jsx`
- Test: `src/app/page.test.jsx` (add cases to the existing file), `src/components/MoreMenu.test.jsx` (if it exists — otherwise add minimal coverage)

**Interfaces:**
- Consumes: `ColarNotaFiscal` (Task 6), `ConferenciaNotaFiscal` (Task 7), `casarItensDaNota` (Task 4), `existeNotaDuplicada`/`salvarNotaFiscal` (Task 5).

- [ ] **Step 1: Write the failing test**

In `page.test.jsx`, add a test that opens "Mais → Nota fiscal", pastes a known-good fixture text, confirms through the conferência screen, and asserts `salvarNotaFiscal` (or the Firebase write it produces, per however this file already asserts Firebase side effects — check the existing patterns for `handleReciclar`/`archiveCompra` assertions in the same file and mirror them) was called/took effect. Also add a test asserting the duplicate-note warning appears when the same nota's identifying fields already exist, and that confirming is blocked until acknowledged/cancelled.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/app/page.test.jsx`
Expected: FAIL — "Nota fiscal" entry/flow doesn't exist yet.

- [ ] **Step 3: Implement the wiring**

`MoreMenu.jsx`: add a `"notaFiscal"` menu entry (mirrors the existing `"categorias"`/`"tags"` pattern), rendering `ColarNotaFiscal` then, once parsed, `ConferenciaNotaFiscal`.

`page.jsx`: a handler that, given a parsed `nota`, computes `historico` (active `items` filtered `checked: true`, plus `compras`), calls `casarItensDaNota(nota.itens, historico, nota.emissao)` to build `correspondencias`, and — on `ConferenciaNotaFiscal`'s `onConfirmar` — first calls `existeNotaDuplicada`; if true, shows a confirmation prompt before proceeding; otherwise (or after confirming through the duplicate warning) calls `salvarNotaFiscal`. `matchArquivado` for each decision is derived from whether the matched id is found in `items` or in `compras`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/app/page.test.jsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/page.jsx src/components/MoreMenu.jsx src/app/page.test.jsx
git commit -m "feat: liga o fluxo de nota fiscal na pagina principal e no menu Mais"
```

---

## Task 9: Period-key helpers for the Dashboard (week/semester/year)

**Files:**
- Modify: `src/lib/itemHelpers.js`
- Test: `src/lib/itemHelpers.test.js` (add cases to the existing file)

**Interfaces:**
- Produces: `weekKeyFromTime(ms) -> string` (the Sunday that starts that week, as `"AAAA-MM-DD"`), `formatWeekLabel(key) -> string` (e.g. `"Semana de 29/11 a 05/12"`); `semesterKeyFromTime(ms) -> string` (`"AAAA-S1"`/`"AAAA-S2"`, Jan–Jun / Jul–Dec), `formatSemesterLabel(key) -> string` (e.g. `"1º semestre de 2026"`); `yearKeyFromTime(ms) -> string` (`"AAAA"`), `formatYearLabel(key) -> string` (e.g. `"2026"`).

- [ ] **Step 1: Write the failing tests**

```js
describe("weekKeyFromTime", () => {
  it("usa o domingo que inicia a semana como chave", () => {
    // sábado 2026-11-28 pertence à semana que começou no domingo 2026-11-22
    expect(weekKeyFromTime(new Date(2026, 10, 28).getTime())).toBe("2026-11-22");
  });
  it("um domingo é o início da própria semana", () => {
    expect(weekKeyFromTime(new Date(2026, 10, 22).getTime())).toBe("2026-11-22");
  });
});

describe("semesterKeyFromTime", () => {
  it("primeiro semestre (jan-jun)", () => {
    expect(semesterKeyFromTime(new Date(2026, 2, 15).getTime())).toBe("2026-S1");
  });
  it("segundo semestre (jul-dez)", () => {
    expect(semesterKeyFromTime(new Date(2026, 10, 28).getTime())).toBe("2026-S2");
  });
});

describe("yearKeyFromTime", () => {
  it("retorna o ano como string", () => {
    expect(yearKeyFromTime(new Date(2026, 10, 28).getTime())).toBe("2026");
  });
});

describe("rótulos de período", () => {
  it("formatWeekLabel mostra o intervalo de dias", () => {
    expect(formatWeekLabel("2026-11-22")).toMatch(/22\/11.*28\/11/);
  });
  it("formatSemesterLabel", () => {
    expect(formatSemesterLabel("2026-S1")).toBe("1º semestre de 2026");
    expect(formatSemesterLabel("2026-S2")).toBe("2º semestre de 2026");
  });
  it("formatYearLabel", () => {
    expect(formatYearLabel("2026")).toBe("2026");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/itemHelpers.test.js`
Expected: FAIL — functions not defined.

- [ ] **Step 3: Implement in `src/lib/itemHelpers.js`**

`weekKeyFromTime`: build a `Date`, subtract `date.getDay()` days (JS `getDay()` returns `0` for Sunday) to land on that week's Sunday, format as `"AAAA-MM-DD"` with zero-padded month/day. `formatWeekLabel`: parse the Sunday date from the key, compute Saturday as +6 days, format both as `DD/MM`. `semesterKeyFromTime`/`formatSemesterLabel`, `yearKeyFromTime`/`formatYearLabel`: straightforward date math, following the existing `monthKeyFromTime`/`formatMonthLabel` style already in the file.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/itemHelpers.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/itemHelpers.js src/lib/itemHelpers.test.js
git commit -m "feat: adiciona chaves e rotulos de periodo (semana/semestre/ano)"
```

---

## Task 10: Generalize Dashboard aggregation to any period + `NAO_ESPECIFICADO` label

**Pre-flight ruling (added before execution):** `totalPorCategoria` is renamed/replaced in this task, but its only call site is `Dashboard.jsx`, not touched until Task 11 — left alone, that gap would leave `Dashboard.jsx` importing an undefined function (and `Dashboard.test.jsx`/`CategoryBreakdown.test.jsx`, which already exist in this repo, red) for the span of one whole task. This task therefore **also** makes the one-line mechanical update to `Dashboard.jsx`'s existing call (new name, `monthKeyFromTime` passed explicitly) — nothing else about `Dashboard.jsx` changes here; the new granularity UI is still entirely Task 11's job. Every task's commit stays green.

**Files:**
- Modify: `src/lib/dashboardHelpers.js`, `src/components/Dashboard.jsx` (one-line call-site update only, see ruling above)
- Test: `src/lib/dashboardHelpers.test.js` (replace the existing `totalPorCategoria` describe block with the generalized one; keep the `totalsPorMes`/`deslocarMes` blocks exactly as they are — those stay untouched per the spec)

**Interfaces:**
- Consumes: `NAO_ESPECIFICADO` (Task 3), `monthKeyFromTime`/`weekKeyFromTime`/`semesterKeyFromTime`/`yearKeyFromTime` + their label functions (Task 9).
- Produces: `totalPorCategoriaNoPeriodo(items, compras, periodoChave, categorias, chaveDoPeriodo) -> [{ slug, nome, cor, total }]` (replaces `totalPorCategoria`); `deslocarSemana(chave, delta)`, `deslocarSemestre(chave, delta)`, `deslocarAno(chave, delta)` (mirror `deslocarMes`'s signature/behavior for their own units); `GRANULARIDADES` — an object keyed `"semana"`/`"mes"`/`"semestre"`/`"ano"`, each value `{ chave, label, deslocar }` pointing at the matching functions (`monthKeyFromTime`/`formatMonthLabel`/`deslocarMes` for `"mes"`, etc.).

- [ ] **Step 1: Write the failing tests**

```js
describe("totalPorCategoriaNoPeriodo", () => {
  const categorias = [{ slug: "mercado", nome: "Mercado", cor: "verde" }];

  it("soma por categoria usando a função de chave de período informada (ex.: semana)", () => {
    const items = [itemComprado({ categoria: "mercado", valorReal: 20, completedAt: new Date(2026, 10, 24).getTime() })];
    const resultado = totalPorCategoriaNoPeriodo(items, [], weekKeyFromTime(new Date(2026, 10, 24).getTime()), categorias, weekKeyFromTime);
    expect(resultado).toEqual([{ slug: "mercado", nome: "Mercado", cor: "verde", total: 20 }]);
  });

  it("rotula NAO_ESPECIFICADO como 'Não especificado', não como o slug cru", () => {
    const items = [itemComprado({ categoria: NAO_ESPECIFICADO, valorReal: 15, completedAt: new Date(2026, 10, 24).getTime() })];
    const resultado = totalPorCategoriaNoPeriodo(items, [], monthKeyFromTime(new Date(2026, 10, 24).getTime()), categorias, monthKeyFromTime);
    expect(resultado).toEqual([{ slug: NAO_ESPECIFICADO, nome: "Não especificado", cor: expect.any(String), total: 15 }]);
  });

  it("com monthKeyFromTime como chave, reproduz o mesmo comportamento que totalPorCategoria tinha antes", () => {
    // reaproveite os 4 testes existentes de totalPorCategoria, passando monthKeyFromTime como 5º argumento
  });
});

describe("deslocarSemana/deslocarSemestre/deslocarAno", () => {
  it("deslocarSemana avança 7 dias", () => {
    expect(deslocarSemana("2026-11-22", 1)).toBe("2026-11-29");
  });
  it("deslocarSemestre vira o ano", () => {
    expect(deslocarSemestre("2026-S2", 1)).toBe("2027-S1");
  });
  it("deslocarAno", () => {
    expect(deslocarAno("2026", 1)).toBe("2027");
    expect(deslocarAno("2026", -1)).toBe("2025");
  });
});

describe("GRANULARIDADES", () => {
  it("cada entrada expõe chave/label/deslocar coerentes com mes já existente", () => {
    expect(GRANULARIDADES.mes.chave).toBe(monthKeyFromTime);
    expect(GRANULARIDADES.mes.deslocar).toBe(deslocarMes);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/dashboardHelpers.test.js`
Expected: FAIL — functions not defined / old `totalPorCategoria` tests fail against the new signature.

- [ ] **Step 3: Implement in `src/lib/dashboardHelpers.js`**

Rename the internal `mesDoItem(item)` helper to accept a `chaveDoPeriodo` function parameter (`periodoDoItem(item, chaveDoPeriodo) => chaveDoPeriodo(item.completedAt || item.updatedAt || item.createdAt)`). Rewrite `totalPorCategoria` as `totalPorCategoriaNoPeriodo(items, compras, periodoChave, categorias, chaveDoPeriodo)`, same body as today but filtering/grouping via `periodoDoItem(item, chaveDoPeriodo) === periodoChave`, and in the label-lookup step, special-case `slug === NAO_ESPECIFICADO` to `nome: "Não especificado"` before falling back to the existing `categoria ? categoria.nome : slug` logic. Add `deslocarSemana`/`deslocarSemestre`/`deslocarAno` following `deslocarMes`'s date-arithmetic style for their own units (7 days; 6-month jump with `S1`↔`S2`/year rollover; plain year increment). Add the `GRANULARIDADES` lookup object. Leave `totalsPorMes`/`deslocarMes` exactly as they are.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/dashboardHelpers.test.js`
Expected: PASS

- [ ] **Step 5: Update `Dashboard.jsx`'s one call site and verify no regression**

In `src/components/Dashboard.jsx`, change the existing `totalPorCategoria(items, compras, mesSelecionado, categorias)` call to `totalPorCategoriaNoPeriodo(items, compras, mesSelecionado, categorias, monthKeyFromTime)` (update the import accordingly). Nothing else in `Dashboard.jsx` changes in this task.

Run: `npx vitest run src/components/Dashboard.test.jsx src/components/CategoryBreakdown.test.jsx`
Expected: PASS, unchanged behavior (these pre-existing test files are not modified by this task).

- [ ] **Step 6: Commit**

```bash
git add src/lib/dashboardHelpers.js src/lib/dashboardHelpers.test.js src/components/Dashboard.jsx
git commit -m "feat: generaliza agregacao do dashboard para qualquer granularidade de periodo"
```

---

## Task 11: `Dashboard.jsx` — granularity selector + categoria/total toggle

**Files:**
- Modify: `src/components/Dashboard.jsx`, `src/components/Dashboard.module.css`
- Test: `src/components/Dashboard.test.jsx` (already exists in this repo — extend it; keep whatever existing cases it has that still apply, following its established RTL conventions)

**Interfaces:**
- Consumes: `GRANULARIDADES`, `totalPorCategoriaNoPeriodo` (Task 10); `totalsPorMes` (unchanged, still used for the 6-month trend chart).

**Pre-flight note:** `Dashboard.test.jsx` already exists and several of its current cases (e.g. `"mostra o total do mês selecionado e a quebra por categoria"`, `"soma compras arquivadas junto com items comprados no total do mês"`) assert the **old** always-combined layout — total card and category breakdown both visible at once, no toggle. That layout is exactly what this task removes (Arthur was explicit: a real toggle, never both at once). Don't try to keep both visible to avoid touching these tests — rewrite each one to first select the relevant mode (`"Total"` or the default category view) via the toggle, per the new behavior; the empty-state and "próximo"-disabled tests don't involve the toggle and should need little to no change. Standardize the total region's accessible name as `"Total do período selecionado"` (replacing the old `"Total do mês selecionado"` everywhere, since the period is no longer always a month) and use it consistently across the rewritten tests.

- [ ] **Step 1: Write the failing tests**

```jsx
it("mostra abas de granularidade Semana/Mês/Semestre/Ano", () => {
  render(<Dashboard items={itemsDeTeste} compras={[]} categorias={categoriasDeTeste} />);
  ["Semana", "Mês", "Semestre", "Ano"].forEach((rotulo) => {
    expect(screen.getByRole("tab", { name: rotulo })).toBeInTheDocument();
  });
});

it("alterna entre a visão por categoria e a visão de total", () => {
  render(<Dashboard items={itemsDeTeste} compras={[]} categorias={categoriasDeTeste} />);
  expect(screen.getByLabelText(/quebra por categoria/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /total/i }));
  expect(screen.queryByLabelText(/quebra por categoria/i)).not.toBeInTheDocument();
  expect(screen.getByText(/total gasto/i)).toBeInTheDocument();
});

it("o grafico de evolucao de 6 meses continua presente independente da granularidade escolhida", () => {
  render(<Dashboard items={itemsDeTeste} compras={[]} categorias={categoriasDeTeste} />);
  fireEvent.click(screen.getByRole("tab", { name: "Semana" }));
  expect(screen.getByLabelText(/evolução/i)).toBeInTheDocument(); // o aria-label/role que MonthlyBarChart já usa hoje — conferir no arquivo
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/components/Dashboard.test.jsx`
Expected: FAIL — new UI doesn't exist yet.

- [ ] **Step 3: Implement in `src/components/Dashboard.jsx`**

Add `granularidade` state (default `"mes"`) and `modoVisualizacao` state (`"categoria"` | `"total"`, default `"categoria"`). Replace the current fixed `mesSelecionado`/`totalPorCategoria` usage with a `periodoSelecionado` keyed by whichever granularity is active, using `GRANULARIDADES[granularidade]` for `chave`/`label`/`deslocar`, and call `totalPorCategoriaNoPeriodo(items, compras, periodoSelecionado, categorias, GRANULARIDADES[granularidade].chave)`. Render the granularity tabs, then either `CategoryBreakdown` (as today) or a single total line (sum the array from `totalPorCategoriaNoPeriodo`) depending on `modoVisualizacao`. Keep `MonthlyBarChart` rendered exactly as before, unconditionally.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/Dashboard.test.jsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/Dashboard.jsx src/components/Dashboard.module.css
git commit -m "feat: adiciona seletor de granularidade e alternador categoria/total ao dashboard"
```

---

## Task 12: Manual verification + final branch review

- [ ] **Step 1: Run the full test suite in batches of ≤6 files** (per this project's known vitest-background-hang quirk)

- [ ] **Step 2: Manual checklist in the browser, against the emulator, with Arthur present**

  - Paste the real fixture nota text; confirm the integrity check passes and the conferência screen shows the categoria-da-nota picker (including "Não especificado") and per-item suggestions.
  - Paste a deliberately truncated version; confirm the integrity warning blocks saving.
  - Confirm a save; check the matched item's `valorReal` updated without touching its `name`/`quantity`/`tags`, and the despesa avulsa appears in both the Histórico (mixed with normal purchases) and the Dashboard.
  - Paste the exact same nota again; confirm the duplicate warning appears.
  - In the Dashboard, switch through Semana/Mês/Semestre/Ano and toggle Por categoria/Total; confirm the "Não especificado" line appears in the breakdown and is included in the total; confirm the 6-month trend chart is unaffected by the granularity tabs.
  - Confirm the pasted CPF never appears anywhere in the UI or in the saved `notasFiscais` record (check via the Firebase emulator UI/REST directly).

- [ ] **Step 3: Final branch review** (handled by `superpowers:subagent-driven-development`'s own end-of-plan review step, or run manually if executing natively)

- [ ] **Step 4: Update `CLAUDE.md`, the Obsidian mirror, and auto-memory** with the outcome, per this project's standing documentation habit.
