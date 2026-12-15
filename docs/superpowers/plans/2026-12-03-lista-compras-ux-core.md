# Lista de Compras — UX Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remover o balão de preço ao marcar como comprado (e o código morto que ele deixa), dar uma rede de segurança de "desfazer" a apagar item da lista ativa, mostrar tags na visualização normal do item, permitir categoria opcional por tag, e reorganizar o bloco do item em duas linhas sem divisor.

**Architecture:** Mudanças concentradas em `ItemRow.jsx` (comportamento de marcar/apagar, layout, tags visíveis), `tagsRepository.js`/`categoriesRepository.js` (campo `categorias` na tag, com limpeza ao excluir categoria), `TagManager.jsx`/`MoreMenu.jsx` (UI pra marcar a categoria da tag), e `page.jsx` (remove o wiring do balão morto, adiciona a fila de "desfazer" num componente novo `RemocoesPendentes`). Nenhuma mudança de schema exige migração — `categorias` ausente numa tag já existente significa "universal", mesmo default de hoje.

**Tech Stack:** Next.js (App Router) + React, JavaScript puro, Firebase Realtime Database, Vitest + React Testing Library + Firebase Local Emulator Suite.

**Spec:** `docs/superpowers/specs/2026-12-03-lista-compras-ux-core-design.md`

## Global Constraints

- Aditivo — nenhuma feature existente pode regredir.
- Lista é compartilhada em tempo real entre dispositivos — nenhum estado "pendente" novo é sincronizado via Firebase (fila de desfazer é só estado local de `page.jsx`).
- Seguir o sistema visual já estabelecido (`docs/superpowers/specs/2026-07-19-lista-compras-design-visual.md` e emendas) — sem linha divisória entre as duas linhas do item (decisão explícita do Arthur).
- Remoção no Histórico (`HistoryList`) não ganha desfazer — continua chamando `removeItem`/`removeCompra` direto.
- Fluxo de adicionar item (`ItemForm.jsx`) não muda — inclusive o seletor de tags ali continua sem filtro por categoria.
- `npx vitest run` na suíte inteira trava neste ambiente — rodar em lotes de ≤6 arquivos.
- Testes de repositório rodam contra o emulador Firebase (`127.0.0.1:9000`) — confirmar que `npm run emulators` está de pé antes das Tasks 2 e 3.

## Review Focus

- Duas remoções em sequência rápida na lista ativa não podem perder a segunda "desfazer" silenciosamente ao apagar a primeira — cada remoção tem seu próprio aviso e temporizador. (Task 13)
- Excluir uma categoria que nenhuma tag usa como filtro não deve quebrar nem criar entradas vazias. (Task 3)
- Uma tag marcada em 2+ categorias, ao perder só uma delas (categoria excluída), continua restrita às categorias que sobraram — não reverte pra universal enquanto ainda tiver alguma marcação. (Task 3)
- Clicar em "Desfazer" depois do aviso já ter expirado (4s+) não deve ser possível nem quebrar nada — o botão já não existe mais na tela nesse ponto. (Task 13)
- Trocar a categoria no formulário de edição de um item, com uma tag já marcada que não é mais listada pro filtro da nova categoria, não pode perder essa marcação ao salvar — ela só fica temporariamente fora da lista visível. (Task 7)

---

## Task 1: `TagChip.jsx` — variante só de exibição

**Files:**
- Modify: `src/components/TagChip.jsx`
- Test: `src/components/TagChip.test.jsx`

**Interfaces:**
- Produces: `TagChip({ tag, selected, onToggle, somenteExibicao = false })`. Quando `somenteExibicao` é `true`, renderiza um `<span>` com a classe `chipSelected` (não clicável, sem o pontinho, ignora `selected`/`onToggle`). Usado pela Task 6 (tags visíveis no item) sem precisar de `onToggle`.

- [ ] **Step 1: Escrever o teste que falha**

```jsx
it("renderiza como span não clicável quando somenteExibicao é true", () => {
  render(<TagChip tag={tag} somenteExibicao />);
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.getByText("Hortifruti")).toBeInTheDocument();
  expect(screen.getByText("Hortifruti").tagName).toBe("SPAN");
});

it("não mostra o pontinho na variante somenteExibicao", () => {
  render(<TagChip tag={tag} somenteExibicao />);
  expect(document.querySelector('[class*="dot"]')).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/TagChip.test.jsx`
Expected: FAIL — `somenteExibicao` ainda não existe.

- [ ] **Step 3: Implementar**

Em `TagChip.jsx`: se `somenteExibicao`, retorna `<span className={styles.chipSelected}>{tag.nome}</span>` antes de qualquer outra lógica. Comportamento existente (botão clicável) fica inalterado quando `somenteExibicao` é `false`/omitido.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/TagChip.test.jsx`
Expected: PASS em todos os testes (os 5 já existentes + os 2 novos).

- [ ] **Step 5: Commit**

```bash
git add src/components/TagChip.jsx src/components/TagChip.test.jsx
git commit -m "feat: TagChip ganha variante somenteExibicao (não clicável)"
```

---

## Task 2: `tagsRepository.js` — campo `categorias` na tag

**Files:**
- Modify: `src/lib/tagsRepository.js`
- Test: `src/lib/tagsRepository.test.js`

**Interfaces:**
- Consumes: nada novo.
- Produces: `tagsPath(listId)` (exportada, antes era privada — Task 3 importa). `normalizeTag` passa a incluir `categorias` (objeto `{slug: true}`, default `{}`). `addTag(database, listId, { nome, tagsExistentes, categorias })` — `categorias` agora opcional, default `{}`. Nova função `setTagCategorias(database, listId, slug, categorias)` — grava o objeto `categorias` inteiro na tag (substitui, não faz merge). Usada pela Task 8 (TagManager) e Task 11 (wiring em `page.jsx`).

- [ ] **Step 1: Confirmar que o emulador está rodando**

Run: `netstat -ano | grep :9000` — se vazio, rodar `npm run emulators` em outro terminal.

- [ ] **Step 2: Escrever os testes que falham**

```js
describe("addTag com categorias", () => {
  it("grava categorias quando informado", async () => {
    await addTag(database, "teste-vitest", {
      nome: "Hortifruti",
      tagsExistentes: [],
      categorias: { mercado: true }
    });
    const tags = await pegarTags();
    expect(tags).toEqual([{ slug: "hortifruti", nome: "Hortifruti", categorias: { mercado: true } }]);
  });

  it("categorias ausente vira objeto vazio (universal)", async () => {
    await addTag(database, "teste-vitest", { nome: "Promoção", tagsExistentes: [] });
    const tags = await pegarTags();
    expect(tags).toEqual([{ slug: "promocao", nome: "Promoção", categorias: {} }]);
  });
});

describe("setTagCategorias", () => {
  it("substitui o conjunto de categorias de uma tag existente", async () => {
    await addTag(database, "teste-vitest", { nome: "Hortifruti", tagsExistentes: [], categorias: { mercado: true } });

    await setTagCategorias(database, "teste-vitest", "hortifruti", { mercado: true, farmacia: true });

    const tags = await pegarTags();
    expect(tags[0].categorias).toEqual({ mercado: true, farmacia: true });
  });

  it("aceita objeto vazio pra voltar a ser universal", async () => {
    await addTag(database, "teste-vitest", { nome: "Hortifruti", tagsExistentes: [], categorias: { mercado: true } });

    await setTagCategorias(database, "teste-vitest", "hortifruti", {});

    const tags = await pegarTags();
    expect(tags[0].categorias).toEqual({});
  });
});
```

Também ajustar as 3 asserções existentes em `tagsRepository.test.js` que hoje esperam `{ slug, nome }` sem `categorias` — passam a esperar `categorias: {}` incluído (ex.: `expect(tags).toEqual([{ slug: "hortifruti", nome: "Hortifruti" }]);` → acrescentar `categorias: {}`).

- [ ] **Step 3: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/tagsRepository.test.js`
Expected: FAIL — `setTagCategorias` não existe; testes de `categorias` não batem.

- [ ] **Step 4: Implementar**

Em `tagsRepository.js`:
```js
export function tagsPath(listId) { ... }  // remove "function" privada, adiciona export
```
`normalizeTag`: acrescenta `categorias: value.categorias && typeof value.categorias === "object" ? Object.fromEntries(Object.entries(value.categorias).filter(([, marcado]) => marcado === true)) : {}`.
`addTag`: parâmetro `categorias` opcional (default `{}`), grava junto no `set()`.
```js
export async function setTagCategorias(database, listId, slug, categorias) {
  await update(ref(database, `${tagsPath(listId)}/${slug}`), { categorias });
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/tagsRepository.test.js`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/lib/tagsRepository.js src/lib/tagsRepository.test.js
git commit -m "feat: tags ganham categorias opcionais (filtro por categoria)"
```

---

## Task 3: `categoriesRepository.js` — excluir categoria limpa `categorias` das tags

**Files:**
- Modify: `src/lib/categoriesRepository.js`
- Test: `src/lib/categoriesRepository.test.js`

**Interfaces:**
- Consumes: `tagsPath` (Task 2, exportada de `tagsRepository.js`).
- Produces: `deleteCategoryWithItems` passa a também remover a categoria excluída da lista `categorias` de qualquer tag que a tivesse marcada. Assinatura inalterada.

- [ ] **Step 1: Escrever os testes que falham**

```js
describe("deleteCategoryWithItems e tags", () => {
  it("remove a categoria excluída da lista de categorias de uma tag marcada nela", async () => {
    await set(ref(database, "shopping-lists/teste-vitest/tags/hortifruti"), {
      nome: "Hortifruti",
      categorias: { mercado: true, farmacia: true }
    });

    await deleteCategoryWithItems(database, "teste-vitest", "mercado");

    const snapshot = await get(ref(database, "shopping-lists/teste-vitest/tags/hortifruti/categorias"));
    expect(snapshot.val()).toEqual({ farmacia: true });
  });

  it("tag que fica sem nenhuma categoria marcada volta a ser universal (objeto vazio), não quebra", async () => {
    await set(ref(database, "shopping-lists/teste-vitest/tags/sazonal"), {
      nome: "Sazonal",
      categorias: { farmacia: true }
    });

    await deleteCategoryWithItems(database, "teste-vitest", "farmacia");

    const snapshot = await get(ref(database, "shopping-lists/teste-vitest/tags/sazonal/categorias"));
    expect(snapshot.val()).toEqual({});
  });

  it("não afeta tags que não tinham a categoria excluída marcada", async () => {
    await set(ref(database, "shopping-lists/teste-vitest/tags/promocao"), { nome: "Promoção", categorias: {} });

    await deleteCategoryWithItems(database, "teste-vitest", "mercado");

    const snapshot = await get(ref(database, "shopping-lists/teste-vitest/tags/promocao/categorias"));
    expect(snapshot.val()).toEqual({});
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/categoriesRepository.test.js`
Expected: FAIL — a categoria excluída continua marcada nas tags.

- [ ] **Step 3: Implementar**

Em `categoriesRepository.js`, importar `tagsPath` de `./tagsRepository`. Em `deleteCategoryWithItems`, além da leitura de `items` já existente, ler também `tagsPath(listId)` e, pra cada tag cujo `categorias` tenha `[slug]: true`, incluir `updates[\`${tagsPath(listId)}/${tagSlug}/categorias/${slug}\`] = null` no mesmo `update()` atômico já usado pra itens/categoria.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/categoriesRepository.test.js`
Expected: PASS em todos os testes (os já existentes + os 3 novos).

- [ ] **Step 5: Commit**

```bash
git add src/lib/categoriesRepository.js src/lib/categoriesRepository.test.js
git commit -m "fix: excluir categoria tambem limpa ela das categorias de tags"
```

---

## Task 4: `ItemRow.jsx` — remove o balão de confirmação e a janela de reconfirmação

**Files:**
- Modify: `src/components/ItemRow.jsx`
- Test: `src/components/ItemRow.test.jsx`

**Interfaces:**
- Consumes: nada novo.
- Produces: `ItemRow` deixa de ter a prop `onPedirConfirmacao` e a constante `JANELA_RECONFIRMACAO_MS`. `handleToggle`, ao marcar como comprado, sempre chama só `onToggle(item.id, { checked: true })` (nunca mais inclui `valorReal` nem consulta a idade de `updatedAt`). Comportamento de desmarcar/reciclar (`JANELA_RECICLAGEM_MS`) inalterado.

- [ ] **Step 1: Remover/ajustar os testes que ficam obsoletos**

Em `ItemRow.test.jsx`, remover os 3 testes que hoje cobrem `onPedirConfirmacao`/`JANELA_RECONFIRMACAO_MS` (os de nomes "marca como comprado na hora e pede confirmação...", "mantém o valor real e não pede confirmação...", "apaga o valor real antigo e pede confirmação de novo..."). Adicionar no lugar:

```jsx
it("marca como comprado chamando só onToggle, sem tocar em valorReal", async () => {
  const user = userEvent.setup();
  const onToggle = vi.fn();

  render(<ItemRow item={baseItem} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} />);
  await user.click(screen.getByRole("checkbox"));

  expect(onToggle).toHaveBeenCalledWith("abc123", { checked: true });
});

it("marcar como comprado não renderiza nenhum balão de confirmação", async () => {
  const user = userEvent.setup();
  render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />);
  await user.click(screen.getByRole("checkbox"));
  expect(screen.queryByText(/quanto pagou/i)).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: FAIL — `handleToggle` ainda envia `valorReal: null` e chama `onPedirConfirmacao`.

- [ ] **Step 3: Implementar**

Em `ItemRow.jsx`: remove a constante `JANELA_RECONFIRMACAO_MS`, a prop `onPedirConfirmacao` (e seu default), e o bloco `valorAindaValido`/chamada a `onPedirConfirmacao` dentro de `handleToggle`. O branch `if (checked)` passa a ser só `onToggle(item.id, { checked: true }); return;` (ou equivalente sem o `return` cedo, mantendo a estrutura legível).

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: PASS (testes de reciclagem/desmarcar continuam passando inalterados).

- [ ] **Step 5: Commit**

```bash
git add src/components/ItemRow.jsx src/components/ItemRow.test.jsx
git commit -m "feat: marcar como comprado nao abre mais balao de confirmacao de valor"
```

---

## Task 5: `ItemRow.jsx` — remove o pontinho de valor pendente

**Files:**
- Modify: `src/components/ItemRow.jsx`
- Modify: `src/components/ItemRow.module.css`
- Test: `src/components/ItemRow.test.jsx`

**Interfaces:**
- Produces: `ItemRow` não calcula nem renderiza mais `valorPendente`. O selo de preço mostra `valorReal` (se houver) ou `valorEstimado × quantity` (se houver), sem indicador extra — mesma lógica de `valorExibido` de hoje.

- [ ] **Step 1: Remover/ajustar os testes que ficam obsoletos**

Em `ItemRow.test.jsx`, remover os 5 testes que hoje cobrem o pontinho (nomes contendo "pontinho"). O teste "mostra o pontinho (sozinho, sem preço)..." verificava também que nenhum `R$` aparece sem valor — substituir por:

```jsx
it("item comprado sem valor real nem estimado não mostra selo de preço nenhum", () => {
  render(
    <ItemRow
      item={{ ...baseItem, checked: true, valorEstimado: null, valorReal: null }}
      onToggle={vi.fn()}
      onEdit={vi.fn()}
      onRemove={vi.fn()}
    />
  );
  expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
  expect(document.querySelector('[class*="valorPendente"]')).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: FAIL — o pontinho ainda é renderizado nos casos antigos.

- [ ] **Step 3: Implementar**

Em `ItemRow.jsx`: remove `valorRealPresente`, `valorConfirmado`, `valorPendente` e o `<span className={styles.valorPendente} ...>` dentro do `priceBadge`. O `priceBadge` passa a renderizar só `{valorLabel}` (mantendo a condição `{valorLabel && <span className={styles.priceBadge}>{valorLabel}</span>}`). Em `ItemRow.module.css`, remover a classe `.valorPendente` (não tem mais chamador).

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/ItemRow.jsx src/components/ItemRow.module.css src/components/ItemRow.test.jsx
git commit -m "feat: remove o pontinho de valor pendente (virou ruido sem o balao)"
```

---

## Task 6: `ItemRow.jsx` — layout de duas linhas sempre, com tags visíveis

**Files:**
- Modify: `src/components/ItemRow.jsx`
- Modify: `src/components/ItemRow.module.css`
- Test: `src/components/ItemRow.test.jsx`

**Interfaces:**
- Consumes: `TagChip({ tag, somenteExibicao: true })` (Task 1).
- Produces: a visualização normal (não-edição) do item vira duas linhas sempre (não só abaixo de 600px): linha de cima com checkbox+nome+quantidade+preço; linha de baixo com chips de tag (se houver) + botões Editar/Remover. Sem linha divisória entre as duas.

- [ ] **Step 1: Escrever os testes que falham**

```jsx
it("mostra os chips de tag do item na visualização normal, não clicáveis", () => {
  const tags = [
    { slug: "hortifruti", nome: "Hortifruti" },
    { slug: "promocao", nome: "Promoção" }
  ];
  render(
    <ItemRow
      item={{ ...baseItem, tags: { hortifruti: true } }}
      tags={tags}
      onToggle={vi.fn()}
      onEdit={vi.fn()}
      onRemove={vi.fn()}
    />
  );

  expect(screen.getByText("Hortifruti")).toBeInTheDocument();
  expect(screen.queryByText("Promoção")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /hortifruti/i })).not.toBeInTheDocument();
});

it("não renderiza a linha de tags quando o item não tem nenhuma", () => {
  render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />);
  expect(document.querySelector('[class*="tagsDisplay"]')).not.toBeInTheDocument();
});

```

(Sem divisória entre as linhas não tem um teste automatizado dedicado — CSS Modules não carregam estilo real neste setup de Vitest/jsdom, então uma asserção de `getComputedStyle` não verificaria nada de verdade. Confirmar visualmente faz parte do checklist manual da Task 14.)

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: FAIL — tags não aparecem fora da edição; classes `tagsDisplay`/`rowBottom` não existem.

- [ ] **Step 3: Implementar**

Em `ItemRow.jsx`, reestrutura o retorno não-edição em dois wrappers — `<div className={styles.rowTop}>` (checkbox, drag handle se houver, `itemCopy`, `priceBadge`) e `<div className={styles.rowBottom}>` (tags à esquerda via `item.tags` mapeado contra a prop `tags` pra achar `.nome`, usando `<TagChip somenteExibicao />`; `rowActions` à direita, inalterado). Em `ItemRow.module.css`: `.itemRow` vira `display: flex; flex-direction: column; gap: 8px` (substitui o grid de 3 colunas); remove **só o primeiro** bloco `@media (max-width: 600px)` — o que contém `.itemRow`, `.itemRowDraggable` e `.rowMeta` (não precisa mais, a estrutura já é sempre de 2 linhas). **Não tocar no segundo bloco `@media (max-width: 600px)` do arquivo, mais abaixo** — esse é do `.editForm`/`.fieldName`, de um formulário diferente, fora do escopo desta task. `.rowTop` recebe o `display:flex; align-items:center; gap:12px` que `.itemRow` tinha; `.rowBottom` é `display:flex; justify-content:space-between; align-items:center; gap:8px` — sem `border` nenhuma; nova classe `.tagsDisplay` (`display:flex; flex-wrap:wrap; gap:6px`).

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/ItemRow.jsx src/components/ItemRow.module.css src/components/ItemRow.test.jsx
git commit -m "feat: item vira duas linhas sempre, com tags visiveis na linha de baixo"
```

---

## Task 7: `ItemRow.jsx` — filtro de categoria no seletor de tags da edição

**Files:**
- Modify: `src/components/ItemRow.jsx`
- Test: `src/components/ItemRow.test.jsx`

**Interfaces:**
- Consumes: `tag.categorias` (objeto `{slug: true}`, Task 2).
- Produces: no formulário de edição, o seletor de tags só lista tags cujo `categorias` esteja vazio (universal) ou contenha `draftCategoria` marcado. Reativo a troca de categoria no mesmo formulário.

- [ ] **Step 1: Escrever os testes que falham**

```jsx
it("esconde do seletor uma tag restrita a outra categoria", async () => {
  const user = userEvent.setup();
  const tags = [
    { slug: "hortifruti", nome: "Hortifruti", categorias: { mercado: true } },
    { slug: "generica", nome: "Genérica", categorias: {} }
  ];
  const categorias = [
    { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
    { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
  ];

  render(
    <ItemRow
      item={{ ...baseItem, categoria: "farmacia" }}
      categorias={categorias}
      tags={tags}
      onToggle={vi.fn()}
      onEdit={vi.fn()}
      onRemove={vi.fn()}
    />
  );
  await user.click(screen.getByRole("button", { name: /editar/i }));

  expect(screen.queryByRole("button", { name: /hortifruti/i })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /genérica/i })).toBeInTheDocument();
});

it("atualiza o seletor de tags ao trocar a categoria no mesmo formulário", async () => {
  const user = userEvent.setup();
  const tags = [{ slug: "hortifruti", nome: "Hortifruti", categorias: { mercado: true } }];
  const categorias = [
    { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
    { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
  ];

  render(
    <ItemRow item={baseItem} categorias={categorias} tags={tags} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />
  );
  await user.click(screen.getByRole("button", { name: /editar/i }));
  expect(screen.getByRole("button", { name: /hortifruti/i })).toBeInTheDocument();

  await user.selectOptions(screen.getByLabelText(/editar categoria/i), "farmacia");
  expect(screen.queryByRole("button", { name: /hortifruti/i })).not.toBeInTheDocument();
});

it("salva uma tag já marcada mesmo que ela tenha saído do filtro depois da troca de categoria", async () => {
  const user = userEvent.setup();
  const onEdit = vi.fn();
  const tags = [{ slug: "hortifruti", nome: "Hortifruti", categorias: { mercado: true } }];
  const categorias = [
    { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
    { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
  ];

  render(
    <ItemRow
      item={{ ...baseItem, tags: { hortifruti: true } }}
      categorias={categorias}
      tags={tags}
      onToggle={vi.fn()}
      onEdit={onEdit}
      onRemove={vi.fn()}
    />
  );
  await user.click(screen.getByRole("button", { name: /editar/i }));
  await user.selectOptions(screen.getByLabelText(/editar categoria/i), "farmacia");
  await user.click(screen.getByRole("button", { name: /salvar edição/i }));

  expect(onEdit).toHaveBeenCalledWith(
    "abc123",
    expect.objectContaining({ categoria: "farmacia", tags: { hortifruti: true } })
  );
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: FAIL — hoje o seletor mostra todas as tags, sem filtro.

- [ ] **Step 3: Implementar**

Em `ItemRow.jsx`, dentro do bloco `isEditing`, computar `tagsVisiveis = tags.filter((tag) => !tag.categorias || Object.keys(tag.categorias).length === 0 || tag.categorias[draftCategoria])` e usar `tagsVisiveis` (em vez de `tags`) na condição `{tags.length > 0 && ...}`/`.map`. **Importante:** `draftTags` (o estado de marcação) não é filtrado — continua guardando qualquer slug marcado, mesmo que ele saia de `tagsVisiveis` depois de trocar a categoria; `handleSaveEdit` já usa `draftTags` inteiro, sem passar por `tagsVisiveis`.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/ItemRow.jsx src/components/ItemRow.test.jsx
git commit -m "feat: seletor de tags na edicao filtra por categoria"
```

---

## Task 8: `TagManager.jsx` — categoria opcional ao criar/editar uma tag

**Files:**
- Modify: `src/components/TagManager.jsx`
- Test: `src/components/TagManager.test.jsx`

**Interfaces:**
- Consumes: `categorias` (array `{slug, nome, cor, ordem}`, já usada em `CategoryManager`).
- Produces: `TagManager({ tags, categorias, onAdd, onRename, onDelete, onSetCategorias })`. `onAdd` passa a ser chamado com `{ nome, categorias }` (objeto `{slug: true}` dos checkboxes marcados no formulário de criação, `{}` se nenhum marcado). Nova prop `onSetCategorias(slug, categorias)`, chamada pela nova ação "Categorias" de cada tag.

- [ ] **Step 1: Escrever os testes que falham**

```jsx
const categorias = [
  { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
  { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
];

it("cria uma tag sem marcar categoria nenhuma envia categorias vazio", async () => {
  const user = userEvent.setup();
  const onAdd = vi.fn();
  render(<TagManager tags={tags} categorias={categorias} onAdd={onAdd} onRename={vi.fn()} onDelete={vi.fn()} onSetCategorias={vi.fn()} />);

  await user.type(screen.getByLabelText(/nome da nova tag/i), "Limpeza");
  await user.click(screen.getByRole("button", { name: /\+ nova tag/i }));

  expect(onAdd).toHaveBeenCalledWith({ nome: "Limpeza", categorias: {} });
});

it("cria uma tag marcando categorias envia o objeto marcado", async () => {
  const user = userEvent.setup();
  const onAdd = vi.fn();
  render(<TagManager tags={tags} categorias={categorias} onAdd={onAdd} onRename={vi.fn()} onDelete={vi.fn()} onSetCategorias={vi.fn()} />);

  await user.type(screen.getByLabelText(/nome da nova tag/i), "Frutas");
  await user.click(screen.getByLabelText(/^mercado$/i));
  await user.click(screen.getByRole("button", { name: /\+ nova tag/i }));

  expect(onAdd).toHaveBeenCalledWith({ nome: "Frutas", categorias: { mercado: true } });
});

it("abre e salva as categorias de uma tag existente, sem alterar o nome", async () => {
  const user = userEvent.setup();
  const onSetCategorias = vi.fn();
  render(<TagManager tags={tags} categorias={categorias} onAdd={vi.fn()} onRename={vi.fn()} onDelete={vi.fn()} onSetCategorias={onSetCategorias} />);

  await user.click(screen.getByRole("button", { name: /categorias de hortifruti/i }));
  await user.click(screen.getByLabelText(/^farmácia$/i));
  await user.click(screen.getByRole("button", { name: /salvar categorias/i }));

  expect(onSetCategorias).toHaveBeenCalledWith("hortifruti", { farmacia: true });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/TagManager.test.jsx`
Expected: FAIL — `onAdd` ainda manda só `{ nome }`; não existe botão "Categorias de ...".

- [ ] **Step 3: Implementar**

Em `TagManager.jsx`: novo estado `categoriasMarcadas` (Set) pro formulário de criação — uma checkbox por `categorias`, `aria-label` igual ao `nome` da categoria (ex. `<label>Mercado<input type="checkbox" .../></label>`, com `aria-label` explícito pra bater com o teste). `handleAdd` passa `categorias: Object.fromEntries([...categoriasMarcadas].map((slug) => [slug, true]))` pro `onAdd`. Novo estado `editandoCategoriasSlug` + `categoriasEditadas` (Set) — ação nova por tag, `aria-label={\`Categorias de ${tag.nome}\`}`, que abre o mesmo conjunto de checkboxes (pré-marcado com `tag.categorias` atual) e um botão "Salvar categorias" chamando `onSetCategorias(tag.slug, Object.fromEntries([...categoriasEditadas].map((slug) => [slug, true])))`.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/TagManager.test.jsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/TagManager.jsx src/components/TagManager.test.jsx
git commit -m "feat: TagManager ganha categoria opcional ao criar/editar tag"
```

---

## Task 9: `MoreMenu.jsx` — wiring de categorias pra `TagManager`

**Files:**
- Modify: `src/components/MoreMenu.jsx`
- Test: `src/components/MoreMenu.test.jsx`

**Interfaces:**
- Consumes: `TagManager` (Task 8).
- Produces: `MoreMenu` ganha a prop `onSetTagCategorias`, repassada direto pra `TagManager.onSetCategorias`. `categorias` (já recebida, usada em `CategoryManager`) passa a ser repassada também pra `TagManager`.

- [ ] **Step 1: Escrever o teste que falha**

```jsx
it("repassa categorias e onSetTagCategorias pro TagManager", async () => {
  const user = userEvent.setup();
  const onSetTagCategorias = vi.fn();
  render(
    <MoreMenu
      categorias={[{ slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 }]}
      itemCountPorCategoria={{}}
      tags={[{ slug: "hortifruti", nome: "Hortifruti", categorias: {} }]}
      onAddTag={vi.fn()}
      onRenameTag={vi.fn()}
      onDeleteTag={vi.fn()}
      onSetTagCategorias={onSetTagCategorias}
    />
  );

  await user.click(screen.getByRole("button", { name: /^tags$/i }));
  await user.click(screen.getByRole("button", { name: /categorias de hortifruti/i }));
  await user.click(screen.getByLabelText(/^mercado$/i));
  await user.click(screen.getByRole("button", { name: /salvar categorias/i }));

  expect(onSetTagCategorias).toHaveBeenCalledWith("hortifruti", { mercado: true });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/MoreMenu.test.jsx`
Expected: FAIL — `TagManager` não recebe `categorias`/`onSetCategorias`.

- [ ] **Step 3: Implementar**

Em `MoreMenu.jsx`: no bloco `secao === "tags"`, passar `categorias={categorias}` e `onSetCategorias={onSetTagCategorias}` pro `<TagManager>`. Acrescentar `onSetTagCategorias` na assinatura de `MoreMenu`.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/MoreMenu.test.jsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/MoreMenu.jsx src/components/MoreMenu.test.jsx
git commit -m "feat: MoreMenu liga categorias e onSetTagCategorias no TagManager"
```

---

## Task 10: `page.jsx` — remove o balão de confirmação morto

**Files:**
- Modify: `src/app/page.jsx`
- Modify: `src/app/page.test.jsx`
- Delete: `src/components/ConfirmarValorRealModal.jsx`
- Delete: `src/components/ConfirmarValorRealModal.test.jsx`
- Delete: `src/components/ConfirmarValorRealModal.module.css`

**Interfaces:**
- Consumes: `ItemRow`/`ItemList` sem `onPedirConfirmacao` (Task 4).
- Produces: `page.jsx` sem o estado `itemConfirmando`, sem a prop `onPedirConfirmacao` no `ItemList`, sem o import/render do modal.

- [ ] **Step 1: Remover o describe block obsoleto**

Em `page.test.jsx`, remover o `describe("Page — confirmação de valor real sobrevive ao item ir pro histórico", ...)` inteiro (3 testes, cobrem o balão que deixa de existir).

- [ ] **Step 2: Rodar e confirmar que a suíte de page ainda passa sem esse describe**

Run: `npx vitest run src/app/page.test.jsx`
Expected: PASS (os testes restantes não dependiam do balão).

- [ ] **Step 3: Implementar a remoção**

Em `page.jsx`: remove o import de `ConfirmarValorRealModal`, o estado `itemConfirmando`/`setItemConfirmando`, a prop `onPedirConfirmacao={setItemConfirmando}` do `ItemList`, e o bloco `{itemConfirmando && <ConfirmarValorRealModal .../>}`. Deletar os 3 arquivos do componente (`.jsx`, `.test.jsx`, `.module.css`) — sem chamador depois desta mudança.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/app/page.test.jsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A src/app/page.jsx src/app/page.test.jsx src/components/ConfirmarValorRealModal.jsx src/components/ConfirmarValorRealModal.test.jsx src/components/ConfirmarValorRealModal.module.css
git commit -m "feat: remove ConfirmarValorRealModal e o wiring morto em page.jsx"
```

---

## Task 11: `page.jsx` — wiring de categorias de tag

**Files:**
- Modify: `src/app/page.jsx`
- Modify: `src/app/page.test.jsx`

**Interfaces:**
- Consumes: `addTag(database, listId, { nome, categorias, tagsExistentes })`, `setTagCategorias(database, listId, slug, categorias)` (Task 2); `MoreMenu.onSetTagCategorias` (Task 9).
- Produces: `MoreMenu` em `page.jsx` recebe `onAddTag` repassando `categorias`, e a nova prop `onSetTagCategorias`.

- [ ] **Step 1: Escrever o teste que falha**

No mock de `../lib/tagsRepository` em `page.test.jsx`, acrescentar `setTagCategorias: vi.fn()`. Novo teste:

```jsx
it("MoreMenu aciona setTagCategorias ao salvar categorias de uma tag", async () => {
  const user = userEvent.setup();
  await renderPagina();
  empurrarCategorias();
  empurrarItems([]);

  await user.click(screen.getByRole("button", { name: /mais/i }));
  await user.click(screen.getByRole("button", { name: /^tags$/i }));
  await user.type(screen.getByLabelText(/nome da nova tag/i), "Hortifruti");
  await user.click(screen.getByRole("button", { name: /\+ nova tag/i }));

  expect(addTag).toHaveBeenCalledWith({}, "lista-teste", {
    nome: "Hortifruti",
    categorias: {},
    tagsExistentes: []
  });
});
```

(Ajustar o import/mock de `addTag` em `page.test.jsx` pra poder espioná-lo, seguindo o mesmo padrão já usado pra `setItemPurchased`.)

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/app/page.test.jsx`
Expected: FAIL — `addTag` hoje é chamado sem `categorias`.

- [ ] **Step 3: Implementar**

Em `page.jsx`: importar `setTagCategorias` de `../lib/tagsRepository`. Trocar `onAddTag={({ nome }) => addTag(database, listId, { nome, tagsExistentes: tags })}` por `onAddTag={({ nome, categorias }) => addTag(database, listId, { nome, categorias, tagsExistentes: tags })}`. Acrescentar `onSetTagCategorias={(slug, categorias) => setTagCategorias(database, listId, slug, categorias)}` no `<MoreMenu>`.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/app/page.test.jsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/page.jsx src/app/page.test.jsx
git commit -m "feat: page.jsx liga categorias de tag no MoreMenu"
```

---

## Task 12: Novo componente `RemocoesPendentes.jsx`

**Files:**
- Create: `src/components/RemocoesPendentes.jsx`
- Create: `src/components/RemocoesPendentes.module.css`
- Create: `src/components/RemocoesPendentes.test.jsx`

**Interfaces:**
- Produces: `RemocoesPendentes({ remocoes, onDesfazer })` — `remocoes` é um array de `{ id, nomeItem }`. Renderiza um `<div role="status">` por entrada (mesmo padrão visual do `avisoReciclagem` de `page.jsx`: `role="status"`, fundo `var(--surface)`), com o texto "Item removido" + um botão "Desfazer" que chama `onDesfazer(id)`. Sem estado interno, sem temporizador — isso é responsabilidade de quem usa o componente (Task 13).

- [ ] **Step 1: Escrever o teste que falha**

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RemocoesPendentes } from "./RemocoesPendentes";

describe("RemocoesPendentes", () => {
  it("não renderiza nada quando a lista está vazia", () => {
    render(<RemocoesPendentes remocoes={[]} onDesfazer={vi.fn()} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("renderiza um aviso por remoção pendente, cada um com seu botão Desfazer", () => {
    render(
      <RemocoesPendentes
        remocoes={[
          { id: "a", nomeItem: "Arroz" },
          { id: "b", nomeItem: "Feijão" }
        ]}
        onDesfazer={vi.fn()}
      />
    );
    expect(screen.getAllByRole("status")).toHaveLength(2);
    expect(screen.getByText(/arroz/i)).toBeInTheDocument();
    expect(screen.getByText(/feijão/i)).toBeInTheDocument();
  });

  it("chama onDesfazer com o id correto ao clicar", async () => {
    const user = userEvent.setup();
    const onDesfazer = vi.fn();
    render(
      <RemocoesPendentes remocoes={[{ id: "a", nomeItem: "Arroz" }, { id: "b", nomeItem: "Feijão" }]} onDesfazer={onDesfazer} />
    );

    const botoes = screen.getAllByRole("button", { name: /desfazer/i });
    await user.click(botoes[1]);

    expect(onDesfazer).toHaveBeenCalledWith("b");
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/RemocoesPendentes.test.jsx`
Expected: FAIL — arquivo não existe.

- [ ] **Step 3: Implementar**

```jsx
"use client";
import styles from "./RemocoesPendentes.module.css";

export function RemocoesPendentes({ remocoes, onDesfazer }) {
  return remocoes.map((remocao) => (
    <div key={remocao.id} role="status" className={styles.aviso}>
      <span>{remocao.nomeItem} removido</span>
      <button type="button" className="btn btnSecondary" onClick={() => onDesfazer(remocao.id)}>
        Desfazer
      </button>
    </div>
  ));
}
```

CSS em `RemocoesPendentes.module.css` segue o estilo inline já usado em `avisoReciclagem` (`padding`, `border-radius`, `background: var(--surface)`, `color: var(--text)`, `font-family: var(--font-display)`) — adaptar pra classe, mais `display:flex; justify-content:space-between; align-items:center; gap:12px`.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/RemocoesPendentes.test.jsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/RemocoesPendentes.jsx src/components/RemocoesPendentes.module.css src/components/RemocoesPendentes.test.jsx
git commit -m "feat: adiciona componente RemocoesPendentes (toasts de desfazer)"
```

---

## Task 13: `page.jsx` — fila de desfazer ao remover item da lista ativa

**Files:**
- Modify: `src/app/page.jsx`
- Modify: `src/app/page.test.jsx`

**Interfaces:**
- Consumes: `addItem(database, listId, { name, quantity, categoria, valorEstimado, tags })`, `updateItemDetails(database, listId, itemId, {...})`, `removeItem` (já existentes); `RemocoesPendentes` (Task 12).
- Produces: `page.jsx` ganha estado `remocoesPendentes` (array de `{ id, item, nomeItem }`), função `handleRemoverComDesfazer(itemId)` (wired no `onRemove` do `ItemList`, **não** no `onRemove`/`onRemoveCompra` do `HistoryList`, que continuam chamando `removeItem`/`removeCompra` direto) e `handleDesfazer(id)`.

- [ ] **Step 1: Ajustar os mocks e escrever os testes que falham**

No mock de `../lib/itemsRepository` em `page.test.jsx`, trocar `addItem: vi.fn()` por `addItem: vi.fn(() => Promise.resolve("novoId"))` e capturar `removeItem`/`updateItemDetails` como `vi.fn()` espionáveis (mesmo padrão de `setItemPurchased`).

```jsx
it("apagar um item da lista ativa mostra o aviso de desfazer e chama removeItem na hora", async () => {
  const user = userEvent.setup();
  await renderPagina();
  empurrarCategorias();
  empurrarItems([arrozAberto]);

  await user.click(screen.getByRole("button", { name: /remover/i }));

  expect(removeItem).toHaveBeenCalledWith({}, "lista-teste", "arroz1");
  expect(screen.getByRole("status")).toHaveTextContent(/arroz removido/i);
});

it("duas remoções em sequência mostram dois avisos, cada um com seu Desfazer", async () => {
  const user = userEvent.setup();
  await renderPagina();
  empurrarCategorias();
  empurrarItems([arrozAberto, { ...arrozAberto, id: "feijao1", name: "Feijão" }]);

  const botoesRemover = screen.getAllByRole("button", { name: /remover/i });
  await user.click(botoesRemover[0]);
  await user.click(botoesRemover[1]);

  expect(screen.getAllByRole("status")).toHaveLength(2);
});

it("clicar em Desfazer recria o item via addItem com os mesmos dados", async () => {
  const user = userEvent.setup();
  await renderPagina();
  empurrarCategorias();
  empurrarItems([arrozAberto]);

  await user.click(screen.getByRole("button", { name: /remover/i }));
  await user.click(screen.getByRole("button", { name: /desfazer/i }));

  expect(addItem).toHaveBeenCalledWith({}, "lista-teste", {
    name: "Arroz",
    quantity: 3,
    categoria: "mercado",
    valorEstimado: 10,
    tags: {}
  });
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("o aviso desaparece sozinho depois de 4 segundos", async () => {
  vi.useFakeTimers();
  const user = userEvent.setup({ delay: null });
  await renderPagina();
  empurrarCategorias();
  empurrarItems([arrozAberto]);

  await user.click(screen.getByRole("button", { name: /remover/i }));
  expect(screen.getByRole("status")).toBeInTheDocument();

  act(() => {
    vi.advanceTimersByTime(4000);
  });
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  vi.useRealTimers();
});

it("apagar um item no histórico não mostra aviso de desfazer", async () => {
  const user = userEvent.setup();
  await renderPagina();
  empurrarCategorias();
  empurrarItems([{ ...arrozAberto, checked: true, completedAt: Date.now() }]);

  await user.click(screen.getByRole("button", { name: /remover/i }));

  expect(removeItem).toHaveBeenCalledWith({}, "lista-teste", "arroz1");
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("desfazer recria o item mesmo se a categoria original não existir mais", async () => {
  const user = userEvent.setup();
  await renderPagina();
  empurrarCategorias();
  empurrarItems([{ ...arrozAberto, categoria: "categoria-morta" }]);

  await user.click(screen.getByRole("button", { name: /remover/i }));
  await user.click(screen.getByRole("button", { name: /desfazer/i }));

  expect(addItem).toHaveBeenCalledWith(
    {},
    "lista-teste",
    expect.objectContaining({ categoria: "categoria-morta" })
  );
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/app/page.test.jsx`
Expected: FAIL — `ItemList.onRemove` ainda chama `removeItem` sem nenhum aviso.

- [ ] **Step 3: Implementar**

Em `page.jsx`: novo estado `const [remocoesPendentes, setRemocoesPendentes] = useState([])`.

```js
function handleRemoverComDesfazer(itemId) {
  const item = items.find((i) => i.id === itemId);
  removeItem(database, listId, itemId);
  if (!item) return;
  setRemocoesPendentes((atual) => [...atual, { id: item.id, item, nomeItem: item.name }]);
  setTimeout(() => {
    setRemocoesPendentes((atual) => atual.filter((r) => r.id !== item.id));
  }, 4000);
}

function handleDesfazer(id) {
  const pendente = remocoesPendentes.find((r) => r.id === id);
  setRemocoesPendentes((atual) => atual.filter((r) => r.id !== id));
  if (!pendente) return;
  const { item } = pendente;
  addItem(database, listId, {
    name: item.name,
    quantity: item.quantity,
    categoria: item.categoria,
    valorEstimado: item.valorEstimado,
    tags: item.tags
  }).then((novoId) => {
    if (item.valorReal !== null && item.valorReal !== undefined) {
      updateItemDetails(database, listId, novoId, {
        name: item.name,
        quantity: item.quantity,
        categoria: item.categoria,
        valorEstimado: item.valorEstimado,
        valorReal: item.valorReal,
        tags: item.tags
      });
    }
  });
}
```

Trocar o `onRemove` do `ItemList` de `(itemId) => removeItem(database, listId, itemId)` pra `handleRemoverComDesfazer`. `HistoryList` mantém `onRemove`/`onRemoveCompra` chamando `removeItem`/`removeCompra` direto, sem mudança. Renderizar `<RemocoesPendentes remocoes={remocoesPendentes} onDesfazer={handleDesfazer} />` no lugar de (ou ao lado de) `avisoReciclagem`.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/app/page.test.jsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/page.jsx src/app/page.test.jsx
git commit -m "feat: apagar item da lista ativa ganha fila de desfazer"
```

---

## Task 14: Verificação manual no navegador + revisão final de branch

**Files:** nenhum (task de verificação, não de código) — mas achou e corrigiu 2 bugs fora do escopo das 13 tasks, ver abaixo.

- [x] **Step 1: Confirmar que o dev server está usando o emulador**

Checar `.env.local` tem `NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true` antes de abrir o navegador (achado de infra já registrado no projeto).

**Confirmado em 2026-12-04** — flag presente; emulador e dev server subidos antes do checklist.

- [x] **Step 2: Checklist manual**

Contra o emulador, numa lista de teste:
- Marcar um item como comprado não abre nenhum balão; item vai pro histórico sem pedir valor.
- Apagar um item da lista ativa: item some na hora, aviso "Desfazer" aparece; clicar recria o item (nova posição é aceitável); esperar 4s sem clicar faz o aviso desaparecer e o item continua removido.
- Apagar dois itens em sequência rápida: dois avisos na tela, cada "Desfazer" afeta só o item certo.
- Item comprado sem valor real confirmado não mostra pontinho nenhum (comparar com o comportamento antigo, se lembrado).
- Tags do item aparecem na visualização normal da lista (sem precisar clicar Editar).
- Criar uma tag marcando uma categoria; editar um item nessa categoria — a tag aparece no seletor; editar um item de outra categoria — a tag não aparece.
- Editar as categorias de uma tag já existente pela nova ação em Mais → Tags.
- Excluir uma categoria que uma tag tinha marcada — a tag continua existindo, só perde aquela marcação (confirmar lendo o Firebase direto, se precisar).
- Layout do item em duas linhas, sem linha divisória, em pelo menos duas larguras de tela (desktop e mobile).
- Regressão geral: reordenar itens ("Minha ordem"), histórico, Dashboard continuam funcionando.

**Todos os itens passaram em 2026-12-04, contra a lista de teste `verificacao-ux-core`.** O passo de regressão geral revelou 2 bugs reais fora do escopo das 13 tasks (nenhum teste unitário existente cobria o cenário de "muitos itens removidos rápido"), diagnosticados via `superpowers:systematic-debugging` e corrigidos antes de fechar:
1. Avisos (`RemocoesPendentes` e `avisoReciclagem`) renderizavam no fluxo normal da página em vez de flutuar fixos — corrigido com `position: fixed` (commit `1ff59d7`).
2. Clicar duas vezes rápido no mesmo "Remover" (antes do Firebase ecoar a remoção de volta) criava duas entradas com a mesma `key` em `RemocoesPendentes`, travando o aviso e fazendo "Desfazer" clonar o item — corrigido com um guard síncrono via `useRef(new Set())` (commit `f7d7b7f`). Ver nota [[Lista de Compras - Conceito - Guard Síncrono com Ref]] no Obsidian.

- [x] **Step 3: Revisão final de branch**

Já havia sido feita antes da Task 14 (sessão noturna autônoma de 2026-12-03) — "Ready to merge: With fixes", 1 Important + 3 Minor corrigidos, re-revisão limpa. Os 2 bugs achados na Task 14 são posteriores a essa revisão (só apareceram no teste de regressão manual) e foram corrigidos + testados + reconfirmados no navegador separadamente, com o Arthur revisando o código antes de fechar.

- [x] **Step 4: Atualizar documentação**

`CLAUDE.md` e os espelhos no Obsidian (`Lista de Compras - UX Core.md`, `Lista de Compras - Plano da UX Core.md`, `Lista de Compras - Redesenho UX e Distribuição (brainstorming).md`, `Lista de Compras - Conceito - Fila de Desfazer.md` corrigida, nota nova `Lista de Compras - Conceito - Guard Síncrono com Ref.md`) atualizados em 2026-12-04, marcando a frente "UX Core" como FECHADA.

**Frente "UX Core" (2ª das 4 decididas em 2026-11-30) está FECHADA.** Próxima: Nota Fiscal (3ª frente).
