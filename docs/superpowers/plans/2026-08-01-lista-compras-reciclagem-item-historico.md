# Reciclagem de Item com Histórico Seguro — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deixar a família desmarcar um item comprado pra reciclá-lo (volta pra lista aberta, pronto pra comprar de novo) sem que isso apague o gasto daquele mês do Histórico/Dashboard — arquivando uma foto permanente da compra numa coleção nova antes de resetar o item.

**Architecture:** Nova coleção `shopping-lists/{listId}/compras`, com repositório próprio (`comprasRepository.js`, mesmo padrão de `categoriesRepository.js`/`tagsRepository.js`). Toda a decisão de "isso é correção de toque errado ou reciclagem de verdade?" mora em `ItemRow.jsx` (compara `item.completedAt` contra uma janela de 5 minutos, constante própria, separada da janela de reconfirmação de valor real que já existe). `page.jsx` orquestra as duas escritas em sequência (arquivar → resetar) e guarda o aviso visual — nunca `ItemRow.jsx`, pelo mesmo motivo já documentado no projeto sobre o balão de valor real (o item é desmontado ao mudar de lista). `HistoryList.jsx` e `dashboardHelpers.js` passam a somar `items` comprados e `compras` arquivadas juntos.

**Tech Stack:** Next.js (App Router) + React, JavaScript puro, Firebase Realtime Database, Vitest + React Testing Library + Firebase Local Emulator Suite.

**Spec:** `docs/superpowers/specs/2026-08-01-lista-compras-reciclagem-item-historico-design.md`

## Global Constraints

- Sem TypeScript (JavaScript puro), conforme `CLAUDE.md`.
- **A decisão da janela de 5 minutos mora só em `ItemRow.jsx`** — `itemsRepository.js` e `comprasRepository.js` não sabem nada sobre ela, só executam a escrita que mandarem (repositório sem lógica de negócio).
- **A janela desta feature usa `item.completedAt`, não `item.updatedAt`** — é uma constante própria (`JANELA_RECICLAGEM_MS`), separada de `JANELA_RECONFIRMACAO_MS` (que já existe e continua comparando contra `updatedAt`, sem mudança).
- **A orquestração de duas escritas em sequência (`archiveCompra` → `setItemPurchased`) e o aviso/toast moram em `page.jsx`**, nunca em `ItemRow.jsx` — o item é desmontado de `HistoryList` e remontado em `ItemList` nesse fluxo (mesma classe de bug já documentada no CLAUDE.md sobre o balão de valor real).
- **Checkbox de uma linha arquivada fica desabilitado (`disabled`), nunca ausente do DOM** — remover o elemento mudaria a contagem de colunas do grid de `.itemRow` em `ItemRow.module.css`.
- **Estado vazio do Histórico e do Dashboard precisa checar `items` comprados E `compras`** — checar só `items` mostraria "vazio" por engano se tudo já tiver sido reciclado.
- **Categoria excluída não cascade-apaga `compras`** — `deleteCategoryWithItems` (`categoriesRepository.js`) não é modificada nesta feature; registros arquivados com uma categoria que deixou de existir aparecem na aba "Sem categoria" (mesmo fallback que itens órfãos vivos já usam) e no Dashboard com o fallback de `totalPorCategoria` já existente.
- **`comprasRepository.js` não é importado por `itemsRepository.js`** — só `page.jsx` importa os dois, evitando acoplamento repo-a-repo.
- **O texto/tempo de desaparecimento do aviso (toast) não tem teste automatizado** — só o comportamento de dado por trás dele (arquivar antes de resetar). Verificado manualmente na Task 8.
- Testes de repositório (`*Repository.test.js`) rodam contra o emulador Firebase real (`127.0.0.1:9000`) — o emulador precisa estar rodando (`npm run emulators`) antes de `vitest run` nesses arquivos.
- `npx vitest run` na suíte inteira trava neste ambiente (peculiaridade do harness, não teste quebrado) — rodar em lotes de ≤6 arquivos, mesma prática já usada nos planos anteriores.
- Classes de CSS Modules viram hash no DOM em teste — usar `document.querySelector('[class*="nome"]')` ou regex em `className`, nunca `toHaveClass("nome")` pra essas. Classes globais (`.btn`, `.btnPrimary`) continuam usando `toHaveClass` normalmente.

---

## Task 1: `dbPaths.js` — `comprasPath(listId)`

**Files:**
- Modify: `src/lib/dbPaths.js`
- Modify: `src/lib/dbPaths.test.js`

**Interfaces:**
- Produces: `comprasPath(listId)` — retorna `shopping-lists/{listId}/compras`. Usado por `comprasRepository.js` (Task 2).

- [ ] **Step 1: Escrever o teste que falha**

Em `src/lib/dbPaths.test.js`, substituir todo o conteúdo por:

```js
import { describe, it, expect } from "vitest";
import { itemsPath, comprasPath } from "./dbPaths";

describe("itemsPath", () => {
  it("monta o caminho de items da lista a partir do listId", () => {
    expect(itemsPath("compartilhada")).toBe("shopping-lists/compartilhada/items");
  });
});

describe("comprasPath", () => {
  it("monta o caminho de compras arquivadas da lista a partir do listId", () => {
    expect(comprasPath("compartilhada")).toBe("shopping-lists/compartilhada/compras");
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/dbPaths.test.js`
Expected: FAIL — `comprasPath` não existe ainda (erro de import).

- [ ] **Step 3: Implementar `comprasPath`**

Em `src/lib/dbPaths.js`, substituir todo o conteúdo por:

```js
export function itemsPath(listId) {
  return `shopping-lists/${listId}/items`;
}

export function comprasPath(listId) {
  return `shopping-lists/${listId}/compras`;
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/dbPaths.test.js`
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add src/lib/dbPaths.js src/lib/dbPaths.test.js
git commit -m "feat: adiciona comprasPath em dbPaths.js"
```

---

## Task 2: `comprasRepository.js` — CRUD de registros arquivados

**Files:**
- Create: `src/lib/comprasRepository.js`
- Create: `src/lib/comprasRepository.test.js`

**Interfaces:**
- Consumes: `normalizeText`, `normalizeQuantity`, `normalizeCategoria`, `normalizeValor`, `normalizeTags` (`itemHelpers.js`, já existentes); `comprasPath` (Task 1, `dbPaths.js`).
- Produces: `subscribeToCompras(database, listId, onCompras, onError?)`, `archiveCompra(database, listId, item)` (retorna a chave criada), `updateCompraDetails(database, listId, compraId, { name, quantity, categoria, valorEstimado, valorReal, tags })`, `removeCompra(database, listId, compraId)` — usadas por `page.jsx` (Task 7). Cada compra normalizada tem o formato `{ id, name, quantity, categoria, valorEstimado, valorReal, tags, completedAt, checked: true }` — `checked` é sempre `true` (informativo, não gravado assim no Firebase por não ser necessário; injetado na leitura pra `ItemRow`/`dashboardHelpers` funcionarem sem mudança).

- [ ] **Step 1: Confirmar que o emulador está rodando**

Run: `netstat -ano | grep :9000` (Windows/Git Bash) — se não retornar nada, rodar `npm run emulators` em outro terminal/background e esperar a porta 9000 aparecer antes de continuar.

- [ ] **Step 2: Escrever os testes que falham**

Criar `src/lib/comprasRepository.test.js`:

```js
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { initializeApp } from "firebase/app";
import { getDatabase, connectDatabaseEmulator, ref, set, get } from "firebase/database";
import { subscribeToCompras, archiveCompra, updateCompraDetails, removeCompra } from "./comprasRepository";

let database;

beforeAll(() => {
  const app = initializeApp({ databaseURL: "http://127.0.0.1:9000/?ns=projeto-firebase-familia-a" });
  database = getDatabase(app);
  connectDatabaseEmulator(database, "127.0.0.1", 9000);
});

beforeEach(async () => {
  await set(ref(database, "shopping-lists/teste-vitest"), null);
});

async function pegarCompras() {
  return new Promise((resolve) => {
    const unsubscribe = subscribeToCompras(database, "teste-vitest", (compras) => {
      unsubscribe();
      resolve(compras);
    });
  });
}

const itemParaArquivar = {
  id: "item1",
  name: "Arroz",
  quantity: 2,
  categoria: "mercado",
  valorEstimado: 10,
  valorReal: 18.5,
  tags: { promocao: true },
  checked: true,
  completedAt: new Date(2026, 6, 10).getTime(),
  updatedAt: new Date(2026, 6, 10).getTime(),
  createdAt: new Date(2026, 6, 10).getTime()
};

describe("archiveCompra", () => {
  it("grava uma foto da compra com os campos esperados", async () => {
    await archiveCompra(database, "teste-vitest", itemParaArquivar);

    const compras = await pegarCompras();
    expect(compras).toHaveLength(1);
    expect(compras[0]).toMatchObject({
      name: "Arroz",
      quantity: 2,
      categoria: "mercado",
      valorEstimado: 10,
      valorReal: 18.5,
      tags: { promocao: true },
      completedAt: itemParaArquivar.completedAt,
      checked: true
    });
  });

  it("não toca em items — só escreve em compras", async () => {
    await archiveCompra(database, "teste-vitest", itemParaArquivar);

    const itemsSnapshot = await get(ref(database, "shopping-lists/teste-vitest/items"));
    expect(itemsSnapshot.exists()).toBe(false);
  });
});

describe("updateCompraDetails", () => {
  it("atualiza os campos de um registro arquivado", async () => {
    await archiveCompra(database, "teste-vitest", itemParaArquivar);
    const [compra] = await pegarCompras();

    await updateCompraDetails(database, "teste-vitest", compra.id, {
      name: "Arroz Integral",
      quantity: 3,
      categoria: "mercado",
      valorEstimado: 12,
      valorReal: 20,
      tags: {}
    });

    const [atualizada] = await pegarCompras();
    expect(atualizada.name).toBe("Arroz Integral");
    expect(atualizada.quantity).toBe(3);
    expect(atualizada.valorReal).toBe(20);
    expect(atualizada.tags).toEqual({});
  });
});

describe("removeCompra", () => {
  it("remove o registro sem afetar outros", async () => {
    await archiveCompra(database, "teste-vitest", itemParaArquivar);
    await archiveCompra(database, "teste-vitest", { ...itemParaArquivar, name: "Feijão" });

    const [primeira] = await pegarCompras();
    await removeCompra(database, "teste-vitest", primeira.id);

    const restantes = await pegarCompras();
    expect(restantes).toHaveLength(1);
    expect(restantes[0].name).toBe("Feijão");
  });
});
```

- [ ] **Step 3: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/comprasRepository.test.js`
Expected: FAIL — `src/lib/comprasRepository.js` ainda não existe.

- [ ] **Step 4: Criar `comprasRepository.js`**

```js
import { ref, push, set, update, remove, onValue } from "firebase/database";
import {
  normalizeText,
  normalizeQuantity,
  normalizeCategoria,
  normalizeValor,
  normalizeTags
} from "./itemHelpers";
import { comprasPath } from "./dbPaths";

function normalizeCompra(id, value) {
  return {
    id,
    name: normalizeText(value.name),
    quantity: normalizeQuantity(value.quantity ?? 1),
    categoria: normalizeCategoria(value.categoria),
    valorEstimado: normalizeValor(value.valorEstimado),
    valorReal: normalizeValor(value.valorReal),
    tags: normalizeTags(value.tags),
    completedAt: Number.isFinite(Number(value.completedAt)) ? Number(value.completedAt) : null,
    checked: true
  };
}

export function subscribeToCompras(database, listId, onCompras, onError) {
  const comprasRef = ref(database, comprasPath(listId));

  return onValue(
    comprasRef,
    (snapshot) => {
      const compras = [];
      snapshot.forEach((child) => {
        compras.push(normalizeCompra(child.key, child.val() || {}));
      });
      onCompras(compras);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function archiveCompra(database, listId, item) {
  const comprasRef = ref(database, comprasPath(listId));
  const newCompraRef = push(comprasRef);

  await set(newCompraRef, {
    name: item.name,
    quantity: item.quantity,
    categoria: item.categoria,
    valorEstimado: item.valorEstimado,
    valorReal: item.valorReal,
    tags: item.tags || {},
    completedAt: item.completedAt,
    archivedAt: Date.now()
  });

  return newCompraRef.key;
}

export async function updateCompraDetails(database, listId, compraId, { name, quantity, categoria, valorEstimado, valorReal, tags }) {
  const compraRef = ref(database, `${comprasPath(listId)}/${compraId}`);

  await update(compraRef, {
    name: normalizeText(name),
    quantity: normalizeQuantity(quantity),
    categoria: normalizeCategoria(categoria),
    valorEstimado: normalizeValor(valorEstimado),
    valorReal: normalizeValor(valorReal),
    tags: normalizeTags(tags)
  });
}

export async function removeCompra(database, listId, compraId) {
  const compraRef = ref(database, `${comprasPath(listId)}/${compraId}`);
  await remove(compraRef);
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/comprasRepository.test.js`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/lib/comprasRepository.js src/lib/comprasRepository.test.js
git commit -m "feat: comprasRepository - CRUD de compras arquivadas no Firebase"
```

---

## Task 3: `ItemRow.jsx` — janela de reciclagem (`completedAt`) e checkbox desabilitado pra linhas arquivadas

**Files:**
- Modify: `src/components/ItemRow.jsx`
- Modify: `src/components/ItemRow.test.jsx`

**Interfaces:**
- Produces: `ItemRow` ganha duas props novas: `onReciclar` (default `() => {}`, chamado com o `item` inteiro quando desmarcar 5+ min depois de `completedAt`) e `arquivado` (default `false`, desabilita o checkbox). `onToggle(item.id, { checked: false })` continua sendo chamado (sem `onReciclar`) quando desmarcar dentro de 5 min de `completedAt`. Consumido por `HistoryList.jsx` (Task 4).

- [ ] **Step 1: Escrever os testes que falham**

Em `src/components/ItemRow.test.jsx`, adicionar dentro do `describe("ItemRow", ...)`, depois do teste `"desmarca sem enviar valorReal, preservando o valor já salvo"`:

```jsx
  it("desmarca dentro de 5 minutos de completedAt: chama só onToggle, nunca onReciclar", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const onReciclar = vi.fn();
    const item = { ...baseItem, checked: true, completedAt: Date.now() - 60 * 1000 };

    render(<ItemRow item={item} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} onReciclar={onReciclar} />);
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("abc123", { checked: false });
    expect(onReciclar).not.toHaveBeenCalled();
  });

  it("desmarca 5+ minutos depois de completedAt: chama onReciclar com o item, nunca onToggle", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const onReciclar = vi.fn();
    const item = { ...baseItem, checked: true, completedAt: Date.now() - 6 * 60 * 1000 };

    render(<ItemRow item={item} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} onReciclar={onReciclar} />);
    await user.click(screen.getByRole("checkbox"));

    expect(onReciclar).toHaveBeenCalledWith(item);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("a decisão de reciclar usa completedAt, não updatedAt — edição recente não evita a reciclagem", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const onReciclar = vi.fn();
    const item = {
      ...baseItem,
      checked: true,
      completedAt: Date.now() - 11 * 60 * 1000,
      updatedAt: Date.now() - 60 * 1000
    };

    render(<ItemRow item={item} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} onReciclar={onReciclar} />);
    await user.click(screen.getByRole("checkbox"));

    expect(onReciclar).toHaveBeenCalledWith(item);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("item sem completedAt válido trata desmarcar como dentro da janela (não recicla)", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const onReciclar = vi.fn();
    const item = { ...baseItem, checked: true, completedAt: null };

    render(<ItemRow item={item} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} onReciclar={onReciclar} />);
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("abc123", { checked: false });
    expect(onReciclar).not.toHaveBeenCalled();
  });

  it("linha arquivada mostra o checkbox desabilitado", () => {
    render(
      <ItemRow item={{ ...baseItem, checked: true }} arquivado onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />
    );

    expect(screen.getByRole("checkbox")).toBeDisabled();
  });

  it("linha não arquivada mostra o checkbox habilitado", () => {
    render(<ItemRow item={{ ...baseItem, checked: true }} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />);

    expect(screen.getByRole("checkbox")).toBeEnabled();
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: FAIL — `onReciclar` nunca é chamado (não existe ainda) e o checkbox nunca é desabilitado.

- [ ] **Step 3: Atualizar `ItemRow.jsx`**

Adicionar a constante nova, logo abaixo de `JANELA_RECONFIRMACAO_MS`:

```jsx
const JANELA_RECONFIRMACAO_MS = 5 * 60 * 1000;
const JANELA_RECICLAGEM_MS = 5 * 60 * 1000;
```

Trocar a assinatura da função:

```jsx
export function ItemRow({
  item,
  onToggle,
  onEdit,
  onRemove,
  onPedirConfirmacao = () => {},
  onReciclar = () => {},
  draggable = false,
  arquivado = false,
  categorias = [],
  tags = []
}) {
```

Trocar `handleToggle`:

```jsx
  function handleToggle(event) {
    const checked = event.target.checked;

    if (!checked) {
      const dentroDaJanela = !item.completedAt || Date.now() - item.completedAt < JANELA_RECICLAGEM_MS;

      if (dentroDaJanela) {
        onToggle(item.id, { checked: false });
      } else {
        onReciclar(item);
      }
      return;
    }

    const valorAindaValido =
      item.valorReal !== null &&
      item.valorReal !== undefined &&
      Date.now() - item.updatedAt < JANELA_RECONFIRMACAO_MS;

    if (valorAindaValido) {
      onToggle(item.id, { checked: true });
      return;
    }

    onToggle(item.id, { checked: true, valorReal: null });
    onPedirConfirmacao(item);
  }
```

Trocar o `<input type="checkbox">` (bloco de exibição normal, não o de edição):

```jsx
      <input
        type="checkbox"
        checked={item.checked}
        onChange={handleToggle}
        disabled={arquivado}
        aria-label={item.checked ? `Desmarcar ${item.name} como comprado` : `Marcar ${item.name} como comprado`}
      />
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: PASS em todos os testes (os novos e os já existentes — o teste antigo "desmarca sem enviar valorReal, preservando o valor já salvo" usa `baseItem`, cujo `completedAt` é `null`, então cai no ramo "dentro da janela" e continua chamando só `onToggle`).

- [ ] **Step 5: Commit**

```bash
git add src/components/ItemRow.jsx src/components/ItemRow.test.jsx
git commit -m "feat: ItemRow decide reciclar vs corrigir por completedAt, checkbox desabilitado quando arquivado"
```

---

## Task 4: `dashboardHelpers.js` — `totalsPorMes`/`totalPorCategoria` somam `compras`

**Files:**
- Modify: `src/lib/dashboardHelpers.js`
- Modify: `src/lib/dashboardHelpers.test.js`

**Interfaces:**
- Produces: `totalsPorMes(items, compras, options)` e `totalPorCategoria(items, compras, mesKey, categorias)` — `compras` é um array novo (2º parâmetro posicional, default `[]`) somado junto aos itens comprados. Como todo registro de `compras` já vem com `checked: true` (Task 2), basta concatenar os dois arrays antes do filtro por `checked` que já existe. Consumido por `Dashboard.jsx` (Task 5).

- [ ] **Step 1: Escrever os testes que falham**

Substituir todo o conteúdo de `src/lib/dashboardHelpers.test.js` por:

```js
import { describe, it, expect } from "vitest";
import { deslocarMes, totalsPorMes, totalPorCategoria } from "./dashboardHelpers";

describe("totalsPorMes — soma por item (valorGastoItem virou função interna, não exportada; cobre os casos que antes eram testados direto nela, inclusive a paridade com o valor exibido na lista)", () => {
  function totalDoItem(overrides) {
    const meses = totalsPorMes([itemComprado({ completedAt: new Date(2026, 6, 10).getTime(), ...overrides })], [], {
      mesReferencia: "2026-07",
      quantidadeMeses: 1
    });
    return meses[0].total;
  }

  it("usa valorReal quando existe", () => {
    expect(totalDoItem({ valorReal: 39.9, valorEstimado: 45 })).toBe(39.9);
  });

  it("trata valorReal igual a 0 como valor confirmado, não cai pro estimado", () => {
    expect(totalDoItem({ valorReal: 0, valorEstimado: 50 })).toBe(0);
  });

  it("cai pro valorEstimado × quantidade quando valorReal é nulo (mesma regra que ItemRow usa pra exibir na lista)", () => {
    expect(totalDoItem({ valorReal: null, valorEstimado: 12.5, quantity: 2 })).toBe(25);
  });

  it("retorna 0 quando os dois são nulos", () => {
    expect(totalDoItem({ valorReal: null, valorEstimado: null })).toBe(0);
  });
});

describe("deslocarMes", () => {
  it("avança um mês", () => {
    expect(deslocarMes("2026-07", 1)).toBe("2026-08");
  });

  it("volta um mês", () => {
    expect(deslocarMes("2026-07", -1)).toBe("2026-06");
  });

  it("vira o ano ao voltar de janeiro", () => {
    expect(deslocarMes("2026-01", -1)).toBe("2025-12");
  });

  it("vira o ano ao avançar de dezembro", () => {
    expect(deslocarMes("2025-12", 1)).toBe("2026-01");
  });
});

function itemComprado(overrides) {
  return {
    id: "x",
    checked: true,
    valorReal: null,
    valorEstimado: null,
    categoria: "mercado",
    completedAt: null,
    updatedAt: null,
    createdAt: Date.now(),
    ...overrides
  };
}

function compraArquivada(overrides) {
  return {
    id: "c1",
    checked: true,
    valorReal: null,
    valorEstimado: null,
    quantity: 1,
    categoria: "mercado",
    completedAt: null,
    ...overrides
  };
}

describe("totalsPorMes", () => {
  it("soma o valor gasto por mês, usando valorReal com fallback pro estimado", () => {
    const items = [
      itemComprado({ valorReal: 39.9, completedAt: new Date(2026, 6, 10).getTime() }),
      itemComprado({ valorEstimado: 10, completedAt: new Date(2026, 6, 15).getTime() })
    ];

    const meses = totalsPorMes(items, [], { mesReferencia: "2026-07", quantidadeMeses: 1 });

    expect(meses).toEqual([{ mesKey: "2026-07", label: expect.stringMatching(/julho/i), total: 49.9 }]);
  });

  it("inclui meses sem nenhum item comprado com total 0", () => {
    const meses = totalsPorMes([], [], { mesReferencia: "2026-07", quantidadeMeses: 3 });

    expect(meses.map((mes) => mes.mesKey)).toEqual(["2026-05", "2026-06", "2026-07"]);
    expect(meses.every((mes) => mes.total === 0)).toBe(true);
  });

  it("ignora itens ainda não comprados", () => {
    const items = [itemComprado({ checked: false, valorReal: 100, completedAt: new Date(2026, 6, 10).getTime() })];

    const meses = totalsPorMes(items, [], { mesReferencia: "2026-07", quantidadeMeses: 1 });

    expect(meses[0].total).toBe(0);
  });

  it("usa o mês atual como mesReferencia padrão quando não informado", () => {
    const meses = totalsPorMes([], []);
    expect(meses).toHaveLength(6);
  });

  it("soma um registro de compras arquivadas no mesmo mês que um item comprado", () => {
    const items = [itemComprado({ valorReal: 20, completedAt: new Date(2026, 6, 5).getTime() })];
    const compras = [compraArquivada({ valorReal: 15, completedAt: new Date(2026, 6, 20).getTime() })];

    const meses = totalsPorMes(items, compras, { mesReferencia: "2026-07", quantidadeMeses: 1 });

    expect(meses[0].total).toBe(35);
  });

  it("soma corretamente quando o item já foi reciclado (não está mais comprado em items) e só existe em compras", () => {
    const compras = [compraArquivada({ valorReal: 25, completedAt: new Date(2026, 6, 12).getTime() })];

    const meses = totalsPorMes([], compras, { mesReferencia: "2026-07", quantidadeMeses: 1 });

    expect(meses[0].total).toBe(25);
  });
});

describe("totalPorCategoria", () => {
  const categorias = [
    { slug: "mercado", nome: "Mercado", cor: "verde" },
    { slug: "farmacia", nome: "Farmácia", cor: "vermelho" }
  ];

  it("soma e ordena por categoria do maior pro menor, só categorias com gasto > 0", () => {
    const items = [
      itemComprado({ categoria: "mercado", valorReal: 20, completedAt: new Date(2026, 6, 5).getTime() }),
      itemComprado({ categoria: "farmacia", valorReal: 50, completedAt: new Date(2026, 6, 6).getTime() }),
      itemComprado({ categoria: "mercado", valorReal: 10, completedAt: new Date(2026, 5, 6).getTime() })
    ];

    const resultado = totalPorCategoria(items, [], "2026-07", categorias);

    expect(resultado).toEqual([
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", total: 50 },
      { slug: "mercado", nome: "Mercado", cor: "verde", total: 20 }
    ]);
  });

  it("retorna lista vazia quando nenhum item comprado naquele mês", () => {
    expect(totalPorCategoria([], [], "2026-07", categorias)).toEqual([]);
  });

  it("não inclui categoria cujos itens somam exatamente 0", () => {
    const items = [
      itemComprado({ categoria: "farmacia", valorReal: 50, completedAt: new Date(2026, 6, 6).getTime() }),
      itemComprado({ categoria: "mercado", valorReal: 0, completedAt: new Date(2026, 6, 7).getTime() })
    ];

    const resultado = totalPorCategoria(items, [], "2026-07", categorias);

    expect(resultado).toEqual([{ slug: "farmacia", nome: "Farmácia", cor: "vermelho", total: 50 }]);
  });

  it("soma compras arquivadas na categoria correta, junto com items comprados", () => {
    const items = [itemComprado({ categoria: "mercado", valorReal: 20, completedAt: new Date(2026, 6, 5).getTime() })];
    const compras = [compraArquivada({ categoria: "farmacia", valorReal: 50, completedAt: new Date(2026, 6, 6).getTime() })];

    const resultado = totalPorCategoria(items, compras, "2026-07", categorias);

    expect(resultado).toEqual([
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", total: 50 },
      { slug: "mercado", nome: "Mercado", cor: "verde", total: 20 }
    ]);
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/dashboardHelpers.test.js`
Expected: FAIL — as chamadas com `compras` como argumento não batem com a assinatura atual (`totalsPorMes(items, options)`, `totalPorCategoria(items, mesKey, categorias)`), então os totais somados dão errado ou o `mesKey`/`categorias` chegam trocados.

- [ ] **Step 3: Atualizar `dashboardHelpers.js`**

Substituir todo o conteúdo por:

```js
import { monthKeyFromTime, formatMonthLabel } from "./itemHelpers";

function valorGastoItem(item) {
  if (item.valorReal !== null && item.valorReal !== undefined) return item.valorReal;
  if (item.valorEstimado !== null && item.valorEstimado !== undefined) {
    return item.valorEstimado * (item.quantity ?? 1);
  }
  return 0;
}

export function deslocarMes(mesKey, delta) {
  const [ano, mes] = mesKey.split("-").map(Number);
  const data = new Date(ano, mes - 1 + delta, 1);
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}`;
}

function mesDoItem(item) {
  return monthKeyFromTime(item.completedAt || item.updatedAt || item.createdAt);
}

export function totalsPorMes(items, compras = [], { mesReferencia = monthKeyFromTime(Date.now()), quantidadeMeses = 6 } = {}) {
  const comprados = [...items, ...compras].filter((item) => item.checked);
  const meses = [];

  for (let i = quantidadeMeses - 1; i >= 0; i -= 1) {
    const mesKey = deslocarMes(mesReferencia, -i);
    const total = comprados
      .filter((item) => mesDoItem(item) === mesKey)
      .reduce((soma, item) => soma + valorGastoItem(item), 0);

    meses.push({ mesKey, label: formatMonthLabel(mesKey), total });
  }

  return meses;
}

export function totalPorCategoria(items, compras = [], mesKey, categorias) {
  const comprados = [...items, ...compras].filter((item) => item.checked && mesDoItem(item) === mesKey);

  const totaisPorSlug = new Map();
  comprados.forEach((item) => {
    const totalAtual = totaisPorSlug.get(item.categoria) || 0;
    totaisPorSlug.set(item.categoria, totalAtual + valorGastoItem(item));
  });

  return [...totaisPorSlug.entries()]
    .filter(([, total]) => total > 0)
    .map(([slug, total]) => {
      const categoria = categorias.find((candidata) => candidata.slug === slug);
      return {
        slug,
        nome: categoria ? categoria.nome : slug,
        cor: categoria ? categoria.cor : "verde",
        total
      };
    })
    .sort((a, b) => b.total - a.total);
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/dashboardHelpers.test.js`
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add src/lib/dashboardHelpers.js src/lib/dashboardHelpers.test.js
git commit -m "feat: totalsPorMes e totalPorCategoria somam compras arquivadas junto com items"
```

---

## Task 5: `Dashboard.jsx` — prop `compras` e estado vazio corrigido

**Files:**
- Modify: `src/components/Dashboard.jsx`
- Modify: `src/components/Dashboard.test.jsx`

**Interfaces:**
- Consumes: `totalsPorMes(items, compras, options)`, `totalPorCategoria(items, compras, mesKey, categorias)` (Task 4).
- Produces: `Dashboard` aceita prop nova `compras` (default `[]`). Consumido por `page.jsx` (Task 7).

- [ ] **Step 1: Escrever os testes que falham**

Em `src/components/Dashboard.test.jsx`, adicionar dentro do `describe("Dashboard", ...)`, depois do último teste:

```jsx
  it("não mostra estado vazio quando só existem registros arquivados em compras (nenhum item comprado em items)", () => {
    const compras = [
      { id: "c1", checked: true, valorReal: 10, valorEstimado: null, quantity: 1, categoria: "mercado", completedAt: agora }
    ];

    render(<Dashboard items={[]} compras={compras} categorias={categorias} />);

    expect(screen.queryByText(/nenhum gasto registrado ainda/i)).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: /total do mês selecionado/i })).toBeInTheDocument();
  });

  it("soma compras arquivadas junto com items comprados no total do mês", () => {
    const items = [itemDoMesAtual({ categoria: "mercado", valorReal: 20 })];
    const compras = [
      { id: "c1", checked: true, valorReal: 15, valorEstimado: null, quantity: 1, categoria: "farmacia", completedAt: agora }
    ];

    render(<Dashboard items={items} compras={compras} categorias={categorias} />);

    const cardTotal = screen.getByRole("region", { name: /total do mês selecionado/i });
    expect(within(cardTotal).getByText(/R\$\s*35,00/)).toBeInTheDocument();
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/Dashboard.test.jsx`
Expected: FAIL — `Dashboard` ainda não aceita `compras`, o estado vazio aparece mesmo com registros arquivados, e as funções de agregação ainda não somam a fonte nova.

- [ ] **Step 3: Atualizar `Dashboard.jsx`**

Substituir todo o conteúdo por:

```jsx
"use client";

import { useState } from "react";
import { monthKeyFromTime, formatMonthLabel, formatMoney } from "../lib/itemHelpers";
import { totalsPorMes, totalPorCategoria, deslocarMes } from "../lib/dashboardHelpers";
import { MonthlyBarChart } from "./MonthlyBarChart";
import { CategoryBreakdown } from "./CategoryBreakdown";
import styles from "./Dashboard.module.css";

export function Dashboard({ items = [], compras = [], categorias = [] }) {
  const [mesSelecionado, setMesSelecionado] = useState(() => monthKeyFromTime(Date.now()));

  const comprados = items.filter((item) => item.checked);

  if (comprados.length === 0 && compras.length === 0) {
    return (
      <div className={styles.emptyState}>
        <strong>Nenhum gasto registrado ainda</strong>
        <p>Quando um item for comprado com valor confirmado, ele entra aqui organizado por mês.</p>
      </div>
    );
  }

  const mesAtual = monthKeyFromTime(Date.now());
  const meses = totalsPorMes(items, compras, { mesReferencia: mesSelecionado });
  const categoriasDoMes = totalPorCategoria(items, compras, mesSelecionado, categorias);
  const totalDoMes = meses.find((mes) => mes.mesKey === mesSelecionado)?.total ?? 0;

  return (
    <div className={styles.wrap}>
      <div className={styles.seletor}>
        <button
          type="button"
          className="btn btnSecondary"
          onClick={() => setMesSelecionado((mes) => deslocarMes(mes, -1))}
          aria-label="Mês anterior"
        >
          ‹
        </button>
        <span className={styles.mesLabel}>{formatMonthLabel(mesSelecionado)}</span>
        <button
          type="button"
          className="btn btnSecondary"
          onClick={() => setMesSelecionado((mes) => deslocarMes(mes, 1))}
          disabled={mesSelecionado === mesAtual}
          aria-label="Próximo mês"
        >
          ›
        </button>
      </div>

      <section className={styles.cardTotal} aria-label="Total do mês selecionado">
        <span className={styles.cardTotalRotulo}>Total gasto em {formatMonthLabel(mesSelecionado)}</span>
        <strong className={styles.cardTotalValor}>{formatMoney(totalDoMes)}</strong>
      </section>

      <MonthlyBarChart meses={meses} mesSelecionado={mesSelecionado} onSelecionarMes={setMesSelecionado} />

      <CategoryBreakdown categorias={categoriasDoMes} />
    </div>
  );
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/Dashboard.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add src/components/Dashboard.jsx src/components/Dashboard.test.jsx
git commit -m "feat: Dashboard aceita compras arquivadas, estado vazio considera as duas fontes"
```

---

## Task 6: `HistoryList.jsx` — mescla `items` comprados e `compras` arquivadas

**Files:**
- Modify: `src/components/HistoryList.jsx`
- Modify: `src/components/HistoryList.test.jsx`

**Interfaces:**
- Consumes: `ItemRow` com `arquivado`/`onReciclar` (Task 3).
- Produces: `HistoryList` aceita props novas `compras` (default `[]`), `onEditCompra`, `onRemoveCompra`, `onReciclar` (default `() => {}`). Cada linha renderizada decide as callbacks certas via um campo `arquivado` calculado durante a mescla (`true` pra registros vindos de `compras`, `false` pra itens vindos de `items`) — não é um campo gravado no Firebase, só uma anotação em memória feita pelo próprio `HistoryList`. **Divergência da spec, decidida nesta task:** a spec não detalhava como uma única linha de `ItemRow` roteia `onEdit`/`onRemove`/`onToggle` pra dois destinos diferentes (item vivo vs. registro arquivado) — resolvido assim porque é a forma mais simples de reaproveitar o mesmo `ItemRow` sem duplicar JSX.

- [ ] **Step 1: Escrever os testes que falham**

Em `src/components/HistoryList.test.jsx`, adicionar dentro do `describe("HistoryList", ...)`, depois do último teste:

```jsx
  it("mescla itens comprados (items) e registros arquivados (compras) no mesmo agrupamento por mês", () => {
    const compraArquivada = {
      id: "c1",
      name: "Feijão",
      quantity: 1,
      categoria: "mercado",
      valorEstimado: null,
      valorReal: 12,
      tags: {},
      checked: true,
      completedAt: new Date(2026, 6, 20).getTime()
    };

    render(
      <HistoryList
        items={[itemComprado]}
        compras={[compraArquivada]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.getByText("Feijão")).toBeInTheDocument();
  });

  it("linha vinda de compras mostra o checkbox desabilitado; linha vinda de items continua funcional", () => {
    const compraArquivada = {
      id: "c1",
      name: "Feijão",
      quantity: 1,
      categoria: "mercado",
      valorEstimado: null,
      valorReal: 12,
      tags: {},
      checked: true,
      completedAt: new Date(2026, 6, 20).getTime()
    };

    render(
      <HistoryList
        items={[itemComprado]}
        compras={[compraArquivada]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(2);
    expect(checkboxes.filter((checkbox) => checkbox.disabled)).toHaveLength(1);
  });

  it("editar uma linha arquivada chama onEditCompra, não onEdit", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onEditCompra = vi.fn();
    const compraArquivada = {
      id: "c1",
      name: "Feijão",
      quantity: 1,
      categoria: "mercado",
      valorEstimado: 10,
      valorReal: null,
      tags: {},
      checked: true,
      completedAt: new Date(2026, 6, 20).getTime()
    };

    render(
      <HistoryList
        items={[]}
        compras={[compraArquivada]}
        categorias={[{ slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 }]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={onEdit}
        onEditCompra={onEditCompra}
        onRemove={() => {}}
      />
    );

    await user.click(screen.getByRole("button", { name: /editar/i }));
    await user.click(screen.getByRole("button", { name: /salvar edição/i }));

    expect(onEditCompra).toHaveBeenCalled();
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("remover uma linha arquivada chama onRemoveCompra, não onRemove", async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    const onRemoveCompra = vi.fn();
    const compraArquivada = {
      id: "c1",
      name: "Feijão",
      quantity: 1,
      categoria: "mercado",
      valorEstimado: 10,
      valorReal: null,
      tags: {},
      checked: true,
      completedAt: new Date(2026, 6, 20).getTime()
    };

    render(
      <HistoryList
        items={[]}
        compras={[compraArquivada]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={onRemove}
        onRemoveCompra={onRemoveCompra}
      />
    );

    await user.click(screen.getByRole("button", { name: /remover/i }));

    expect(onRemoveCompra).toHaveBeenCalledWith("c1");
    expect(onRemove).not.toHaveBeenCalled();
  });

  it("estado vazio não aparece quando só existem registros em compras (nenhum item checked em items)", () => {
    const compraArquivada = {
      id: "c1",
      name: "Feijão",
      quantity: 1,
      categoria: "mercado",
      valorEstimado: null,
      valorReal: 12,
      tags: {},
      checked: true,
      completedAt: new Date(2026, 6, 20).getTime()
    };

    render(
      <HistoryList
        items={[]}
        compras={[compraArquivada]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.queryByText(/nenhum item comprado ainda/i)).not.toBeInTheDocument();
    expect(screen.getByText("Feijão")).toBeInTheDocument();
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/HistoryList.test.jsx`
Expected: FAIL — `HistoryList` ainda não aceita `compras`, então "Feijão" nunca aparece e o estado vazio aparece por engano no último teste.

- [ ] **Step 3: Atualizar `HistoryList.jsx`**

Substituir todo o conteúdo por:

```jsx
import { ItemRow } from "./ItemRow";
import { monthKeyFromTime, formatMonthLabel } from "../lib/itemHelpers";
import { SEM_CATEGORIA_TAB } from "./ItemList";
import styles from "./HistoryList.module.css";

function dataDoItem(item) {
  return item.completedAt || item.updatedAt || item.createdAt;
}

export function HistoryList({
  items,
  compras = [],
  categorias = [],
  categoriaAtiva,
  tagsFiltro = new Set(),
  tags = [],
  onToggle,
  onEdit,
  onRemove,
  onEditCompra,
  onRemoveCompra,
  onReciclar = () => {}
}) {
  const pertenceAaba = (registro) =>
    categoriaAtiva === SEM_CATEGORIA_TAB
      ? !categorias.some((categoria) => categoria.slug === registro.categoria)
      : registro.categoria === categoriaAtiva;

  const itensComprados = items.filter((item) => item.checked).map((item) => ({ ...item, arquivado: false }));
  const comprasArquivadas = compras.map((compra) => ({ ...compra, arquivado: true }));

  const registros = [...itensComprados, ...comprasArquivadas]
    .filter(pertenceAaba)
    .filter((registro) => [...tagsFiltro].every((slug) => registro.tags && registro.tags[slug]));

  if (registros.length === 0) {
    const existeHistoricoEmOutroFiltro = items.some((item) => item.checked) || compras.length > 0;
    return (
      <div className={styles.emptyState}>
        <strong>
          {existeHistoricoEmOutroFiltro ? "Nenhum item comprado nesse filtro" : "Nenhum item comprado ainda"}
        </strong>
        <p>
          {existeHistoricoEmOutroFiltro
            ? "Troque de aba ou tag pra ver outras compras."
            : "Quando um item for marcado, ele entra aqui organizado por mês."}
        </p>
      </div>
    );
  }

  const grupos = new Map();
  registros.forEach((registro) => {
    const chave = monthKeyFromTime(dataDoItem(registro));
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(registro);
  });

  const gruposOrdenados = [...grupos.entries()]
    .sort(([chaveA], [chaveB]) => chaveB.localeCompare(chaveA))
    .map(([chave, itensDoMes]) => [chave, [...itensDoMes].sort((a, b) => dataDoItem(b) - dataDoItem(a))]);

  return (
    <div className={styles.wrap}>
      {gruposOrdenados.map(([chave, itensDoMes]) => (
        <section key={chave} className={styles.monthGroup}>
          <h3 className={styles.monthTitle}>{formatMonthLabel(chave)}</h3>
          <ul className={styles.itemList}>
            {itensDoMes.map((registro) => (
              <li key={registro.id}>
                <ItemRow
                  item={registro}
                  categorias={categorias}
                  tags={tags}
                  arquivado={registro.arquivado}
                  onToggle={registro.arquivado ? () => {} : onToggle}
                  onEdit={registro.arquivado ? onEditCompra : onEdit}
                  onRemove={registro.arquivado ? onRemoveCompra : onRemove}
                  onReciclar={registro.arquivado ? () => {} : onReciclar}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/HistoryList.test.jsx`
Expected: PASS em todos os testes, incluindo os já existentes (que não passam `compras`, então `comprasArquivadas` fica `[]` e o comportamento é idêntico ao de antes).

- [ ] **Step 5: Commit**

```bash
git add src/components/HistoryList.jsx src/components/HistoryList.test.jsx
git commit -m "feat: HistoryList mescla items comprados e compras arquivadas, roteando edit/remove por linha"
```

---

## Task 7: `page.jsx` — assina `compras`, orquestra `onReciclar`, mostra o aviso

**Files:**
- Modify: `src/app/page.jsx`
- Modify: `src/app/page.test.jsx`

**Interfaces:**
- Consumes: `subscribeToCompras`, `archiveCompra`, `updateCompraDetails`, `removeCompra` (Task 2); `HistoryList` com `compras`/`onEditCompra`/`onRemoveCompra`/`onReciclar` (Task 6); `Dashboard` com `compras` (Task 5).
- Produces: a página completa com o fluxo de reciclagem funcionando ponta a ponta.

- [ ] **Step 1: Escrever os testes que falham**

Em `src/app/page.test.jsx`, trocar o bloco de mocks de repositório do topo do arquivo — adicionar o mock de `comprasRepository` logo depois do mock de `tagsRepository`:

```jsx
vi.mock("../lib/tagsRepository", () => ({
  subscribeToTags: (_db, _listId, onData) => {
    onData([]);
    return () => {};
  },
  addTag: vi.fn(),
  renameTag: vi.fn(),
  deleteTagEverywhere: vi.fn()
}));

const archiveCompra = vi.fn(() => Promise.resolve());

vi.mock("../lib/comprasRepository", () => ({
  subscribeToCompras: (_db, _listId, onData) => {
    onData([]);
    return () => {};
  },
  archiveCompra: (...args) => archiveCompra(...args),
  updateCompraDetails: vi.fn(),
  removeCompra: vi.fn()
}));
```

Trocar o import do topo (adicionar `waitFor`):

```jsx
import { render, screen, act } from "@testing-library/react";
```

por:

```jsx
import { render, screen, act, waitFor } from "@testing-library/react";
```

Adicionar, no final do arquivo, um novo `describe`:

```jsx
describe("Page — reciclar item comprado arquiva antes de resetar", () => {
  beforeEach(() => {
    setItemPurchased.mockClear();
    archiveCompra.mockClear();
  });

  it("desmarcar um item comprado há mais de 5 minutos chama archiveCompra e só depois setItemPurchased, nessa ordem", async () => {
    const user = userEvent.setup();
    render(<Page />);

    empurrarCategorias();
    const itemComprado = { ...arrozAberto, checked: true, completedAt: Date.now() - 6 * 60 * 1000 };
    empurrarItems([itemComprado]);

    await user.click(screen.getByRole("checkbox"));

    // Não dá pra afirmar "setItemPurchased ainda não foi chamado" logo após o
    // clique — o momento exato em que o .then() de archiveCompra roda depende
    // de quantos microtasks o próprio userEvent.click já esperou por dentro,
    // o que não é garantido. Em vez de apostar em timing, esperamos os dois
    // terem sido chamados e comparamos a ordem real de invocação (isso não
    // depende de quando cada promise resolve, só de quando cada função foi
    // chamada).
    await waitFor(() => {
      expect(setItemPurchased).toHaveBeenCalledWith({}, "compartilhada", "arroz1", {
        checked: false,
        valorReal: null
      });
    });

    expect(archiveCompra).toHaveBeenCalledWith({}, "compartilhada", itemComprado);
    expect(archiveCompra.mock.invocationCallOrder[0]).toBeLessThan(setItemPurchased.mock.invocationCallOrder[0]);
  });

  it("desmarcar um item comprado há menos de 5 minutos não arquiva nada, só chama setItemPurchased direto", async () => {
    const user = userEvent.setup();
    render(<Page />);

    empurrarCategorias();
    empurrarItems([{ ...arrozAberto, checked: true, completedAt: Date.now() - 60 * 1000 }]);

    await user.click(screen.getByRole("checkbox"));

    expect(archiveCompra).not.toHaveBeenCalled();
    expect(setItemPurchased).toHaveBeenCalledWith({}, "compartilhada", "arroz1", { checked: false });
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/app/page.test.jsx`
Expected: FAIL — `page.jsx` ainda não importa `comprasRepository` nem passa `onReciclar` pro `HistoryList`, então desmarcar um item comprado (seja qual for a idade de `completedAt`) ainda chama `onToggle` direto (via `ItemRow`, que já existe desde a Task 3, mas ninguém em `page.jsx` liga o novo callback a nada ainda).

- [ ] **Step 3: Atualizar `page.jsx`**

Trocar os imports do topo:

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
import { subscribeToTags, addTag, renameTag, deleteTagEverywhere } from "../lib/tagsRepository";
import { ItemForm } from "../components/ItemForm";
import { ItemList, SEM_CATEGORIA_TAB } from "../components/ItemList";
import { HistoryList } from "../components/HistoryList";
import { ConfirmarValorRealModal } from "../components/ConfirmarValorRealModal";
import { ConnectionStatus } from "../components/ConnectionStatus";
import { ShareLink } from "../components/ShareLink";
import { BottomNav } from "../components/BottomNav";
import { Dashboard } from "../components/Dashboard";
import { MoreMenu } from "../components/MoreMenu";
```

por:

```jsx
"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getFirebaseDatabase } from "../lib/firebaseConfig";
import { slugifyListId, monthKeyFromTime, formatMonthLabel } from "../lib/itemHelpers";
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
import { subscribeToTags, addTag, renameTag, deleteTagEverywhere } from "../lib/tagsRepository";
import { subscribeToCompras, archiveCompra, updateCompraDetails, removeCompra } from "../lib/comprasRepository";
import { ItemForm } from "../components/ItemForm";
import { ItemList, SEM_CATEGORIA_TAB } from "../components/ItemList";
import { HistoryList } from "../components/HistoryList";
import { ConfirmarValorRealModal } from "../components/ConfirmarValorRealModal";
import { ConnectionStatus } from "../components/ConnectionStatus";
import { ShareLink } from "../components/ShareLink";
import { BottomNav } from "../components/BottomNav";
import { Dashboard } from "../components/Dashboard";
import { MoreMenu } from "../components/MoreMenu";
```

Trocar a lista de estados:

```jsx
  const [items, setItems] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [tags, setTags] = useState([]);
  const [connected, setConnected] = useState(null);
  const [categoriaAtiva, setCategoriaAtiva] = useState("mercado");
  const [tagsFiltro, setTagsFiltro] = useState(new Set());
  const [secaoAtiva, setSecaoAtiva] = useState("listas");
  const [itemConfirmando, setItemConfirmando] = useState(null);
```

por:

```jsx
  const [items, setItems] = useState([]);
  const [compras, setCompras] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [tags, setTags] = useState([]);
  const [connected, setConnected] = useState(null);
  const [categoriaAtiva, setCategoriaAtiva] = useState("mercado");
  const [tagsFiltro, setTagsFiltro] = useState(new Set());
  const [secaoAtiva, setSecaoAtiva] = useState("listas");
  const [itemConfirmando, setItemConfirmando] = useState(null);
  const [avisoReciclagem, setAvisoReciclagem] = useState(null);
```

Trocar o `useEffect` de assinaturas:

```jsx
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
    const unsubscribeTags = subscribeToTags(database, listId, setTags);

    return () => {
      unsubscribeItems();
      unsubscribeCategories();
      unsubscribeTags();
    };
  }, [listId]);
```

por:

```jsx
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
    const unsubscribeTags = subscribeToTags(database, listId, setTags);
    const unsubscribeCompras = subscribeToCompras(database, listId, setCompras);

    return () => {
      unsubscribeItems();
      unsubscribeCategories();
      unsubscribeTags();
      unsubscribeCompras();
    };
  }, [listId]);

  useEffect(() => {
    if (!avisoReciclagem) return;
    const timeout = setTimeout(() => setAvisoReciclagem(null), 4000);
    return () => clearTimeout(timeout);
  }, [avisoReciclagem]);
```

Adicionar a função de orquestração logo antes do `return`, depois do cálculo de `itemCountPorCategoria`:

```jsx
  function handleReciclar(item) {
    return archiveCompra(database, listId, item).then(() => {
      setItemPurchased(database, listId, item.id, { checked: false, valorReal: null });
      setAvisoReciclagem(
        `${item.name} voltou pra lista — compra de ${formatMonthLabel(monthKeyFromTime(item.completedAt))} salva no histórico`
      );
    });
  }
```

Trocar o `<HistoryList>`:

```jsx
          <HistoryList
            items={items}
            categorias={categorias}
            categoriaAtiva={categoriaAtiva}
            tagsFiltro={tagsFiltro}
            tags={tags}
            onToggle={(itemId, patch) => setItemPurchased(database, listId, itemId, patch)}
            onEdit={(itemId, details) => updateItemDetails(database, listId, itemId, details)}
            onRemove={(itemId) => removeItem(database, listId, itemId)}
          />
```

por:

```jsx
          <HistoryList
            items={items}
            compras={compras}
            categorias={categorias}
            categoriaAtiva={categoriaAtiva}
            tagsFiltro={tagsFiltro}
            tags={tags}
            onToggle={(itemId, patch) => setItemPurchased(database, listId, itemId, patch)}
            onEdit={(itemId, details) => updateItemDetails(database, listId, itemId, details)}
            onRemove={(itemId) => removeItem(database, listId, itemId)}
            onEditCompra={(compraId, details) => updateCompraDetails(database, listId, compraId, details)}
            onRemoveCompra={(compraId) => removeCompra(database, listId, compraId)}
            onReciclar={handleReciclar}
          />
```

Trocar a linha do `Dashboard`:

```jsx
      {secaoAtiva === "dashboard" && <Dashboard items={items} categorias={categorias} />}
```

por:

```jsx
      {secaoAtiva === "dashboard" && <Dashboard items={items} compras={compras} categorias={categorias} />}
```

Trocar o bloco final antes do `<BottomNav>`:

```jsx
      {itemConfirmando && (
        <ConfirmarValorRealModal
          nomeItem={itemConfirmando.name}
          onConfirm={(valor) => {
            setItemPurchased(database, listId, itemConfirmando.id, { checked: true, valorReal: valor });
            setItemConfirmando(null);
          }}
          onSkip={() => setItemConfirmando(null)}
        />
      )}

      <BottomNav secaoAtiva={secaoAtiva} onSecaoChange={setSecaoAtiva} />
```

por:

```jsx
      {itemConfirmando && (
        <ConfirmarValorRealModal
          nomeItem={itemConfirmando.name}
          onConfirm={(valor) => {
            setItemPurchased(database, listId, itemConfirmando.id, { checked: true, valorReal: valor });
            setItemConfirmando(null);
          }}
          onSkip={() => setItemConfirmando(null)}
        />
      )}

      {avisoReciclagem && (
        <div
          role="status"
          style={{
            padding: "10px 14px",
            borderRadius: 10,
            background: "var(--surface)",
            color: "var(--text)",
            fontFamily: "var(--font-display)",
            fontSize: 13
          }}
        >
          {avisoReciclagem}
        </div>
      )}

      <BottomNav secaoAtiva={secaoAtiva} onSecaoChange={setSecaoAtiva} />
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/app/page.test.jsx`
Expected: PASS em todos os testes, incluindo os já existentes.

- [ ] **Step 5: Rodar a suíte inteira em lotes**

```bash
npx vitest run src/lib/itemHelpers.test.js src/lib/dbPaths.test.js src/lib/slugHelpers.test.js src/lib/tagHelpers.test.js src/lib/categoryHelpers.test.js
npx vitest run src/lib/itemsRepository.test.js src/lib/categoriesRepository.test.js src/lib/tagsRepository.test.js src/lib/dashboardHelpers.test.js src/lib/comprasRepository.test.js
npx vitest run src/components/ItemRow.test.jsx src/components/ItemList.test.jsx src/components/ItemForm.test.jsx src/components/HistoryList.test.jsx src/components/ConfirmarValorRealModal.test.jsx src/components/ConnectionStatus.test.jsx
npx vitest run src/components/CategoryManager.test.jsx src/components/CategoryBreakdown.test.jsx src/components/TagManager.test.jsx src/components/TagChip.test.jsx src/components/MonthlyBarChart.test.jsx src/components/Dashboard.test.jsx
npx vitest run src/components/BottomNav.test.jsx src/components/MoreMenu.test.jsx src/components/ShareLink.test.jsx src/app/page.test.jsx
```

Expected: `Test Files N passed` em cada lote, nenhuma falha.

- [ ] **Step 6: Commit**

```bash
git add src/app/page.jsx src/app/page.test.jsx
git commit -m "feat: page.jsx orquestra reciclagem (archiveCompra -> setItemPurchased) e mostra o aviso"
```

---

## Task 8: Verificação manual no navegador

Sem task numerada de código — cobre o que os testes automatizados não cobrem (texto/tempo do aviso, sensação de uso real), mesmo padrão já usado nos planos anteriores do projeto.

> ⚠️ **Antes de começar:** confirmar que o dev server está usando o emulador, não a produção real da família (`NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true` no `.env.local`, emulador rodando — `npm run emulators`). Usar uma lista de teste (`?list=verificacao-reciclagem`), nunca `?list=compartilhada`.

- [ ] **Passo 1:** Adicionar um item, marcar como comprado, confirmar um valor real. Desmarcar **imediatamente** (menos de 5 min) — o item some do Histórico e volta pra lista aberta sem nenhum aviso, igual ao comportamento de sempre.
- [ ] **Passo 2:** Marcar outro item como comprado. Editar o `completedAt` dele direto no emulador (via UI do emulador, `http://127.0.0.1:4000`) pra simular "comprado há 10 minutos". Desmarcar — confirmar que aparece o aviso ("X voltou pra lista — compra de [mês] salva no histórico"), some sozinho depois de alguns segundos, o item volta pra lista aberta pronto pra ser comprado de novo, e um registro novo aparece no nó `compras` do emulador.
- [ ] **Passo 3:** Abrir o Histórico — confirmar que o registro arquivado aparece agrupado no mês certo, com o checkbox desabilitado (visualmente acinzentado/sem clique), mas os botões Editar e Remover funcionando.
- [ ] **Passo 4:** Editar o valor do registro arquivado — confirmar que salva sem afetar o item reciclado (que está de volta na lista aberta, com valor zerado).
- [ ] **Passo 5:** Abrir o Dashboard — confirmar que o mês do item reciclado continua mostrando o gasto (não caiu pra zero), e que reciclar o item de novo, no mês seguinte, soma corretamente nos dois meses (o antigo, arquivado; o novo, quando for comprado de novo).
- [ ] **Passo 6:** Excluir a categoria do registro arquivado (em Mais → Categorias) — confirmar que o registro não é apagado, aparece na aba "Sem categoria" do Histórico, e continua contando no Dashboard (com o slug cru, cor verde).
- [ ] **Passo 7:** Regressão geral — desmarcar um item ainda dentro dos 5 minutos continua funcionando exatamente como antes desta feature (sem arquivar nada), em nenhum dos cenários testados.

Se tudo passar: fechar a implementação com uma revisão final de branch (`superpowers:requesting-code-review` ou equivalente), seguindo o mesmo padrão das sessões anteriores.

---

## Depois de todas as tasks: atualizar `CLAUDE.md` e o espelho Obsidian

- [ ] Atualizar `CLAUDE.md`, item 20 (a entrada já criada na sessão de brainstorming): trocar "Aprovada, aguardando retomada do projeto... ainda sem plano de implementação" por uma nota de conclusão, citando este plano e a data de fechamento.
- [ ] Atualizar `E:\lista-financas\Projeto Lista de Compras\Lista de Compras - Reciclagem de Item com Histórico Seguro.md` com uma seção "Resultado", registrando que a implementação foi concluída, quantos testes passaram, e o que ficou pra verificação manual.
- [ ] Commit final:

```bash
git add CLAUDE.md
git commit -m "docs: fecha a implementacao da reciclagem de item com historico seguro"
```

---

## Self-Review

**Cobertura da spec:** "Modelo de dados" → Tasks 1-2. "Fluxo de interação — Desmarcar" (janela por `completedAt`, decisão em `ItemRow`, orquestração/aviso em `page.jsx`) → Tasks 3 e 7. "Histórico (leitura combinada)" (merge, checkbox desabilitado, estado vazio, filtro existente) → Task 6. "Dashboard (soma combinada)" → Tasks 4-5. "Tratamento de erros e casos de borda" (remover não arquiva, `completedAt` ausente, falha de `archiveCompra`, categoria excluída não cascade-apaga `compras`) → cobertos nos testes das Tasks 3, 6, 7 e na verificação manual (Task 8, Passo 6). "Fora de escopo" (sem migração, sem atalho de itens frequentes, sem sincronizar o aviso entre dispositivos) — nenhuma task tenta fazer isso, consistente.

**Placeholders:** nenhum "TBD"/"implementar depois" — todo código está completo em cada passo, inclusive o texto exato do aviso e o corpo de `archiveCompra`/`comprasRepository`.

**Consistência de tipos:** `onReciclar(item)` tem a mesma assinatura em `ItemRow.jsx` (Task 3), `HistoryList.jsx` (Task 6, prop repassada) e `page.jsx` (Task 7, `handleReciclar`). `archiveCompra(database, listId, item)`/`updateCompraDetails(database, listId, compraId, details)`/`removeCompra(database, listId, compraId)` mantêm a mesma ordem de parâmetros em `comprasRepository.js` (Task 2) e em todos os call sites de `page.jsx` (Task 7). `totalsPorMes(items, compras, options)`/`totalPorCategoria(items, compras, mesKey, categorias)` têm a mesma ordem de parâmetros em `dashboardHelpers.js` (Task 4) e em `Dashboard.jsx` (Task 5).
