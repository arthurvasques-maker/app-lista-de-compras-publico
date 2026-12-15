# Simplificação do fluxo de compra e histórico — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Simplificar o fluxo de uso do app de lista de compras já implementado (Tasks 1-9 do plano `2026-07-19-familia-porte-app-antigo.md`): tirar o pop-up que pergunta o valor real ao marcar um item como comprado, permitir editar/remover/desmarcar itens já comprados, e tirar a escolha manual de categoria do formulário (a categoria passa a ser decidida pela aba ativa no momento de adicionar).

**Architecture:** Mudança incremental sobre os componentes React já existentes (`ItemRow`, `ItemForm`, `ItemList`, `HistoryList`, `page.jsx`) — sem novos arquivos, sem mudança de stack. O estado da aba ativa (`categoriaAtiva`), hoje interno ao `ItemList`, sobe para `page.jsx` e passa a ser compartilhado com `ItemForm` (via injeção da categoria na chamada de `addItem`) e com `ItemList` (como prop controlada). `HistoryList` passa a reaproveitar `ItemRow` para renderizar cada item comprado, em vez de ter sua própria marcação de linha duplicada.

**Tech Stack:** Next.js 14 (App Router), React 18, JavaScript puro (sem TypeScript), Vitest + React Testing Library.

## Global Constraints

- Sem TypeScript nesta fase — JavaScript puro, consistente com o restante do projeto.
- `ItemRow` continua sendo o único componente que renderiza uma linha de item — tanto em aberto (`ItemList`) quanto comprado (`HistoryList`). Não duplicar a marcação de linha em `HistoryList`.
- `ItemForm` não conhece mais a categoria — quem injeta `categoria` no item novo é `page.jsx`, usando a aba ativa no momento do envio.
- `categoriaAtiva` tem uma única fonte de verdade: o estado em `page.jsx`. `ItemList` recebe `categoriaAtiva` e `onCategoriaChange` como props, sem `useState` próprio para isso.
- `valorReal` continua existindo no modelo de dados (não remover do schema/repositório) — fica `null` até uma feature futura de nota fiscal/QR code preenchê-lo automaticamente (fora de escopo deste plano).
- Efeito colateral aceito: ao reaproveitar `ItemRow` em `HistoryList`, o horário exato da compra (antes exibido como "· 22/07, 13:05" em cada item do histórico) deixa de aparecer por item — o agrupamento por mês continua sendo o único contexto temporal exibido. Isso é uma simplificação deliberada, não um bug a corrigir.
- Testes automatizados continuam rodando com Vitest + React Testing Library, sem necessidade do emulador do Firebase (nenhuma das mudanças deste plano toca a camada de dados/repositório).

---

## Task 1: `ItemRow` — remover pop-up de valor real ao marcar como comprado

**Files:**
- Modify: `E:\Projeto\src\components\ItemRow.jsx`
- Modify: `E:\Projeto\src\components\ItemRow.test.jsx`

**Interfaces:**
- Consumes: nada de outras tasks deste plano.
- Produces: `onToggle(item.id, { checked, valorReal: null })` — chamado imediatamente ao clicar na caixinha, sem perguntar nada. Consumido por `ItemList` e `HistoryList` (Tasks 3 e 4 deste plano) e por `page.jsx` (Task 5), que repassam essa chamada pra `setItemPurchased`.

- [ ] **Passo 1: Substituir o teste por um que reflita o novo comportamento (sem prompt)**

Substituir todo o conteúdo de `src/components/ItemRow.test.jsx` por:

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ItemRow } from "./ItemRow";

const baseItem = {
  id: "abc123",
  name: "Arroz",
  quantity: 2,
  categoria: "mercado",
  valorEstimado: 10,
  valorReal: null,
  checked: false,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  completedAt: null
};

describe("ItemRow", () => {
  it("mostra nome, quantidade e valor estimado", () => {
    render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />);

    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.getByText(/2 unidades/i)).toBeInTheDocument();
    expect(screen.getByText(/R\$ 10,00/)).toBeInTheDocument();
  });

  it("marca como comprado sem perguntar nada", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(<ItemRow item={baseItem} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} />);
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("abc123", { checked: true, valorReal: null });
  });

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

  it("chama onRemove ao clicar em remover", async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();

    render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={onRemove} />);
    await user.click(screen.getByRole("button", { name: /remover/i }));

    expect(onRemove).toHaveBeenCalledWith("abc123");
  });
});
```

- [ ] **Passo 2: Rodar os testes e confirmar que "marca como comprado sem perguntar nada" falha**

Run: `npm test -- ItemRow`
Expected: FALHA no teste "marca como comprado sem perguntar nada" — o código atual ainda chama `window.prompt`, que em jsdom sem mock retorna `null`, então `onToggle` nem chega a ser chamado (o handler atual reverte a caixinha e sai). O teste "desmarca sem perguntar nada" já passa (comportamento de desmarcar não muda).

- [ ] **Passo 3: Simplificar `handleToggle` em `ItemRow.jsx`**

Em `src/components/ItemRow.jsx`, substituir a função `handleToggle` inteira (linhas 16-29 do arquivo atual) por:

```jsx
  function handleToggle(event) {
    onToggle(item.id, { checked: event.target.checked, valorReal: null });
  }
```

O restante do arquivo (import, `formatMoney`, `handleSaveEdit`, o JSX de exibição/edição) não muda.

- [ ] **Passo 4: Rodar os testes e confirmar que passam**

Run: `npm test -- ItemRow`
Expected: PASS nos 4 testes de `ItemRow.test.jsx`.

- [ ] **Passo 5: Rodar a suíte completa**

Run: `npm test`
Expected: PASS em todos os arquivos (nenhum outro teste depende do comportamento de prompt do `ItemRow`).

- [ ] **Passo 6: Commit**

```bash
git add src/components/ItemRow.jsx src/components/ItemRow.test.jsx
git commit -m "feat: remove pop-up de valor real ao marcar item como comprado"
```

---

## Task 2: `ItemForm` — remover campo de categoria

**Files:**
- Modify: `E:\Projeto\src\components\ItemForm.jsx`
- Modify: `E:\Projeto\src\components\ItemForm.module.css`
- Modify: `E:\Projeto\src\components\ItemForm.test.jsx`

**Interfaces:**
- Consumes: nada de outras tasks deste plano.
- Produces: `<ItemForm onSubmit={({name, quantity, valorEstimado}) => {}} />` — o objeto não tem mais `categoria`. Consumido por `page.jsx` (Task 5), que injeta `categoria` antes de chamar `addItem`.

- [ ] **Passo 1: Substituir o teste, removendo a interação com o select de categoria**

Substituir todo o conteúdo de `src/components/ItemForm.test.jsx` por:

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ItemForm } from "./ItemForm";

describe("ItemForm", () => {
  it("chama onSubmit com os dados preenchidos, sem categoria", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ItemForm onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText(/nome do item/i), "Arroz");
    await user.clear(screen.getByLabelText(/quantidade/i));
    await user.type(screen.getByLabelText(/quantidade/i), "3");
    await user.type(screen.getByLabelText(/valor estimado/i), "12.50");
    await user.click(screen.getByRole("button", { name: /adicionar/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      name: "Arroz",
      quantity: "3",
      valorEstimado: "12.5"
    });
  });

  it("não tem mais campo de categoria", () => {
    render(<ItemForm onSubmit={vi.fn()} />);
    expect(screen.queryByLabelText(/categoria/i)).not.toBeInTheDocument();
  });

  it("não chama onSubmit se o nome estiver vazio", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ItemForm onSubmit={onSubmit} />);
    await user.click(screen.getByRole("button", { name: /adicionar/i }));

    expect(onSubmit).not.toHaveBeenCalled();
  });
});
```

- [ ] **Passo 2: Rodar os testes e confirmar que falham**

Run: `npm test -- ItemForm`
Expected: FALHA no primeiro teste (o `onSubmit` atual ainda inclui `categoria: "mercado"` no objeto, então `toHaveBeenCalledWith` não bate) e no segundo teste (o campo de categoria ainda existe).

- [ ] **Passo 3: Remover o campo de categoria em `ItemForm.jsx`**

Substituir todo o conteúdo de `src/components/ItemForm.jsx` por:

```jsx
"use client";

import { useState } from "react";
import styles from "./ItemForm.module.css";

export function ItemForm({ onSubmit }) {
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [valorEstimado, setValorEstimado] = useState("");

  function handleSubmit(event) {
    event.preventDefault();

    if (!name.trim()) return;

    onSubmit({ name, quantity, valorEstimado });

    setName("");
    setQuantity("1");
    setValorEstimado("");
  }

  return (
    <form className={styles.addForm} onSubmit={handleSubmit}>
      <label className={styles.visuallyHidden} htmlFor="nameInput">
        Nome do item
      </label>
      <input
        id="nameInput"
        className={styles.field}
        type="text"
        maxLength={80}
        placeholder="Nome do item"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />

      <label className={styles.visuallyHidden} htmlFor="quantityInput">
        Quantidade
      </label>
      <input
        id="quantityInput"
        className={styles.fieldQuantity}
        type="number"
        min={1}
        max={999}
        value={quantity}
        onChange={(event) => setQuantity(event.target.value)}
      />

      <label className={styles.visuallyHidden} htmlFor="valorEstimadoInput">
        Valor estimado
      </label>
      <input
        id="valorEstimadoInput"
        className={styles.field}
        type="number"
        step="0.01"
        min="0"
        placeholder="Valor estimado (opcional)"
        value={valorEstimado}
        onChange={(event) => setValorEstimado(event.target.value)}
      />

      <button className={styles.primaryBtn} type="submit">
        Adicionar
      </button>
    </form>
  );
}
```

- [ ] **Passo 4: Ajustar o CSS de 5 para 4 colunas em `ItemForm.module.css`**

Substituir todo o conteúdo de `src/components/ItemForm.module.css` por:

```css
.addForm {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 96px 160px auto;
  gap: 10px;
  align-items: start;
}

.field,
.fieldQuantity {
  min-width: 0;
  width: 100%;
  border: 0;
  border-radius: var(--radius-md);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-display);
  min-height: 54px;
  padding: 0 16px;
  outline: none;
}

.fieldQuantity {
  text-align: center;
  font-weight: 700;
}

.primaryBtn {
  min-height: 54px;
  padding: 0 18px;
  border: 0;
  border-radius: var(--radius-md);
  background: var(--accent-mercado);
  color: var(--accent-mercado-on);
  font-family: var(--font-display);
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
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

- [ ] **Passo 5: Rodar os testes e confirmar que passam**

Run: `npm test -- ItemForm`
Expected: PASS nos 3 testes de `ItemForm.test.jsx`.

- [ ] **Passo 6: Rodar a suíte completa**

Run: `npm test`
Expected: PASS em todos os arquivos.

- [ ] **Passo 7: Commit**

```bash
git add src/components/ItemForm.jsx src/components/ItemForm.module.css src/components/ItemForm.test.jsx
git commit -m "feat: remove campo de categoria do formulário de adicionar item"
```

---

## Task 3: `ItemList` — receber a aba ativa como prop controlada

**Files:**
- Modify: `E:\Projeto\src\components\ItemList.jsx`
- Modify: `E:\Projeto\src\components\ItemList.test.jsx`

**Interfaces:**
- Consumes: `<ItemRow />` (já existente, sem mudança de assinatura nesta task).
- Produces: `<ItemList items={items} categoriaAtiva={categoriaAtiva} onCategoriaChange={fn} onToggle={fn} onEdit={fn} onRemove={fn} />` — `categoriaAtiva` e `onCategoriaChange` são novos, substituindo o `useState` interno. Consumido por `page.jsx` (Task 5), que passa a possuir esse estado.

- [ ] **Passo 1: Substituir o teste, passando `categoriaAtiva`/`onCategoriaChange` como props**

Substituir todo o conteúdo de `src/components/ItemList.test.jsx` por:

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

describe("ItemList", () => {
  it("mostra só itens não comprados, filtrando pela categoriaAtiva recebida", () => {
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

    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.queryByText("Dipirona")).not.toBeInTheDocument();
    expect(screen.queryByText("Feijão")).not.toBeInTheDocument();
  });

  it("mostra itens da farmácia quando categoriaAtiva é farmacia", () => {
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

    expect(screen.getByText("Dipirona")).toBeInTheDocument();
    expect(screen.queryByText("Arroz")).not.toBeInTheDocument();
  });

  it("chama onCategoriaChange ao clicar na aba farmácia", async () => {
    const user = userEvent.setup();
    const onCategoriaChange = vi.fn();

    render(
      <ItemList
        items={items}
        categoriaAtiva="mercado"
        onCategoriaChange={onCategoriaChange}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    await user.click(screen.getByRole("tab", { name: /farmácia/i }));

    expect(onCategoriaChange).toHaveBeenCalledWith("farmacia");
  });
});
```

- [ ] **Passo 2: Rodar os testes e confirmar que falham**

Run: `npm test -- ItemList`
Expected: FALHA — o componente atual não aceita `categoriaAtiva`/`onCategoriaChange` como props (usa `useState` interno começando em `"mercado"`), então o teste "mostra itens da farmácia quando categoriaAtiva é farmacia" falha (a aba real ainda começa em mercado e ignora a prop), e "chama onCategoriaChange" falha (o clique chama `setCategoriaAtiva` interno, não a prop).

- [ ] **Passo 3: Tornar `categoriaAtiva` uma prop controlada em `ItemList.jsx`**

Substituir todo o conteúdo de `src/components/ItemList.jsx` por:

```jsx
"use client";

import { useState } from "react";
import { ItemRow } from "./ItemRow";
import styles from "./ItemList.module.css";

export function ItemList({ items, categoriaAtiva, onCategoriaChange, onToggle, onEdit, onRemove }) {
  const [ordenacao, setOrdenacao] = useState("recent");

  const itensDaAba = items.filter((item) => !item.checked && item.categoria === categoriaAtiva);

  const itensOrdenados = [...itensDaAba].sort((a, b) => {
    if (ordenacao === "alpha") {
      return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
    }
    return b.createdAt - a.createdAt;
  });

  return (
    <section>
      <div role="tablist" className={styles.tabs}>
        <button
          role="tab"
          aria-selected={categoriaAtiva === "mercado"}
          className={categoriaAtiva === "mercado" ? styles.tabActive : styles.tab}
          onClick={() => onCategoriaChange("mercado")}
        >
          Mercado
        </button>
        <button
          role="tab"
          aria-selected={categoriaAtiva === "farmacia"}
          className={categoriaAtiva === "farmacia" ? styles.tabActive : styles.tab}
          onClick={() => onCategoriaChange("farmacia")}
        >
          Farmácia
        </button>
      </div>

      <label>
        Ordenar
        <select value={ordenacao} onChange={(event) => setOrdenacao(event.target.value)}>
          <option value="recent">Recentemente adicionados</option>
          <option value="alpha">Ordem alfabética</option>
        </select>
      </label>

      {itensOrdenados.length === 0 ? (
        <div className={styles.emptyState}>
          <strong>Nenhum item aberto nessa aba</strong>
        </div>
      ) : (
        <ul className={styles.itemList}>
          {itensOrdenados.map((item) => (
            <ItemRow key={item.id} item={item} onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
          ))}
        </ul>
      )}
    </section>
  );
}
```

Note que `ordenacao` continua sendo estado interno do `ItemList` (não muda nesta task) — só `categoriaAtiva` sobe pra prop.

- [ ] **Passo 4: Rodar os testes e confirmar que passam**

Run: `npm test -- ItemList`
Expected: PASS nos 3 testes de `ItemList.test.jsx`.

- [ ] **Passo 5: Rodar a suíte completa**

Run: `npm test`
Expected: FALHA esperada em `page.jsx` só se houvesse teste automatizado pra ela — não há (ver Task 9 do plano original), então a suíte completa deve passar normalmente. Se algum outro teste quebrar por causa dessa mudança de props, pare e investigue antes de continuar.

- [ ] **Passo 6: Commit**

```bash
git add src/components/ItemList.jsx src/components/ItemList.test.jsx
git commit -m "refactor: categoriaAtiva vira prop controlada em ItemList"
```

---

## Task 4: `HistoryList` — reaproveitar `ItemRow` (editar, remover, desmarcar itens comprados)

**Files:**
- Modify: `E:\Projeto\src\components\HistoryList.jsx`
- Modify: `E:\Projeto\src\components\HistoryList.module.css`
- Modify: `E:\Projeto\src\components\HistoryList.test.jsx`

**Interfaces:**
- Consumes: `<ItemRow />` (Task 1 deste plano — já sem pop-up de valor real).
- Produces: `<HistoryList items={items} onToggle={fn} onEdit={fn} onRemove={fn} />` — `onToggle`/`onEdit`/`onRemove` são novos, repassados direto pra cada `ItemRow` renderizado. Consumido por `page.jsx` (Task 5).

- [ ] **Passo 1: Substituir o teste, passando os callbacks e cobrindo desmarcar/remover**

Substituir todo o conteúdo de `src/components/HistoryList.test.jsx` por:

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HistoryList } from "./HistoryList";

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
    render(<HistoryList items={[]} onToggle={() => {}} onEdit={() => {}} onRemove={() => {}} />);
    expect(screen.getByText(/nenhum item comprado ainda/i)).toBeInTheDocument();
  });

  it("agrupa itens comprados por mês e mostra o valor real", () => {
    render(<HistoryList items={[itemComprado]} onToggle={() => {}} onEdit={() => {}} onRemove={() => {}} />);

    expect(screen.getByText(/julho/i)).toBeInTheDocument();
    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.getByText(/R\$ 8,50/)).toBeInTheDocument();
  });

  it("permite desmarcar um item comprado", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(<HistoryList items={[itemComprado]} onToggle={onToggle} onEdit={() => {}} onRemove={() => {}} />);
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("1", { checked: false, valorReal: null });
  });

  it("permite remover um item comprado", async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();

    render(<HistoryList items={[itemComprado]} onToggle={() => {}} onEdit={() => {}} onRemove={onRemove} />);
    await user.click(screen.getByRole("button", { name: /remover/i }));

    expect(onRemove).toHaveBeenCalledWith("1");
  });
});
```

- [ ] **Passo 2: Rodar os testes e confirmar que falham**

Run: `npm test -- HistoryList`
Expected: FALHA nos testes "permite desmarcar" e "permite remover" — o componente atual não recebe `onToggle`/`onEdit`/`onRemove` e não renderiza checkbox nem botão de remover (só texto estático).

- [ ] **Passo 3: Reaproveitar `ItemRow` em `HistoryList.jsx`**

Substituir todo o conteúdo de `src/components/HistoryList.jsx` por:

```jsx
import { ItemRow } from "./ItemRow";
import { monthKeyFromTime, formatMonthLabel } from "../lib/itemHelpers";
import styles from "./HistoryList.module.css";

export function HistoryList({ items, onToggle, onEdit, onRemove }) {
  const comprados = items.filter((item) => item.checked);

  if (comprados.length === 0) {
    return (
      <div className={styles.emptyState}>
        <strong>Nenhum item comprado ainda</strong>
        <p>Quando um item for marcado, ele entra aqui organizado por mês.</p>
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
              <ItemRow key={item.id} item={item} onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
```

- [ ] **Passo 4: Remover do CSS as regras de linha que agora são responsabilidade do `ItemRow`**

Substituir todo o conteúdo de `src/components/HistoryList.module.css` por:

```css
.wrap {
  display: grid;
  gap: 12px;
}

.monthGroup {
  padding: 14px;
  border-radius: var(--radius-lg);
  background: var(--surface);
}

.monthTitle {
  font-family: var(--font-display);
  font-size: 13px;
  font-weight: 700;
  color: var(--quantity-accent);
  text-transform: capitalize;
  margin: 0 0 10px;
}

.itemList {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 8px;
}

.emptyState {
  padding: 24px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  text-align: center;
  color: var(--text-muted);
  font-family: var(--font-display);
}
```

- [ ] **Passo 5: Rodar os testes e confirmar que passam**

Run: `npm test -- HistoryList`
Expected: PASS nos 4 testes de `HistoryList.test.jsx`.

- [ ] **Passo 6: Rodar a suíte completa**

Run: `npm test`
Expected: PASS em todos os arquivos.

- [ ] **Passo 7: Commit**

```bash
git add src/components/HistoryList.jsx src/components/HistoryList.module.css src/components/HistoryList.test.jsx
git commit -m "feat: histórico reaproveita ItemRow, permitindo editar/remover/desmarcar item comprado"
```

---

## Task 5: `page.jsx` — aba ativa vira estado da página, categoria automática ao adicionar

**Files:**
- Modify: `E:\Projeto\src\app\page.jsx`

**Interfaces:**
- Consumes: `<ItemForm onSubmit={fn} />` sem categoria (Task 2), `<ItemList categoriaAtiva={} onCategoriaChange={} .../>` (Task 3), `<HistoryList onToggle={} onEdit={} onRemove={} />` (Task 4).
- Produces: a página `/` completa, com a aba ativa controlada em `page.jsx` e o histórico com ações. Não há teste automatizado dedicado pra esta task (consistente com a Task 9 do plano original) — verificação é a suíte completa passando + checagem manual no navegador.

- [ ] **Passo 1: Atualizar `page.jsx` para possuir `categoriaAtiva` e repassar os callbacks certos**

Substituir todo o conteúdo de `src/app/page.jsx` por:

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
  removeItem
} from "../lib/itemsRepository";
import { ItemForm } from "../components/ItemForm";
import { ItemList } from "../components/ItemList";
import { HistoryList } from "../components/HistoryList";
import { ConnectionStatus } from "../components/ConnectionStatus";
import { ShareLink } from "../components/ShareLink";

function ListaDeComprasContent() {
  const searchParams = useSearchParams();
  const listId = slugifyListId(searchParams.get("list") || "compartilhada");

  const [items, setItems] = useState([]);
  const [connected, setConnected] = useState(null);
  const [categoriaAtiva, setCategoriaAtiva] = useState("mercado");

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

    return () => unsubscribeItems();
  }, [listId]);

  const database = getFirebaseDatabase();

  return (
    <main className="app">
      <header>
        <h1>Lista compartilhada</h1>
        <p>Todo mundo com o mesmo link vê e edita os itens em tempo real.</p>
        <ConnectionStatus connected={connected} />
      </header>

      <ItemForm
        onSubmit={(details) => addItem(database, listId, { ...details, categoria: categoriaAtiva })}
      />

      <ShareLink url={typeof window !== "undefined" ? window.location.href : ""} />

      <ItemList
        items={items}
        categoriaAtiva={categoriaAtiva}
        onCategoriaChange={setCategoriaAtiva}
        onToggle={(itemId, patch) => setItemPurchased(database, listId, itemId, patch)}
        onEdit={(itemId, details) => updateItemDetails(database, listId, itemId, details)}
        onRemove={(itemId) => removeItem(database, listId, itemId)}
      />

      <HistoryList
        items={items}
        onToggle={(itemId, patch) => setItemPurchased(database, listId, itemId, patch)}
        onEdit={(itemId, details) => updateItemDetails(database, listId, itemId, details)}
        onRemove={(itemId) => removeItem(database, listId, itemId)}
      />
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

- [ ] **Passo 2: Rodar a suíte completa**

Run: `npm test`
Expected: PASS em todos os arquivos (nenhum teste automatizado exercita `page.jsx` diretamente).

- [ ] **Passo 3: Verificação manual no navegador**

Rodar `npm run dev` (com `NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true` no `.env.local`, e o emulador `npm run emulators` ativo), abrir `http://localhost:3000/?list=teste-manual` e conferir:
- O formulário não tem mais campo de categoria.
- Com a aba "Mercado" selecionada, adicionar um item — ele deve aparecer na aba Mercado.
- Trocar pra aba "Farmácia" e adicionar outro item — ele deve aparecer só na aba Farmácia.
- Marcar um item como comprado — não deve aparecer nenhum pop-up; o item deve sumir da lista em aberto e aparecer no histórico.
- No histórico, confirmar que dá pra editar o item, remover o item, e desmarcá-lo (ele deve voltar pra lista em aberto, na aba certa).

- [ ] **Passo 4: Commit**

```bash
git add src/app/page.jsx
git commit -m "refactor: aba ativa decide categoria do item novo, sem campo manual no formulário"
```

---

## Self-Review (checagem feita antes de considerar o plano pronto)

- **Cobertura da spec:** Mudança 1 (remover pop-up de valor real) → Task 1. Mudança 2 (editar/remover/desmarcar comprados) → Task 4. Mudança 3 (categoria automática pela aba ativa) → Tasks 2, 3 e 5 juntas (Task 2 tira o campo do formulário, Task 3 sobe o estado da aba pra fora do `ItemList`, Task 5 fecha o ciclo em `page.jsx` injetando a categoria e repassando os callbacks).
- **Placeholders:** nenhum "TBD"/"implementar depois" — todo código está completo em cada passo.
- **Consistência de tipos:** `onToggle(id, {checked, valorReal})`, `onEdit(id, {name, quantity, categoria, valorEstimado})` e `onRemove(id)` mantêm exatamente a mesma assinatura já usada por `itemsRepository.js` (Task 4 do plano original) — nenhuma mudança na camada de dados foi necessária. `ItemForm`'s `onSubmit` payload (`{name, quantity, valorEstimado}`) é consistente entre a Task 2 (quem produz) e a Task 5 (quem consome, injetando `categoria`).
