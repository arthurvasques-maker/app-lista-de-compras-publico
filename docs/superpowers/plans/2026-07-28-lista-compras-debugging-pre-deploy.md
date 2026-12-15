# Debugging Pré-Deploy — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corrigir os 9 achados do diagnóstico pré-deploy (`docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md`) — 3 Important + 6 Minor — seguindo a abordagem técnica definida em `docs/superpowers/specs/2026-07-28-lista-compras-debugging-pre-deploy-design.md`.

**Architecture:** Nenhuma mudança estrutural grande — são correções pontuais em arquivos já existentes (`src/lib/*Repository.js`, `src/lib/dashboardHelpers.js`, `src/components/ItemRow.jsx`, `ItemList.jsx`, `HistoryList.jsx`, `BottomNav.module.css`) mais um módulo novo pequeno (`src/lib/dbPaths.js`). A mudança mais estrutural é subir o estado do filtro de tags de `ItemList.jsx` pra `page.jsx` (Task 7), pra poder ser compartilhado com `HistoryList` (Task 8).

**Tech Stack:** Next.js (App Router) + React, JavaScript puro, Firebase Realtime Database, Vitest + React Testing Library + Firebase Local Emulator Suite.

## Global Constraints

- TDD em toda task: escrever o teste que reproduz o achado antes da correção, ver falhar, corrigir, ver passar, commitar.
- `vitest run` precisa continuar 100% passando ao final de cada task — nenhuma regressão em teste existente.
- Ordem de execução: Important (Tasks 1-6) antes de Minor (Tasks 7-13) — Important muda comportamento visível pra família.
- Nenhum achado fora da lista do diagnóstico entra nesta implementação (ver spec, seção "Escopo").
- Testes de repositório (`*Repository.test.js`) rodam contra o emulador Firebase real (`127.0.0.1:9000`) — não são mocks. O emulador precisa estar rodando antes de `vitest run` nesses arquivos.

---

## Task 1: Dashboard — corrige fórmula de `valorGastoItem` e adiciona teste de paridade

**Files:**
- Modify: `src/lib/dashboardHelpers.js:3-5`
- Modify: `src/lib/dashboardHelpers.test.js` (dentro do `describe("valorGastoItem", ...)`, linhas 4-16, e um novo `describe` logo depois)

**Interfaces:**
- Produces: `valorGastoItem(item)` continua com a mesma assinatura (`item` com `valorReal`, `valorEstimado`, `quantity`), só muda o valor de retorno pro caso `valorReal` ausente + `valorEstimado` presente.

- [ ] **Step 1: Escrever os testes que falham com a fórmula atual**

Adicionar dentro do `describe("valorGastoItem", ...)` existente (depois do `it("retorna 0 quando os dois são nulos", ...)`, antes do `});` que fecha o describe):

```js
  it("multiplica o valorEstimado pela quantidade quando valorReal é nulo (mesma regra que a lista usa)", () => {
    expect(valorGastoItem({ valorReal: null, valorEstimado: 10, quantity: 2 })).toBe(20);
  });
```

Adicionar um novo `describe`, logo depois do `describe("valorGastoItem", ...)` (antes do `describe("deslocarMes", ...)`):

```js
describe("valorGastoItem — paridade com o valor exibido na lista (ItemRow)", () => {
  // ItemRow.jsx calcula valorExibido como: valorReal (se presente) senão valorEstimado * quantity.
  // Este teste replica essa fórmula e compara com valorGastoItem, pra travar contra os dois
  // lados desalinharem de novo no futuro sem o outro acompanhar.
  function valorExibidoDoItemRow(item) {
    const valorRealPresente = item.valorReal !== null && item.valorReal !== undefined;
    if (valorRealPresente) return item.valorReal;
    if (item.valorEstimado === null || item.valorEstimado === undefined) return null;
    return item.valorEstimado * item.quantity;
  }

  it.each([
    { valorReal: 39.9, valorEstimado: 45, quantity: 1 },
    { valorReal: 0, valorEstimado: 45, quantity: 3 },
    { valorReal: null, valorEstimado: 10, quantity: 2 },
    { valorReal: null, valorEstimado: 13, quantity: 3 }
  ])("bate com o valor exibido na lista pro item %o", (item) => {
    expect(valorGastoItem(item)).toBe(valorExibidoDoItemRow(item));
  });
});
```

- [ ] **Step 2: Rodar os testes e confirmar que falham**

Run: `npx vitest run src/lib/dashboardHelpers.test.js`
Expected: FAIL — o novo teste de quantidade espera `20` mas a fórmula atual retorna `10`; os casos de paridade com `quantity > 1` no ramo estimado também falham pelo mesmo motivo.

- [ ] **Step 3: Corrigir a fórmula**

Em `src/lib/dashboardHelpers.js`, substituir:

```js
export function valorGastoItem(item) {
  return item.valorReal ?? item.valorEstimado ?? 0;
}
```

por:

```js
export function valorGastoItem(item) {
  if (item.valorReal !== null && item.valorReal !== undefined) return item.valorReal;
  if (item.valorEstimado !== null && item.valorEstimado !== undefined) {
    return item.valorEstimado * (item.quantity ?? 1);
  }
  return 0;
}
```

(O `?? 1` no `quantity` é defensivo — na base real `quantity` sempre existe via `normalizeItem`, mas mantém a função segura mesmo chamada com um objeto incompleto.)

- [ ] **Step 4: Rodar os testes de novo e confirmar que passam**

Run: `npx vitest run src/lib/dashboardHelpers.test.js`
Expected: PASS — todos os testes, incluindo os 3 originais e os novos.

- [ ] **Step 5: Commit**

```bash
git add src/lib/dashboardHelpers.js src/lib/dashboardHelpers.test.js
git commit -m "fix: dashboard multiplica valorEstimado pela quantidade, igual a lista"
```

---

## Task 2: `ItemRow` — adiciona seletor de categoria no formulário de edição

**Files:**
- Modify: `src/components/ItemRow.jsx:11-30,63-74,89-152`
- Modify: `src/components/ItemRow.module.css`
- Modify: `src/components/ItemRow.test.jsx`

**Interfaces:**
- Produces: um `<select aria-label="Editar categoria">` dentro do formulário de edição, populado a partir da prop `categorias` (já existente). `onEdit` passa a receber `categoria: draftCategoria` (a categoria escolhida no seletor) em vez de `categoria: item.categoria` (fixo).
- Consumes: prop `categorias` já existente (array de `{ slug, nome, cor, ordem }`).

- [ ] **Step 1: Escrever os testes que falham (seletor não existe ainda)**

Adicionar em `src/components/ItemRow.test.jsx`, dentro do `describe("ItemRow", ...)` (depois do teste `"permite editar o valor real"`):

```js
  it("mostra um seletor de categoria na edição, com a categoria atual selecionada", async () => {
    const user = userEvent.setup();
    const categorias = [
      { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
    ];

    render(
      <ItemRow item={baseItem} categorias={categorias} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />
    );

    await user.click(screen.getByRole("button", { name: /editar/i }));

    expect(screen.getByLabelText(/editar categoria/i)).toHaveValue("mercado");
  });

  it("permite trocar a categoria na edição e salva a nova categoria escolhida", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const categorias = [
      { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
    ];

    render(
      <ItemRow item={baseItem} categorias={categorias} onToggle={vi.fn()} onEdit={onEdit} onRemove={vi.fn()} />
    );

    await user.click(screen.getByRole("button", { name: /editar/i }));
    await user.selectOptions(screen.getByLabelText(/editar categoria/i), "farmacia");
    await user.click(screen.getByRole("button", { name: /salvar edição/i }));

    expect(onEdit).toHaveBeenCalledWith("abc123", {
      name: "Arroz",
      quantity: "2",
      categoria: "farmacia",
      valorEstimado: "10",
      valorReal: "",
      tags: {}
    });
  });
```

- [ ] **Step 2: Rodar os testes e confirmar que falham**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: FAIL — `screen.getByLabelText(/editar categoria/i)` não encontra nenhum elemento (o seletor não existe ainda).

- [ ] **Step 3: Adicionar o estado `draftCategoria` e o seletor no formulário**

Em `src/components/ItemRow.jsx`, adicionar a linha de estado logo depois de `draftQuantity` (linha 23):

```js
  const [draftQuantity, setDraftQuantity] = useState(String(item.quantity));
  const [draftCategoria, setDraftCategoria] = useState(item.categoria);
```

Em `handleSaveEdit` (linhas 63-74), trocar `categoria: item.categoria` por `categoria: draftCategoria`:

```js
  function handleSaveEdit(event) {
    event.preventDefault();
    onEdit(item.id, {
      name: draftName,
      quantity: draftQuantity,
      categoria: draftCategoria,
      valorEstimado: draftValorEstimado,
      valorReal: draftValorReal,
      tags: Object.fromEntries([...draftTags].map((slug) => [slug, true]))
    });
    setIsEditing(false);
  }
```

No JSX do formulário de edição, adicionar um novo bloco logo depois do `</form>`... na verdade, logo antes de `<div className={styles.valorRealRow}>` (a nova categoriaRow entra entre os campos principais e o valor real):

```jsx
          <div className={styles.categoriaRow}>
            <select
              className={styles.field}
              value={draftCategoria}
              onChange={(event) => setDraftCategoria(event.target.value)}
              aria-label="Editar categoria"
            >
              {categorias.map((categoria) => (
                <option key={categoria.slug} value={categoria.slug}>
                  {categoria.nome}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.valorRealRow}>
```

(Só a abertura da `valorRealRow` já existe — não duplicar o conteúdo dela, só inserir o bloco `categoriaRow` imediatamente antes.)

- [ ] **Step 4: Adicionar o estilo da nova linha**

Em `src/components/ItemRow.module.css`, adicionar (perto de `.valorRealRow`):

```css
.categoriaRow {
  grid-column: 1 / -1;
}
```

- [ ] **Step 5: Rodar os testes e confirmar que passam**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: PASS — todos os testes, incluindo os já existentes (que não passam `categorias`, então o `<select>` renderiza sem opções e `draftCategoria` permanece `item.categoria`, preservando o comportamento anterior).

- [ ] **Step 6: Commit**

```bash
git add src/components/ItemRow.jsx src/components/ItemRow.module.css src/components/ItemRow.test.jsx
git commit -m "feat: adiciona seletor de categoria na edicao de item"
```

---

## Task 3: `ItemList` — aba fallback "Sem categoria" pra itens órfãos

**Files:**
- Modify: `src/components/ItemList.jsx:10-14,16-32,92-109`
- Modify: `src/components/ItemList.module.css`
- Modify: `src/components/ItemList.test.jsx`

**Interfaces:**
- Produces: `export const SEM_CATEGORIA_TAB = "__sem-categoria__";` — usado por `page.jsx` (Task 4) e `HistoryList.jsx` (Task 8) pra reconhecer a mesma aba/estado especial.

- [ ] **Step 1: Escrever os testes que falham (aba não existe ainda)**

Em `src/components/ItemList.test.jsx`, trocar a linha de import:

```js
import { ItemList, mesclarOrdemCompleta } from "./ItemList";
```

por:

```js
import { ItemList, mesclarOrdemCompleta, SEM_CATEGORIA_TAB } from "./ItemList";
```

Adicionar estes 3 testes dentro do `describe("ItemList", ...)`, logo depois do primeiro teste (`"mostra só itens não comprados, filtrando pela categoriaAtiva recebida"`):

```js
  it("não mostra a aba 'Sem categoria' quando não há item órfão", () => {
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

    expect(screen.queryByRole("tab", { name: /sem categoria/i })).not.toBeInTheDocument();
  });

  it("mostra a aba 'Sem categoria' quando existe item aberto cuja categoria não corresponde a nenhuma categoria existente", () => {
    const itemOrfao = {
      id: "9",
      name: "Zapato",
      quantity: 1,
      categoria: "descontinuada",
      valorEstimado: null,
      valorReal: null,
      checked: false,
      createdAt: 9,
      updatedAt: 9,
      completedAt: null
    };

    render(
      <ItemList
        items={[...items, itemOrfao]}
        categorias={categorias}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByRole("tab", { name: /sem categoria/i })).toBeInTheDocument();
  });

  it("aba 'Sem categoria' selecionada mostra só os itens órfãos, não os das categorias normais", () => {
    const itemOrfao = {
      id: "9",
      name: "Zapato",
      quantity: 1,
      categoria: "descontinuada",
      valorEstimado: null,
      valorReal: null,
      checked: false,
      createdAt: 9,
      updatedAt: 9,
      completedAt: null
    };

    render(
      <ItemList
        items={[...items, itemOrfao]}
        categorias={categorias}
        categoriaAtiva={SEM_CATEGORIA_TAB}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText("Zapato")).toBeInTheDocument();
    expect(screen.queryByText("Arroz")).not.toBeInTheDocument();
  });
```

- [ ] **Step 2: Rodar os testes e confirmar que falham**

Run: `npx vitest run src/components/ItemList.test.jsx`
Expected: FAIL — `SEM_CATEGORIA_TAB` é `undefined` (não exportado ainda) e a aba "Sem categoria" não existe.

- [ ] **Step 3: Adicionar a constante e a lógica de filtro**

Em `src/components/ItemList.jsx`, adicionar a constante exportada logo depois de `mesclarOrdemCompleta` (antes de `export function ItemList`):

```js
export const SEM_CATEGORIA_TAB = "__sem-categoria__";
```

Substituir a linha:

```js
  const itensDaAba = items.filter((item) => !item.checked && item.categoria === categoriaAtiva);
```

por:

```js
  const itensAbertos = items.filter((item) => !item.checked);
  const itensSemCategoria = itensAbertos.filter(
    (item) => !categorias.some((categoria) => categoria.slug === item.categoria)
  );
  const itensDaAba =
    categoriaAtiva === SEM_CATEGORIA_TAB
      ? itensSemCategoria
      : itensAbertos.filter((item) => item.categoria === categoriaAtiva);
```

- [ ] **Step 4: Adicionar a aba fallback no JSX**

Logo depois do bloco `{categorias.map((categoria) => (...))}` dentro de `<div role="tablist" className={styles.tabs}>`, adicionar:

```jsx
        {itensSemCategoria.length > 0 && (
          <button
            key={SEM_CATEGORIA_TAB}
            role="tab"
            aria-selected={categoriaAtiva === SEM_CATEGORIA_TAB}
            className={categoriaAtiva === SEM_CATEGORIA_TAB ? styles.tabAtivaSemCategoria : styles.tabSemCategoria}
            onClick={() => onCategoriaChange(SEM_CATEGORIA_TAB)}
          >
            Sem categoria
          </button>
        )}
```

- [ ] **Step 5: Adicionar o estilo da aba fallback**

Em `src/components/ItemList.module.css`, adicionar ao final:

```css
.tabSemCategoria,
.tabAtivaSemCategoria {
  padding: 5px 12px;
  border-radius: 8px;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 12px;
  cursor: pointer;
}

.tabSemCategoria {
  background: var(--tab-inactive-bg);
  color: var(--text-muted);
  border: 1px dashed var(--text-muted);
}

.tabAtivaSemCategoria {
  background: var(--text-muted);
  color: var(--surface);
  border: 1px dashed var(--text-muted);
}
```

- [ ] **Step 6: Rodar os testes e confirmar que passam**

Run: `npx vitest run src/components/ItemList.test.jsx`
Expected: PASS — os 3 novos testes e todos os já existentes.

- [ ] **Step 7: Commit**

```bash
git add src/components/ItemList.jsx src/components/ItemList.module.css src/components/ItemList.test.jsx
git commit -m "feat: adiciona aba fallback Sem categoria pra itens orfaos"
```

---

## Task 4: `page.jsx` — liga a aba fallback (exclui o sentinel do reset automático) + teste de integração

**Files:**
- Modify: `src/app/page.jsx:6,26,75-79`
- Modify: `src/app/page.test.jsx`

**Interfaces:**
- Consumes: `SEM_CATEGORIA_TAB` de `../components/ItemList` (produzido na Task 3).

- [ ] **Step 1: Escrever o teste de integração que falha**

Em `src/app/page.test.jsx`, trocar:

```js
const setItemPurchased = vi.fn(() => Promise.resolve());

vi.mock("../lib/itemsRepository", () => ({
  subscribeToItems: (_db, _listId, onData) => {
    itemsCallback = onData;
    return () => {};
  },
  addItem: vi.fn(),
  updateItemDetails: vi.fn(),
  setItemPurchased: (...args) => setItemPurchased(...args),
  removeItem: vi.fn(),
  reorderItems: vi.fn()
}));
```

por:

```js
const setItemPurchased = vi.fn(() => Promise.resolve());
const updateItemDetails = vi.fn();

vi.mock("../lib/itemsRepository", () => ({
  subscribeToItems: (_db, _listId, onData) => {
    itemsCallback = onData;
    return () => {};
  },
  addItem: vi.fn(),
  updateItemDetails: (...args) => updateItemDetails(...args),
  setItemPurchased: (...args) => setItemPurchased(...args),
  removeItem: vi.fn(),
  reorderItems: vi.fn()
}));
```

Adicionar, no final do arquivo, um novo `describe`:

```js
describe("Page — item órfão (categoria excluída) some da tela normal, aparece em 'Sem categoria', e pode ser reatribuído", () => {
  beforeEach(() => {
    updateItemDetails.mockClear();
  });

  it("some da aba normal, aparece na aba fallback, e reatribuir a categoria salva via updateItemDetails", async () => {
    const user = userEvent.setup();
    render(<Page />);

    empurrarCategorias();
    empurrarItems([arrozAberto, { ...arrozAberto, id: "orfao1", name: "Zapato", categoria: "descontinuada" }]);

    expect(screen.queryByText("Zapato")).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /sem categoria/i }));
    expect(screen.getByText("Zapato")).toBeInTheDocument();
    expect(screen.queryByText("Arroz")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /editar zapato/i }));
    await user.selectOptions(screen.getByLabelText(/editar categoria/i), "mercado");
    await user.click(screen.getByRole("button", { name: /salvar edição/i }));

    expect(updateItemDetails).toHaveBeenCalledWith(
      {},
      "compartilhada",
      "orfao1",
      expect.objectContaining({ categoria: "mercado" })
    );
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx vitest run src/app/page.test.jsx`
Expected: FAIL — clicar na aba "Sem categoria" não some com "Arroz"/mostra "Zapato" do jeito esperado, porque `page.jsx` reseta `categoriaAtiva` de volta pra uma categoria real assim que a lista de categorias chega (o `useEffect` de auto-correção não conhece o sentinel ainda).

- [ ] **Step 3: Ajustar o `useEffect` de auto-correção e importar o sentinel**

Em `src/app/page.jsx`, trocar o import:

```js
import { ItemList } from "../components/ItemList";
```

por:

```js
import { ItemList, SEM_CATEGORIA_TAB } from "../components/ItemList";
```

Trocar o efeito:

```js
  useEffect(() => {
    if (categorias.length > 0 && !categorias.some((categoria) => categoria.slug === categoriaAtiva)) {
      setCategoriaAtiva(categorias[0].slug);
    }
  }, [categorias, categoriaAtiva]);
```

por:

```js
  useEffect(() => {
    if (
      categorias.length > 0 &&
      categoriaAtiva !== SEM_CATEGORIA_TAB &&
      !categorias.some((categoria) => categoria.slug === categoriaAtiva)
    ) {
      setCategoriaAtiva(categorias[0].slug);
    }
  }, [categorias, categoriaAtiva]);
```

- [ ] **Step 4: Rodar o teste e confirmar que passa**

Run: `npx vitest run src/app/page.test.jsx`
Expected: PASS — todos os testes, incluindo os já existentes.

- [ ] **Step 5: Commit**

```bash
git add src/app/page.jsx src/app/page.test.jsx
git commit -m "fix: nao reseta a aba Sem categoria ao carregar categorias"
```

---

## Task 5: `itemsRepository.reorderItems` — grava só o que mudou de posição

> **Emenda 2026-07-28 (decisão do Arthur, pré-execução via `decision-council` informal na sessão de execução):** a lógica de "ler ordem atual → diffar → gravar só o intervalo que moveu" é extraída pra um módulo compartilhado novo, `src/lib/reorderHelpers.js` (`reorderByPath(database, path, ids)`), em vez de ser duplicada aqui e na Task 6. `reorderItems` e `reorderCategories` passam a delegar pra ele. Motivo: evitar dois blocos de lógica quase idênticos (DRY) — a lógica de diff de ordem fica num lugar só, corrigível de uma vez. O helper recebe o `path` já montado como argumento, então não acopla a nenhum módulo de path. Cobertura: os testes de concorrência das Tasks 5 e 6 (contra o emulador) exercitam todos os ramos do helper end-to-end; não há teste unitário direto dedicado ao helper (seria só re-fazer, contra o mesmo emulador, o que os dois testes de repositório já cobrem).

**Files:**
- Create: `src/lib/reorderHelpers.js`
- Modify: `src/lib/itemsRepository.js:1,89-95`
- Modify: `src/lib/itemsRepository.test.js` (dentro do `describe("reorderItems", ...)`)

- [ ] **Step 1: Escrever o teste que falha**

Adicionar dentro do `describe("reorderItems", ...)` existente, depois do teste `"grava a ordem sequencial dos itens informados"`:

```js
  it("não sobrescreve o ordem de um item cuja posição final não muda, mesmo que outro cliente tenha alterado esse campo por fora nesse meio-tempo", async () => {
    await addItem(database, "teste-vitest", { name: "A", quantity: 1 });
    await addItem(database, "teste-vitest", { name: "B", quantity: 1 });
    await addItem(database, "teste-vitest", { name: "C", quantity: 1 });

    const items = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });
    const a = items.find((item) => item.name === "A");
    const b = items.find((item) => item.name === "B");
    const c = items.find((item) => item.name === "C");

    await reorderItems(database, "teste-vitest", [a.id, b.id, c.id]);

    // Simula outro cliente gravando um "ordem" pra C por fora, concorrente com a chamada abaixo.
    await set(ref(database, `shopping-lists/teste-vitest/items/${c.id}/ordem`), 5);

    // Troca A e B de lugar; C continua na última posição do array desejado (índice 2),
    // ou seja, a posição final de C não muda nesta chamada.
    await reorderItems(database, "teste-vitest", [b.id, a.id, c.id]);

    const reordenados = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });
    const porId = Object.fromEntries(reordenados.map((item) => [item.id, item]));

    expect(porId[b.id].ordem).toBe(0);
    expect(porId[a.id].ordem).toBe(1);
    // C não foi tocado nesta chamada — o valor gravado pelo "outro cliente" sobrevive.
    expect(porId[c.id].ordem).toBe(5);
  });
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx vitest run src/lib/itemsRepository.test.js`
Expected: FAIL — a implementação atual regrava `ordem` de todos os itens em `itemIds`, então o `ordem` de C volta pra `2` em vez de continuar `5`.

- [ ] **Step 3: Criar o módulo compartilhado `reorderHelpers.js`**

Criar `src/lib/reorderHelpers.js`:

```js
import { ref, get, update } from "firebase/database";

// Regrava o campo `ordem` (inteiro sequencial) só das entradas cuja posição
// final de fato mudou nesta chamada, comparando a ordem atual lida do banco
// com a ordem desejada (`ids`). Assim, se outro dispositivo alterou o `ordem`
// de uma entrada que NÃO se moveu aqui, esse valor não é sobrescrito por
// last-writer-wins. `path` chega já montado (ex.: shopping-lists/<id>/items),
// então o helper não depende de nenhum módulo de path.
export async function reorderByPath(database, path, ids) {
  const snapshot = await get(ref(database, path));
  const ordemAtual = new Map();
  snapshot.forEach((child) => {
    ordemAtual.set(child.key, Number((child.val() || {}).ordem ?? 0));
  });

  const ordemAntiga = [...ordemAtual.entries()]
    .filter(([id]) => ids.includes(id))
    .sort((a, b) => a[1] - b[1])
    .map(([id]) => id);

  const updates = {};
  ids.forEach((id, index) => {
    if (ordemAntiga[index] !== id) {
      updates[`${path}/${id}/ordem`] = index;
    }
  });

  if (Object.keys(updates).length > 0) {
    await update(ref(database), updates);
  }
}
```

- [ ] **Step 3b: `reorderItems` delega pro helper**

Em `src/lib/itemsRepository.js`, adicionar o import (logo depois do import de `./itemHelpers`):

```js
import { reorderByPath } from "./reorderHelpers";
```

(O import do topo `import { ref, push, set, update, remove, onValue } from "firebase/database";` **não muda** — `reorderItems` deixa de usar `update`/`ref` direto, mas as outras funções do arquivo continuam usando.)

Trocar:

```js
export async function reorderItems(database, listId, itemIds) {
  const updates = {};
  itemIds.forEach((itemId, index) => {
    updates[`${itemsPath(listId)}/${itemId}/ordem`] = index;
  });
  await update(ref(database), updates);
}
```

por:

```js
export async function reorderItems(database, listId, itemIds) {
  await reorderByPath(database, itemsPath(listId), itemIds);
}
```

- [ ] **Step 4: Rodar os testes e confirmar que passam**

Run: `npx vitest run src/lib/itemsRepository.test.js`
Expected: PASS — o teste novo e o teste original `"grava a ordem sequencial dos itens informados"` (que continua funcionando: nesse caso todos os índices mudam, então tudo é regravado igual antes).

- [ ] **Step 5: Commit**

```bash
git add src/lib/reorderHelpers.js src/lib/itemsRepository.js src/lib/itemsRepository.test.js
git commit -m "fix: reorderItems grava so o intervalo que mudou, via helper reorderByPath"
```

---

## Task 6: `categoriesRepository.reorderCategories` — mesma correção

> **Emenda 2026-07-28:** delega pro `reorderByPath` criado na Task 5 (ver emenda da Task 5), em vez de repetir a lógica. Depende da Task 5 já ter criado `src/lib/reorderHelpers.js`.

**Files:**
- Modify: `src/lib/categoriesRepository.js:1,76-82`
- Modify: `src/lib/categoriesRepository.test.js` (dentro do `describe("reorderCategories", ...)`)

- [ ] **Step 1: Escrever o teste que falha**

Adicionar dentro do `describe("reorderCategories", ...)` existente, depois do teste `"grava a ordem sequencial das categorias informadas"`:

```js
  it("não sobrescreve o ordem de uma categoria cuja posição final não muda, mesmo que outro cliente tenha alterado esse campo por fora", async () => {
    await ensureDefaultCategories(database, "teste-vitest");
    const existentes = await pegarCategorias();
    await addCategory(database, "teste-vitest", { nome: "Pet", cor: "azul", categoriasExistentes: existentes });

    const categorias = await pegarCategorias();
    const mercado = categorias.find((categoria) => categoria.slug === "mercado");
    const farmacia = categorias.find((categoria) => categoria.slug === "farmacia");
    const pet = categorias.find((categoria) => categoria.slug === "pet");

    await reorderCategories(database, "teste-vitest", [mercado.slug, farmacia.slug, pet.slug]);

    // Simula outro cliente gravando um "ordem" pra pet por fora, concorrente com a chamada abaixo.
    await set(ref(database, `shopping-lists/teste-vitest/categories/${pet.slug}/ordem`), 5);

    // Troca mercado e farmácia de lugar; pet continua na última posição do array desejado
    // (índice 2), ou seja, a posição final de pet não muda nesta chamada.
    await reorderCategories(database, "teste-vitest", [farmacia.slug, mercado.slug, pet.slug]);

    const reordenadas = await pegarCategorias();
    const porSlug = Object.fromEntries(reordenadas.map((categoria) => [categoria.slug, categoria]));

    expect(porSlug[farmacia.slug].ordem).toBe(0);
    expect(porSlug[mercado.slug].ordem).toBe(1);
    // pet não foi tocada nesta chamada — o valor gravado pelo "outro cliente" sobrevive.
    expect(porSlug[pet.slug].ordem).toBe(5);
  });
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx vitest run src/lib/categoriesRepository.test.js`
Expected: FAIL — a implementação atual regrava `ordem` de todas as categorias em `slugs`, então `pet` volta pra `2`.

- [ ] **Step 3: `reorderCategories` delega pro helper**

Em `src/lib/categoriesRepository.js`, adicionar o import (logo depois do import de `./categoryHelpers`):

```js
import { reorderByPath } from "./reorderHelpers";
```

(Os imports do topo de `firebase/database` **não mudam** — `get`/`update`/`ref` continuam usados por `ensureDefaultCategories`, `deleteCategoryWithItems` etc.)

Trocar:

```js
export async function reorderCategories(database, listId, slugs) {
  const updates = {};
  slugs.forEach((slug, index) => {
    updates[`${categoriesPath(listId)}/${slug}/ordem`] = index;
  });
  await update(ref(database), updates);
}
```

por:

```js
export async function reorderCategories(database, listId, slugs) {
  await reorderByPath(database, categoriesPath(listId), slugs);
}
```

- [ ] **Step 4: Rodar os testes e confirmar que passam**

Run: `npx vitest run src/lib/categoriesRepository.test.js`
Expected: PASS — o teste novo e todos os já existentes.

- [ ] **Step 5: Commit**

```bash
git add src/lib/categoriesRepository.js src/lib/categoriesRepository.test.js
git commit -m "fix: reorderCategories grava so o intervalo de posicoes que mudou"
```

---

## Task 7: Sobe o estado do filtro de tags de `ItemList` pra `page.jsx`

**Files:**
- Modify: `src/components/ItemList.jsx:1-4,16-32,64-90`
- Modify: `src/app/page.jsx:39-44,107-118`
- Modify: `src/components/ItemList.test.jsx`

**Interfaces:**
- Produces: `ItemList` passa a receber duas props novas: `tagsFiltro` (um `Set<string>`, default `new Set()`) e `onTagsFiltroChange` (setter, mesma assinatura de um setter de `useState` — aceita valor novo ou função atualizadora).
- Consumes (Task 8 depende disso): `page.jsx` passa a ter `tagsFiltro`/`setTagsFiltro` no seu próprio estado, que a Task 8 também vai passar pro `HistoryList`.

- [ ] **Step 1: Escrever/ajustar os testes que dependem do filtro de tags realmente mudar**

Em `src/components/ItemList.test.jsx`, adicionar o import de `useState` no topo:

```js
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { ItemList, mesclarOrdemCompleta, SEM_CATEGORIA_TAB } from "./ItemList";
```

Adicionar, logo depois da declaração de `categorias` (antes do `describe("ItemList", ...)`), um componente wrapper de teste que simula o que `page.jsx` vai fazer (guardar `tagsFiltro` e passar `onTagsFiltroChange`):

```js
function ItemListComFiltro(props) {
  const [tagsFiltro, setTagsFiltro] = useState(new Set());
  return <ItemList {...props} tagsFiltro={tagsFiltro} onTagsFiltroChange={setTagsFiltro} />;
}
```

Substituir os 4 testes abaixo pelo conteúdo completo equivalente, trocando só `<ItemList` por `<ItemListComFiltro` (mantendo todas as props e asserções exatamente como estão):

Teste `"filtra itens que têm todas as tags marcadas (AND)"`:

```js
  it("filtra itens que têm todas as tags marcadas (AND)", async () => {
    const user = userEvent.setup();
    const itemsComTags = [
      {
        id: "1",
        name: "Alface",
        quantity: 1,
        categoria: "mercado",
        valorEstimado: null,
        valorReal: null,
        checked: false,
        createdAt: 1,
        updatedAt: 1,
        completedAt: null,
        tags: { hortifruti: true, promocao: true }
      },
      {
        id: "2",
        name: "Banana",
        quantity: 1,
        categoria: "mercado",
        valorEstimado: null,
        valorReal: null,
        checked: false,
        createdAt: 2,
        updatedAt: 2,
        completedAt: null,
        tags: { hortifruti: true }
      }
    ];
    const tagsPool = [
      { slug: "hortifruti", nome: "Hortifruti" },
      { slug: "promocao", nome: "Promoção" }
    ];

    render(
      <ItemListComFiltro
        items={itemsComTags}
        categorias={categorias}
        categoriaAtiva="mercado"
        tags={tagsPool}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    await user.click(screen.getByRole("button", { name: /hortifruti/i }));
    await user.click(screen.getByRole("button", { name: /promoção/i }));

    expect(screen.getByText("Alface")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText("Banana")).not.toBeInTheDocument();
    });
  });
```

Teste `"trocar de aba de categoria reseta o filtro de tags"`:

```js
  it("trocar de aba de categoria reseta o filtro de tags", async () => {
    const user = userEvent.setup();
    const itemsComTag = [
      {
        id: "1",
        name: "Alface",
        quantity: 1,
        categoria: "mercado",
        valorEstimado: null,
        valorReal: null,
        checked: false,
        createdAt: 1,
        updatedAt: 1,
        completedAt: null,
        tags: { hortifruti: true }
      },
      {
        id: "2",
        name: "Banana",
        quantity: 1,
        categoria: "mercado",
        valorEstimado: null,
        valorReal: null,
        checked: false,
        createdAt: 2,
        updatedAt: 2,
        completedAt: null,
        tags: {}
      },
      {
        id: "3",
        name: "Dipirona",
        quantity: 1,
        categoria: "farmacia",
        valorEstimado: null,
        valorReal: null,
        checked: false,
        createdAt: 3,
        updatedAt: 3,
        completedAt: null,
        tags: {}
      }
    ];
    const tagsPool = [{ slug: "hortifruti", nome: "Hortifruti" }];

    const { rerender } = render(
      <ItemListComFiltro
        items={itemsComTag}
        categorias={categorias}
        categoriaAtiva="mercado"
        tags={tagsPool}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    await user.click(screen.getByRole("button", { name: /hortifruti/i }));
    await waitFor(() => {
      expect(screen.queryByText("Banana")).not.toBeInTheDocument();
    });

    rerender(
      <ItemListComFiltro
        items={itemsComTag}
        categorias={categorias}
        categoriaAtiva="farmacia"
        tags={tagsPool}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );
    rerender(
      <ItemListComFiltro
        items={itemsComTag}
        categorias={categorias}
        categoriaAtiva="mercado"
        tags={tagsPool}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText("Banana")).toBeInTheDocument();
  });
```

Teste `"remove automaticamente do filtro uma tag que deixou de estar em uso na aba"`:

```js
  it("remove automaticamente do filtro uma tag que deixou de estar em uso na aba", async () => {
    const user = userEvent.setup();
    const tagsPool = [{ slug: "hortifruti", nome: "Hortifruti" }];
    const itemsComTag = [
      {
        id: "1",
        name: "Alface",
        quantity: 1,
        categoria: "mercado",
        valorEstimado: null,
        valorReal: null,
        checked: false,
        createdAt: 1,
        updatedAt: 1,
        completedAt: null,
        tags: { hortifruti: true }
      },
      {
        id: "2",
        name: "Banana",
        quantity: 1,
        categoria: "mercado",
        valorEstimado: null,
        valorReal: null,
        checked: false,
        createdAt: 2,
        updatedAt: 2,
        completedAt: null,
        tags: {}
      }
    ];

    const { rerender } = render(
      <ItemListComFiltro
        items={itemsComTag}
        categorias={categorias}
        categoriaAtiva="mercado"
        tags={tagsPool}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    await user.click(screen.getByRole("button", { name: /hortifruti/i }));
    await waitFor(() => {
      expect(screen.queryByText("Banana")).not.toBeInTheDocument();
    });

    const itemsSemTag = [{ ...itemsComTag[0], tags: {} }, itemsComTag[1]];

    rerender(
      <ItemListComFiltro
        items={itemsSemTag}
        categorias={categorias}
        categoriaAtiva="mercado"
        tags={tagsPool}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText("Banana")).toBeInTheDocument();
    expect(screen.getByText("Alface")).toBeInTheDocument();
  });
```

Teste `"com filtro de tag ativo, arrastar mescla a nova ordem visível de volta na ordem completa da aba, sem embaralhar os itens escondidos"`:

```js
  it("com filtro de tag ativo, arrastar mescla a nova ordem visível de volta na ordem completa da aba, sem embaralhar os itens escondidos", async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn();
    const itemsComOrdemETags = [
      { id: "1", name: "A - com promo", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 1, updatedAt: 1, completedAt: null, ordem: 0, tags: { promo: true } },
      { id: "2", name: "B - sem tag", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 2, updatedAt: 2, completedAt: null, ordem: 1, tags: {} },
      { id: "3", name: "C - com promo", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 3, updatedAt: 3, completedAt: null, ordem: 2, tags: { promo: true } },
      { id: "4", name: "D - sem tag", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 4, updatedAt: 4, completedAt: null, ordem: 3, tags: {} }
    ];
    const tagsPool = [{ slug: "promo", nome: "Promoção" }];

    render(
      <ItemListComFiltro
        items={itemsComOrdemETags}
        categorias={categorias}
        categoriaAtiva="mercado"
        tags={tagsPool}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
        onReorder={onReorder}
      />
    );

    await user.selectOptions(screen.getByLabelText(/ordenar/i), "custom");
    await user.click(screen.getByRole("button", { name: /promoção/i }));

    await waitFor(() => {
      expect(reorderRefs.latestValues.map((item) => item.id)).toEqual(["1", "3"]);
    });

    // Simula o arrasto invertendo a ordem do subconjunto visível (A, C) -> (C, A).
    const [visivelA, visivelC] = reorderRefs.latestValues;
    act(() => {
      reorderRefs.setCustomOrder([visivelC, visivelA]);
    });

    await waitFor(() => {
      expect(reorderRefs.onDragEndByItemId.get("1")).toBeTruthy();
    });

    act(() => {
      reorderRefs.onDragEndByItemId.get("1")();
    });

    expect(onReorder).toHaveBeenCalledTimes(1);
    const idsGravados = onReorder.mock.calls[0][0];

    // Todos os 4 itens da aba são gravados, não só os 2 visíveis.
    expect(idsGravados).toEqual(["3", "2", "1", "4"]);
    // B (id 2) e D (id 4) — escondidos pelo filtro — mantêm sua posição relativa
    // (B ainda antes de D), só A e C (visíveis) trocaram de lugar entre si.
    expect(idsGravados.indexOf("2")).toBeLessThan(idsGravados.indexOf("4"));
  });
```

- [ ] **Step 2: Rodar os testes pra confirmar que ainda passam com o wrapper (comportamento preservado antes do refactor de produção)**

Run: `npx vitest run src/components/ItemList.test.jsx`
Expected: PASS — nesse ponto `ItemList` ainda tem o `tagsFiltro` local, então passar `tagsFiltro`/`onTagsFiltroChange` como props extras não faz nada ainda (são ignoradas). Isso confirma que o wrapper em si não quebrou nada antes de tocar em produção.

- [ ] **Step 3: Subir o estado em `ItemList.jsx`**

Trocar a assinatura de `ItemList`:

```js
export function ItemList({
  items,
  categorias = [],
  categoriaAtiva,
  onCategoriaChange,
  tags = [],
  onToggle,
  onEdit,
  onRemove,
  onReorder,
  onPedirConfirmacao
}) {
  const [ordenacao, setOrdenacao] = useState("recent");
  const [customOrder, setCustomOrder] = useState([]);
  const [tagsFiltro, setTagsFiltro] = useState(new Set());
```

por:

```js
export function ItemList({
  items,
  categorias = [],
  categoriaAtiva,
  onCategoriaChange,
  tags = [],
  tagsFiltro = new Set(),
  onTagsFiltroChange = () => {},
  onToggle,
  onEdit,
  onRemove,
  onReorder,
  onPedirConfirmacao
}) {
  const [ordenacao, setOrdenacao] = useState("recent");
  const [customOrder, setCustomOrder] = useState([]);
```

Trocar `toggleTagFiltro`:

```js
  function toggleTagFiltro(slug) {
    setTagsFiltro((atual) => {
      const novo = new Set(atual);
      if (novo.has(slug)) novo.delete(slug);
      else novo.add(slug);
      return novo;
    });
  }
```

por:

```js
  function toggleTagFiltro(slug) {
    onTagsFiltroChange((atual) => {
      const novo = new Set(atual);
      if (novo.has(slug)) novo.delete(slug);
      else novo.add(slug);
      return novo;
    });
  }
```

Trocar os dois `useEffect` que mexem em `tagsFiltro`:

```js
  useEffect(() => {
    setTagsFiltro(new Set());
  }, [categoriaAtiva]);

  useEffect(() => {
    setTagsFiltro((atual) => {
      const slugsEmUso = new Set(tagsEmUsoChave ? tagsEmUsoChave.split(",") : []);
      const podada = new Set([...atual].filter((slug) => slugsEmUso.has(slug)));
      return podada.size === atual.size ? atual : podada;
    });
  }, [tagsEmUsoChave]);
```

por:

```js
  useEffect(() => {
    onTagsFiltroChange(new Set());
  }, [categoriaAtiva, onTagsFiltroChange]);

  useEffect(() => {
    onTagsFiltroChange((atual) => {
      const slugsEmUso = new Set(tagsEmUsoChave ? tagsEmUsoChave.split(",") : []);
      const podada = new Set([...atual].filter((slug) => slugsEmUso.has(slug)));
      return podada.size === atual.size ? atual : podada;
    });
  }, [tagsEmUsoChave, onTagsFiltroChange]);
```

- [ ] **Step 4: Rodar os testes de `ItemList` e confirmar que passam**

Run: `npx vitest run src/components/ItemList.test.jsx`
Expected: PASS — os 4 testes que usam `ItemListComFiltro` continuam passando (agora de verdade através do estado subido), e todos os outros (que usam `<ItemList>` direto, sem tocar em tag) continuam passando com os defaults `tagsFiltro = new Set()` / `onTagsFiltroChange = () => {}`.

- [ ] **Step 5: Ligar o estado em `page.jsx`**

Em `src/app/page.jsx`, adicionar o estado logo depois de `categoriaAtiva`:

```js
  const [categoriaAtiva, setCategoriaAtiva] = useState("mercado");
  const [tagsFiltro, setTagsFiltro] = useState(new Set());
```

Passar as duas novas props pro `<ItemList>`:

```jsx
          <ItemList
            items={items}
            categorias={categorias}
            categoriaAtiva={categoriaAtiva}
            onCategoriaChange={setCategoriaAtiva}
            tags={tags}
            tagsFiltro={tagsFiltro}
            onTagsFiltroChange={setTagsFiltro}
            onToggle={(itemId, patch) => setItemPurchased(database, listId, itemId, patch)}
            onEdit={(itemId, details) => updateItemDetails(database, listId, itemId, details)}
            onRemove={(itemId) => removeItem(database, listId, itemId)}
            onReorder={(itemIds) => reorderItems(database, listId, itemIds)}
            onPedirConfirmacao={setItemConfirmando}
          />
```

- [ ] **Step 6: Rodar a suíte completa e confirmar que passa**

Run: `npx vitest run`
Expected: PASS — nenhuma regressão em nenhum arquivo (o `page.jsx` ainda não passa `tagsFiltro` pro `HistoryList` — isso é a Task 8).

- [ ] **Step 7: Commit**

```bash
git add src/components/ItemList.jsx src/components/ItemList.test.jsx src/app/page.jsx
git commit -m "refactor: sobe o estado do filtro de tags de ItemList pra page.jsx"
```

---

## Task 8: `HistoryList` — filtra pela aba de categoria (incl. "Sem categoria") e pelo filtro de tags

**Files:**
- Modify: `src/components/HistoryList.jsx`
- Modify: `src/components/HistoryList.test.jsx`
- Modify: `src/app/page.jsx:120-127`

**Interfaces:**
- Consumes: `SEM_CATEGORIA_TAB` de `./ItemList` (produzido na Task 3); `tagsFiltro` do estado subido na Task 7.

- [ ] **Step 1: Ajustar os testes existentes e escrever os novos (devem falhar)**

Substituir o conteúdo inteiro de `src/components/HistoryList.test.jsx` por:

```js
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HistoryList } from "./HistoryList";
import { SEM_CATEGORIA_TAB } from "./ItemList";

const itemComprado = {
  id: "1",
  name: "Arroz",
  quantity: 1,
  categoria: "mercado",
  valorEstimado: null,
  checked: true,
  valorReal: 8.5,
  completedAt: new Date(2026, 6, 15).getTime(),
  updatedAt: new Date(2026, 6, 15).getTime(),
  createdAt: new Date(2026, 6, 15).getTime()
};

describe("HistoryList", () => {
  it("mostra mensagem quando não há itens comprados", () => {
    render(
      <HistoryList items={[]} categoriaAtiva="mercado" onToggle={() => {}} onEdit={() => {}} onRemove={() => {}} />
    );
    expect(screen.getByText(/nenhum item comprado ainda/i)).toBeInTheDocument();
  });

  it("agrupa itens comprados por mês e mostra o valor real", () => {
    render(
      <HistoryList
        items={[itemComprado]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText(/julho/i)).toBeInTheDocument();
    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.getByText(/R\$ 8,50/)).toBeInTheDocument();
  });

  it("permite desmarcar um item comprado", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(
      <HistoryList
        items={[itemComprado]}
        categoriaAtiva="mercado"
        onToggle={onToggle}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("1", { checked: false });
  });

  it("permite remover um item comprado", async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();

    render(
      <HistoryList
        items={[itemComprado]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={onRemove}
      />
    );
    await user.click(screen.getByRole("button", { name: /remover/i }));

    expect(onRemove).toHaveBeenCalledWith("1");
  });

  it("repassa categorias pro ItemRow, colorindo a quantidade certa", () => {
    const categorias = [{ slug: "mercado", nome: "Mercado", cor: "azul", ordem: 0 }];

    render(
      <HistoryList
        items={[itemComprado]}
        categorias={categorias}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText(/1 unidade/i).className).toMatch(/quantityAzul/);
  });

  it("repassa tags pro ItemRow, permitindo editar as tags de um item já comprado", async () => {
    const user = userEvent.setup();
    const tags = [{ slug: "promocao", nome: "Promoção" }];

    render(
      <HistoryList
        items={[{ ...itemComprado, tags: { promocao: true } }]}
        categoriaAtiva="mercado"
        tags={tags}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    await user.click(screen.getByRole("button", { name: /editar/i }));

    expect(screen.getByRole("button", { name: /promoção/i })).toHaveAttribute("aria-pressed", "true");
  });

  it("filtra o histórico pela categoria ativa, escondendo itens comprados de outras categorias", () => {
    const itemFarmacia = { ...itemComprado, id: "2", name: "Dipirona", categoria: "farmacia" };

    const { rerender } = render(
      <HistoryList
        items={[itemComprado, itemFarmacia]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );
    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.queryByText("Dipirona")).not.toBeInTheDocument();

    rerender(
      <HistoryList
        items={[itemComprado, itemFarmacia]}
        categoriaAtiva="farmacia"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );
    expect(screen.getByText("Dipirona")).toBeInTheDocument();
    expect(screen.queryByText("Arroz")).not.toBeInTheDocument();
  });

  it("aba 'Sem categoria' mostra itens comprados cuja categoria não existe mais", () => {
    const itemOrfaoComprado = { ...itemComprado, id: "3", name: "Zapato", categoria: "descontinuada" };
    const categorias = [{ slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 }];

    render(
      <HistoryList
        items={[itemComprado, itemOrfaoComprado]}
        categorias={categorias}
        categoriaAtiva={SEM_CATEGORIA_TAB}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText("Zapato")).toBeInTheDocument();
    expect(screen.queryByText("Arroz")).not.toBeInTheDocument();
  });

  it("respeita o filtro de tags (AND), igual à lista de itens abertos", () => {
    const itemComTag = { ...itemComprado, id: "2", name: "Sabonete", tags: { promocao: true } };

    render(
      <HistoryList
        items={[itemComprado, itemComTag]}
        categoriaAtiva="mercado"
        tagsFiltro={new Set(["promocao"])}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText("Sabonete")).toBeInTheDocument();
    expect(screen.queryByText("Arroz")).not.toBeInTheDocument();
  });

  it("mostra mensagem de filtro vazio (não 'nenhum comprado ainda') quando existe histórico mas nada bate com o filtro atual", () => {
    render(
      <HistoryList items={[itemComprado]} categoriaAtiva="farmacia" onToggle={() => {}} onEdit={() => {}} onRemove={() => {}} />
    );

    expect(screen.getByText(/nenhum item comprado nesse filtro/i)).toBeInTheDocument();
    expect(screen.queryByText(/nenhum item comprado ainda/i)).not.toBeInTheDocument();
  });
});
```

(Esse `});` final fecha o `describe("HistoryList", ...)` que envolve todos os 10 testes do arquivo — os 6 já existentes mais os 4 novos.)

- [ ] **Step 2: Rodar os testes e confirmar que falham**

Run: `npx vitest run src/components/HistoryList.test.jsx`
Expected: FAIL — `HistoryList` ainda mostra todos os itens comprados, sem filtrar por categoria/tags, e a mensagem de filtro vazio não existe.

- [ ] **Step 3: Implementar o filtro em `HistoryList.jsx`**

Substituir o conteúdo de `src/components/HistoryList.jsx` inteiro por:

```jsx
import { ItemRow } from "./ItemRow";
import { monthKeyFromTime, formatMonthLabel } from "../lib/itemHelpers";
import { SEM_CATEGORIA_TAB } from "./ItemList";
import styles from "./HistoryList.module.css";

export function HistoryList({
  items,
  categorias = [],
  categoriaAtiva,
  tagsFiltro = new Set(),
  tags = [],
  onToggle,
  onEdit,
  onRemove
}) {
  const pertenceAaba = (item) =>
    categoriaAtiva === SEM_CATEGORIA_TAB
      ? !categorias.some((categoria) => categoria.slug === item.categoria)
      : item.categoria === categoriaAtiva;

  const comprados = items
    .filter((item) => item.checked && pertenceAaba(item))
    .filter((item) => [...tagsFiltro].every((slug) => item.tags && item.tags[slug]));

  if (comprados.length === 0) {
    const existeHistoricoEmOutroFiltro = items.some((item) => item.checked);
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
  comprados.forEach((item) => {
    const chave = monthKeyFromTime(item.completedAt || item.updatedAt || item.createdAt);
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(item);
  });

  return (
    <div className={styles.wrap}>
      {[...grupos.entries()].map(([chave, itensDoMes]) => (
        <section key={chave} className={styles.monthGroup}>
          <h3 className={styles.monthTitle}>{formatMonthLabel(chave)}</h3>
          <ul className={styles.itemList}>
            {itensDoMes.map((item) => (
              <li key={item.id}>
                <ItemRow
                  item={item}
                  categorias={categorias}
                  tags={tags}
                  onToggle={onToggle}
                  onEdit={onEdit}
                  onRemove={onRemove}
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

- [ ] **Step 4: Ligar `categoriaAtiva` e `tagsFiltro` em `page.jsx`**

Trocar:

```jsx
          <HistoryList
            items={items}
            categorias={categorias}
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
            categorias={categorias}
            categoriaAtiva={categoriaAtiva}
            tagsFiltro={tagsFiltro}
            tags={tags}
            onToggle={(itemId, patch) => setItemPurchased(database, listId, itemId, patch)}
            onEdit={(itemId, details) => updateItemDetails(database, listId, itemId, details)}
            onRemove={(itemId) => removeItem(database, listId, itemId)}
          />
```

- [ ] **Step 5: Rodar a suíte completa e confirmar que passa**

Run: `npx vitest run`
Expected: PASS — sem regressão em nenhum arquivo.

- [ ] **Step 6: Commit**

```bash
git add src/components/HistoryList.jsx src/components/HistoryList.test.jsx src/app/page.jsx
git commit -m "feat: historico respeita a aba de categoria e o filtro de tags"
```

---

## Task 9: `BottomNav` — `position: fixed` em vez de `sticky`

**Files:**
- Modify: `src/components/BottomNav.module.css`
- Modify: `src/app/globals.css`

Sem teste automatizado — é uma mudança puramente visual/CSS (o projeto já trata classes de CSS Module como não-testáveis por conteúdo real de estilo em jsdom). A confirmação é manual, na Task 14.

- [ ] **Step 1: Trocar `position: sticky` por `fixed`**

Em `src/components/BottomNav.module.css`, trocar:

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
```

por:

```css
.wrap {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 10;
  display: flex;
  justify-content: space-around;
  background: var(--surface);
  border-top: 1px solid var(--tab-inactive-bg);
  padding: 10px 0;
  margin-top: 12px;
}
```

(`z-index: 10` fica abaixo do modal de confirmação de valor real, que usa `z-index: 20` em `ConfirmarValorRealModal.module.css` — a barra nunca cobre o balão.)

- [ ] **Step 2: Reservar espaço no `<main>` pra barra não cobrir conteúdo**

Em `src/app/globals.css`, trocar:

```css
.app {
  max-width: 720px;
  margin: 0 auto;
  padding: 24px 20px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}
```

por:

```css
.app {
  max-width: 720px;
  margin: 0 auto;
  padding: 24px 20px 84px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}
```

- [ ] **Step 3: Rodar a suíte completa e confirmar que não quebrou nada**

Run: `npx vitest run`
Expected: PASS — CSS não afeta os testes existentes (jsdom não computa layout real).

- [ ] **Step 4: Commit**

```bash
git add src/components/BottomNav.module.css src/app/globals.css
git commit -m "fix: BottomNav fica fixa no rodape mesmo em telas curtas"
```

---

## Task 10: Extrai `itemsPath` duplicado pra um módulo compartilhado

**Files:**
- Create: `src/lib/dbPaths.js`
- Create: `src/lib/dbPaths.test.js`
- Modify: `src/lib/itemsRepository.js:1,11-13`
- Modify: `src/lib/categoriesRepository.js:1,9-11`
- Modify: `src/lib/tagsRepository.js:1,9-11`

Escopo restrito ao que o achado descreve: só `itemsPath` está duplicado (existe idêntico nos 3 arquivos). `categoriesPath` (só em `categoriesRepository.js`) e `tagsPath` (só em `tagsRepository.js`) não são duplicados e continuam onde estão.

- [ ] **Step 1: Escrever o teste do novo módulo (falha porque o arquivo não existe)**

Criar `src/lib/dbPaths.test.js`:

```js
import { describe, it, expect } from "vitest";
import { itemsPath } from "./dbPaths";

describe("itemsPath", () => {
  it("monta o caminho de items da lista a partir do listId", () => {
    expect(itemsPath("compartilhada")).toBe("shopping-lists/compartilhada/items");
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx vitest run src/lib/dbPaths.test.js`
Expected: FAIL — `src/lib/dbPaths.js` não existe.

- [ ] **Step 3: Criar o módulo**

Criar `src/lib/dbPaths.js`:

```js
export function itemsPath(listId) {
  return `shopping-lists/${listId}/items`;
}
```

- [ ] **Step 4: Rodar o teste do módulo novo e confirmar que passa**

Run: `npx vitest run src/lib/dbPaths.test.js`
Expected: PASS

- [ ] **Step 5: Importar nos 3 repositórios, removendo a definição local**

Em `src/lib/itemsRepository.js`, trocar:

```js
import { ref, push, set, update, remove, onValue, get } from "firebase/database";
import {
  normalizeItem,
  normalizeCategoria,
  normalizeQuantity,
  normalizeText,
  normalizeValor,
  normalizeTags
} from "./itemHelpers";

function itemsPath(listId) {
  return `shopping-lists/${listId}/items`;
}
```

por:

```js
import { ref, push, set, update, remove, onValue, get } from "firebase/database";
import {
  normalizeItem,
  normalizeCategoria,
  normalizeQuantity,
  normalizeText,
  normalizeValor,
  normalizeTags
} from "./itemHelpers";
import { itemsPath } from "./dbPaths";
```

Em `src/lib/categoriesRepository.js`, trocar:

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
```

por:

```js
import { ref, set, update, get, onValue } from "firebase/database";
import { normalizeText } from "./itemHelpers";
import { CORES_PALETA, uniqueSlug } from "./categoryHelpers";
import { itemsPath } from "./dbPaths";

function categoriesPath(listId) {
  return `shopping-lists/${listId}/categories`;
}
```

Em `src/lib/tagsRepository.js`, trocar:

```js
import { ref, set, update, get, onValue } from "firebase/database";
import { normalizeText } from "./itemHelpers";
import { uniqueSlug } from "./tagHelpers";

function tagsPath(listId) {
  return `shopping-lists/${listId}/tags`;
}

function itemsPath(listId) {
  return `shopping-lists/${listId}/items`;
}
```

por:

```js
import { ref, set, update, get, onValue } from "firebase/database";
import { normalizeText } from "./itemHelpers";
import { uniqueSlug } from "./tagHelpers";
import { itemsPath } from "./dbPaths";

function tagsPath(listId) {
  return `shopping-lists/${listId}/tags`;
}
```

- [ ] **Step 6: Rodar a suíte completa e confirmar que passa**

Run: `npx vitest run`
Expected: PASS — comportamento idêntico, é refactor puro (as strings de path geradas continuam iguais).

- [ ] **Step 7: Commit**

```bash
git add src/lib/dbPaths.js src/lib/dbPaths.test.js src/lib/itemsRepository.js src/lib/categoriesRepository.js src/lib/tagsRepository.js
git commit -m "refactor: extrai itemsPath duplicado pra modulo compartilhado dbPaths"
```

---

## Task 11: Teste de `normalizeQuantity` com vírgula decimal

**Files:**
- Modify: `src/lib/itemHelpers.test.js` (dentro do `describe("normalizeQuantity", ...)`)

Documenta comportamento já existente e aceito — sem mudança de implementação.

- [ ] **Step 1: Escrever o teste**

Adicionar dentro do `describe("normalizeQuantity", ...)`, depois de `it("aceita valor válido", ...)`:

```js
  it("trunca no primeiro caractere não numérico quando a quantidade tem vírgula decimal (comportamento aceito, quantidade é sempre inteira)", () => {
    expect(normalizeQuantity("3,5")).toBe(3);
  });
```

- [ ] **Step 2: Rodar o teste e confirmar que passa (sem mudar implementação)**

Run: `npx vitest run src/lib/itemHelpers.test.js`
Expected: PASS — `Number.parseInt("3,5", 10)` já retorna `3` hoje; este teste só documenta esse comportamento.

- [ ] **Step 3: Commit**

```bash
git add src/lib/itemHelpers.test.js
git commit -m "test: documenta truncamento de normalizeQuantity com virgula decimal"
```

---

## Task 12: Teste direto de `valorGastoItem` com `valorReal === 0`

**Files:**
- Modify: `src/lib/dashboardHelpers.test.js` (dentro do `describe("valorGastoItem", ...)`, ainda exportada nesse ponto)

- [ ] **Step 1: Escrever o teste**

Adicionar dentro do `describe("valorGastoItem", ...)` (o mesmo bloco que a Task 1 já modificou), depois do teste de quantidade adicionado na Task 1:

```js
  it("trata valorReal igual a 0 como valor confirmado, não cai pro estimado", () => {
    expect(valorGastoItem({ valorReal: 0, valorEstimado: 50 })).toBe(0);
  });
```

- [ ] **Step 2: Rodar o teste e confirmar que passa (sem mudar implementação)**

Run: `npx vitest run src/lib/dashboardHelpers.test.js`
Expected: PASS — a fórmula da Task 1 já trata `valorReal === 0` como presente (checagem explícita `!== null && !== undefined`); este teste só fecha a lacuna de cobertura direta apontada pelo achado.

- [ ] **Step 3: Commit**

```bash
git add src/lib/dashboardHelpers.test.js
git commit -m "test: cobre valorGastoItem com valorReal igual a zero"
```

---

## Task 13: Remove o `export` de `valorGastoItem` e consolida os testes via `totalsPorMes`

**Files:**
- Modify: `src/lib/dashboardHelpers.js:3`
- Modify: `src/lib/dashboardHelpers.test.js`

Esta é a última task do grupo Dashboard — depois dela, `valorGastoItem` vira função interna do módulo, e todos os testes que hoje a chamam direto (originais + os adicionados nas Tasks 1 e 12) são substituídos por testes equivalentes via `totalsPorMes`.

- [ ] **Step 1: Deletar os dois blocos de teste que chamam `valorGastoItem` direto**

Em `src/lib/dashboardHelpers.test.js`:
1. Deletar o `describe("valorGastoItem", ...)` inteiro (o bloco original de 3 `it`s + o `it` de quantidade da Task 1 + o `it` de zero da Task 12 — 5 testes no total).
2. Deletar o `describe("valorGastoItem — paridade com o valor exibido na lista (ItemRow)", ...)` inteiro (adicionado na Task 1).

- [ ] **Step 2: Substituir pelos testes indiretos via `totalsPorMes`**

Adicionar, no lugar de onde os dois blocos deletados estavam (antes do `describe("deslocarMes", ...)`):

```js
describe("totalsPorMes — soma por item (valorGastoItem virou função interna, não exportada; cobre os casos que antes eram testados direto nela, inclusive a paridade com o valor exibido na lista)", () => {
  function totalDoItem(overrides) {
    const meses = totalsPorMes([itemComprado({ completedAt: new Date(2026, 6, 10).getTime(), ...overrides })], {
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
```

(`itemComprado` é a função helper já definida no arquivo, logo acima do `describe("totalsPorMes", ...)` original — continua no lugar, não precisa mexer nela.)

Atualizar a linha de import do topo do arquivo, removendo `valorGastoItem`:

```js
import { describe, it, expect } from "vitest";
import { deslocarMes, totalsPorMes, totalPorCategoria } from "./dashboardHelpers";
```

- [ ] **Step 3: Rodar os testes e confirmar que passam antes de tocar em produção**

Run: `npx vitest run src/lib/dashboardHelpers.test.js`
Expected: PASS — nesse ponto o teste já foi reescrito pra não depender mais de `valorGastoItem` importada diretamente (só usa `totalsPorMes`), mas a função ainda está exportada em `dashboardHelpers.js`, então nada quebrou ainda. Esta é uma task de refactor (não uma correção de bug): não existe um estado "vermelho" natural aqui — o Step 3 confirma que a reescrita dos testes por si só é válida, e o Step 5 confirma que remover o `export` (Step 4) não quebra nada, já que nada mais importa a função diretamente.

- [ ] **Step 4: Remover o `export` de `valorGastoItem`**

Em `src/lib/dashboardHelpers.js`, trocar:

```js
export function valorGastoItem(item) {
```

por:

```js
function valorGastoItem(item) {
```

- [ ] **Step 5: Rodar a suíte completa e confirmar que passa**

Run: `npx vitest run`
Expected: PASS — `dashboardHelpers.test.js` não importa mais `valorGastoItem` (só chama via `totalsPorMes`/`totalPorCategoria`, que continuam exportadas e a usam internamente), e nenhum outro arquivo do projeto importa `valorGastoItem` diretamente (confirmado no diagnóstico: só o próprio módulo e o teste antigo a chamavam).

- [ ] **Step 6: Commit**

```bash
git add src/lib/dashboardHelpers.js src/lib/dashboardHelpers.test.js
git commit -m "refactor: valorGastoItem vira funcao interna, testes migram pra totalsPorMes"
```

---

## Task 14: Verificação manual no navegador + revisão final de branch ✅ CONCLUÍDA (2026-07-30)

Sem código novo — esta task confirma no app de verdade (emulador) o que os testes automatizados não conseguem cobrir (CSS visual, gestos de arrastar, comportamento entre duas abas simulando dois dispositivos).

> **Fechamento 2026-07-30:** todos os 5 checks passaram (emulador, lista `verificacao-debug`). Checks 1/3/4 em 29/07; check 2 (reordenação concorrente) e 5 (regressão) em 30/07 — o 2 pelo Arthur (arrastar itens diferentes em duas abas, ordem dos dois sobrevive), o 5 por ele + passe automatizado de reforço via Claude-in-Chrome (filtro de tag AND na lista de abertos **e no histórico**; Dashboard total Jul/26 = R$ 43,50, quebra Farmácia 30 / Mercado 13,50). **Nenhum bug em nenhum cenário.** O único achado da verificação foi o bug do seletor do órfão (emenda 29/07 abaixo), já corrigido e commitado. **Debugging Pré-Deploy fechado → próximo item do roadmap: deploy na Netlify.**

> **Emenda 2026-07-29 (durante a Task 14):** a verificação dos checks 1 (item órfão) e 4 (BottomNav) foi feita numa sessão guiada com Claude-in-Chrome e **passou** — mas o check 1 revelou um **bug real** que o plano original não previa. O seletor de categoria de um item órfão abria mostrando a **primeira categoria válida** ("Mercado"), enquanto o estado interno ainda guardava a categoria morta; salvar sem tocar no seletor regravava a categoria inexistente e **mantinha o item órfão sem avisar** (a revisão de branch tinha classificado isso como "papercut: seletor em branco, aceitável" — mas na prática engana o usuário, o que anula a feature de resgate). **Correção adicionada** (decisão do Arthur via `AskUserQuestion`: "placeholder + trava"): em `ItemRow.jsx`, o `draftCategoria` inicia vazio quando a categoria do item não existe entre as `categorias`; o seletor ganha uma `<option value="" disabled>— escolha uma categoria —</option>` e o botão **Salvar fica `disabled` até uma categoria válida ser escolhida** (com guard no `handleSaveEdit` pra cobrir submit via Enter). 2 testes novos em `ItemRow.test.jsx` (agora 26/26). Três testes existentes que salvavam sem passar `categorias` foram atualizados pra passar a prop (o `ItemRow` real sempre a recebe do `ItemList`). Checks 2, 3 e 5 continuam pendentes (dependem de gestos/duas abas — só o Arthur). Fix commitado junto com esta atualização de docs.

- [ ] **Step 1: Confirmar que o dev server está no emulador, não em produção**

Antes de qualquer teste manual, checar que `.env.local` tem `NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true` e que o emulador está rodando (ver memória `project_lista_compras_dev_aponta_producao` do projeto pro comando rápido de checagem). **Não prosseguir sem confirmar isso.**

- [ ] **Step 2: Roteiro de verificação manual**

No navegador, contra o emulador:

1. **Item órfão (Important 2):** criar um item numa categoria, excluir essa categoria em outra aba/dispositivo simulado (ou diretamente no console do emulador, apagando a categoria via REST/UI do emulador) enquanto o item continua existindo com a categoria antiga. Confirmar: o item some da tela "Listas" normal, aparece na aba "Sem categoria", e reatribuí-lo a uma categoria válida (usando o novo seletor na edição) faz ele sair do fallback e voltar a aparecer na aba certa.
2. **Reordenação (Important 3):** abrir a mesma lista em duas abas do navegador, selecionar "Minha ordem" nas duas, arrastar itens **diferentes** em cada aba dentro de poucos segundos. Confirmar que a ordem de ambos os itens se mantém (não se apaga mutuamente) — diferente do comportamento antigo descrito no achado.
3. **Histórico com filtro (Minor 1):** com itens comprados em mais de uma categoria e com tags, selecionar uma aba de categoria e um filtro de tag na lista de abertos, e confirmar que o histórico logo abaixo respeita os dois (só mostra itens comprados da categoria/tag selecionada).
4. **BottomNav fixa (Minor 2):** abrir a tela "Mais" (conteúdo curto) e confirmar que a barra Listas | Dashboard | Mais fica colada no rodapé da janela, não flutuando no meio como antes.
5. **Regressão geral:** confirmar que os fluxos já validados em sessões anteriores continuam funcionando — adicionar/editar/remover item, marcar como comprado com confirmação de valor real, CRUD de categorias/tags, filtro de tags AND na lista de abertos, Dashboard.

- [ ] **Step 3: Rodar a suíte completa uma última vez**

Run: `npx vitest run`
Expected: PASS — 100%, sem nenhuma regressão.

- [ ] **Step 4: Revisão final de branch**

Seguir `superpowers:finishing-a-development-branch` — revisão de código da branch inteira antes de decidir merge/PR.
