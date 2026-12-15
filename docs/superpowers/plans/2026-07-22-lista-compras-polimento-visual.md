# Polimento Visual e Reordenação — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Estilizar os botões/campos sem estilo do app, dar cor de destaque própria pra aba Farmácia, adicionar animações sutis nas ações, e permitir reordenar itens manualmente por arrastar.

**Architecture:** Mudanças incrementais em componentes React existentes (`src/components/*`, `src/app/page.jsx`) e no design system global (`src/app/globals.css`). Reordenação adiciona um campo `ordem` ao modelo de item no Firebase Realtime Database e uma função nova em `itemsRepository.js`. Motion usa a lib `framer-motion` (dependência nova).

**Tech Stack:** Next.js 14 (App Router) + React 18, JavaScript puro (sem TypeScript), CSS Modules, Firebase Realtime Database, Vitest + React Testing Library, `framer-motion` (nova).

## Global Constraints

- Sem TypeScript nesta fase (JavaScript puro), conforme `CLAUDE.md`.
- Realtime Database (não Firestore) — reordenação usa `update()` multi-path, não uma coleção nova.
- `--accent-mercado` (verde) não muda. Novo par: `--accent-farmacia` claro `#C0392B` / texto `#ffffff`, escuro `#E05A4A` / texto `#0a0605`.
- `framer-motion` é a primeira dependência de UI nova do projeto — instalar `^12.42.2` (versão atual confirmada via `npm view framer-motion version`).
- Testes seguem o padrão existente: Vitest + React Testing Library; `itemsRepository.test.js` roda contra o emulador do Firebase (`npm run emulators` precisa estar de pé — porta 9000). Rodar `npm run dev` + `npm run emulators` juntos pra qualquer verificação manual.
- **`window.matchMedia` não existe no jsdom desse projeto** (confirmado rodando um teste de sondagem) — precisa de um mock em `vitest.setup.js` antes de qualquer componente usar `framer-motion`, senão a suíte inteira quebra.
- **Classes de CSS Modules não viram o nome literal no DOM em teste** (ex: `styles.tabActive` vira `_tabActive_8075bd`, confirmado por sondagem). Testes que verificam uma classe de CSS Module usam `element.className` com regex (`toMatch(/nomeDaClasse/)`) ou `document.querySelector('[class*="nomeDaClasse"]')` — nunca `toHaveClass("nomeDaClasse")` pra essas. Classes globais literais (`.btn`, `.btnPrimary` etc., definidas fora de um `*.module.css`) são strings exatas no DOM e usam `toHaveClass` normalmente.
- Animação/drag em si (comportamento visual do Framer Motion) não é coberta por teste automatizado — jsdom não simula gestos de ponteiro de forma confiável. Verificação é manual, com passos concretos em cada task que precisar.

---

### Task 1: Sistema de botões compartilhado — classes globais + `ItemRow`

**Files:**
- Modify: `src/app/globals.css` (adicionar classes no fim do arquivo, depois da linha 56)
- Modify: `src/components/ItemRow.jsx`
- Test: `src/components/ItemRow.test.jsx`

**Interfaces:**
- Produces: classes globais `.btn`, `.btnPrimary`, `.btnSecondary`, `.btnDanger` (usadas por outras tasks: Task 2 em `ShareLink`, Task 4 em `ItemForm`).

- [ ] **Step 1: Escrever os testes que falham**

Adicionar ao final de `src/components/ItemRow.test.jsx` (dentro do `describe("ItemRow", ...)`, depois do último `it`):

```jsx
  it("aplica estilo compartilhado nos botões de ação", () => {
    render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />);

    expect(screen.getByRole("button", { name: /editar/i })).toHaveClass("btn", "btnSecondary");
    expect(screen.getByRole("button", { name: /remover/i })).toHaveClass("btn", "btnDanger");
  });

  it("aplica estilo compartilhado nos botões do formulário de edição", async () => {
    const user = userEvent.setup();
    render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /editar/i }));

    expect(screen.getByRole("button", { name: /salvar edição/i })).toHaveClass("btn", "btnPrimary");
    expect(screen.getByRole("button", { name: /cancelar edição/i })).toHaveClass("btn", "btnSecondary");
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: FAIL nos dois testes novos (botões sem `className`, `toHaveClass` não encontra nada).

- [ ] **Step 3: Adicionar as classes globais**

Adicionar ao final de `src/app/globals.css` (depois da linha 56, `.app { ... }`):

```css

.btn {
  border: 0;
  border-radius: var(--radius-md);
  font-family: var(--font-display);
  font-size: 13px;
  font-weight: 700;
  padding: 10px 16px;
  cursor: pointer;
  transition: transform 0.1s ease;
}

.btn:active {
  transform: scale(0.97);
}

.btnPrimary {
  background: var(--accent-mercado);
  color: var(--accent-mercado-on);
}

.btnSecondary {
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--tab-inactive-bg);
}

.btnDanger {
  background: var(--surface);
  color: #b3392c;
  border: 1px solid #b3392c55;
}

.field {
  min-width: 0;
  width: 100%;
  border: 0;
  border-radius: var(--radius-md);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-display);
  min-height: 44px;
  padding: 0 16px;
  outline: none;
}
```

- [ ] **Step 4: Aplicar as classes em `ItemRow.jsx`**

Em `src/components/ItemRow.jsx`, no branch de edição (linhas 53-58), trocar:

```jsx
          <button type="submit" aria-label="Salvar edição">
            Salvar
          </button>
          <button type="button" aria-label="Cancelar edição" onClick={() => setIsEditing(false)}>
            Cancelar
          </button>
```

por:

```jsx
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
```

No branch normal (linhas 79-86), trocar:

```jsx
      <div className={styles.rowActions}>
        <button type="button" aria-label={`Editar ${item.name}`} onClick={() => setIsEditing(true)}>
          Editar
        </button>
        <button type="button" aria-label={`Remover ${item.name}`} onClick={() => onRemove(item.id)}>
          Remover
        </button>
      </div>
```

por:

```jsx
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
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: PASS em todos os testes (os 4 antigos + os 2 novos).

- [ ] **Step 6: Commit**

```bash
git add src/app/globals.css src/components/ItemRow.jsx src/components/ItemRow.test.jsx
git commit -m "feat: sistema de botões compartilhado (.btn/.btnPrimary/.btnSecondary/.btnDanger)"
```

---

### Task 2: Estilo compartilhado em `ShareLink` e no select "Ordenar"

**Files:**
- Create: `src/components/ShareLink.module.css`
- Create: `src/components/ShareLink.test.jsx`
- Modify: `src/components/ShareLink.jsx`
- Modify: `src/components/ItemList.jsx`
- Modify: `src/components/ItemList.test.jsx`

**Interfaces:**
- Consumes: classes globais `.btn`, `.btnSecondary`, `.field` (de Task 1).

- [ ] **Step 1: Escrever o teste que falha para `ShareLink`**

Criar `src/components/ShareLink.test.jsx`:

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ShareLink } from "./ShareLink";

describe("ShareLink", () => {
  it("mostra o link com estilo compartilhado e copia ao clicar no botão", async () => {
    const user = userEvent.setup();
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue() } });

    render(<ShareLink url="http://localhost:3000/?list=teste" />);

    const input = screen.getByLabelText(/link da lista/i);
    expect(input).toHaveValue("http://localhost:3000/?list=teste");
    expect(input).toHaveClass("field");

    const botao = screen.getByRole("button", { name: /copiar link/i });
    expect(botao).toHaveClass("btn", "btnSecondary");

    await user.click(botao);

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("http://localhost:3000/?list=teste");
    expect(screen.getByRole("status")).toHaveTextContent("Link copiado");
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ShareLink.test.jsx`
Expected: FAIL (arquivo `ShareLink.jsx` ainda não importa `styles`, elementos sem `className`).

- [ ] **Step 3: Criar `ShareLink.module.css`**

Criar `src/components/ShareLink.module.css`:

```css
.wrap {
  display: flex;
  gap: 8px;
  align-items: center;
}

.status {
  font-family: var(--font-display);
  font-size: 12px;
  color: var(--text-muted);
}
```

- [ ] **Step 4: Atualizar `ShareLink.jsx`**

Substituir todo o conteúdo de `src/components/ShareLink.jsx`:

```jsx
"use client";

import { useState } from "react";
import styles from "./ShareLink.module.css";

export function ShareLink({ url }) {
  const [mensagem, setMensagem] = useState("");

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url);
      setMensagem("Link copiado");
    } catch {
      setMensagem("Selecione o link pra copiar");
    }
  }

  return (
    <div className={styles.wrap}>
      <input className="field" type="text" readOnly value={url} aria-label="Link da lista" />
      <button type="button" className="btn btnSecondary" onClick={handleCopy}>
        Copiar link
      </button>
      {mensagem && (
        <span role="status" className={styles.status}>
          {mensagem}
        </span>
      )}
    </div>
  );
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ShareLink.test.jsx`
Expected: PASS.

- [ ] **Step 6: Escrever o teste que falha para o select "Ordenar"**

Adicionar ao final de `src/components/ItemList.test.jsx` (dentro do `describe("ItemList", ...)`):

```jsx

  it("aplica estilo compartilhado no campo de ordenar", () => {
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

    expect(screen.getByLabelText(/ordenar/i)).toHaveClass("field");
  });
```

- [ ] **Step 7: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemList.test.jsx`
Expected: FAIL no teste novo (select sem `className`).

- [ ] **Step 8: Aplicar a classe no select**

Em `src/components/ItemList.jsx`, linha 42, trocar:

```jsx
        <select value={ordenacao} onChange={(event) => setOrdenacao(event.target.value)}>
```

por:

```jsx
        <select className="field" value={ordenacao} onChange={(event) => setOrdenacao(event.target.value)}>
```

- [ ] **Step 9: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemList.test.jsx src/components/ShareLink.test.jsx`
Expected: PASS em tudo.

- [ ] **Step 10: Commit**

```bash
git add src/components/ShareLink.jsx src/components/ShareLink.module.css src/components/ShareLink.test.jsx src/components/ItemList.jsx src/components/ItemList.test.jsx
git commit -m "feat: aplica sistema de botões/campos em ShareLink e no select Ordenar"
```

---

### Task 3: Cor de destaque própria da aba Farmácia

**Files:**
- Modify: `src/app/globals.css`
- Modify: `src/components/ItemList.module.css`
- Modify: `src/components/ItemList.jsx`
- Modify: `src/components/ItemList.test.jsx`

**Interfaces:**
- Produces: tokens `--accent-farmacia`, `--accent-farmacia-on` (usados por Task 4).

- [ ] **Step 1: Escrever os testes que falham**

Adicionar ao final de `src/components/ItemList.test.jsx`:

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

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemList.test.jsx`
Expected: FAIL nos dois testes novos (classe `tabActiveFarmacia` não existe ainda; hoje as duas abas ativas usam `tabActive`).

- [ ] **Step 3: Adicionar os tokens de cor em `globals.css`**

Em `src/app/globals.css`, no bloco `:root` (depois da linha 13, `--quantity-accent: #1f6b28;`), adicionar:

```css
  --accent-farmacia: #c0392b;
  --accent-farmacia-on: #ffffff;
  --quantity-accent-farmacia: #c0392b;
```

No bloco `@media (prefers-color-scheme: dark)` (depois da linha 33, `--quantity-accent: #5fcb6e;`), adicionar:

```css
    --accent-farmacia: #e05a4a;
    --accent-farmacia-on: #0a0605;
    --quantity-accent-farmacia: #e05a4a;
```

- [ ] **Step 4: Atualizar `ItemList.module.css`**

Em `src/components/ItemList.module.css`, trocar as linhas 7-26:

```css
.tab,
.tabActive {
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

.tabActive {
  background: var(--accent-mercado);
  color: var(--accent-mercado-on);
}
```

por:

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

- [ ] **Step 5: Atualizar `ItemList.jsx`**

Em `src/components/ItemList.jsx`, linhas 21-38, trocar:

```jsx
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
```

por:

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

- [ ] **Step 6: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemList.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 7: Commit**

```bash
git add src/app/globals.css src/components/ItemList.module.css src/components/ItemList.jsx src/components/ItemList.test.jsx
git commit -m "feat: aba Farmácia ganha cor de destaque própria (vermelho)"
```

---

### Task 4: Botão "Adicionar" e quantidade coloridos por categoria

**Files:**
- Modify: `src/components/ItemForm.jsx`
- Modify: `src/components/ItemForm.module.css`
- Modify: `src/components/ItemForm.test.jsx`
- Modify: `src/components/ItemRow.jsx`
- Modify: `src/components/ItemRow.module.css`
- Modify: `src/components/ItemRow.test.jsx`
- Modify: `src/app/page.jsx`

**Interfaces:**
- Consumes: `.btn`/`.btnPrimary` (Task 1), `--accent-farmacia`/`--quantity-accent-farmacia` (Task 3).
- Produces: `ItemForm` passa a aceitar prop `categoriaAtiva` (string `"mercado" | "farmacia"`).

- [ ] **Step 1: Escrever o teste que falha para `ItemForm`**

Em `src/components/ItemForm.test.jsx`, adicionar ao final (dentro do `describe`):

```jsx

  it("botão Adicionar usa a cor da categoria ativa", () => {
    const { rerender } = render(<ItemForm onSubmit={vi.fn()} categoriaAtiva="mercado" />);
    expect(screen.getByRole("button", { name: /adicionar/i }).className).toMatch(/btnPrimaryMercado/);

    rerender(<ItemForm onSubmit={vi.fn()} categoriaAtiva="farmacia" />);
    expect(screen.getByRole("button", { name: /adicionar/i }).className).toMatch(/btnPrimaryFarmacia/);
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemForm.test.jsx`
Expected: FAIL (botão hoje sempre usa `styles.primaryBtn`, sem variar por categoria).

- [ ] **Step 3: Atualizar `ItemForm.module.css`**

Em `src/components/ItemForm.module.css`, trocar as linhas 27-38:

```css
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
```

por:

```css
.primaryBtn {
  min-height: 54px;
  padding: 0 18px;
  font-size: 15px;
}

.btnPrimaryMercado {
  background: var(--accent-mercado);
  color: var(--accent-mercado-on);
}

.btnPrimaryFarmacia {
  background: var(--accent-farmacia);
  color: var(--accent-farmacia-on);
}
```

- [ ] **Step 4: Atualizar `ItemForm.jsx`**

Em `src/components/ItemForm.jsx`, linha 6, trocar:

```jsx
export function ItemForm({ onSubmit }) {
```

por:

```jsx
export function ItemForm({ onSubmit, categoriaAtiva }) {
```

Linhas 65-67, trocar:

```jsx
      <button className={styles.primaryBtn} type="submit">
        Adicionar
      </button>
```

por:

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

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemForm.test.jsx`
Expected: PASS em todos os testes (os 3 antigos continuam passando — não usam `categoriaAtiva`, então fica `undefined`, cai no `else` `btnPrimaryMercado`, o que não quebra nenhuma asserção existente).

- [ ] **Step 6: Escrever o teste que falha para a quantidade colorida em `ItemRow`**

Em `src/components/ItemRow.test.jsx`, adicionar ao final:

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

- [ ] **Step 7: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: FAIL (hoje a quantidade sempre usa `styles.quantity`, sem variar por categoria).

- [ ] **Step 8: Atualizar `ItemRow.module.css`**

Em `src/components/ItemRow.module.css`, trocar as linhas 24-29:

```css
.quantity {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 13px;
  color: var(--quantity-accent);
}
```

por:

```css
.quantity {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 13px;
}

.quantityMercado {
  color: var(--quantity-accent);
}

.quantityFarmacia {
  color: var(--quantity-accent-farmacia);
}
```

- [ ] **Step 9: Atualizar `ItemRow.jsx`**

Em `src/components/ItemRow.jsx`, linhas 74-76, trocar:

```jsx
        <span className={styles.quantity}>
          {item.quantity} {item.quantity === 1 ? "unidade" : "unidades"}
        </span>
```

por:

```jsx
        <span
          className={`${styles.quantity} ${
            item.categoria === "farmacia" ? styles.quantityFarmacia : styles.quantityMercado
          }`}
        >
          {item.quantity} {item.quantity === 1 ? "unidade" : "unidades"}
        </span>
```

- [ ] **Step 10: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 11: Passar `categoriaAtiva` de `page.jsx` pro `ItemForm`**

Em `src/app/page.jsx`, linhas 54-56, trocar:

```jsx
      <ItemForm
        onSubmit={(details) => addItem(database, listId, { ...details, categoria: categoriaAtiva })}
      />
```

por:

```jsx
      <ItemForm
        categoriaAtiva={categoriaAtiva}
        onSubmit={(details) => addItem(database, listId, { ...details, categoria: categoriaAtiva })}
      />
```

- [ ] **Step 12: Rodar a suíte inteira e confirmar que passa**

Run: `npx vitest run`
Expected: PASS em todos os arquivos (nenhuma quebra nos componentes que consomem `ItemForm`/`ItemRow`).

- [ ] **Step 13: Commit**

```bash
git add src/components/ItemForm.jsx src/components/ItemForm.module.css src/components/ItemForm.test.jsx src/components/ItemRow.jsx src/components/ItemRow.module.css src/components/ItemRow.test.jsx src/app/page.jsx
git commit -m "feat: botão Adicionar e quantidade do item usam a cor da categoria"
```

---

### Task 5: Instalar Framer Motion e animar entrada/saída de item + troca de aba

**Files:**
- Modify: `package.json` (via `npm install`)
- Modify: `vitest.setup.js`
- Modify: `src/components/ItemList.jsx`
- Modify: `src/components/HistoryList.jsx`

**Interfaces:**
- Produces: dependência `framer-motion` disponível pro resto do plano (Task 8/9 usam `Reorder`).

- [ ] **Step 1: Instalar a dependência**

Run: `npm install framer-motion@^12.42.2`
Expected: `package.json` e `package-lock.json` atualizados, sem erro.

- [ ] **Step 2: Adicionar o mock de `matchMedia` (senão a suíte inteira quebra)**

Substituir todo o conteúdo de `vitest.setup.js`:

```js
import "@testing-library/jest-dom/vitest";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false
  })
});
```

- [ ] **Step 3: Rodar a suíte inteira antes de mexer nos componentes (linha de base)**

Run: `npx vitest run`
Expected: PASS em tudo (confirma que o mock não quebrou nada antes de introduzir `framer-motion` nos componentes).

- [ ] **Step 4: Animar entrada/saída de item em `ItemList`**

Em `src/components/ItemList.jsx`, linha 3, trocar:

```jsx
import { useState } from "react";
```

por:

```jsx
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
```

Linhas 52-58, trocar:

```jsx
      ) : (
        <ul className={styles.itemList}>
          {itensOrdenados.map((item) => (
            <ItemRow key={item.id} item={item} onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
          ))}
        </ul>
      )}
```

por:

```jsx
      ) : (
        <ul className={styles.itemList}>
          <AnimatePresence initial={false}>
            {itensOrdenados.map((item) => (
              <motion.li
                key={item.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.18 }}
              >
                <ItemRow item={item} onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
```

Como o `<ItemRow>` agora fica dentro de um `<motion.li>`, ele não pode continuar renderizando seu próprio `<li>` (ficaria `<li><li>...</li></li>`, HTML inválido). Em `src/components/ItemRow.jsx`, linha 36, trocar:

```jsx
      <li className={styles.itemRow}>
```

por:

```jsx
      <div className={styles.itemRow}>
```

E linha 61 (fechamento correspondente), trocar:

```jsx
      </li>
    );
  }

  return (
    <li className={`${styles.itemRow} ${item.checked ? styles.checked : ""}`}>
```

por:

```jsx
      </div>
    );
  }

  return (
    <div className={`${styles.itemRow} ${item.checked ? styles.checked : ""}`}>
```

E linha 87-88, trocar:

```jsx
      </div>
    </li>
  );
}
```

por:

```jsx
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Ajustar `HistoryList.jsx` pro mesmo formato (`ItemRow` sem `<li>` próprio)**

Em `src/components/HistoryList.jsx`, linha 29-33, trocar:

```jsx
          <ul className={styles.itemList}>
            {itensDoMes.map((item) => (
              <ItemRow key={item.id} item={item} onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
            ))}
          </ul>
```

por:

```jsx
          <ul className={styles.itemList}>
            {itensDoMes.map((item) => (
              <li key={item.id}>
                <ItemRow item={item} onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
              </li>
            ))}
          </ul>
```

- [ ] **Step 6: Rodar a suíte inteira e confirmar que passa**

Run: `npx vitest run`
Expected: PASS em tudo — `ItemRow.test.jsx` continua passando porque as asserções são por `role`/texto, não pela tag (`li` virou `div`, mas isso não é testado diretamente).

- [ ] **Step 7: Crossfade ao trocar de aba**

Em `src/components/ItemList.jsx`, envolver o bloco inteiro de conteúdo da lista com uma chave que força remontagem ao trocar de categoria, usando `motion.div`. Trocar (bloco completo, do `{itensOrdenados.length === 0` até o `)}` final que fecha esse ternário — é o mesmo bloco que o Step 4 já modificou por dentro):

```jsx
      {itensOrdenados.length === 0 ? (
        <div className={styles.emptyState}>
          <strong>Nenhum item aberto nessa aba</strong>
        </div>
      ) : (
        <ul className={styles.itemList}>
          <AnimatePresence initial={false}>
            {itensOrdenados.map((item) => (
              <motion.li
                key={item.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.18 }}
              >
                <ItemRow item={item} onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
```

por (mesmo conteúdo interno, só acrescenta o `motion.div` por fora, sem reindentar o miolo):

```jsx
      <motion.div
        key={categoriaAtiva}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.15 }}
      >
      {itensOrdenados.length === 0 ? (
        <div className={styles.emptyState}>
          <strong>Nenhum item aberto nessa aba</strong>
        </div>
      ) : (
        <ul className={styles.itemList}>
          <AnimatePresence initial={false}>
            {itensOrdenados.map((item) => (
              <motion.li
                key={item.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.18 }}
              >
                <ItemRow item={item} onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      </motion.div>
```

- [ ] **Step 8: Rodar a suíte inteira de novo e confirmar que passa**

Run: `npx vitest run`
Expected: PASS em tudo.

- [ ] **Step 9: Verificação manual (animação em si não é testada por unit test)**

Rodar `npm run dev` e `npm run emulators` juntos. Abrir `http://localhost:3000`, adicionar um item (deve aparecer com fade + leve deslize), marcar/remover um item (deve sumir com fade), trocar de aba Mercado ↔ Farmácia (conteúdo deve trocar com crossfade suave, não instantâneo).

- [ ] **Step 10: Commit**

```bash
git add package.json package-lock.json vitest.setup.js src/components/ItemList.jsx src/components/ItemRow.jsx src/components/HistoryList.jsx
git commit -m "feat: anima entrada/saída de item e troca de aba com framer-motion"
```

---

### Task 6: Campo `ordem` no modelo de dados

**Files:**
- Modify: `src/lib/itemHelpers.js`
- Modify: `src/lib/itemHelpers.test.js`
- Modify: `src/lib/itemsRepository.js`
- Modify: `src/lib/itemsRepository.test.js`

**Interfaces:**
- Produces: `normalizeItem` retorna também `ordem` (`number | null`); `reorderItems(database, listId, itemIds)` — grava `ordem` sequencial (`0, 1, 2...`) pros ids passados, na ordem do array.

- [ ] **Step 1: Escrever os testes que falham para `itemHelpers`**

Em `src/lib/itemHelpers.test.js`, adicionar dentro do `describe("normalizeItem", ...)`:

```js

  it("mantém ordem null quando ausente", () => {
    const item = normalizeItem("abc123", { name: "Arroz", quantity: 2 });
    expect(item.ordem).toBeNull();
  });

  it("preserva o campo ordem quando presente", () => {
    const item = normalizeItem("abc123", { name: "Arroz", quantity: 2, ordem: 3 });
    expect(item.ordem).toBe(3);
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/itemHelpers.test.js`
Expected: FAIL (`item.ordem` é `undefined`, não `null`/`3`).

- [ ] **Step 3: Atualizar `normalizeItem`**

Em `src/lib/itemHelpers.js`, linhas 22-35, trocar:

```js
export function normalizeItem(id, value) {
  return {
    id,
    name: normalizeText(value.name),
    quantity: normalizeQuantity(value.quantity ?? 1),
    categoria: normalizeCategoria(value.categoria),
    valorEstimado: normalizeValor(value.valorEstimado),
    valorReal: normalizeValor(value.valorReal),
    checked: Boolean(value.checked),
    createdAt: Number.isFinite(Number(value.createdAt)) ? Number(value.createdAt) : Date.now(),
    updatedAt: Number.isFinite(Number(value.updatedAt)) ? Number(value.updatedAt) : Date.now(),
    completedAt: Number.isFinite(Number(value.completedAt)) ? Number(value.completedAt) : null
  };
}
```

por:

```js
export function normalizeItem(id, value) {
  return {
    id,
    name: normalizeText(value.name),
    quantity: normalizeQuantity(value.quantity ?? 1),
    categoria: normalizeCategoria(value.categoria),
    valorEstimado: normalizeValor(value.valorEstimado),
    valorReal: normalizeValor(value.valorReal),
    checked: Boolean(value.checked),
    createdAt: Number.isFinite(Number(value.createdAt)) ? Number(value.createdAt) : Date.now(),
    updatedAt: Number.isFinite(Number(value.updatedAt)) ? Number(value.updatedAt) : Date.now(),
    completedAt: Number.isFinite(Number(value.completedAt)) ? Number(value.completedAt) : null,
    ordem: Number.isFinite(Number(value.ordem)) ? Number(value.ordem) : null
  };
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/itemHelpers.test.js`
Expected: PASS em tudo.

- [ ] **Step 5: Escrever o teste que falha para `reorderItems` (precisa do emulador rodando)**

Em `src/lib/itemsRepository.test.js`, linha 1-10, trocar o import:

```js
import {
  subscribeToItems,
  addItem,
  updateItemDetails,
  setItemPurchased,
  removeItem
} from "./itemsRepository";
```

por:

```js
import {
  subscribeToItems,
  addItem,
  updateItemDetails,
  setItemPurchased,
  removeItem,
  reorderItems
} from "./itemsRepository";
```

Adicionar ao final do arquivo:

```js

describe("reorderItems", () => {
  it("grava a ordem sequencial dos itens informados", async () => {
    await addItem(database, "teste-vitest", { name: "Arroz", quantity: 1 });
    await addItem(database, "teste-vitest", { name: "Feijão", quantity: 1 });

    const items = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    const [primeiro, segundo] = items;
    await reorderItems(database, "teste-vitest", [segundo.id, primeiro.id]);

    const reordenados = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    const porId = Object.fromEntries(reordenados.map((item) => [item.id, item]));
    expect(porId[segundo.id].ordem).toBe(0);
    expect(porId[primeiro.id].ordem).toBe(1);
  });
});
```

- [ ] **Step 6: Confirmar que o emulador está rodando e o teste falha**

Run: `netstat -ano | grep :9000` (Windows/Git Bash) — se não retornar nada, rodar `npm run emulators` antes (em outro terminal/background) e esperar a porta 9000 aparecer.

Run: `npx vitest run src/lib/itemsRepository.test.js`
Expected: FAIL (`reorderItems` não existe, `TypeError`).

- [ ] **Step 7: Implementar `reorderItems`**

Em `src/lib/itemsRepository.js`, adicionar ao final do arquivo:

```js

export async function reorderItems(database, listId, itemIds) {
  const updates = {};
  itemIds.forEach((itemId, index) => {
    updates[`${itemsPath(listId)}/${itemId}/ordem`] = index;
  });
  await update(ref(database), updates);
}
```

- [ ] **Step 8: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/itemsRepository.test.js`
Expected: PASS em tudo.

- [ ] **Step 9: Commit**

```bash
git add src/lib/itemHelpers.js src/lib/itemHelpers.test.js src/lib/itemsRepository.js src/lib/itemsRepository.test.js
git commit -m "feat: campo ordem no item e função reorderItems"
```

---

### Task 7: Modo "Minha ordem" no dropdown de ordenação

**Files:**
- Modify: `src/components/ItemList.jsx`
- Modify: `src/components/ItemList.module.css`
- Modify: `src/components/ItemRow.jsx`
- Modify: `src/components/ItemRow.module.css`
- Modify: `src/components/ItemList.test.jsx`

**Interfaces:**
- Consumes: `item.ordem` (Task 6).
- Produces: `ItemRow` aceita prop nova `draggable` (boolean, default `false`) — mostra a alça de arrastar quando `true`. Usado por Task 8.

- [ ] **Step 1: Escrever os testes que falham**

Adicionar ao final de `src/components/ItemList.test.jsx`:

```jsx

  it("mostra a opção 'Minha ordem' e ordena os itens pelo campo ordem nesse modo", async () => {
    const user = userEvent.setup();
    const itemsComOrdem = [
      { id: "1", name: "Arroz", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 1, updatedAt: 1, completedAt: null, ordem: 1 },
      { id: "2", name: "Banana", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 5, updatedAt: 5, completedAt: null, ordem: 0 }
    ];

    render(
      <ItemList
        items={itemsComOrdem}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    await user.selectOptions(screen.getByLabelText(/ordenar/i), "custom");

    const nomes = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(nomes[0]).toMatch(/Banana/);
    expect(nomes[1]).toMatch(/Arroz/);
  });

  it("mostra a alça de arrastar só no modo 'Minha ordem'", async () => {
    const user = userEvent.setup();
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

    expect(document.querySelector('[class*="dragHandle"]')).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/ordenar/i), "custom");

    expect(document.querySelector('[class*="dragHandle"]')).toBeInTheDocument();
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemList.test.jsx`
Expected: FAIL nos dois testes novos (opção "custom" não existe no select; sem alça de arrastar).

- [ ] **Step 3: Adicionar a opção no select**

Em `src/components/ItemList.jsx`, linhas 43-44, trocar:

```jsx
          <option value="recent">Recentemente adicionados</option>
          <option value="alpha">Ordem alfabética</option>
```

por:

```jsx
          <option value="recent">Recentemente adicionados</option>
          <option value="alpha">Ordem alfabética</option>
          <option value="custom">Minha ordem</option>
```

- [ ] **Step 4: Ordenar por `ordem` no modo custom**

Em `src/components/ItemList.jsx`, linhas 12-17, trocar:

```jsx
  const itensOrdenados = [...itensDaAba].sort((a, b) => {
    if (ordenacao === "alpha") {
      return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
    }
    return b.createdAt - a.createdAt;
  });
```

por:

```jsx
  const itensOrdenados = [...itensDaAba].sort((a, b) => {
    if (ordenacao === "alpha") {
      return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
    }
    if (ordenacao === "custom") {
      const ordemA = a.ordem ?? Number.MAX_SAFE_INTEGER;
      const ordemB = b.ordem ?? Number.MAX_SAFE_INTEGER;
      if (ordemA !== ordemB) return ordemA - ordemB;
      return b.createdAt - a.createdAt;
    }
    return b.createdAt - a.createdAt;
  });
```

- [ ] **Step 5: Passar `draggable` pro `ItemRow`**

Em `src/components/ItemList.jsx`, dentro do `motion.li` (bloco adicionado na Task 5), trocar:

```jsx
                <ItemRow item={item} onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
```

por:

```jsx
                <ItemRow
                  item={item}
                  draggable={ordenacao === "custom"}
                  onToggle={onToggle}
                  onEdit={onEdit}
                  onRemove={onRemove}
                />
```

- [ ] **Step 6: Adicionar a alça de arrastar em `ItemRow`**

Em `src/components/ItemRow.jsx`, linha 11, trocar:

```jsx
export function ItemRow({ item, onToggle, onEdit, onRemove }) {
```

por:

```jsx
export function ItemRow({ item, onToggle, onEdit, onRemove, draggable = false }) {
```

Linha 64 (início do branch normal, após a Task 5 já ter trocado `<li>` por `<div>`), trocar:

```jsx
    <div className={`${styles.itemRow} ${item.checked ? styles.checked : ""}`}>
      <input
```

por:

```jsx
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
```

- [ ] **Step 7: Adicionar as classes CSS da alça**

Em `src/components/ItemRow.module.css`, adicionar ao final do arquivo:

```css

.itemRowDraggable {
  grid-template-columns: auto auto minmax(0, 1fr) auto auto;
}

.dragHandle {
  cursor: grab;
  color: var(--text-muted);
  font-size: 16px;
  user-select: none;
}
```

- [ ] **Step 8: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemList.test.jsx src/components/ItemRow.test.jsx`
Expected: PASS em tudo.

- [ ] **Step 9: Commit**

```bash
git add src/components/ItemList.jsx src/components/ItemList.module.css src/components/ItemRow.jsx src/components/ItemRow.module.css src/components/ItemList.test.jsx
git commit -m "feat: modo 'Minha ordem' ordena por item.ordem e mostra alça de arrastar"
```

---

### Task 8: Arrastar de verdade (Framer Motion `Reorder`) e gravar no Firebase

**Files:**
- Modify: `src/components/ItemList.jsx`
- Modify: `src/components/ItemList.test.jsx`
- Modify: `src/app/page.jsx`

**Interfaces:**
- Consumes: `reorderItems` (Task 6), `draggable` prop do `ItemRow` (Task 7).
- Produces: `ItemList` aceita prop nova `onReorder(itemIds: string[])`, chamada uma vez ao soltar um item arrastado (nunca durante o arrasto).

- [ ] **Step 1: Escrever o teste que falha (smoke test estrutural — o gesto de arrastar em si não é simulável no jsdom)**

Adicionar ao final de `src/components/ItemList.test.jsx`:

```jsx

  it("modo 'Minha ordem' aceita a prop onReorder sem quebrar a renderização", async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn();

    render(
      <ItemList
        items={items}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
        onReorder={onReorder}
      />
    );

    await user.selectOptions(screen.getByLabelText(/ordenar/i), "custom");

    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(onReorder).not.toHaveBeenCalled();
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemList.test.jsx`
Expected: FAIL — `ItemList` ainda não aceita/usa `onReorder` como prop nomeada (o teste em si pode passar por acaso já que é só desestruturação ignorada, mas a chamada real do `Reorder.Group` ainda não existe; se passar, prossiga mesmo assim pro Step 3, o valor real desta task é a implementação, não esse teste isolado).

- [ ] **Step 3: Importar `Reorder` e adicionar estado local de ordem**

Em `src/components/ItemList.jsx`, linha 1-5, trocar:

```jsx
"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ItemRow } from "./ItemRow";
import styles from "./ItemList.module.css";

export function ItemList({ items, categoriaAtiva, onCategoriaChange, onToggle, onEdit, onRemove }) {
  const [ordenacao, setOrdenacao] = useState("recent");
```

por:

```jsx
"use client";

import { useState, useEffect } from "react";
import { AnimatePresence, motion, Reorder } from "framer-motion";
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
  const [ordenacao, setOrdenacao] = useState("recent");
  const [customOrder, setCustomOrder] = useState([]);
```

- [ ] **Step 4: Sincronizar `customOrder` com os itens ordenados**

Em `src/components/ItemList.jsx`, logo depois do bloco `const itensOrdenados = [...itensDaAba].sort(...)` (final da Task 7), adicionar:

```jsx

  useEffect(() => {
    if (ordenacao === "custom") {
      setCustomOrder(itensOrdenados);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, categoriaAtiva, ordenacao]);
```

- [ ] **Step 5: Renderizar `Reorder.Group` no modo custom**

Em `src/components/ItemList.jsx`, o bloco de renderização da lista (dentro do `motion.div` da Task 5, trecho do `else` com `<ul className={styles.itemList}>...<AnimatePresence>...`), trocar por uma ramificação: quando `ordenacao === "custom"`, renderizar `Reorder.Group`; senão, manter o `<ul>` com `AnimatePresence` de antes.

Trocar:

```jsx
      ) : (
        <ul className={styles.itemList}>
          <AnimatePresence initial={false}>
            {itensOrdenados.map((item) => (
              <motion.li
                key={item.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.18 }}
              >
                <ItemRow
                  item={item}
                  draggable={ordenacao === "custom"}
                  onToggle={onToggle}
                  onEdit={onEdit}
                  onRemove={onRemove}
                />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
```

por:

```jsx
      ) : ordenacao === "custom" ? (
        <Reorder.Group
          as="ul"
          axis="y"
          values={customOrder}
          onReorder={setCustomOrder}
          className={styles.itemList}
        >
          {customOrder.map((item) => (
            <Reorder.Item
              key={item.id}
              value={item}
              as="li"
              onDragEnd={() => onReorder(customOrder.map((entry) => entry.id))}
            >
              <ItemRow item={item} draggable onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
            </Reorder.Item>
          ))}
        </Reorder.Group>
      ) : (
        <ul className={styles.itemList}>
          <AnimatePresence initial={false}>
            {itensOrdenados.map((item) => (
              <motion.li
                key={item.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.18 }}
              >
                <ItemRow item={item} draggable={false} onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
```

- [ ] **Step 6: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemList.test.jsx`
Expected: PASS em tudo — incluindo os testes das Tasks 5/7 que continuam exercitando o caminho não-custom sem alteração de comportamento.

- [ ] **Step 7: Rodar a suíte inteira**

Run: `npx vitest run`
Expected: PASS em tudo.

- [ ] **Step 8: Conectar `onReorder` no `page.jsx`**

Em `src/app/page.jsx`, linhas 7-13, trocar:

```jsx
import {
  subscribeToItems,
  addItem,
  updateItemDetails,
  setItemPurchased,
  removeItem
} from "../lib/itemsRepository";
```

por:

```jsx
import {
  subscribeToItems,
  addItem,
  updateItemDetails,
  setItemPurchased,
  removeItem,
  reorderItems
} from "../lib/itemsRepository";
```

Linhas 60-67, trocar:

```jsx
      <ItemList
        items={items}
        categoriaAtiva={categoriaAtiva}
        onCategoriaChange={setCategoriaAtiva}
        onToggle={(itemId, patch) => setItemPurchased(database, listId, itemId, patch)}
        onEdit={(itemId, details) => updateItemDetails(database, listId, itemId, details)}
        onRemove={(itemId) => removeItem(database, listId, itemId)}
      />
```

por:

```jsx
      <ItemList
        items={items}
        categoriaAtiva={categoriaAtiva}
        onCategoriaChange={setCategoriaAtiva}
        onToggle={(itemId, patch) => setItemPurchased(database, listId, itemId, patch)}
        onEdit={(itemId, details) => updateItemDetails(database, listId, itemId, details)}
        onRemove={(itemId) => removeItem(database, listId, itemId)}
        onReorder={(itemIds) => reorderItems(database, listId, itemIds)}
      />
```

- [ ] **Step 9: Rodar a suíde inteira de novo**

Run: `npx vitest run`
Expected: PASS em tudo.

- [ ] **Step 10: Verificação manual (o gesto de arrastar não é testado por unit test)**

Rodar `npm run dev` e `npm run emulators` juntos. Abrir `http://localhost:3000` em duas abas do navegador (mesma URL/lista). Numa aba, mudar "Ordenar" pra "Minha ordem" e arrastar um item pra outra posição. Confirmar: (1) a ordem muda visualmente com animação suave durante o arrasto; (2) ao soltar, a outra aba (mesma lista) reflete a nova ordem em tempo real; (3) trocar o dropdown de volta pra "Recentemente adicionados" volta ao comportamento automático de antes, sem alça de arrastar.

- [ ] **Step 11: Commit**

```bash
git add src/components/ItemList.jsx src/components/ItemList.test.jsx src/app/page.jsx
git commit -m "feat: arrastar item no modo 'Minha ordem' grava a nova ordem no Firebase"
```

---

## Nota de limitação (registrada no spec, não bloqueia esta fase)

Arrastar só funciona com mouse/toque — não há alternativa por teclado/leitor de tela ainda. Fica pendente pra quando acessibilidade virar prioridade (fora do escopo família atual).
