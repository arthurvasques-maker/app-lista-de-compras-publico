# Registro de Valor Real da Compra — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer o campo `valorReal` do item passar a ser preenchido de verdade — hoje ele existe no banco de dados mas nenhuma tela escreve nele. Ao marcar um item como comprado, uma confirmação opcional pergunta o valor total pago; o valor também fica sempre editável depois; desmarcar não apaga mais o valor; e um indicador discreto sinaliza, no Histórico, quando o preço mostrado ainda é só estimativa.

**Architecture:** `setItemPurchased` (`itemsRepository.js`) para de sempre zerar `valorReal` — só escreve nesse campo quando o chamador informa um valor explicitamente (`undefined` = "não mexe"); isso é o que permite preservar o valor ao desmarcar e ao remarcar dentro da janela de 5 minutos. Toda a decisão de "abrir ou não a confirmação" mora em `ItemRow.jsx` (é o único lugar que já tem acesso a `item.updatedAt` e `item.valorReal` juntos) — o repositório fica como uma camada burra de tradução, sem lógica de negócio. Um componente novo e pequeno, `ConfirmarValorRealModal`, cobre a tela de pergunta; ele não sabe nada sobre Firebase nem sobre a regra dos 5 minutos, só recebe o nome do item e dois callbacks (`onConfirm`/`onSkip`).

**Tech Stack:** Next.js 14 (App Router) + React 18, JavaScript puro, CSS Modules, Firebase Realtime Database, Vitest + React Testing Library.

## Global Constraints

- Sem TypeScript (JavaScript puro), conforme `CLAUDE.md`.
- **`valorReal` representa o total pago naquela linha, não o preço por unidade** — diferente de `valorEstimado`, que continua por unidade e continua multiplicado pela quantidade na exibição. `valorReal` nunca é multiplicado.
- **`setItemPurchased` só escreve em `valorReal` quando o campo é explicitamente informado** (`valorReal !== undefined`). Omitir o campo preserva o valor já salvo — é assim que desmarcar (Task 1) e remarcar dentro da janela de 5 minutos (Task 3) preservam o valor sem precisar reescrevê-lo.
- **Janela de reconfirmação: 5 minutos**, calculada como `Date.now() - item.updatedAt < 5 * 60 * 1000`. Reaproveita o campo `updatedAt` que já existe em todo item — nenhum campo novo no banco de dados.
- **A confirmação de valor real é sempre opcional** — nunca bloqueia a marcação de "comprado". `onToggle` é chamado imediatamente ao clicar na caixinha, antes/independente de qualquer confirmação de valor.
- **Cor do pontinho de "valor pendente" reaproveita o token `--text-muted`** (já existe, claro e escuro) — nenhum token novo em `globals.css` é necessário pra esta feature.
- **Sem React Portal para o modal de confirmação** — `ConfirmarValorRealModal` usa `position: fixed; inset: 0;` no próprio CSS Module pra cobrir a tela inteira a partir de onde `ItemRow` o renderiza. Divergência deliberada de implementação (a spec não especificava o mecanismo): evita introduzir um padrão (portal) que não existe em nenhum outro lugar do código hoje, já que `position: fixed` resolve o mesmo resultado visual sem essa complexidade.
- Testes seguem o padrão existente: Vitest + React Testing Library; `itemsRepository.test.js` roda contra o emulador do Firebase (`npm run emulators` precisa estar de pé — porta 9000).
- **Classes de CSS Modules viram hash no DOM em teste** — testes usam `element.className`/`document.querySelector('[class*="nome"]')` com regex/substring, nunca `toHaveClass("nome")` pra essas. Classes globais (`.btn`, `.btnPrimary`, `.btnSecondary`) continuam usando `toHaveClass` normalmente.
- `window.matchMedia` já está mockado em `vitest.setup.js` — nenhuma mudança precisa aqui.
- Testes de janela de tempo (5 minutos) usam `Date.now() - N` diretamente no `updatedAt` do item de teste, sem mockar relógio (`vi.useFakeTimers`) — mais simples e evita interação entre fake timers e `userEvent`.
- **Consequência intencional, não um bug:** como a janela de reconfirmação usa `updatedAt` (que qualquer edição também atualiza), preencher o valor real pelo "Editar" **antes** de marcar como comprado, e depois marcar dentro de 5 minutos dessa edição, também conta como "valor ainda válido" e **não** reabre a confirmação. Ou seja, editar o valor com antecedência "pré-confirma" ele. Isso é desejável (a pessoa já disse o preço, não precisa ser perguntada de novo) e não precisa de nenhum código especial — é consequência direta de reaproveitar `updatedAt` pras duas coisas.
- **Marcar dois itens diferentes em sequência muito rápida pode abrir dois balões sobrepostos** (cada `ItemRow` tem seu próprio estado local `confirmandoValor`, independente). Já registrado como aceitável na spec ("sem fluxo de marcar em lote, não é um caso real a cobrir") — não é escopo desta implementação resolver fila/empilhamento de confirmações.

---

### Task 1: `itemsRepository.js` — preserva `valorReal` ao desmarcar, grava `valorReal` na edição

**Files:**
- Modify: `src/lib/itemsRepository.js`
- Modify: `src/lib/itemsRepository.test.js`

**Interfaces:**
- Consumes: `normalizeValor` (já existe em `itemHelpers.js`).
- Produces: `setItemPurchased(database, listId, itemId, { checked, valorReal })` — só grava `valorReal` quando `valorReal !== undefined` (consumido por `ItemRow.jsx`, Task 3). `updateItemDetails(database, listId, itemId, { name, quantity, categoria, valorEstimado, valorReal, tags })` — passa a aceitar e gravar `valorReal` sempre que chamado (consumido por `ItemRow.jsx`, Task 3).

- [ ] **Step 1: Confirmar que o emulador está rodando**

Run: `netstat -ano | grep :9000` (Windows/Git Bash) — se não retornar nada, rodar `npm run emulators` em outro terminal/background e esperar a porta 9000 aparecer antes de continuar.

- [ ] **Step 2: Escrever os testes que falham**

Em `src/lib/itemsRepository.test.js`, trocar todo o bloco `describe("setItemPurchased", ...)`:

```js
describe("setItemPurchased", () => {
  it("marca como comprado e salva o valor real", async () => {
    await addItem(database, "teste-vitest", { name: "Feijão", quantity: 1 });

    const [item] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    await setItemPurchased(database, "teste-vitest", item.id, { checked: true, valorReal: 8.5 });

    const [updated] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(updated.checked).toBe(true);
    expect(updated.valorReal).toBe(8.5);
    expect(updated.completedAt).not.toBeNull();
  });
});
```

por:

```js
describe("setItemPurchased", () => {
  it("marca como comprado e salva o valor real", async () => {
    await addItem(database, "teste-vitest", { name: "Feijão", quantity: 1 });

    const [item] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    await setItemPurchased(database, "teste-vitest", item.id, { checked: true, valorReal: 8.5 });

    const [updated] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(updated.checked).toBe(true);
    expect(updated.valorReal).toBe(8.5);
    expect(updated.completedAt).not.toBeNull();
  });

  it("desmarcar sem informar valorReal preserva o valor já salvo", async () => {
    await addItem(database, "teste-vitest", { name: "Feijão", quantity: 1 });
    const [item] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    await setItemPurchased(database, "teste-vitest", item.id, { checked: true, valorReal: 8.5 });
    await setItemPurchased(database, "teste-vitest", item.id, { checked: false });

    const [atualizado] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(atualizado.checked).toBe(false);
    expect(atualizado.valorReal).toBe(8.5);
    expect(atualizado.completedAt).toBeNull();
  });

  it("marcar de novo sem informar valorReal mantém o valor existente", async () => {
    await addItem(database, "teste-vitest", { name: "Feijão", quantity: 1 });
    const [item] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    await setItemPurchased(database, "teste-vitest", item.id, { checked: true, valorReal: 8.5 });
    await setItemPurchased(database, "teste-vitest", item.id, { checked: false });
    await setItemPurchased(database, "teste-vitest", item.id, { checked: true });

    const [atualizado] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(atualizado.checked).toBe(true);
    expect(atualizado.valorReal).toBe(8.5);
  });

  it("apaga o valor real quando informado explicitamente como null", async () => {
    await addItem(database, "teste-vitest", { name: "Feijão", quantity: 1 });
    const [item] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    await setItemPurchased(database, "teste-vitest", item.id, { checked: true, valorReal: 8.5 });
    await setItemPurchased(database, "teste-vitest", item.id, { checked: true, valorReal: null });

    const [atualizado] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(atualizado.valorReal).toBeNull();
  });
});
```

No final do arquivo, dentro do `describe("updateItemDetails", ...)` que já existe, adicionar depois do teste `"atualiza o mapa de tags do item"`:

```js

  it("grava o valor real digitado na edição", async () => {
    await addItem(database, "teste-vitest", { name: "Alface", quantity: 1 });
    const [item] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    await updateItemDetails(database, "teste-vitest", item.id, {
      name: "Alface",
      quantity: 1,
      categoria: "mercado",
      valorEstimado: null,
      valorReal: "8.5",
      tags: {}
    });

    const [atualizado] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(atualizado.valorReal).toBe(8.5);
  });
```

- [ ] **Step 3: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/itemsRepository.test.js`
Expected: FAIL — `setItemPurchased` ainda zera `valorReal` sempre que `checked` é `false`, e `updateItemDetails` ainda não grava `valorReal`.

- [ ] **Step 4: Atualizar `itemsRepository.js`**

Trocar:

```js
export async function setItemPurchased(database, listId, itemId, { checked, valorReal }) {
  const itemRef = ref(database, `${itemsPath(listId)}/${itemId}`);

  await update(itemRef, {
    checked,
    valorReal: checked ? normalizeValor(valorReal) : null,
    updatedAt: Date.now(),
    completedAt: checked ? Date.now() : null
  });
}
```

por:

```js
export async function setItemPurchased(database, listId, itemId, { checked, valorReal }) {
  const itemRef = ref(database, `${itemsPath(listId)}/${itemId}`);

  const updates = {
    checked,
    updatedAt: Date.now(),
    completedAt: checked ? Date.now() : null
  };

  if (valorReal !== undefined) {
    updates.valorReal = normalizeValor(valorReal);
  }

  await update(itemRef, updates);
}
```

Trocar:

```js
export async function updateItemDetails(database, listId, itemId, { name, quantity, categoria, valorEstimado, tags }) {
  const itemRef = ref(database, `${itemsPath(listId)}/${itemId}`);

  await update(itemRef, {
    name: normalizeText(name),
    quantity: normalizeQuantity(quantity),
    categoria: normalizeCategoria(categoria),
    valorEstimado: normalizeValor(valorEstimado),
    tags: normalizeTags(tags),
    updatedAt: Date.now()
  });
}
```

por:

```js
export async function updateItemDetails(database, listId, itemId, { name, quantity, categoria, valorEstimado, valorReal, tags }) {
  const itemRef = ref(database, `${itemsPath(listId)}/${itemId}`);

  await update(itemRef, {
    name: normalizeText(name),
    quantity: normalizeQuantity(quantity),
    categoria: normalizeCategoria(categoria),
    valorEstimado: normalizeValor(valorEstimado),
    valorReal: normalizeValor(valorReal),
    tags: normalizeTags(tags),
    updatedAt: Date.now()
  });
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/itemsRepository.test.js`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/lib/itemsRepository.js src/lib/itemsRepository.test.js
git commit -m "feat: setItemPurchased preserva valorReal quando omitido, updateItemDetails grava valorReal"
```

---

### Task 2: `ConfirmarValorRealModal` — balão de confirmação de valor real

**Files:**
- Create: `src/components/ConfirmarValorRealModal.jsx`
- Create: `src/components/ConfirmarValorRealModal.module.css`
- Create: `src/components/ConfirmarValorRealModal.test.jsx`

**Interfaces:**
- Produces: `<ConfirmarValorRealModal nomeItem={string} onConfirm={(valor: number) => void} onSkip={() => void} />` — consumido por `ItemRow.jsx` (Task 3). Campo vazio ou texto que não converte pra número finito chama `onSkip`, nunca `onConfirm`.

- [ ] **Step 1: Escrever os testes que falham**

Criar `src/components/ConfirmarValorRealModal.test.jsx`:

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmarValorRealModal } from "./ConfirmarValorRealModal";

describe("ConfirmarValorRealModal", () => {
  it("mostra a pergunta com o nome do item", () => {
    render(<ConfirmarValorRealModal nomeItem="Arroz" onConfirm={vi.fn()} onSkip={vi.fn()} />);
    expect(screen.getByText(/quanto pagou por arroz/i)).toBeInTheDocument();
  });

  it("confirma com o valor digitado convertido em número", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(<ConfirmarValorRealModal nomeItem="Arroz" onConfirm={onConfirm} onSkip={vi.fn()} />);
    await user.type(screen.getByLabelText(/valor pago/i), "39.9");
    await user.click(screen.getByRole("button", { name: /confirmar/i }));

    expect(onConfirm).toHaveBeenCalledWith(39.9);
  });

  it("chama onSkip ao clicar em pular", async () => {
    const user = userEvent.setup();
    const onSkip = vi.fn();

    render(<ConfirmarValorRealModal nomeItem="Arroz" onConfirm={vi.fn()} onSkip={onSkip} />);
    await user.click(screen.getByRole("button", { name: /pular/i }));

    expect(onSkip).toHaveBeenCalled();
  });

  it("confirmar com o campo vazio equivale a pular", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onSkip = vi.fn();

    render(<ConfirmarValorRealModal nomeItem="Arroz" onConfirm={onConfirm} onSkip={onSkip} />);
    await user.click(screen.getByRole("button", { name: /confirmar/i }));

    expect(onSkip).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ConfirmarValorRealModal.test.jsx`
Expected: FAIL — `src/components/ConfirmarValorRealModal.jsx` ainda não existe.

- [ ] **Step 3: Criar `ConfirmarValorRealModal.module.css`**

Criar `src/components/ConfirmarValorRealModal.module.css`:

```css
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 20;
  padding: 16px;
}

.card {
  background: var(--surface);
  border-radius: var(--radius-lg);
  padding: 18px;
  max-width: 320px;
  width: 100%;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.pergunta {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 14px;
  color: var(--text);
  margin: 0;
}

.field {
  border: 0;
  border-radius: var(--radius-md);
  background: var(--bg);
  color: var(--text);
  font-family: var(--font-price);
  text-align: center;
  min-height: 44px;
  padding: 0 12px;
}

.acoes {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
}

.pularBtn {
  border: 0;
  background: none;
  color: var(--text-muted);
  font-family: var(--font-display);
  font-size: 12.5px;
  cursor: pointer;
  padding: 8px;
}

.visuallyHidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
```

- [ ] **Step 4: Criar `ConfirmarValorRealModal.jsx`**

Criar `src/components/ConfirmarValorRealModal.jsx`:

```jsx
"use client";

import { useState } from "react";
import styles from "./ConfirmarValorRealModal.module.css";

export function ConfirmarValorRealModal({ nomeItem, onConfirm, onSkip }) {
  const [valor, setValor] = useState("");

  function handleSubmit(event) {
    event.preventDefault();

    const numero = Number.parseFloat(valor);
    if (valor.trim() === "" || !Number.isFinite(numero)) {
      onSkip();
      return;
    }

    onConfirm(numero);
  }

  return (
    <div className={styles.overlay}>
      <form className={styles.card} onSubmit={handleSubmit}>
        <p className={styles.pergunta}>Quanto pagou por {nomeItem}?</p>

        <label className={styles.visuallyHidden} htmlFor="valorRealConfirmInput">
          Valor pago
        </label>
        <input
          id="valorRealConfirmInput"
          className={styles.field}
          type="number"
          step="0.01"
          min="0"
          placeholder="R$ 0,00"
          autoFocus
          value={valor}
          onChange={(event) => setValor(event.target.value)}
        />

        <div className={styles.acoes}>
          <button type="submit" className="btn btnPrimary">
            Confirmar
          </button>
          <button type="button" className={styles.pularBtn} onClick={onSkip}>
            pular
          </button>
        </div>
      </form>
    </div>
  );
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ConfirmarValorRealModal.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/components/ConfirmarValorRealModal.jsx src/components/ConfirmarValorRealModal.module.css src/components/ConfirmarValorRealModal.test.jsx
git commit -m "feat: componente ConfirmarValorRealModal (balão de confirmação de valor real)"
```

---

### Task 3: `ItemRow` — liga tudo (marcar/desmarcar, reconfirmação, edição, indicador de pendente)

**Files:**
- Modify: `src/components/ItemRow.jsx`
- Modify: `src/components/ItemRow.module.css`
- Modify: `src/components/ItemRow.test.jsx`
- Modify: `src/components/HistoryList.test.jsx`

**Interfaces:**
- Consumes: `ConfirmarValorRealModal` (Task 2); `setItemPurchased`/`updateItemDetails` com o novo comportamento de `valorReal` (Task 1, via `onToggle`/`onEdit` repassados por `page.jsx` sem mudança nenhuma nele — os handlers de `page.jsx` já repassam o objeto recebido direto pra essas funções).
- Produces: `onToggle(item.id, { checked })` (desmarcar, preserva valor), `onToggle(item.id, { checked: true })` (marcar com valor recente válido, preserva valor), `onToggle(item.id, { checked: true, valorReal: null })` (marcar sem valor válido, abre confirmação), `onToggle(item.id, { checked: true, valorReal: <número> })` (confirmação concluída). `onEdit` passa a incluir sempre `valorReal` no objeto de detalhes.

- [ ] **Step 1: Escrever os testes que falham**

Em `src/components/ItemRow.test.jsx`, trocar o teste `"trata o valor real como preço unitário também"`:

```jsx
  it("trata o valor real como preço unitário também", () => {
    render(
      <ItemRow
        item={{ ...baseItem, quantity: 3, checked: true, valorReal: 13 }}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );

    expect(screen.getByText(/R\$ 39,00/)).toBeInTheDocument();
  });
```

por:

```jsx
  it("valor real não multiplica pela quantidade (já é o total pago na linha)", () => {
    render(
      <ItemRow
        item={{ ...baseItem, quantity: 3, checked: true, valorReal: 13 }}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );

    expect(screen.getByText(/R\$ 13,00/)).toBeInTheDocument();
  });

  it("mostra o pontinho de valor pendente quando o item está comprado só com valor estimado", () => {
    render(
      <ItemRow
        item={{ ...baseItem, checked: true, valorEstimado: 10, valorReal: null }}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );

    expect(document.querySelector('[class*="valorPendente"]')).toBeInTheDocument();
  });

  it("não mostra o pontinho quando o valor real já está confirmado", () => {
    render(
      <ItemRow
        item={{ ...baseItem, checked: true, valorReal: 20 }}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );

    expect(document.querySelector('[class*="valorPendente"]')).not.toBeInTheDocument();
  });

  it("não mostra o pontinho em item ainda não comprado", () => {
    render(
      <ItemRow
        item={{ ...baseItem, checked: false, valorEstimado: 10, valorReal: null }}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );

    expect(document.querySelector('[class*="valorPendente"]')).not.toBeInTheDocument();
  });
```

Trocar o teste `"marca como comprado sem perguntar nada"`:

```jsx
  it("marca como comprado sem perguntar nada", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(<ItemRow item={baseItem} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} />);
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("abc123", { checked: true, valorReal: null });
  });
```

por:

```jsx
  it("marca como comprado na hora e abre a confirmação de valor quando ainda não há valor real", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(<ItemRow item={baseItem} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} />);
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("abc123", { checked: true, valorReal: null });
    expect(screen.getByText(/quanto pagou por arroz/i)).toBeInTheDocument();
  });

  it("mantém o valor real e não abre confirmação se foi atualizado há menos de 5 minutos", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const item = { ...baseItem, checked: false, valorReal: 39, updatedAt: Date.now() - 60 * 1000 };

    render(<ItemRow item={item} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} />);
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("abc123", { checked: true });
    expect(screen.queryByText(/quanto pagou/i)).not.toBeInTheDocument();
  });

  it("apaga o valor real antigo e reabre a confirmação se passou de 5 minutos", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const item = { ...baseItem, checked: false, valorReal: 39, updatedAt: Date.now() - 6 * 60 * 1000 };

    render(<ItemRow item={item} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} />);
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("abc123", { checked: true, valorReal: null });
    expect(screen.getByText(/quanto pagou/i)).toBeInTheDocument();
  });

  it("confirmar o valor na tela de confirmação chama onToggle com o valor digitado", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(<ItemRow item={baseItem} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} />);
    await user.click(screen.getByRole("checkbox"));

    await user.type(screen.getByLabelText(/valor pago/i), "39");
    await user.click(screen.getByRole("button", { name: /confirmar/i }));

    expect(onToggle).toHaveBeenLastCalledWith("abc123", { checked: true, valorReal: 39 });
    expect(screen.queryByText(/quanto pagou/i)).not.toBeInTheDocument();
  });

  it("pular a confirmação fecha a tela sem chamar onToggle de novo", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(<ItemRow item={baseItem} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} />);
    await user.click(screen.getByRole("checkbox"));
    onToggle.mockClear();

    await user.click(screen.getByRole("button", { name: /pular/i }));

    expect(onToggle).not.toHaveBeenCalled();
    expect(screen.queryByText(/quanto pagou/i)).not.toBeInTheDocument();
  });
```

Trocar o teste `"desmarca sem perguntar nada"`:

```jsx
  it("desmarca sem perguntar nada", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(
      <ItemRow
        item={{ ...baseItem, checked: true, valorReal: 9.5 }}
        onToggle={onToggle}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("abc123", { checked: false, valorReal: null });
  });
```

por:

```jsx
  it("desmarca sem enviar valorReal, preservando o valor já salvo", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(
      <ItemRow
        item={{ ...baseItem, checked: true, valorReal: 9.5 }}
        onToggle={onToggle}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("abc123", { checked: false });
  });
```

Trocar o teste `"permite editar o valor estimado"` (a expectativa de `onEdit` ganha `valorReal`):

```jsx
    expect(onEdit).toHaveBeenCalledWith("abc123", {
      name: "Arroz",
      quantity: "2",
      categoria: "mercado",
      valorEstimado: "15.9",
      tags: {}
    });
  });
```

por:

```jsx
    expect(onEdit).toHaveBeenCalledWith("abc123", {
      name: "Arroz",
      quantity: "2",
      categoria: "mercado",
      valorEstimado: "15.9",
      valorReal: "",
      tags: {}
    });
  });

  it("permite editar o valor real", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();

    render(
      <ItemRow
        item={{ ...baseItem, checked: true, valorReal: 8 }}
        onToggle={vi.fn()}
        onEdit={onEdit}
        onRemove={vi.fn()}
      />
    );

    await user.click(screen.getByRole("button", { name: /editar/i }));

    const valorRealInput = screen.getByLabelText(/editar valor real/i);
    await user.clear(valorRealInput);
    await user.type(valorRealInput, "39");
    await user.click(screen.getByRole("button", { name: /salvar edição/i }));

    expect(onEdit).toHaveBeenCalledWith("abc123", {
      name: "Arroz",
      quantity: "2",
      categoria: "mercado",
      valorEstimado: "10",
      valorReal: "39",
      tags: {}
    });
  });
```

Trocar o teste `"permite marcar uma tag nova e salva no onEdit"` (a expectativa de `onEdit` ganha `valorReal`):

```jsx
    expect(onEdit).toHaveBeenCalledWith("abc123", {
      name: "Arroz",
      quantity: "2",
      categoria: "mercado",
      valorEstimado: "10",
      tags: { hortifruti: true }
    });
  });
```

por:

```jsx
    expect(onEdit).toHaveBeenCalledWith("abc123", {
      name: "Arroz",
      quantity: "2",
      categoria: "mercado",
      valorEstimado: "10",
      valorReal: "",
      tags: { hortifruti: true }
    });
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: FAIL — nenhuma das mudanças de `handleToggle`, exibição de preço, pontinho de pendente ou campo de valor real na edição existe ainda.

- [ ] **Step 3: Atualizar `ItemRow.module.css`**

Em `src/components/ItemRow.module.css`, trocar:

```css
.field,
.fieldQuantity {
  border: 0;
  border-radius: var(--radius-md);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-display);
  padding: 0 12px;
  min-height: 46px;
}
```

por:

```css
.field,
.fieldQuantity {
  border: 0;
  border-radius: var(--radius-md);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-display);
  padding: 0 12px;
  min-height: 46px;
  width: 100%;
}
```

Motivo: os inputs `.field` de nome/valor estimado hoje ficam com largura cheia porque são itens diretos do grid `.editForm` (que estica cada item pra preencher sua célula, comportamento padrão de CSS Grid). O novo input de valor real (abaixo) fica dentro de uma `<div className={styles.valorRealRow}>`, não é item direto do grid — sem `width: 100%` explícito, ele nasceria com a largura mínima padrão do navegador (bem estreito), quebrando a consistência visual com os outros campos.

Depois da regra `.tagsRow` (última do arquivo), adicionar:

```css

.valorRealRow {
  grid-column: 1 / -1;
}

.valorPendente {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--text-muted);
  margin-left: 4px;
  vertical-align: middle;
}
```

Nota: `--text-muted` foi pensado originalmente pra texto sobre `--bg`/`--surface`, não sobre o selo de preço âmbar (`--price-bg`) — reaproveitar ele aqui é uma candidata, não uma cor travada. Conferir de verdade no navegador, claro e escuro, na verificação manual ao final (item 6 da lista no fim deste plano); se o contraste ficar ruim ou chamativo demais em cima do selo, trocar por uma cor fixa nova (ex. `--valor-pendente-dot`) nesse momento, mesmo critério já usado nas cores de categoria e no `--tag-dot`.

- [ ] **Step 4: Atualizar `ItemRow.jsx`**

Trocar todo o conteúdo de `src/components/ItemRow.jsx`:

```jsx
"use client";

import { useState } from "react";
import { capitalize } from "../lib/itemHelpers";
import { corDaCategoria } from "../lib/categoryHelpers";
import { TagChip } from "./TagChip";
import styles from "./ItemRow.module.css";

function formatMoney(value) {
  if (value === null || value === undefined) return null;
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function ItemRow({ item, onToggle, onEdit, onRemove, draggable = false, categorias = [], tags = [] }) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState(item.name);
  const [draftQuantity, setDraftQuantity] = useState(String(item.quantity));
  const [draftValorEstimado, setDraftValorEstimado] = useState(
    item.valorEstimado === null || item.valorEstimado === undefined ? "" : String(item.valorEstimado)
  );
  const [draftTags, setDraftTags] = useState(new Set(Object.keys(item.tags || {})));

  function toggleDraftTag(slug) {
    setDraftTags((atual) => {
      const novo = new Set(atual);
      if (novo.has(slug)) novo.delete(slug);
      else novo.add(slug);
      return novo;
    });
  }

  function handleToggle(event) {
    onToggle(item.id, { checked: event.target.checked, valorReal: null });
  }

  function handleSaveEdit(event) {
    event.preventDefault();
    onEdit(item.id, {
      name: draftName,
      quantity: draftQuantity,
      categoria: item.categoria,
      valorEstimado: draftValorEstimado,
      tags: Object.fromEntries([...draftTags].map((slug) => [slug, true]))
    });
    setIsEditing(false);
  }

  const valorUnitario = item.valorReal ?? item.valorEstimado;
  const valorExibido = valorUnitario === null || valorUnitario === undefined ? null : valorUnitario * item.quantity;
  const valorLabel = formatMoney(valorExibido);
  const cor = corDaCategoria(categorias, item.categoria);

  if (isEditing) {
    return (
      <div className={styles.itemRow}>
        <form onSubmit={handleSaveEdit} className={styles.editForm}>
          <input
            className={styles.field}
            value={draftName}
            onChange={(event) => setDraftName(event.target.value)}
            aria-label="Editar nome"
          />
          <input
            className={styles.fieldQuantity}
            type="number"
            min={1}
            max={999}
            value={draftQuantity}
            onChange={(event) => setDraftQuantity(event.target.value)}
            aria-label="Editar quantidade"
          />
          <input
            className={styles.field}
            type="number"
            step="0.01"
            min="0"
            placeholder="Valor estimado (opcional)"
            value={draftValorEstimado}
            onChange={(event) => setDraftValorEstimado(event.target.value)}
            aria-label="Editar valor estimado"
          />
          <button type="submit" className="btn btnPrimary" aria-label="Salvar edição">
            Salvar
          </button>
          <button
            type="button"
            className="btn btnSecondary"
            aria-label="Cancelar edição"
            onClick={() => setIsEditing(false)}
          >
            Cancelar
          </button>

          {tags.length > 0 && (
            <div className={styles.tagsRow}>
              {tags.map((tag) => (
                <TagChip key={tag.slug} tag={tag} selected={draftTags.has(tag.slug)} onToggle={toggleDraftTag} />
              ))}
            </div>
          )}
        </form>
      </div>
    );
  }

  return (
    <div
      className={`${styles.itemRow} ${draggable ? styles.itemRowDraggable : ""} ${
        item.checked ? styles.checked : ""
      }`}
    >
      {draggable && (
        <span className={styles.dragHandle} aria-hidden="true">
          ⠿
        </span>
      )}
      <input
        type="checkbox"
        checked={item.checked}
        onChange={handleToggle}
        aria-label={item.checked ? `Desmarcar ${item.name} como comprado` : `Marcar ${item.name} como comprado`}
      />
      <div className={styles.itemCopy}>
        <div className={styles.itemTitle}>{item.name}</div>
        <span className={`${styles.quantity} ${styles["quantity" + capitalize(cor)]}`}>
          {item.quantity} {item.quantity === 1 ? "unidade" : "unidades"}
        </span>
      </div>
      {valorLabel && <span className={styles.priceBadge}>{valorLabel}</span>}
      <div className={styles.rowActions}>
        <button
          type="button"
          className="btn btnSecondary"
          aria-label={`Editar ${item.name}`}
          onClick={() => setIsEditing(true)}
        >
          Editar
        </button>
        <button
          type="button"
          className="btn btnDanger"
          aria-label={`Remover ${item.name}`}
          onClick={() => onRemove(item.id)}
        >
          Remover
        </button>
      </div>
    </div>
  );
}
```

por:

```jsx
"use client";

import { useState } from "react";
import { capitalize } from "../lib/itemHelpers";
import { corDaCategoria } from "../lib/categoryHelpers";
import { TagChip } from "./TagChip";
import { ConfirmarValorRealModal } from "./ConfirmarValorRealModal";
import styles from "./ItemRow.module.css";

const JANELA_RECONFIRMACAO_MS = 5 * 60 * 1000;

function formatMoney(value) {
  if (value === null || value === undefined) return null;
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function ItemRow({ item, onToggle, onEdit, onRemove, draggable = false, categorias = [], tags = [] }) {
  const [isEditing, setIsEditing] = useState(false);
  const [confirmandoValor, setConfirmandoValor] = useState(false);
  const [draftName, setDraftName] = useState(item.name);
  const [draftQuantity, setDraftQuantity] = useState(String(item.quantity));
  const [draftValorEstimado, setDraftValorEstimado] = useState(
    item.valorEstimado === null || item.valorEstimado === undefined ? "" : String(item.valorEstimado)
  );
  const [draftValorReal, setDraftValorReal] = useState(
    item.valorReal === null || item.valorReal === undefined ? "" : String(item.valorReal)
  );
  const [draftTags, setDraftTags] = useState(new Set(Object.keys(item.tags || {})));

  function toggleDraftTag(slug) {
    setDraftTags((atual) => {
      const novo = new Set(atual);
      if (novo.has(slug)) novo.delete(slug);
      else novo.add(slug);
      return novo;
    });
  }

  function handleToggle(event) {
    const checked = event.target.checked;

    if (!checked) {
      onToggle(item.id, { checked: false });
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
    setConfirmandoValor(true);
  }

  function handleConfirmarValor(valor) {
    onToggle(item.id, { checked: true, valorReal: valor });
    setConfirmandoValor(false);
  }

  function handlePularValor() {
    setConfirmandoValor(false);
  }

  function handleSaveEdit(event) {
    event.preventDefault();
    onEdit(item.id, {
      name: draftName,
      quantity: draftQuantity,
      categoria: item.categoria,
      valorEstimado: draftValorEstimado,
      valorReal: draftValorReal,
      tags: Object.fromEntries([...draftTags].map((slug) => [slug, true]))
    });
    setIsEditing(false);
  }

  const valorConfirmado = item.valorReal !== null && item.valorReal !== undefined;
  const valorExibido = valorConfirmado
    ? item.valorReal
    : item.valorEstimado !== null && item.valorEstimado !== undefined
      ? item.valorEstimado * item.quantity
      : null;
  const valorLabel = formatMoney(valorExibido);
  const valorPendente = item.checked && !valorConfirmado && valorExibido !== null;
  const cor = corDaCategoria(categorias, item.categoria);

  if (isEditing) {
    return (
      <div className={styles.itemRow}>
        <form onSubmit={handleSaveEdit} className={styles.editForm}>
          <input
            className={styles.field}
            value={draftName}
            onChange={(event) => setDraftName(event.target.value)}
            aria-label="Editar nome"
          />
          <input
            className={styles.fieldQuantity}
            type="number"
            min={1}
            max={999}
            value={draftQuantity}
            onChange={(event) => setDraftQuantity(event.target.value)}
            aria-label="Editar quantidade"
          />
          <input
            className={styles.field}
            type="number"
            step="0.01"
            min="0"
            placeholder="Valor estimado (opcional)"
            value={draftValorEstimado}
            onChange={(event) => setDraftValorEstimado(event.target.value)}
            aria-label="Editar valor estimado"
          />
          <button type="submit" className="btn btnPrimary" aria-label="Salvar edição">
            Salvar
          </button>
          <button
            type="button"
            className="btn btnSecondary"
            aria-label="Cancelar edição"
            onClick={() => setIsEditing(false)}
          >
            Cancelar
          </button>

          <div className={styles.valorRealRow}>
            <input
              className={styles.field}
              type="number"
              step="0.01"
              min="0"
              placeholder="Valor real (opcional)"
              value={draftValorReal}
              onChange={(event) => setDraftValorReal(event.target.value)}
              aria-label="Editar valor real"
            />
          </div>

          {tags.length > 0 && (
            <div className={styles.tagsRow}>
              {tags.map((tag) => (
                <TagChip key={tag.slug} tag={tag} selected={draftTags.has(tag.slug)} onToggle={toggleDraftTag} />
              ))}
            </div>
          )}
        </form>
      </div>
    );
  }

  return (
    <div
      className={`${styles.itemRow} ${draggable ? styles.itemRowDraggable : ""} ${
        item.checked ? styles.checked : ""
      }`}
    >
      {draggable && (
        <span className={styles.dragHandle} aria-hidden="true">
          ⠿
        </span>
      )}
      <input
        type="checkbox"
        checked={item.checked}
        onChange={handleToggle}
        aria-label={item.checked ? `Desmarcar ${item.name} como comprado` : `Marcar ${item.name} como comprado`}
      />
      <div className={styles.itemCopy}>
        <div className={styles.itemTitle}>{item.name}</div>
        <span className={`${styles.quantity} ${styles["quantity" + capitalize(cor)]}`}>
          {item.quantity} {item.quantity === 1 ? "unidade" : "unidades"}
        </span>
      </div>
      {valorLabel && (
        <span className={styles.priceBadge}>
          {valorLabel}
          {valorPendente && <span className={styles.valorPendente} aria-label="valor ainda não confirmado" />}
        </span>
      )}
      <div className={styles.rowActions}>
        <button
          type="button"
          className="btn btnSecondary"
          aria-label={`Editar ${item.name}`}
          onClick={() => setIsEditing(true)}
        >
          Editar
        </button>
        <button
          type="button"
          className="btn btnDanger"
          aria-label={`Remover ${item.name}`}
          onClick={() => onRemove(item.id)}
        >
          Remover
        </button>
      </div>

      {confirmandoValor && (
        <ConfirmarValorRealModal nomeItem={item.name} onConfirm={handleConfirmarValor} onSkip={handlePularValor} />
      )}
    </div>
  );
}
```

- [ ] **Step 5: Atualizar `HistoryList.test.jsx`**

Trocar:

```jsx
    expect(onToggle).toHaveBeenCalledWith("1", { checked: false, valorReal: null });
```

por:

```jsx
    expect(onToggle).toHaveBeenCalledWith("1", { checked: false });
```

- [ ] **Step 6: Rodar a suíte inteira e confirmar que passa**

Run: `npx vitest run`
Expected: PASS em tudo.

- [ ] **Step 7: Commit**

```bash
git add src/components/ItemRow.jsx src/components/ItemRow.module.css src/components/ItemRow.test.jsx src/components/HistoryList.test.jsx
git commit -m "feat: ItemRow abre confirmação opcional de valor real, preserva ao desmarcar, indicador de pendente"
```

---

## Verificação manual (depois das 3 tasks)

Sem task numerada — mesmo espírito da verificação manual já feita nos planos anteriores (categorias, tags), mas fica registrado aqui porque parte do comportamento (a janela de 5 minutos, a sensação de "não travar" no fluxo de compra) só se confirma de verdade usando o app, não só com testes automatizados.

> ⚠️ **Duas coisas importantes antes/durante esta verificação:**
>
> 1. **Confirmar que o dev server está usando o emulador, não a produção real da família**, antes de tocar em qualquer checkbox ou formulário. `npm run dev` conecta na produção por padrão mesmo com o emulador rodando — checar a env var `NEXT_PUBLIC_USE_FIREBASE_EMULATOR` primeiro (ver memória `project_lista_compras_dev_aponta_producao` pra o comando rápido de checagem). Já aconteceu de dados de teste irem parar na lista real da família numa sessão anterior por pular essa checagem.
> 2. **A cor do pontinho de "valor pendente" (`--text-muted`, reaproveitado) não está travada** — é uma candidata que precisa de conferência visual de verdade no navegador, claro e escuro, em cima do selo âmbar de preço (item 6 abaixo). Se o contraste ficar ruim ou chamativo demais, trocar por uma cor fixa nova nesse momento (mesmo critério já usado nas cores de categoria e no `--tag-dot`), antes de considerar a Task 3 fechada.

Checklist:

1. Marcar um item sem valor real ainda → confirmação aparece centralizada, "pular" e "Confirmar" funcionam.
2. Desmarcar um item com valor real já confirmado → valor continua lá ao reabrir o Histórico/lista.
3. Marcar de novo rapidamente (dentro de alguns segundos) → não deveria reabrir a confirmação.
4. Editar o valor real manualmente pelo "Editar", tanto na lista quanto no Histórico.
5. Editar o valor real de um item **antes** de marcar como comprado, depois marcar dentro de poucos minutos → não deveria reabrir a confirmação (comportamento intencional, ver Global Constraints).
6. Item comprado sem valor real confirmado (só estimativa) mostra o pontinho discreto ao lado do preço, claro e escuro — conferir se a cor está legível sem chamar atenção demais.
