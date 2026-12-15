# Tags de Setor — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar tags de múltipla escolha (`#hortifruti`, `#promoção`) aos itens da lista — um pool único por lista, gerenciado em Mais → Tags — pra filtrar rapidamente dentro de uma aba de categoria já ativa, sem alterar nada do que categorias já fazem.

**Architecture:** Nova coleção `shopping-lists/{listId}/tags/{slug}` no Realtime Database, com slug determinístico (igual categoria: derivado do nome, imutável após criado). Item ganha um campo `tags` (mapa de flags `{slug: true}`, não array). Um componente novo e pequeno, `TagChip`, é compartilhado pelos três lugares que renderizam chip de tag (formulário de adicionar, edição de item, filtro em `ItemList`) — evita triplicar a mesma marcação/CSS. `ItemList` ganha uma fileira de chips de filtro (lógica AND, só tags em uso na aba aberta, reset ao trocar de aba, poda automática se uma tag selecionada deixa de estar disponível). Tela nova `TagManager` (calcada em `CategoryManager`, mas sem cor/reorder) entra como segunda opção em `MoreMenu`.

**Divergência pontual da spec:** a spec listava chips de tag como CSS repetido em `ItemForm.module.css`/`ItemRow.module.css`/`ItemList.module.css`; este plano introduz `src/components/TagChip.jsx` + `TagChip.module.css` em vez disso — mesmo resultado visual, só evitando triplicar a mesma marcação/lógica de estado selecionado em três arquivos (DRY). Mesmo espírito da divergência já aceita no plano de Categorias (criar `categoriesRepository.js` separado).

**Tech Stack:** Next.js 14 (App Router) + React 18, JavaScript puro, CSS Modules, Firebase Realtime Database, Vitest + React Testing Library.

## Global Constraints

- Sem TypeScript (JavaScript puro), conforme `CLAUDE.md`.
- Realtime Database — toda escrita multi-caminho usa `update()` com um objeto de paths, igual `deleteCategoryWithItems`/`reorderItems` já fazem.
- **O slug da tag é a chave do documento (`tags/{slug}`), não um campo dentro dele, e nunca muda depois de criado** — renomear só grava um campo `nome` novo. Mesmo princípio de categoria.
- **Sem semeadura automática de tags** (diferente de Mercado/Farmácia) — o pool nasce vazio.
- **Pool único de tags pra lista inteira**, não por categoria — uma tag serve em qualquer aba.
- **Tags só são criadas na tela Mais → Tags**, nunca digitando na hora no formulário do item — lá o usuário só marca entre as que já existem.
- **`tags` do item é um mapa de flags** (`{hortifruti: true}`), não um array — marcar/desmarcar vira `update()` de um path só.
- **Cor do chip é única e fixa pra todas as tags** (tokens `--tag-dot`/`--tag-dot-on`), não uma paleta por tag como categoria tem. Chip não-selecionado: fundo neutro (reaproveita `--tab-inactive-bg`/`--tab-inactive-text`) + bolinha de 7px na cor fixa. Chip selecionado: fundo sólido em `--tag-dot`, texto em `--tag-dot-on`, sem bolinha.
- **Filtro AND**: item só aparece se tiver *todas* as tags marcadas no filtro, não só uma.
- **Chips de filtro mostram só tags em uso pelos itens *abertos* (não comprados) da categoria ativa** — nunca tags de itens já no histórico.
- **Trocar de categoria reseta o filtro de tags**; uma tag selecionada que deixa de estar em uso (excluída, ou nenhum item da aba mais a tem) é removida da seleção automaticamente.
- **Excluir tag não apaga itens** — só remove a tag do pool e desmarca ela de todo item que a tinha (diferente de excluir categoria, que apaga os itens em cascata).
- Nome de tag duplicado (ignorando maiúscula/minúscula) é bloqueado na criação/renomeação; nomes diferentes que colidem no slug ganham sufixo numérico automático, sem bloquear.
- Testes seguem o padrão existente: Vitest + React Testing Library; arquivos `*Repository.test.js` rodam contra o emulador do Firebase (`npm run emulators` precisa estar de pé — porta 9000).
- **Classes de CSS Modules viram hash no DOM em teste** (ex: `styles.chipSelected` vira `_chipSelected_8075bd`) — testes usam `element.className` com regex (`toMatch(/nomeDaClasse/)`), nunca `toHaveClass("nomeDaClasse")` pra essas. Classes globais (`.btn`, `.btnPrimary`, `.field`) continuam usando `toHaveClass` normalmente.
- `window.matchMedia` já está mockado em `vitest.setup.js` — nenhuma mudança precisa aqui.

---

### Task 1: `slugHelpers.js` — extrai slug/duplicado genéricos de `categoryHelpers.js`

**Files:**
- Create: `src/lib/slugHelpers.js`
- Create: `src/lib/slugHelpers.test.js`
- Modify: `src/lib/categoryHelpers.js`

**Interfaces:**
- Produces: `slugify(value, fallback)`, `uniqueSlug(nome, entidadesExistentes, fallback)`, `nomeDuplicado(nome, entidadesExistentes, ignorarSlug?)` — genéricos, usados por `categoryHelpers.js` (esta task) e por `tagHelpers.js` (Task 2).

- [ ] **Step 1: Escrever os testes que falham**

Criar `src/lib/slugHelpers.test.js`:

```js
import { describe, it, expect } from "vitest";
import { slugify, uniqueSlug, nomeDuplicado } from "./slugHelpers";

describe("slugify", () => {
  it("normaliza acentos, espaços e maiúsculas", () => {
    expect(slugify("Pet", "item")).toBe("pet");
    expect(slugify("Açaí & Frutas", "item")).toBe("acai-frutas");
  });

  it("usa o fallback informado pra valor vazio", () => {
    expect(slugify("", "tag")).toBe("tag");
    expect(slugify("", "categoria")).toBe("categoria");
  });
});

describe("uniqueSlug", () => {
  const existentes = [{ slug: "cafe", nome: "Café" }];

  it("usa o slug direto quando não há colisão", () => {
    expect(uniqueSlug("Pet", existentes, "item")).toBe("pet");
  });

  it("acrescenta sufixo numérico quando nomes diferentes colidem no mesmo slug", () => {
    expect(uniqueSlug("Cafe", existentes, "item")).toBe("cafe-2");
  });
});

describe("nomeDuplicado", () => {
  const existentes = [{ slug: "mercado", nome: "Mercado" }];

  it("detecta nome duplicado ignorando maiúscula/minúscula", () => {
    expect(nomeDuplicado("MERCADO", existentes)).toBe(true);
  });

  it("não considera duplicado quando ignora o próprio slug (renomear pro mesmo nome)", () => {
    expect(nomeDuplicado("Mercado", existentes, "mercado")).toBe(false);
  });

  it("retorna falso pra nome novo", () => {
    expect(nomeDuplicado("Pet", existentes)).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/slugHelpers.test.js`
Expected: FAIL — `src/lib/slugHelpers.js` ainda não existe.

- [ ] **Step 3: Criar `slugHelpers.js`**

Criar `src/lib/slugHelpers.js`:

```js
import { normalizeText } from "./itemHelpers";

export function slugify(value, fallback) {
  const normalizado = String(value || "")
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalizado || fallback;
}

export function uniqueSlug(nome, entidadesExistentes, fallback) {
  const base = slugify(nome, fallback);
  const slugsExistentes = new Set(entidadesExistentes.map((entidade) => entidade.slug));

  if (!slugsExistentes.has(base)) return base;

  let contador = 2;
  while (slugsExistentes.has(`${base}-${contador}`)) {
    contador += 1;
  }
  return `${base}-${contador}`;
}

export function nomeDuplicado(nome, entidadesExistentes, ignorarSlug = null) {
  const alvo = normalizeText(nome).toLowerCase();
  return entidadesExistentes.some(
    (entidade) => entidade.slug !== ignorarSlug && entidade.nome.trim().toLowerCase() === alvo
  );
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/slugHelpers.test.js`
Expected: PASS em todos os testes.

- [ ] **Step 5: Atualizar `categoryHelpers.js` pra reaproveitar `slugHelpers.js`**

Em `src/lib/categoryHelpers.js`, trocar todo o conteúdo:

```js
import { normalizeText } from "./itemHelpers";
```

por:

```js
import { slugify as slugifyGenerico, uniqueSlug as uniqueSlugGenerico, nomeDuplicado } from "./slugHelpers";
```

Trocar:

```js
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
```

por:

```js
export function slugify(value) {
  return slugifyGenerico(value, "categoria");
}

export function uniqueSlug(nome, categoriasExistentes) {
  return uniqueSlugGenerico(nome, categoriasExistentes, "categoria");
}

export { nomeDuplicado };
```

O arquivo inteiro fica:

```js
import { slugify as slugifyGenerico, uniqueSlug as uniqueSlugGenerico, nomeDuplicado } from "./slugHelpers";

export const CORES_PALETA = ["verde", "vermelho", "azul", "laranja", "roxo", "amarelo", "rosa", "ciano"];

export function slugify(value) {
  return slugifyGenerico(value, "categoria");
}

export function uniqueSlug(nome, categoriasExistentes) {
  return uniqueSlugGenerico(nome, categoriasExistentes, "categoria");
}

export { nomeDuplicado };

export function corDaCategoria(categorias, slug) {
  const categoria = categorias.find((item) => item.slug === slug);
  return categoria ? categoria.cor : CORES_PALETA[0];
}
```

- [ ] **Step 6: Rodar a suíte inteira e confirmar que nada quebrou**

Run: `npx vitest run`
Expected: PASS em tudo — `src/lib/categoryHelpers.test.js` continua passando sem nenhuma alteração nele, porque o comportamento público (`slugify`, `uniqueSlug`, `nomeDuplicado`, `corDaCategoria`, `CORES_PALETA`) não mudou, só de onde vem a implementação.

- [ ] **Step 7: Commit**

```bash
git add src/lib/slugHelpers.js src/lib/slugHelpers.test.js src/lib/categoryHelpers.js
git commit -m "refactor: extrai slug/duplicado genéricos pra slugHelpers.js, reaproveitado por categoria e (em breve) tag"
```

---

### Task 2: `tagHelpers.js` — slug/duplicado de tag, reaproveitando `slugHelpers.js`

**Files:**
- Create: `src/lib/tagHelpers.js`
- Create: `src/lib/tagHelpers.test.js`

**Interfaces:**
- Consumes: `slugify`, `uniqueSlug`, `nomeDuplicado` (Task 1, `slugHelpers.js`).
- Produces: `slugify(nome)`, `uniqueSlug(nome, tagsExistentes)`, `nomeDuplicado(nome, tagsExistentes, ignorarSlug?)` — usados por `tagsRepository.js` (Task 6) e `TagManager.jsx` (Task 12).

- [ ] **Step 1: Escrever os testes que falham**

Criar `src/lib/tagHelpers.test.js`:

```js
import { describe, it, expect } from "vitest";
import { slugify, uniqueSlug, nomeDuplicado } from "./tagHelpers";

describe("slugify", () => {
  it("normaliza acentos, espaços e maiúsculas", () => {
    expect(slugify("Hortifruti")).toBe("hortifruti");
    expect(slugify("Promoção Relâmpago")).toBe("promocao-relampago");
  });

  it("usa 'tag' como padrão pra valor vazio", () => {
    expect(slugify("")).toBe("tag");
  });
});

describe("uniqueSlug", () => {
  const existentes = [{ slug: "cafe", nome: "Café" }];

  it("usa o slug direto quando não há colisão", () => {
    expect(uniqueSlug("Hortifruti", existentes)).toBe("hortifruti");
  });

  it("acrescenta sufixo numérico quando nomes diferentes colidem no mesmo slug", () => {
    expect(uniqueSlug("Cafe", existentes)).toBe("cafe-2");
  });
});

describe("nomeDuplicado", () => {
  const existentes = [{ slug: "hortifruti", nome: "Hortifruti" }];

  it("detecta nome duplicado ignorando maiúscula/minúscula", () => {
    expect(nomeDuplicado("HORTIFRUTI", existentes)).toBe(true);
  });

  it("retorna falso pra nome novo", () => {
    expect(nomeDuplicado("Limpeza", existentes)).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/tagHelpers.test.js`
Expected: FAIL — `src/lib/tagHelpers.js` ainda não existe.

- [ ] **Step 3: Criar `tagHelpers.js`**

Criar `src/lib/tagHelpers.js`:

```js
import { slugify as slugifyGenerico, uniqueSlug as uniqueSlugGenerico, nomeDuplicado } from "./slugHelpers";

export function slugify(value) {
  return slugifyGenerico(value, "tag");
}

export function uniqueSlug(nome, tagsExistentes) {
  return uniqueSlugGenerico(nome, tagsExistentes, "tag");
}

export { nomeDuplicado };
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/tagHelpers.test.js`
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add src/lib/tagHelpers.js src/lib/tagHelpers.test.js
git commit -m "feat: funções puras de tag (slug, validação de nome duplicado)"
```

---
### Task 3: Tokens de cor da tag em `globals.css`

**Files:**
- Modify: `src/app/globals.css`

**Interfaces:**
- Produces: tokens `--tag-dot`, `--tag-dot-on` (claro e escuro) — consumidos por `TagChip.module.css` (Task 4).

- [ ] **Step 1: Adicionar os tokens no bloco `:root` (claro)**

Em `src/app/globals.css`, no bloco `:root`, trocar:

```css
  --tab-inactive-bg: #eadfc4;
  --tab-inactive-text: #6b6350;
  --price-bg: #f2b705;
  --price-text: #221700;
```

por:

```css
  --tab-inactive-bg: #eadfc4;
  --tab-inactive-text: #6b6350;
  --tag-dot: #8a6d3f;
  --tag-dot-on: #ffffff;
  --price-bg: #f2b705;
  --price-text: #221700;
```

- [ ] **Step 2: Adicionar os tokens no bloco `@media (prefers-color-scheme: dark)`**

Trocar:

```css
    --tab-inactive-bg: #242322;
    --tab-inactive-text: #8f8b85;
    --price-bg: #f2b705;
    --price-text: #221700;
```

por:

```css
    --tab-inactive-bg: #242322;
    --tab-inactive-text: #8f8b85;
    --tag-dot: #c9a877;
    --tag-dot-on: #241a08;
    --price-bg: #f2b705;
    --price-text: #221700;
```

Nota: esses hex são a candidata escolhida via mockup na spec (`docs/superpowers/specs/2026-07-25-lista-compras-tags-setor-design.md`, seção "Cor e estilo do chip") — não travados, sujeitos a ajuste fino na verificação manual (Task 15) se o contraste ficar ruim em algum dos dois modos, mesmo critério já usado nas 6 cores novas de categoria.

- [ ] **Step 3: Rodar a suíte inteira e confirmar que nada quebrou**

Run: `npx vitest run`
Expected: PASS em tudo — nenhum teste verifica valor computado de CSS, só nomes de classe.

- [ ] **Step 4: Commit**

```bash
git add src/app/globals.css
git commit -m "feat: tokens de cor fixa da tag (--tag-dot, --tag-dot-on), claro e escuro"
```

---

### Task 4: `TagChip` — componente compartilhado de chip de tag

**Files:**
- Create: `src/components/TagChip.jsx`
- Create: `src/components/TagChip.module.css`
- Create: `src/components/TagChip.test.jsx`

**Interfaces:**
- Consumes: tokens `--tag-dot`, `--tag-dot-on`, `--tab-inactive-bg`, `--tab-inactive-text` (Task 3, já existentes os dois últimos).
- Produces: `<TagChip tag={{slug, nome}} selected={boolean} onToggle={(slug) => void} />` — consumido por `ItemForm.jsx` (Task 8), `ItemRow.jsx` (Task 9) e `ItemList.jsx` (Task 11).

- [ ] **Step 1: Escrever os testes que falham**

Criar `src/components/TagChip.test.jsx`:

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TagChip } from "./TagChip";

const tag = { slug: "hortifruti", nome: "Hortifruti" };

describe("TagChip", () => {
  it("mostra o nome da tag", () => {
    render(<TagChip tag={tag} selected={false} onToggle={vi.fn()} />);
    expect(screen.getByRole("button", { name: /hortifruti/i })).toBeInTheDocument();
  });

  it("usa aria-pressed=false e a classe padrão quando não selecionado", () => {
    render(<TagChip tag={tag} selected={false} onToggle={vi.fn()} />);
    const botao = screen.getByRole("button", { name: /hortifruti/i });
    expect(botao).toHaveAttribute("aria-pressed", "false");
    expect(botao.className).not.toMatch(/chipSelected/);
  });

  it("usa aria-pressed=true e a classe chipSelected quando selecionado", () => {
    render(<TagChip tag={tag} selected onToggle={vi.fn()} />);
    const botao = screen.getByRole("button", { name: /hortifruti/i });
    expect(botao).toHaveAttribute("aria-pressed", "true");
    expect(botao.className).toMatch(/chipSelected/);
  });

  it("mostra o pontinho só quando não está selecionado", () => {
    const { rerender } = render(<TagChip tag={tag} selected={false} onToggle={vi.fn()} />);
    expect(document.querySelector('[class*="dot"]')).toBeInTheDocument();

    rerender(<TagChip tag={tag} selected onToggle={vi.fn()} />);
    expect(document.querySelector('[class*="dot"]')).not.toBeInTheDocument();
  });

  it("chama onToggle com o slug da tag ao clicar", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(<TagChip tag={tag} selected={false} onToggle={onToggle} />);
    await user.click(screen.getByRole("button", { name: /hortifruti/i }));

    expect(onToggle).toHaveBeenCalledWith("hortifruti");
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/TagChip.test.jsx`
Expected: FAIL — `src/components/TagChip.jsx` ainda não existe.

- [ ] **Step 3: Criar `TagChip.module.css`**

Criar `src/components/TagChip.module.css`:

```css
.chip,
.chipSelected {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 0;
  border-radius: 999px;
  padding: 6px 14px;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 12.5px;
  cursor: pointer;
}

.chip {
  background: var(--tab-inactive-bg);
  color: var(--tab-inactive-text);
}

.chipSelected {
  background: var(--tag-dot);
  color: var(--tag-dot-on);
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--tag-dot);
  flex-shrink: 0;
}
```

- [ ] **Step 4: Criar `TagChip.jsx`**

Criar `src/components/TagChip.jsx`:

```jsx
"use client";

import styles from "./TagChip.module.css";

export function TagChip({ tag, selected, onToggle }) {
  return (
    <button
      type="button"
      className={selected ? styles.chipSelected : styles.chip}
      aria-pressed={selected}
      onClick={() => onToggle(tag.slug)}
    >
      {!selected && <span className={styles.dot} aria-hidden="true" />}
      {tag.nome}
    </button>
  );
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/TagChip.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/components/TagChip.jsx src/components/TagChip.module.css src/components/TagChip.test.jsx
git commit -m "feat: componente TagChip compartilhado (formulário, edição e filtro de tag)"
```

---
### Task 5: `normalizeTags` em `itemHelpers.js`

**Files:**
- Modify: `src/lib/itemHelpers.js`
- Modify: `src/lib/itemHelpers.test.js`

**Interfaces:**
- Produces: `normalizeTags(value)` — retorna mapa `{slug: true}` filtrado, ou `{}` pra valor ausente/inválido; `normalizeItem` passa a incluir `tags`. Consumido por `itemsRepository.js` (Task 7).

- [ ] **Step 1: Escrever os testes que falham**

Em `src/lib/itemHelpers.test.js`, no topo, trocar:

```js
import {
  normalizeText,
  normalizeQuantity,
  normalizeItem,
  monthKeyFromTime,
  formatMonthLabel,
  slugifyListId
} from "./itemHelpers";
```

por:

```js
import {
  normalizeText,
  normalizeQuantity,
  normalizeItem,
  normalizeTags,
  monthKeyFromTime,
  formatMonthLabel,
  slugifyListId
} from "./itemHelpers";
```

Dentro do `describe("normalizeItem", ...)`, adicionar depois do teste `"aceita qualquer slug de categoria, não só mercado/farmacia"`:

```js

  it("inclui tags normalizadas, mapa vazio quando ausente", () => {
    const item = normalizeItem("abc123", { name: "Arroz", quantity: 2 });
    expect(item.tags).toEqual({});
  });

  it("preserva tags marcadas como true, descarta as demais", () => {
    const item = normalizeItem("abc123", {
      name: "Arroz",
      quantity: 2,
      tags: { hortifruti: true, promocao: false }
    });
    expect(item.tags).toEqual({ hortifruti: true });
  });
```

Depois do `describe("normalizeItem", ...)` inteiro (antes de `describe("monthKeyFromTime", ...)`), adicionar:

```js

describe("normalizeTags", () => {
  it("retorna mapa vazio quando o valor está ausente", () => {
    expect(normalizeTags(undefined)).toEqual({});
  });

  it("filtra chaves com valor diferente de true", () => {
    expect(normalizeTags({ hortifruti: true, promocao: false, limpeza: null })).toEqual({ hortifruti: true });
  });

  it("mantém múltiplas tags marcadas", () => {
    expect(normalizeTags({ hortifruti: true, promocao: true })).toEqual({ hortifruti: true, promocao: true });
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/itemHelpers.test.js`
Expected: FAIL — `normalizeTags` ainda não existe, e `normalizeItem` ainda não inclui `tags`.

- [ ] **Step 3: Implementar `normalizeTags` e incluir no `normalizeItem`**

Em `src/lib/itemHelpers.js`, trocar:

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

por:

```js
export function normalizeTags(value) {
  const tags = value && typeof value === "object" ? value : {};
  return Object.fromEntries(Object.entries(tags).filter(([, marcado]) => marcado === true));
}

export function normalizeItem(id, value) {
  return {
    id,
    name: normalizeText(value.name),
    quantity: normalizeQuantity(value.quantity ?? 1),
    categoria: normalizeCategoria(value.categoria),
    valorEstimado: normalizeValor(value.valorEstimado),
    valorReal: normalizeValor(value.valorReal),
    tags: normalizeTags(value.tags),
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
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add src/lib/itemHelpers.js src/lib/itemHelpers.test.js
git commit -m "feat: normalizeTags e campo tags em normalizeItem"
```

---

### Task 6: `tagsRepository.js` — CRUD de tags no Firebase

**Files:**
- Create: `src/lib/tagsRepository.js`
- Create: `src/lib/tagsRepository.test.js`

**Interfaces:**
- Consumes: `uniqueSlug` (Task 2, `tagHelpers.js`); `normalizeText` (`itemHelpers.js`, já existe).
- Produces: `subscribeToTags(database, listId, onTags, onError?)`, `addTag(database, listId, { nome, tagsExistentes })` (retorna o slug criado), `renameTag(database, listId, slug, nome)`, `deleteTagEverywhere(database, listId, slug)` — todas consumidas por `page.jsx` (Task 14).

- [ ] **Step 1: Confirmar que o emulador está rodando**

Run: `netstat -ano | grep :9000` (Windows/Git Bash) — se não retornar nada, rodar `npm run emulators` em outro terminal/background e esperar a porta 9000 aparecer antes de continuar.

- [ ] **Step 2: Escrever os testes que falham**

Criar `src/lib/tagsRepository.test.js`:

```js
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { initializeApp } from "firebase/app";
import { getDatabase, connectDatabaseEmulator, ref, set, get } from "firebase/database";
import { subscribeToTags, addTag, renameTag, deleteTagEverywhere } from "./tagsRepository";

let database;

beforeAll(() => {
  const app = initializeApp({ databaseURL: "http://127.0.0.1:9000/?ns=projeto-firebase-familia-a" });
  database = getDatabase(app);
  connectDatabaseEmulator(database, "127.0.0.1", 9000);
});

beforeEach(async () => {
  await set(ref(database, "shopping-lists/teste-vitest"), null);
});

async function pegarTags() {
  return new Promise((resolve) => {
    const unsubscribe = subscribeToTags(database, "teste-vitest", (tags) => {
      unsubscribe();
      resolve(tags);
    });
  });
}

describe("addTag", () => {
  it("cria tag com slug derivado do nome", async () => {
    const slug = await addTag(database, "teste-vitest", { nome: "Hortifruti", tagsExistentes: [] });

    expect(slug).toBe("hortifruti");
    const tags = await pegarTags();
    expect(tags).toEqual([{ slug: "hortifruti", nome: "Hortifruti" }]);
  });
});

describe("subscribeToTags", () => {
  it("retorna as tags em ordem alfabética pelo nome", async () => {
    await addTag(database, "teste-vitest", { nome: "Promoção", tagsExistentes: [] });
    await addTag(database, "teste-vitest", {
      nome: "Hortifruti",
      tagsExistentes: [{ slug: "promocao", nome: "Promoção" }]
    });

    const tags = await pegarTags();
    expect(tags.map((tag) => tag.nome)).toEqual(["Hortifruti", "Promoção"]);
  });
});

describe("renameTag", () => {
  it("atualiza o nome sem mudar o slug", async () => {
    await addTag(database, "teste-vitest", { nome: "Hortifruti", tagsExistentes: [] });

    await renameTag(database, "teste-vitest", "hortifruti", "Frutas e Verduras");

    const tags = await pegarTags();
    expect(tags).toEqual([{ slug: "hortifruti", nome: "Frutas e Verduras" }]);
  });
});

describe("deleteTagEverywhere", () => {
  it("remove a tag do pool e desmarca ela de todo item que a tinha, sem apagar os itens", async () => {
    await addTag(database, "teste-vitest", { nome: "Hortifruti", tagsExistentes: [] });
    await set(ref(database, "shopping-lists/teste-vitest/items/item1"), {
      name: "Alface",
      quantity: 1,
      categoria: "mercado",
      tags: { hortifruti: true },
      checked: false
    });
    await set(ref(database, "shopping-lists/teste-vitest/items/item2"), {
      name: "Arroz",
      quantity: 1,
      categoria: "mercado",
      tags: {},
      checked: false
    });

    await deleteTagEverywhere(database, "teste-vitest", "hortifruti");

    const tags = await pegarTags();
    expect(tags).toEqual([]);

    const item1Snapshot = await get(ref(database, "shopping-lists/teste-vitest/items/item1"));
    expect(item1Snapshot.val().tags).toBeUndefined();
    expect(item1Snapshot.val().name).toBe("Alface");

    const item2Snapshot = await get(ref(database, "shopping-lists/teste-vitest/items/item2"));
    expect(item2Snapshot.val().name).toBe("Arroz");
  });
});
```

- [ ] **Step 3: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/tagsRepository.test.js`
Expected: FAIL — `src/lib/tagsRepository.js` ainda não existe.

- [ ] **Step 4: Criar `tagsRepository.js`**

Criar `src/lib/tagsRepository.js`:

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

function normalizeTag(slug, value) {
  return {
    slug,
    nome: normalizeText(value.nome) || slug
  };
}

export function subscribeToTags(database, listId, onTags, onError) {
  const tagsRef = ref(database, tagsPath(listId));

  return onValue(
    tagsRef,
    (snapshot) => {
      const tags = [];
      snapshot.forEach((child) => {
        tags.push(normalizeTag(child.key, child.val() || {}));
      });
      tags.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }));
      onTags(tags);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function addTag(database, listId, { nome, tagsExistentes }) {
  const slug = uniqueSlug(nome, tagsExistentes);

  await set(ref(database, `${tagsPath(listId)}/${slug}`), {
    nome: normalizeText(nome)
  });

  return slug;
}

export async function renameTag(database, listId, slug, nome) {
  await update(ref(database, `${tagsPath(listId)}/${slug}`), {
    nome: normalizeText(nome)
  });
}

export async function deleteTagEverywhere(database, listId, slug) {
  const itemsSnapshot = await get(ref(database, itemsPath(listId)));
  const updates = { [`${tagsPath(listId)}/${slug}`]: null };

  itemsSnapshot.forEach((child) => {
    const item = child.val() || {};
    if (item.tags && item.tags[slug]) {
      updates[`${itemsPath(listId)}/${child.key}/tags/${slug}`] = null;
    }
  });

  await update(ref(database), updates);
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/tagsRepository.test.js`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/lib/tagsRepository.js src/lib/tagsRepository.test.js
git commit -m "feat: CRUD de tags no Firebase, exclusão desmarca sem apagar itens"
```

---
### Task 7: `itemsRepository.js` — `addItem`/`updateItemDetails` leem e gravam `tags`

**Files:**
- Modify: `src/lib/itemsRepository.js`
- Modify: `src/lib/itemsRepository.test.js`

**Interfaces:**
- Consumes: `normalizeTags` (Task 5, `itemHelpers.js`).
- Produces: `addItem`/`updateItemDetails` aceitam `tags` (mapa `{slug: true}` ou `undefined`) e gravam sempre normalizado.

- [ ] **Step 1: Escrever os testes que falham**

Em `src/lib/itemsRepository.test.js`, dentro do `describe("addItem", ...)`, adicionar depois do teste `"cria um item de farmácia com valor estimado"`:

```js

  it("cria um item com tags marcadas", async () => {
    await addItem(database, "teste-vitest", { name: "Alface", quantity: 1, tags: { hortifruti: true } });

    const items = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(items[0].tags).toEqual({ hortifruti: true });
  });

  it("cria um item sem tags quando tags não é informado", async () => {
    await addItem(database, "teste-vitest", { name: "Arroz", quantity: 1 });

    const items = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(items[0].tags).toEqual({});
  });
```

No final do arquivo, depois do `describe("reorderItems", ...)`, adicionar um describe novo (o import de `updateItemDetails` já existe no topo do arquivo, mas nenhum teste o usava até agora):

```js

describe("updateItemDetails", () => {
  it("atualiza o mapa de tags do item", async () => {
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
      tags: { hortifruti: true, promocao: true }
    });

    const [atualizado] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(atualizado.tags).toEqual({ hortifruti: true, promocao: true });
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/itemsRepository.test.js`
Expected: FAIL — `addItem`/`updateItemDetails` ainda não gravam `tags`.

- [ ] **Step 3: Atualizar `itemsRepository.js`**

Trocar:

```js
import { ref, push, set, update, remove, onValue } from "firebase/database";
import { normalizeItem, normalizeCategoria, normalizeQuantity, normalizeText, normalizeValor } from "./itemHelpers";
```

por:

```js
import { ref, push, set, update, remove, onValue } from "firebase/database";
import {
  normalizeItem,
  normalizeCategoria,
  normalizeQuantity,
  normalizeText,
  normalizeValor,
  normalizeTags
} from "./itemHelpers";
```

Trocar:

```js
export async function addItem(database, listId, { name, quantity, categoria, valorEstimado }) {
  const itemsRef = ref(database, itemsPath(listId));
  const newItemRef = push(itemsRef);
  const now = Date.now();

  await set(newItemRef, {
    name: normalizeText(name),
    quantity: normalizeQuantity(quantity),
    categoria: normalizeCategoria(categoria),
    valorEstimado: normalizeValor(valorEstimado),
    valorReal: null,
    checked: false,
    createdAt: now,
    updatedAt: now,
    completedAt: null
  });

  return newItemRef.key;
}

export async function updateItemDetails(database, listId, itemId, { name, quantity, categoria, valorEstimado }) {
  const itemRef = ref(database, `${itemsPath(listId)}/${itemId}`);

  await update(itemRef, {
    name: normalizeText(name),
    quantity: normalizeQuantity(quantity),
    categoria: normalizeCategoria(categoria),
    valorEstimado: normalizeValor(valorEstimado),
    updatedAt: Date.now()
  });
}
```

por:

```js
export async function addItem(database, listId, { name, quantity, categoria, valorEstimado, tags }) {
  const itemsRef = ref(database, itemsPath(listId));
  const newItemRef = push(itemsRef);
  const now = Date.now();

  await set(newItemRef, {
    name: normalizeText(name),
    quantity: normalizeQuantity(quantity),
    categoria: normalizeCategoria(categoria),
    valorEstimado: normalizeValor(valorEstimado),
    valorReal: null,
    tags: normalizeTags(tags),
    checked: false,
    createdAt: now,
    updatedAt: now,
    completedAt: null
  });

  return newItemRef.key;
}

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

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/itemsRepository.test.js`
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add src/lib/itemsRepository.js src/lib/itemsRepository.test.js
git commit -m "feat: addItem/updateItemDetails leem e gravam o mapa de tags do item"
```

---
### Task 8: `ItemForm` — chips de tag no formulário de adicionar item

**Files:**
- Modify: `src/components/ItemForm.jsx`
- Modify: `src/components/ItemForm.module.css`
- Modify: `src/components/ItemForm.test.jsx`

**Interfaces:**
- Consumes: `TagChip` (Task 4).
- Produces: `ItemForm` aceita prop nova `tags` (array `{slug, nome}[]`, default `[]`); `onSubmit` sempre inclui `tags` (mapa `{slug: true}`, `{}` quando nada marcado).

- [ ] **Step 1: Escrever os testes que falham**

Em `src/components/ItemForm.test.jsx`, trocar o primeiro teste:

```jsx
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
```

por:

```jsx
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
      valorEstimado: "12.5",
      tags: {}
    });
  });

  it("não mostra chips de tag quando o pool está vazio", () => {
    render(<ItemForm onSubmit={vi.fn()} />);
    expect(document.querySelector('[class*="tagsRow"]')).not.toBeInTheDocument();
  });

  it("mostra chips de tag do pool, nenhum marcado por padrão", () => {
    const tags = [{ slug: "hortifruti", nome: "Hortifruti" }];

    render(<ItemForm onSubmit={vi.fn()} tags={tags} />);

    expect(screen.getByRole("button", { name: /hortifruti/i })).toHaveAttribute("aria-pressed", "false");
  });

  it("marca uma tag e inclui no onSubmit", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const tags = [{ slug: "hortifruti", nome: "Hortifruti" }];

    render(<ItemForm onSubmit={onSubmit} tags={tags} />);

    await user.click(screen.getByRole("button", { name: /hortifruti/i }));
    await user.type(screen.getByLabelText(/nome do item/i), "Alface");
    await user.click(screen.getByRole("button", { name: /adicionar/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      name: "Alface",
      quantity: "1",
      valorEstimado: "",
      tags: { hortifruti: true }
    });
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemForm.test.jsx`
Expected: FAIL — `onSubmit` ainda não inclui `tags`, e não existe nenhum chip de tag renderizado.

- [ ] **Step 3: Atualizar `ItemForm.module.css`**

Em `src/components/ItemForm.module.css`, depois da regra `.btnPrimaryCiano`, adicionar:

```css

.tagsRow {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
```

- [ ] **Step 4: Atualizar `ItemForm.jsx`**

Trocar todo o conteúdo de `src/components/ItemForm.jsx`:

```jsx
"use client";

import { useState } from "react";
import { capitalize } from "../lib/itemHelpers";
import { corDaCategoria } from "../lib/categoryHelpers";
import styles from "./ItemForm.module.css";

export function ItemForm({ onSubmit, categoriaAtiva, categorias = [] }) {
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [valorEstimado, setValorEstimado] = useState("");

  const cor = corDaCategoria(categorias, categoriaAtiva);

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

      <button className={`btn ${styles.primaryBtn} ${styles["btnPrimary" + capitalize(cor)]}`} type="submit">
        Adicionar
      </button>
    </form>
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
import styles from "./ItemForm.module.css";

export function ItemForm({ onSubmit, categoriaAtiva, categorias = [], tags = [] }) {
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [valorEstimado, setValorEstimado] = useState("");
  const [tagsMarcadas, setTagsMarcadas] = useState(new Set());

  const cor = corDaCategoria(categorias, categoriaAtiva);

  function toggleTag(slug) {
    setTagsMarcadas((atual) => {
      const novo = new Set(atual);
      if (novo.has(slug)) novo.delete(slug);
      else novo.add(slug);
      return novo;
    });
  }

  function handleSubmit(event) {
    event.preventDefault();

    if (!name.trim()) return;

    onSubmit({
      name,
      quantity,
      valorEstimado,
      tags: Object.fromEntries([...tagsMarcadas].map((slug) => [slug, true]))
    });

    setName("");
    setQuantity("1");
    setValorEstimado("");
    setTagsMarcadas(new Set());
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

      <button className={`btn ${styles.primaryBtn} ${styles["btnPrimary" + capitalize(cor)]}`} type="submit">
        Adicionar
      </button>

      {tags.length > 0 && (
        <div className={styles.tagsRow}>
          {tags.map((tag) => (
            <TagChip key={tag.slug} tag={tag} selected={tagsMarcadas.has(tag.slug)} onToggle={toggleTag} />
          ))}
        </div>
      )}
    </form>
  );
}
```

Nota sobre a posição do `tagsRow` no JSX: `.addForm` é um grid de 4 colunas (`grid-template-columns: minmax(0, 1fr) 96px 160px auto`) e os 3 campos + botão já ocupam exatamente essas 4 colunas na primeira linha. O `tagsRow` entra **depois** do botão (não entre o campo de valor e o botão) pra não empurrar o botão pra uma segunda linha — sendo o 5º item do grid, ele nasce numa nova linha sozinho, e `grid-column: 1 / -1` faz ele ocupar a largura toda dessa linha nova, abaixo de tudo (visualmente ainda fica "abaixo do campo de valor estimado", como a spec pede).

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemForm.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/components/ItemForm.jsx src/components/ItemForm.module.css src/components/ItemForm.test.jsx
git commit -m "feat: ItemForm mostra chips de tag opcionais ao adicionar item"
```

---
### Task 9: `ItemRow` — chips de tag no modo de edição

**Files:**
- Modify: `src/components/ItemRow.jsx`
- Modify: `src/components/ItemRow.module.css`
- Modify: `src/components/ItemRow.test.jsx`

**Interfaces:**
- Consumes: `TagChip` (Task 4).
- Produces: `ItemRow` aceita prop nova `tags` (array `{slug, nome}[]`, default `[]`); `onEdit` sempre inclui `tags` no objeto de detalhes.

- [ ] **Step 1: Escrever os testes que falham**

Em `src/components/ItemRow.test.jsx`, trocar o teste `"permite editar o valor estimado"`:

```jsx
  it("permite editar o valor estimado", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();

    render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={onEdit} onRemove={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /editar/i }));

    const valorInput = screen.getByLabelText(/editar valor estimado/i);
    await user.clear(valorInput);
    await user.type(valorInput, "15.90");
    await user.click(screen.getByRole("button", { name: /salvar edição/i }));

    expect(onEdit).toHaveBeenCalledWith("abc123", {
      name: "Arroz",
      quantity: "2",
      categoria: "mercado",
      valorEstimado: "15.9"
    });
  });
```

por:

```jsx
  it("permite editar o valor estimado", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();

    render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={onEdit} onRemove={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /editar/i }));

    const valorInput = screen.getByLabelText(/editar valor estimado/i);
    await user.clear(valorInput);
    await user.type(valorInput, "15.90");
    await user.click(screen.getByRole("button", { name: /salvar edição/i }));

    expect(onEdit).toHaveBeenCalledWith("abc123", {
      name: "Arroz",
      quantity: "2",
      categoria: "mercado",
      valorEstimado: "15.9",
      tags: {}
    });
  });

  it("não mostra chips de tag na edição quando o pool está vazio", async () => {
    const user = userEvent.setup();
    render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /editar/i }));

    expect(document.querySelector('[class*="tagsRow"]')).not.toBeInTheDocument();
  });

  it("mostra as tags já marcadas do item ao entrar em edição", async () => {
    const user = userEvent.setup();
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

    await user.click(screen.getByRole("button", { name: /editar/i }));

    expect(screen.getByRole("button", { name: /hortifruti/i })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /promoção/i })).toHaveAttribute("aria-pressed", "false");
  });

  it("permite marcar uma tag nova e salva no onEdit", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const tags = [{ slug: "hortifruti", nome: "Hortifruti" }];

    render(<ItemRow item={baseItem} tags={tags} onToggle={vi.fn()} onEdit={onEdit} onRemove={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /editar/i }));
    await user.click(screen.getByRole("button", { name: /hortifruti/i }));
    await user.click(screen.getByRole("button", { name: /salvar edição/i }));

    expect(onEdit).toHaveBeenCalledWith("abc123", {
      name: "Arroz",
      quantity: "2",
      categoria: "mercado",
      valorEstimado: "10",
      tags: { hortifruti: true }
    });
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: FAIL — `onEdit` ainda não inclui `tags`, e não há chips de tag na edição.

- [ ] **Step 3: Atualizar `ItemRow.module.css`**

Em `src/components/ItemRow.module.css`, depois da regra `.dragHandle` (última do arquivo), adicionar:

```css

.tagsRow {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
```

- [ ] **Step 4: Atualizar `ItemRow.jsx`**

No topo, trocar:

```jsx
"use client";

import { useState } from "react";
import { capitalize } from "../lib/itemHelpers";
import { corDaCategoria } from "../lib/categoryHelpers";
import styles from "./ItemRow.module.css";
```

por:

```jsx
"use client";

import { useState } from "react";
import { capitalize } from "../lib/itemHelpers";
import { corDaCategoria } from "../lib/categoryHelpers";
import { TagChip } from "./TagChip";
import styles from "./ItemRow.module.css";
```

Trocar a assinatura da função e os estados:

```jsx
export function ItemRow({ item, onToggle, onEdit, onRemove, draggable = false, categorias = [] }) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState(item.name);
  const [draftQuantity, setDraftQuantity] = useState(String(item.quantity));
  const [draftValorEstimado, setDraftValorEstimado] = useState(
    item.valorEstimado === null || item.valorEstimado === undefined ? "" : String(item.valorEstimado)
  );
```

por:

```jsx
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
```

Trocar `handleSaveEdit`:

```jsx
  function handleSaveEdit(event) {
    event.preventDefault();
    onEdit(item.id, {
      name: draftName,
      quantity: draftQuantity,
      categoria: item.categoria,
      valorEstimado: draftValorEstimado
    });
    setIsEditing(false);
  }
```

por:

```jsx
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
```

Trocar o formulário de edição:

```jsx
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
        </form>
      </div>
    );
  }
```

por:

```jsx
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
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemRow.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/components/ItemRow.jsx src/components/ItemRow.module.css src/components/ItemRow.test.jsx
git commit -m "feat: ItemRow permite marcar/desmarcar tags no modo de edição"
```

---
### Task 10: `HistoryList` repassa `tags` pro `ItemRow`

**Files:**
- Modify: `src/components/HistoryList.jsx`
- Modify: `src/components/HistoryList.test.jsx`

**Interfaces:**
- Consumes: `ItemRow` aceita `tags` (Task 9).
- Produces: `HistoryList` aceita prop nova `tags` (default `[]`), repassada pro `ItemRow` de cada item do histórico.

- [ ] **Step 1: Escrever o teste que falha**

Em `src/components/HistoryList.test.jsx`, adicionar ao final do arquivo (dentro do `describe`, depois do último `it`):

```jsx

  it("repassa tags pro ItemRow, permitindo editar as tags de um item já comprado", async () => {
    const user = userEvent.setup();
    const tags = [{ slug: "promocao", nome: "Promoção" }];

    render(
      <HistoryList
        items={[{ ...itemComprado, tags: { promocao: true } }]}
        tags={tags}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    await user.click(screen.getByRole("button", { name: /editar/i }));

    expect(screen.getByRole("button", { name: /promoção/i })).toHaveAttribute("aria-pressed", "true");
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/HistoryList.test.jsx`
Expected: FAIL — `HistoryList` ainda não repassa `tags`, então o `ItemRow` recebe `tags=[]` (default) e não renderiza nenhum chip.

- [ ] **Step 3: Atualizar `HistoryList.jsx`**

Trocar:

```jsx
export function HistoryList({ items, categorias = [], onToggle, onEdit, onRemove }) {
```

por:

```jsx
export function HistoryList({ items, categorias = [], tags = [], onToggle, onEdit, onRemove }) {
```

Trocar:

```jsx
              <li key={item.id}>
                <ItemRow item={item} categorias={categorias} onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
              </li>
```

por:

```jsx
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
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/HistoryList.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add src/components/HistoryList.jsx src/components/HistoryList.test.jsx
git commit -m "feat: HistoryList repassa tags pro ItemRow, edição de tags funciona no histórico"
```

---

### Task 11: `ItemList` — filtro de tags por chips (AND, poda automática)

**Files:**
- Modify: `src/components/ItemList.jsx`
- Modify: `src/components/ItemList.module.css`
- Modify: `src/components/ItemList.test.jsx`

**Interfaces:**
- Consumes: `TagChip` (Task 4); `ItemRow` aceita `tags` (Task 9).
- Produces: `ItemList` aceita prop nova `tags` (array `{slug, nome}[]`, default `[]`) — fileira de chips de filtro (só tags em uso pelos itens abertos da aba ativa), lógica AND, reset ao trocar de aba, poda automática de seleção inválida.

- [ ] **Step 1: Escrever os testes que falham**

Em `src/components/ItemList.test.jsx`, adicionar ao final do arquivo (dentro do `describe`, depois do último `it`):

```jsx

  it("mostra chips de tag só das tags em uso pelos itens abertos da aba ativa", () => {
    const itemsComTag = [
      ...items,
      {
        id: "4",
        name: "Alface",
        quantity: 1,
        categoria: "mercado",
        valorEstimado: null,
        valorReal: null,
        checked: false,
        createdAt: 4,
        updatedAt: 4,
        completedAt: null,
        tags: { hortifruti: true }
      }
    ];
    const tagsPool = [
      { slug: "hortifruti", nome: "Hortifruti" },
      { slug: "limpeza", nome: "Limpeza" }
    ];

    render(
      <ItemList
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

    expect(screen.getByRole("button", { name: /hortifruti/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /limpeza/i })).not.toBeInTheDocument();
  });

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
      <ItemList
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
    expect(screen.queryByText("Banana")).not.toBeInTheDocument();
  });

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
      <ItemList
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
    expect(screen.queryByText("Banana")).not.toBeInTheDocument();

    rerender(
      <ItemList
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
      <ItemList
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
      <ItemList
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
    expect(screen.queryByText("Banana")).not.toBeInTheDocument();

    const itemsSemTag = [{ ...itemsComTag[0], tags: {} }, itemsComTag[1]];

    rerender(
      <ItemList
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

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ItemList.test.jsx`
Expected: FAIL — não existe filtro de tags ainda; testes existentes (que não passam `tags`) continuam passando porque `tags` tem default `[]`.

- [ ] **Step 3: Atualizar `ItemList.module.css`**

Em `src/components/ItemList.module.css`, depois da regra `.tabs`, adicionar:

```css

.tagsFiltro {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}
```

- [ ] **Step 4: Atualizar `ItemList.jsx`**

No topo, trocar:

```jsx
"use client";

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
  const [ordenacao, setOrdenacao] = useState("recent");
  const [customOrder, setCustomOrder] = useState([]);

  const itensDaAba = items.filter((item) => !item.checked && item.categoria === categoriaAtiva);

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

  useEffect(() => {
    if (ordenacao === "custom") {
      setCustomOrder(itensOrdenados);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, categoriaAtiva, ordenacao]);
```

por:

```jsx
"use client";

import { useState, useEffect } from "react";
import { AnimatePresence, motion, MotionConfig, Reorder } from "framer-motion";
import { capitalize } from "../lib/itemHelpers";
import { ItemRow } from "./ItemRow";
import { TagChip } from "./TagChip";
import styles from "./ItemList.module.css";

export function ItemList({
  items,
  categorias = [],
  categoriaAtiva,
  onCategoriaChange,
  tags = [],
  onToggle,
  onEdit,
  onRemove,
  onReorder
}) {
  const [ordenacao, setOrdenacao] = useState("recent");
  const [customOrder, setCustomOrder] = useState([]);
  const [tagsFiltro, setTagsFiltro] = useState(new Set());

  const itensDaAba = items.filter((item) => !item.checked && item.categoria === categoriaAtiva);

  const tagsEmUso = tags.filter((tag) => itensDaAba.some((item) => item.tags && item.tags[tag.slug]));
  const tagsEmUsoChave = tagsEmUso
    .map((tag) => tag.slug)
    .sort()
    .join(",");

  const itensFiltrados = itensDaAba.filter((item) =>
    [...tagsFiltro].every((slug) => item.tags && item.tags[slug])
  );

  const itensOrdenados = [...itensFiltrados].sort((a, b) => {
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

  useEffect(() => {
    if (ordenacao === "custom") {
      setCustomOrder(itensOrdenados);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, categoriaAtiva, ordenacao, tagsFiltro]);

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

  function toggleTagFiltro(slug) {
    setTagsFiltro((atual) => {
      const novo = new Set(atual);
      if (novo.has(slug)) novo.delete(slug);
      else novo.add(slug);
      return novo;
    });
  }
```

Nota sobre `tagsEmUsoChave`: é uma string (`"hortifruti,promocao"`), não o array `tagsEmUso` direto, porque `tagsEmUso` é um array novo a cada render (mesmo quando o conteúdo não muda) — usar o array como dependência do `useEffect` faria o efeito rodar (inofensivo, mas redundante) em todo render. A string só muda quando o *conjunto* de tags em uso realmente muda.

Logo depois do bloco de abas (`</div>` que fecha `role="tablist"`), adicionar a fileira de filtro:

```jsx
      {tagsEmUso.length > 0 && (
        <div className={styles.tagsFiltro}>
          {tagsEmUso.map((tag) => (
            <TagChip key={tag.slug} tag={tag} selected={tagsFiltro.has(tag.slug)} onToggle={toggleTagFiltro} />
          ))}
        </div>
      )}
```

Nos dois pontos onde `ItemRow` é renderizado (modo "Minha ordem" e modo normal), adicionar a prop `tags`:

Trocar:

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

por:

```jsx
              <ItemRow
                item={item}
                categorias={categorias}
                tags={tags}
                draggable
                onToggle={onToggle}
                onEdit={onEdit}
                onRemove={onRemove}
              />
```

Trocar:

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

por:

```jsx
                <ItemRow
                  item={item}
                  categorias={categorias}
                  tags={tags}
                  draggable={false}
                  onToggle={onToggle}
                  onEdit={onEdit}
                  onRemove={onRemove}
                />
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ItemList.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 6: Rodar a suíte inteira**

Run: `npx vitest run`
Expected: PASS em tudo.

- [ ] **Step 7: Commit**

```bash
git add src/components/ItemList.jsx src/components/ItemList.module.css src/components/ItemList.test.jsx
git commit -m "feat: ItemList filtra por chips de tag (AND, só tags em uso, poda automática)"
```

---
### Task 12: `TagManager` — tela de gerenciar tags (Mais → Tags)

**Files:**
- Create: `src/components/TagManager.jsx`
- Create: `src/components/TagManager.module.css`
- Create: `src/components/TagManager.test.jsx`

**Interfaces:**
- Consumes: `nomeDuplicado` (Task 2, `tagHelpers.js`).
- Produces: `<TagManager tags={...} onAdd={...} onRename={...} onDelete={...} />` — consumido por `MoreMenu` (Task 13).

- [ ] **Step 1: Escrever os testes que falham**

Criar `src/components/TagManager.test.jsx`:

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TagManager } from "./TagManager";

const tags = [
  { slug: "hortifruti", nome: "Hortifruti" },
  { slug: "promocao", nome: "Promoção" }
];

function renderManager(props = {}) {
  return render(<TagManager tags={tags} onAdd={vi.fn()} onRename={vi.fn()} onDelete={vi.fn()} {...props} />);
}

describe("TagManager", () => {
  it("lista as tags existentes", () => {
    renderManager();
    expect(screen.getByText("Hortifruti")).toBeInTheDocument();
    expect(screen.getByText("Promoção")).toBeInTheDocument();
  });

  it("mostra estado vazio quando não há tags", () => {
    renderManager({ tags: [] });
    expect(screen.getByText(/nenhuma tag ainda/i)).toBeInTheDocument();
  });

  it("cria uma tag nova", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();

    renderManager({ onAdd });

    await user.type(screen.getByLabelText(/nome da nova tag/i), "Limpeza");
    await user.click(screen.getByRole("button", { name: /\+ nova tag/i }));

    expect(onAdd).toHaveBeenCalledWith({ nome: "Limpeza" });
  });

  it("bloqueia nome duplicado (sem diferenciar maiúscula/minúscula) ao criar", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();

    renderManager({ onAdd });

    await user.type(screen.getByLabelText(/nome da nova tag/i), "HORTIFRUTI");
    await user.click(screen.getByRole("button", { name: /\+ nova tag/i }));

    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/já existe/i);
  });

  it("renomeia uma tag existente", async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();

    renderManager({ onRename });

    await user.click(screen.getByRole("button", { name: /editar hortifruti/i }));
    const input = screen.getByLabelText(/editar nome de hortifruti/i);
    await user.clear(input);
    await user.type(input, "Frutas e Verduras");
    await user.click(screen.getByRole("button", { name: /^salvar$/i }));

    expect(onRename).toHaveBeenCalledWith("hortifruti", "Frutas e Verduras");
  });

  it("bloqueia nome duplicado ao renomear", async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();

    renderManager({ onRename });

    await user.click(screen.getByRole("button", { name: /editar hortifruti/i }));
    const input = screen.getByLabelText(/editar nome de hortifruti/i);
    await user.clear(input);
    await user.type(input, "PROMOÇÃO");
    await user.click(screen.getByRole("button", { name: /^salvar$/i }));

    expect(onRename).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/já existe/i);
  });

  it("bloqueia renomear tag pra nome vazio", async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();

    renderManager({ onRename });

    await user.click(screen.getByRole("button", { name: /editar hortifruti/i }));
    const input = screen.getByLabelText(/editar nome de hortifruti/i);
    await user.clear(input);
    await user.click(screen.getByRole("button", { name: /^salvar$/i }));

    expect(onRename).not.toHaveBeenCalled();
  });

  it("pede confirmação antes de excluir", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);

    renderManager({ onDelete });

    await user.click(screen.getByRole("button", { name: /excluir hortifruti/i }));

    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining("Hortifruti"));
    expect(onDelete).toHaveBeenCalledWith("hortifruti");

    confirmSpy.mockRestore();
  });

  it("não exclui se o usuário cancelar a confirmação", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);

    renderManager({ onDelete });

    await user.click(screen.getByRole("button", { name: /excluir hortifruti/i }));

    expect(onDelete).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/TagManager.test.jsx`
Expected: FAIL — `src/components/TagManager.jsx` ainda não existe.

- [ ] **Step 3: Criar `TagManager.module.css`**

Criar `src/components/TagManager.module.css`:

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

.vazio {
  font-family: var(--font-display);
  color: var(--text-muted);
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

.nome {
  flex: 1;
  font-family: var(--font-display);
  font-weight: 600;
}

.novaForm {
  display: grid;
  gap: 10px;
  padding: 12px;
  border-radius: var(--radius-lg);
  background: var(--surface);
}
```

- [ ] **Step 4: Criar `TagManager.jsx`**

Criar `src/components/TagManager.jsx`:

```jsx
"use client";

import { useState } from "react";
import { nomeDuplicado } from "../lib/tagHelpers";
import styles from "./TagManager.module.css";

export function TagManager({ tags, onAdd, onRename, onDelete }) {
  const [novoNome, setNovoNome] = useState("");
  const [erro, setErro] = useState("");
  const [editandoSlug, setEditandoSlug] = useState(null);
  const [nomeEditado, setNomeEditado] = useState("");

  function handleAdd(event) {
    event.preventDefault();
    if (!novoNome.trim()) return;
    if (nomeDuplicado(novoNome, tags)) {
      setErro("Já existe uma tag com esse nome.");
      return;
    }
    onAdd({ nome: novoNome });
    setNovoNome("");
    setErro("");
  }

  function handleRename(slug) {
    if (!nomeEditado.trim()) return;
    if (nomeDuplicado(nomeEditado, tags, slug)) {
      setErro("Já existe uma tag com esse nome.");
      return;
    }
    onRename(slug, nomeEditado);
    setEditandoSlug(null);
    setErro("");
  }

  function handleDelete(tag) {
    if (window.confirm(`Excluir a tag "${tag.nome}"? Essa ação não pode ser desfeita.`)) {
      onDelete(tag.slug);
    }
  }

  return (
    <section className={styles.wrap}>
      <h2>Tags</h2>
      {erro && (
        <p role="alert" className={styles.erro}>
          {erro}
        </p>
      )}

      {tags.length === 0 ? (
        <p className={styles.vazio}>Nenhuma tag ainda.</p>
      ) : (
        <ul className={styles.lista}>
          {tags.map((tag) => (
            <li key={tag.slug} className={styles.linha}>
              {editandoSlug === tag.slug ? (
                <input
                  className="field"
                  value={nomeEditado}
                  onChange={(event) => setNomeEditado(event.target.value)}
                  aria-label={`Editar nome de ${tag.nome}`}
                />
              ) : (
                <span className={styles.nome}>{tag.nome}</span>
              )}

              {editandoSlug === tag.slug ? (
                <button type="button" className="btn btnPrimary" onClick={() => handleRename(tag.slug)}>
                  Salvar
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btnSecondary"
                  aria-label={`Editar ${tag.nome}`}
                  onClick={() => {
                    setEditandoSlug(tag.slug);
                    setNomeEditado(tag.nome);
                  }}
                >
                  Editar
                </button>
              )}
              <button
                type="button"
                className="btn btnDanger"
                aria-label={`Excluir ${tag.nome}`}
                onClick={() => handleDelete(tag)}
              >
                Excluir
              </button>
            </li>
          ))}
        </ul>
      )}

      <form className={styles.novaForm} onSubmit={handleAdd}>
        <input
          className="field"
          value={novoNome}
          onChange={(event) => setNovoNome(event.target.value)}
          placeholder="Nova tag"
          aria-label="Nome da nova tag"
        />
        <button type="submit" className="btn btnPrimary">
          + Nova tag
        </button>
      </form>
    </section>
  );
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/TagManager.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/components/TagManager.jsx src/components/TagManager.module.css src/components/TagManager.test.jsx
git commit -m "feat: tela de gerenciar tags (criar, editar, excluir)"
```

---
### Task 13: `MoreMenu` — segunda entrada "Tags"

**Files:**
- Modify: `src/components/MoreMenu.jsx`
- Modify: `src/components/MoreMenu.test.jsx`

**Interfaces:**
- Consumes: `TagManager` (Task 12).
- Produces: `MoreMenu` aceita props novas `tags`, `onAddTag`, `onRenameTag`, `onDeleteTag` — consumidas por `page.jsx` (Task 14).

- [ ] **Step 1: Escrever os testes que falham**

Em `src/components/MoreMenu.test.jsx`, trocar todo o conteúdo:

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MoreMenu } from "./MoreMenu";

const categorias = [
  { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
  { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
];

const tags = [{ slug: "hortifruti", nome: "Hortifruti" }];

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
      tags={tags}
      onAddTag={vi.fn()}
      onRenameTag={vi.fn()}
      onDeleteTag={vi.fn()}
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

  it("volta pro menu ao clicar em Voltar a partir de Categorias", async () => {
    const user = userEvent.setup();

    renderMenu();

    await user.click(screen.getByRole("button", { name: /^categorias$/i }));
    await user.click(screen.getByRole("button", { name: /voltar/i }));

    expect(screen.getByRole("button", { name: /^categorias$/i })).toBeInTheDocument();
  });

  it("mostra a entrada Tags e abre o gerenciador ao clicar", async () => {
    const user = userEvent.setup();

    renderMenu();

    await user.click(screen.getByRole("button", { name: /^tags$/i }));

    expect(screen.getByRole("heading", { name: /tags/i })).toBeInTheDocument();
  });

  it("volta pro menu ao clicar em Voltar a partir de Tags", async () => {
    const user = userEvent.setup();

    renderMenu();

    await user.click(screen.getByRole("button", { name: /^tags$/i }));
    await user.click(screen.getByRole("button", { name: /voltar/i }));

    expect(screen.getByRole("button", { name: /^tags$/i })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/MoreMenu.test.jsx`
Expected: FAIL — não existe entrada "Tags" ainda.

- [ ] **Step 3: Atualizar `MoreMenu.jsx`**

Trocar todo o conteúdo de `src/components/MoreMenu.jsx`:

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

por:

```jsx
"use client";

import { useState } from "react";
import { CategoryManager } from "./CategoryManager";
import { TagManager } from "./TagManager";
import styles from "./MoreMenu.module.css";

export function MoreMenu({
  categorias,
  itemCountPorCategoria,
  onAddCategory,
  onRenameCategory,
  onRecolorCategory,
  onReorderCategories,
  onDeleteCategory,
  tags,
  onAddTag,
  onRenameTag,
  onDeleteTag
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

  if (secao === "tags") {
    return (
      <div>
        <button type="button" className="btn btnSecondary" onClick={() => setSecao(null)}>
          ← Voltar
        </button>
        <TagManager tags={tags} onAdd={onAddTag} onRename={onRenameTag} onDelete={onDeleteTag} />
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
      <li>
        <button type="button" className={styles.entrada} onClick={() => setSecao("tags")}>
          Tags
        </button>
      </li>
    </ul>
  );
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/MoreMenu.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add src/components/MoreMenu.jsx src/components/MoreMenu.test.jsx
git commit -m "feat: menu da seção Mais ganha entrada Tags"
```

---

### Task 14: Conectar tudo em `page.jsx`

**Files:**
- Modify: `src/app/page.jsx`

**Interfaces:**
- Consumes: `subscribeToTags`, `addTag`, `renameTag`, `deleteTagEverywhere` (Task 6); `tags` prop de `ItemForm`/`ItemList`/`HistoryList` (Tasks 8, 9, 11); `tags`/`onAddTag`/`onRenameTag`/`onDeleteTag` de `MoreMenu` (Task 13).

Sem teste automatizado dedicado pra `page.jsx` nesta task (mesmo padrão já usado no plano de Categorias — a cobertura vem dos componentes que ele orquestra, mais a verificação manual da Task 15).

- [ ] **Step 1: Atualizar os imports em `page.jsx`**

Trocar:

```jsx
import {
  subscribeToCategories,
  ensureDefaultCategories,
  addCategory,
  renameCategory,
  recolorCategory,
  reorderCategories,
  deleteCategoryWithItems
} from "../lib/categoriesRepository";
```

por:

```jsx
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
```

- [ ] **Step 2: Adicionar o estado e a assinatura de `tags`**

Trocar:

```jsx
  const [items, setItems] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [connected, setConnected] = useState(null);
  const [categoriaAtiva, setCategoriaAtiva] = useState("mercado");
  const [secaoAtiva, setSecaoAtiva] = useState("listas");
```

por:

```jsx
  const [items, setItems] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [tags, setTags] = useState([]);
  const [connected, setConnected] = useState(null);
  const [categoriaAtiva, setCategoriaAtiva] = useState("mercado");
  const [secaoAtiva, setSecaoAtiva] = useState("listas");
```

Trocar:

```jsx
    const unsubscribeCategories = subscribeToCategories(database, listId, setCategorias);

    return () => {
      unsubscribeItems();
      unsubscribeCategories();
    };
  }, [listId]);
```

por:

```jsx
    const unsubscribeCategories = subscribeToCategories(database, listId, setCategorias);
    const unsubscribeTags = subscribeToTags(database, listId, setTags);

    return () => {
      unsubscribeItems();
      unsubscribeCategories();
      unsubscribeTags();
    };
  }, [listId]);
```

- [ ] **Step 3: Passar `tags` pra `ItemForm`, `ItemList` e `HistoryList`, e conectar `MoreMenu`**

Trocar:

```jsx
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
```

por:

```jsx
          <ItemForm
            categoriaAtiva={categoriaAtiva}
            categorias={categorias}
            tags={tags}
            onSubmit={(details) => addItem(database, listId, { ...details, categoria: categoriaAtiva })}
          />

          <ShareLink url={typeof window !== "undefined" ? window.location.href : ""} />

          <ItemList
            items={items}
            categorias={categorias}
            categoriaAtiva={categoriaAtiva}
            onCategoriaChange={setCategoriaAtiva}
            tags={tags}
            onToggle={(itemId, patch) => setItemPurchased(database, listId, itemId, patch)}
            onEdit={(itemId, details) => updateItemDetails(database, listId, itemId, details)}
            onRemove={(itemId) => removeItem(database, listId, itemId)}
            onReorder={(itemIds) => reorderItems(database, listId, itemIds)}
          />

          <HistoryList
            items={items}
            categorias={categorias}
            tags={tags}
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
          tags={tags}
          onAddTag={({ nome }) => addTag(database, listId, { nome, tagsExistentes: tags })}
          onRenameTag={(slug, nome) => renameTag(database, listId, slug, nome)}
          onDeleteTag={(slug) => deleteTagEverywhere(database, listId, slug)}
        />
      )}
```

Nota: `addItem`/`updateItemDetails` já recebem `tags` sem nenhuma mudança nesta task — o objeto `details` que `ItemForm`/`ItemRow` passam pro `onSubmit`/`onEdit` já inclui `tags` desde as Tasks 8 e 9, e `page.jsx` só espalha (`...details`) ou repassa (`details`) esse objeto direto pro repositório (Task 7). Só faltava `page.jsx` fornecer o *pool* de tags (a prop `tags`) pros componentes lerem.

- [ ] **Step 4: Rodar a suíte inteira**

Run: `npx vitest run`
Expected: PASS em tudo (nenhum teste automatizado cobre `page.jsx` diretamente, mas a mudança não deve derrubar nenhum teste de componente).

- [ ] **Step 5: Commit**

```bash
git add src/app/page.jsx
git commit -m "feat: conecta tags de setor em page.jsx (pool, formulário, filtro, histórico, Mais)"
```

---
### Task 15: Verificação manual completa (navegador, claro e escuro)

**Files:** nenhum (só verificação).

**Concluída em 2026-07-25.** Achado importante durante a execução: a extensão do Chrome conectou nesta sessão (depois de 3 sessões anteriores em que não conectou), e ao testar via `npm run dev` descobriu-se que o dev server aponta pro Firebase de **produção** real da família (`projeto-firebase-familia-a-default-rtdb.firebaseio.com`), não pro emulador — mesmo com o emulador rodando em paralelo na porta 9000 (a env var `NEXT_PUBLIC_USE_FIREBASE_EMULATOR` não estava ativa). Isso significa que os passos abaixo foram executados contra o banco real. A lista estava vazia antes do teste (sem itens pré-existentes sobrescritos), e todos os dados de teste (3 tags, 3 itens) foram removidos manualmente ao final, restaurando o estado original — confirmado sincronizado nas duas abas do navegador. Registrado como achado de projeto em memória (`project_lista_compras_dev_aponta_producao`) pra nunca mais rodar verificação manual sem checar isso primeiro.

- [x] **Step 1: Subir o app e o emulador juntos**

Run: `npm run dev` (um terminal) e `npm run emulators` (outro terminal/background), depois abrir `http://localhost:3000`. Observado: o emulador subiu, mas o dev server não o usou (ver nota acima) — próxima sessão deve confirmar a env var antes de gravar qualquer dado de teste.

- [x] **Step 2: Conferir a cor do chip, claro e escuro**

Criadas as tags "Hortifruti", "Limpeza" (depois renomeada pra "Produtos de Limpeza") e "Promoção". Testado no modo escuro (OS) e forçado o modo claro via override de CSS custom properties (a extensão não emula `prefers-color-scheme`, então os tokens `:root` foram sobrescritos via JS temporariamente só pra essa checagem visual, revertido com reload). Observado: nos dois modos, o chip selecionado (fundo sólido `--tag-dot` + texto `--tag-dot-on`) tem bom contraste e o chip não-selecionado (pontinho `--tag-dot` contra `--tab-inactive-bg`) também é legível. Nenhum ajuste de hex foi necessário.

- [x] **Step 3: Conferir criar/renomear/excluir tag em Mais → Tags**

Criada, renomeada ("Limpeza" → "Produtos de Limpeza", slug manteve-se `limpeza`) e excluída ("Hortifruti") com sucesso. Confirmado que excluir a tag some ela do pool e desmarca de todo item que a tinha, sem apagar os itens (o item "Banana", que só tinha a tag Hortifruti, continuou existindo sem tag nenhuma).

- [x] **Step 4: Conferir o formulário de adicionar e a edição de item**

Item "Alface" criado marcando Hortifruti + Promoção; ao editar, as duas apareceram pré-marcadas e a terceira ("Produtos de Limpeza") não. Confirmado.

- [x] **Step 5: Conferir o filtro AND na aba de categoria**

Com 3 itens (Alface: Hortifruti+Promoção; Banana: Hortifruti; Detergente: Produtos de Limpeza), marcar Hortifruti+Promoção no filtro deixou só "Alface" visível. Lógica AND confirmada.

- [x] **Step 6: Conferir que o filtro reseta ao trocar de aba, e que os chips do filtro mudam por aba**

Filtro marcado em Mercado, trocado pra Farmácia e voltado — filtro veio zerado e os 3 itens reapareceram. Também observado (fora do roteiro original, mas relevante): ao marcar um item como comprado, a tag que só ele usava ("Promoção") sumiu automaticamente da fileira de filtro — poda automática funcionando também neste gatilho, não só exclusão de tag.

- [x] **Step 7: Conferir a edição de tags no histórico de compras**

"Alface" marcado como comprado, apareceu no histórico "Julho de 2026"; ao editar, Hortifruti e Promoção apareceram corretamente pré-marcadas.

- [x] **Step 8: Conferir sincronização em tempo real com duas abas do navegador**

Testado com 2 abas apontando pra mesma lista: criação de item com tags sincronizou instantaneamente entre abas. Marcado filtro "Hortifruti" na aba 2 (ocultando "Detergente"); excluída a tag "Hortifruti" pela aba 1 — o filtro da aba 2 se limpou sozinho e "Detergente" reapareceu, sem precisar de F5. Confirmado.

- [x] **Step 9: Registrar o resultado**

Nenhum ajuste de cor foi necessário no Step 2 (sem commit adicional de `globals.css`). CLAUDE.md e a nota do Obsidian atualizados registrando o item ② do roadmap (Tags de setor) como concluído.
