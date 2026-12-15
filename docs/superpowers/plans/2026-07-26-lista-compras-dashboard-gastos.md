# Dashboard de Gastos Mensais — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar uma terceira aba "Dashboard" na navegação inferior, mostrando a evolução do gasto mês a mês (6 meses) e a quebra do gasto por categoria dentro de um mês selecionado, usando o valor real (com fallback pro estimado) que os itens comprados já gravam.

**Architecture:** Um novo módulo puro, `src/lib/dashboardHelpers.js`, concentra toda a lógica de agregação (`valorGastoItem`, `deslocarMes`, `totalsPorMes`, `totalPorCategoria`) — nenhum componente de UI soma valor diretamente. Dois componentes de visualização pequenos e independentes (`MonthlyBarChart`, SVG puro; `CategoryBreakdown`, lista ranqueada com barra) são compostos por um componente de página, `Dashboard.jsx`, que guarda o mês selecionado como estado local. `BottomNav.jsx` ganha o terceiro item, e `page.jsx` passa a renderizar `Dashboard` como uma terceira seção, ao lado de "listas" e "mais".

**Tech Stack:** Next.js 14 (App Router) + React 18, JavaScript puro, CSS Modules, Vitest + React Testing Library.

## Global Constraints

- Sem TypeScript (JavaScript puro), conforme `CLAUDE.md`.
- **Só itens comprados contam** (`item.checked === true`) — igual `HistoryList.jsx` já filtra hoje.
- **Fonte do valor:** `valorGastoItem(item) = item.valorReal ?? item.valorEstimado ?? 0`. Toda agregação (mensal, por categoria) passa por essa função; nenhuma soma lê `valorReal`/`valorEstimado` direto do item — é o ponto único de extensão que o roadmap exigiu, pra nota fiscal (item ⑤) alimentar o mesmo Dashboard no futuro sem redesenho.
- **`mesReferencia`/`mesKey` são sempre string `"AAAA-MM"`** (mesmo formato que `monthKeyFromTime`, `itemHelpers.js`, já produz) — nunca timestamp/`Date`.
- **Deslocar mês é aritmética de ano/mês** (`deslocarMes`, via `new Date(ano, mes - 1 + delta, 1)`, que o próprio JS normaliza em caso de virada de ano) — nunca subtração de dias de timestamp, que quebraria em meses de tamanhos diferentes.
- **Sem quebra por tag de setor** na v1, e **sem gráfico de pizza** — quebra por categoria é lista ranqueada com barra horizontal, cor via `var(--accent-<cor>)` (tokens já existentes).
- **Sem biblioteca de gráfico nova** — `MonthlyBarChart` desenha com SVG puro (`<svg>`/`<rect>`), sem Recharts/Chart.js/etc.
- **A janela de 6 meses do gráfico de evolução desliza junto com o mês selecionado** (não fica presa aos 6 meses reais mais recentes); o botão de próximo mês desabilita quando o mês selecionado já é o mês atual.
- **O card de total reaproveita o total já calculado por `totalsPorMes`** pro mês selecionado — não recalcula separado, garantindo que o número do card sempre bate com a barra correspondente do gráfico.
- Testes seguem o padrão existente: Vitest + React Testing Library.
- **Classes de CSS Modules viram hash no DOM em teste** — usar `document.querySelector('[class*="nome"]')`, nunca `toHaveClass("nome")` pra essas.
- **`element.className` é um `SVGAnimatedString` (objeto, não string) em elementos SVG** — nenhum teste deste plano inspeciona classe de elemento SVG diretamente (`<rect>`); os testes de `MonthlyBarChart` verificam o `<button>` HTML que envolve cada barra, não o `<rect>` em si.
- `window.matchMedia` já está mockado em `vitest.setup.js` — nenhuma mudança precisa aqui.

---

### Task 1: `formatMoney` compartilhado em `itemHelpers.js`

**Files:**
- Modify: `src/lib/itemHelpers.js`
- Modify: `src/lib/itemHelpers.test.js`
- Modify: `src/components/ItemRow.jsx`

**Interfaces:**
- Produces: `formatMoney(value)` — retorna string formatada em `pt-BR`/`BRL` (ex.: `"R$ 39,90"`), ou `null` pra `value` nulo/indefinido. Consumida por `ItemRow.jsx` (já usava uma versão local idêntica) e, nas próximas tasks, por `MonthlyBarChart.jsx`, `CategoryBreakdown.jsx` e `Dashboard.jsx`.

- [ ] **Step 1: Escrever o teste que falha**

Em `src/lib/itemHelpers.test.js`, no topo, trocar:

```js
import {
  normalizeText,
  normalizeQuantity,
  normalizeValor,
  normalizeItem,
  normalizeTags,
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
  normalizeValor,
  normalizeItem,
  normalizeTags,
  formatMoney,
  monthKeyFromTime,
  formatMonthLabel,
  slugifyListId
} from "./itemHelpers";
```

Depois do `describe("normalizeTags", ...)` (antes de `describe("monthKeyFromTime", ...)`), adicionar:

```js

describe("formatMoney", () => {
  it("formata número como moeda brasileira", () => {
    expect(formatMoney(39.9)).toMatch(/R\$\s*39,90/);
    expect(formatMoney(0)).toMatch(/R\$\s*0,00/);
  });

  it("retorna null pra valor nulo ou indefinido", () => {
    expect(formatMoney(null)).toBeNull();
    expect(formatMoney(undefined)).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/itemHelpers.test.js`
Expected: FAIL — `formatMoney` ainda não existe em `itemHelpers.js`.

- [ ] **Step 3: Implementar `formatMoney` em `itemHelpers.js`**

Em `src/lib/itemHelpers.js`, no final do arquivo, adicionar:

```js

export function formatMoney(value) {
  if (value === null || value === undefined) return null;
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/itemHelpers.test.js`
Expected: PASS em todos os testes.

- [ ] **Step 5: Refatorar `ItemRow.jsx` pra reaproveitar `formatMoney`**

Em `src/components/ItemRow.jsx`, trocar:

```jsx
"use client";

import { useState } from "react";
import { capitalize } from "../lib/itemHelpers";
import { corDaCategoria } from "../lib/categoryHelpers";
import { TagChip } from "./TagChip";
import styles from "./ItemRow.module.css";

const JANELA_RECONFIRMACAO_MS = 5 * 60 * 1000;

function formatMoney(value) {
  if (value === null || value === undefined) return null;
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
```

por:

```jsx
"use client";

import { useState } from "react";
import { capitalize, formatMoney } from "../lib/itemHelpers";
import { corDaCategoria } from "../lib/categoryHelpers";
import { TagChip } from "./TagChip";
import styles from "./ItemRow.module.css";

const JANELA_RECONFIRMACAO_MS = 5 * 60 * 1000;
```

- [ ] **Step 6: Rodar a suíte inteira e confirmar que nada quebrou**

Run: `npx vitest run`
Expected: PASS em tudo — `ItemRow.test.jsx` continua passando sem alteração nele, porque o comportamento público não mudou, só de onde vem a implementação de `formatMoney`.

- [ ] **Step 7: Commit**

```bash
git add src/lib/itemHelpers.js src/lib/itemHelpers.test.js src/components/ItemRow.jsx
git commit -m "refactor: extrai formatMoney pra itemHelpers.js, reaproveitado por ItemRow e (em breve) pelo Dashboard"
```

---

### Task 2: `dashboardHelpers.js` — fonte de valor e agregação mensal/por categoria

**Files:**
- Create: `src/lib/dashboardHelpers.js`
- Create: `src/lib/dashboardHelpers.test.js`

**Interfaces:**
- Consumes: `monthKeyFromTime`, `formatMonthLabel` (`itemHelpers.js`, já existentes).
- Produces: `valorGastoItem(item)`, `deslocarMes(mesKey, delta)`, `totalsPorMes(items, { mesReferencia, quantidadeMeses })`, `totalPorCategoria(items, mesKey, categorias)` — usadas por `MonthlyBarChart.jsx` (Task 3), `CategoryBreakdown.jsx` (Task 4, indiretamente via `Dashboard.jsx`) e `Dashboard.jsx` (Task 5).

- [ ] **Step 1: Escrever os testes que falham**

Criar `src/lib/dashboardHelpers.test.js`:

```js
import { describe, it, expect } from "vitest";
import { valorGastoItem, deslocarMes, totalsPorMes, totalPorCategoria } from "./dashboardHelpers";

describe("valorGastoItem", () => {
  it("retorna valorReal quando existe", () => {
    expect(valorGastoItem({ valorReal: 39.9, valorEstimado: 45 })).toBe(39.9);
  });

  it("cai pro valorEstimado quando valorReal é nulo", () => {
    expect(valorGastoItem({ valorReal: null, valorEstimado: 12.5 })).toBe(12.5);
  });

  it("retorna 0 quando os dois são nulos", () => {
    expect(valorGastoItem({ valorReal: null, valorEstimado: null })).toBe(0);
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

describe("totalsPorMes", () => {
  it("soma o valor gasto por mês, usando valorReal com fallback pro estimado", () => {
    const items = [
      itemComprado({ valorReal: 39.9, completedAt: new Date(2026, 6, 10).getTime() }),
      itemComprado({ valorEstimado: 10, completedAt: new Date(2026, 6, 15).getTime() })
    ];

    const meses = totalsPorMes(items, { mesReferencia: "2026-07", quantidadeMeses: 1 });

    expect(meses).toEqual([{ mesKey: "2026-07", label: expect.stringMatching(/julho/i), total: 49.9 }]);
  });

  it("inclui meses sem nenhum item comprado com total 0", () => {
    const meses = totalsPorMes([], { mesReferencia: "2026-07", quantidadeMeses: 3 });

    expect(meses.map((mes) => mes.mesKey)).toEqual(["2026-05", "2026-06", "2026-07"]);
    expect(meses.every((mes) => mes.total === 0)).toBe(true);
  });

  it("ignora itens ainda não comprados", () => {
    const items = [itemComprado({ checked: false, valorReal: 100, completedAt: new Date(2026, 6, 10).getTime() })];

    const meses = totalsPorMes(items, { mesReferencia: "2026-07", quantidadeMeses: 1 });

    expect(meses[0].total).toBe(0);
  });

  it("usa o mês atual como mesReferencia padrão quando não informado", () => {
    const meses = totalsPorMes([]);
    expect(meses).toHaveLength(6);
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

    const resultado = totalPorCategoria(items, "2026-07", categorias);

    expect(resultado).toEqual([
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", total: 50 },
      { slug: "mercado", nome: "Mercado", cor: "verde", total: 20 }
    ]);
  });

  it("retorna lista vazia quando nenhum item comprado naquele mês", () => {
    expect(totalPorCategoria([], "2026-07", categorias)).toEqual([]);
  });

  it("não inclui categoria cujos itens somam exatamente 0", () => {
    const items = [
      itemComprado({ categoria: "farmacia", valorReal: 50, completedAt: new Date(2026, 6, 6).getTime() }),
      itemComprado({ categoria: "mercado", valorReal: 0, completedAt: new Date(2026, 6, 7).getTime() })
    ];

    const resultado = totalPorCategoria(items, "2026-07", categorias);

    expect(resultado).toEqual([{ slug: "farmacia", nome: "Farmácia", cor: "vermelho", total: 50 }]);
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/dashboardHelpers.test.js`
Expected: FAIL — `src/lib/dashboardHelpers.js` ainda não existe.

- [ ] **Step 3: Criar `dashboardHelpers.js`**

Criar `src/lib/dashboardHelpers.js`:

```js
import { monthKeyFromTime, formatMonthLabel } from "./itemHelpers";

export function valorGastoItem(item) {
  return item.valorReal ?? item.valorEstimado ?? 0;
}

export function deslocarMes(mesKey, delta) {
  const [ano, mes] = mesKey.split("-").map(Number);
  const data = new Date(ano, mes - 1 + delta, 1);
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}`;
}

function mesDoItem(item) {
  return monthKeyFromTime(item.completedAt || item.updatedAt || item.createdAt);
}

export function totalsPorMes(items, { mesReferencia = monthKeyFromTime(Date.now()), quantidadeMeses = 6 } = {}) {
  const comprados = items.filter((item) => item.checked);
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

export function totalPorCategoria(items, mesKey, categorias) {
  const comprados = items.filter((item) => item.checked && mesDoItem(item) === mesKey);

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
git commit -m "feat: funções de agregação do Dashboard (valorGastoItem, deslocarMes, totalsPorMes, totalPorCategoria)"
```

---

### Task 3: `MonthlyBarChart` — SVG puro da evolução mensal

**Files:**
- Create: `src/components/MonthlyBarChart.jsx`
- Create: `src/components/MonthlyBarChart.module.css`
- Create: `src/components/MonthlyBarChart.test.jsx`

**Interfaces:**
- Consumes: `formatMoney` (Task 1, `itemHelpers.js`).
- Produces: `<MonthlyBarChart meses={[{mesKey, label, total}]} mesSelecionado={mesKey} onSelecionarMes={(mesKey) => void} />` — consumido por `Dashboard.jsx` (Task 5).

- [ ] **Step 1: Escrever os testes que falham**

Criar `src/components/MonthlyBarChart.test.jsx`:

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MonthlyBarChart } from "./MonthlyBarChart";

const meses = [
  { mesKey: "2026-06", label: "Junho de 2026", total: 100 },
  { mesKey: "2026-07", label: "Julho de 2026", total: 50 }
];

describe("MonthlyBarChart", () => {
  it("renderiza um botão por mês recebido", () => {
    render(<MonthlyBarChart meses={meses} mesSelecionado="2026-07" onSelecionarMes={vi.fn()} />);
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });

  it("marca o mês selecionado com aria-pressed", () => {
    render(<MonthlyBarChart meses={meses} mesSelecionado="2026-07" onSelecionarMes={vi.fn()} />);
    const botoes = screen.getAllByRole("button");
    expect(botoes[0]).toHaveAttribute("aria-pressed", "false");
    expect(botoes[1]).toHaveAttribute("aria-pressed", "true");
  });

  it("clicar num mês dispara onSelecionarMes com o mesKey", async () => {
    const user = userEvent.setup();
    const onSelecionarMes = vi.fn();

    render(<MonthlyBarChart meses={meses} mesSelecionado="2026-07" onSelecionarMes={onSelecionarMes} />);
    await user.click(screen.getAllByRole("button")[0]);

    expect(onSelecionarMes).toHaveBeenCalledWith("2026-06");
  });

  it("mostra o valor formatado de cada mês", () => {
    render(<MonthlyBarChart meses={meses} mesSelecionado="2026-07" onSelecionarMes={vi.fn()} />);
    expect(screen.getByText(/R\$\s*100,00/)).toBeInTheDocument();
    expect(screen.getByText(/R\$\s*50,00/)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/MonthlyBarChart.test.jsx`
Expected: FAIL — `src/components/MonthlyBarChart.jsx` ainda não existe.

- [ ] **Step 3: Criar `MonthlyBarChart.module.css`**

Criar `src/components/MonthlyBarChart.module.css`:

```css
.wrap {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 6px;
  padding: 12px 4px 0;
}

.coluna {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  border: 0;
  background: none;
  cursor: pointer;
  font-family: var(--font-display);
  color: var(--text);
  flex: 1;
  min-width: 0;
  padding: 0;
}

.valor {
  font-family: var(--font-price);
  font-size: 10px;
  color: var(--text-muted);
  white-space: nowrap;
}

.svgBarra {
  width: 100%;
  max-width: 32px;
  height: 100px;
}

.retangulo {
  fill: var(--tab-inactive-bg);
}

.retanguloSelecionado {
  fill: var(--accent-verde);
}

.rotulo {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-muted);
}
```

- [ ] **Step 4: Criar `MonthlyBarChart.jsx`**

Criar `src/components/MonthlyBarChart.jsx`:

```jsx
"use client";

import { formatMoney } from "../lib/itemHelpers";
import styles from "./MonthlyBarChart.module.css";

const ALTURA_BARRA_MAXIMA = 100;
const MESES_ABREVIADOS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

function rotuloAbreviado(mesKey) {
  const [ano, mes] = mesKey.split("-");
  return `${MESES_ABREVIADOS[Number(mes) - 1]}/${ano.slice(2)}`;
}

export function MonthlyBarChart({ meses, mesSelecionado, onSelecionarMes }) {
  const maior = Math.max(1, ...meses.map((mes) => mes.total));

  return (
    <div className={styles.wrap}>
      {meses.map((mes) => {
        const altura = Math.max(Math.round((mes.total / maior) * ALTURA_BARRA_MAXIMA), 2);
        const selecionada = mes.mesKey === mesSelecionado;

        return (
          <button
            key={mes.mesKey}
            type="button"
            className={styles.coluna}
            aria-pressed={selecionada}
            onClick={() => onSelecionarMes(mes.mesKey)}
          >
            <span className={styles.valor}>{formatMoney(mes.total)}</span>
            <svg
              className={styles.svgBarra}
              viewBox={`0 0 32 ${ALTURA_BARRA_MAXIMA}`}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <rect
                x="0"
                y={ALTURA_BARRA_MAXIMA - altura}
                width="32"
                height={altura}
                rx="4"
                className={selecionada ? styles.retanguloSelecionado : styles.retangulo}
              />
            </svg>
            <span className={styles.rotulo}>{rotuloAbreviado(mes.mesKey)}</span>
          </button>
        );
      })}
    </div>
  );
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/MonthlyBarChart.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/components/MonthlyBarChart.jsx src/components/MonthlyBarChart.module.css src/components/MonthlyBarChart.test.jsx
git commit -m "feat: MonthlyBarChart, SVG puro da evolucao mensal de gastos"
```

---

### Task 4: `CategoryBreakdown` — quebra por categoria em lista ranqueada

**Files:**
- Create: `src/components/CategoryBreakdown.jsx`
- Create: `src/components/CategoryBreakdown.module.css`
- Create: `src/components/CategoryBreakdown.test.jsx`

**Interfaces:**
- Consumes: `formatMoney` (Task 1, `itemHelpers.js`).
- Produces: `<CategoryBreakdown categorias={[{slug, nome, cor, total}]} />` — consumido por `Dashboard.jsx` (Task 5).

- [ ] **Step 1: Escrever os testes que falham**

Criar `src/components/CategoryBreakdown.test.jsx`:

```jsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { CategoryBreakdown } from "./CategoryBreakdown";

describe("CategoryBreakdown", () => {
  it("mostra estado vazio quando não há categoria com gasto", () => {
    render(<CategoryBreakdown categorias={[]} />);
    expect(screen.getByText(/nenhum gasto neste mês/i)).toBeInTheDocument();
  });

  it("renderiza uma linha por categoria com nome e valor formatado", () => {
    const categorias = [
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", total: 50 },
      { slug: "mercado", nome: "Mercado", cor: "verde", total: 20 }
    ];

    render(<CategoryBreakdown categorias={categorias} />);

    expect(screen.getByText("Farmácia")).toBeInTheDocument();
    expect(screen.getByText(/R\$\s*50,00/)).toBeInTheDocument();
    expect(screen.getByText("Mercado")).toBeInTheDocument();
    expect(screen.getByText(/R\$\s*20,00/)).toBeInTheDocument();
  });

  it("largura da barra é proporcional ao maior total", () => {
    const categorias = [
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", total: 50 },
      { slug: "mercado", nome: "Mercado", cor: "verde", total: 25 }
    ];

    render(<CategoryBreakdown categorias={categorias} />);

    const barras = document.querySelectorAll('[class*="barra"]');
    expect(barras[0].style.width).toBe("100%");
    expect(barras[1].style.width).toBe("50%");
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/CategoryBreakdown.test.jsx`
Expected: FAIL — `src/components/CategoryBreakdown.jsx` ainda não existe.

- [ ] **Step 3: Criar `CategoryBreakdown.module.css`**

Criar `src/components/CategoryBreakdown.module.css`:

```css
.vazio {
  padding: 16px;
  text-align: center;
  color: var(--text-muted);
  font-family: var(--font-display);
}

.lista {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 10px;
}

.cabecalho {
  display: flex;
  justify-content: space-between;
  font-family: var(--font-display);
  font-size: 13px;
  margin-bottom: 4px;
}

.nome {
  font-weight: 700;
}

.valor {
  font-family: var(--font-price);
  color: var(--text-muted);
}

.trilha {
  height: 8px;
  border-radius: 999px;
  background: var(--tab-inactive-bg);
  overflow: hidden;
}

.barra {
  height: 100%;
  border-radius: 999px;
}
```

- [ ] **Step 4: Criar `CategoryBreakdown.jsx`**

Criar `src/components/CategoryBreakdown.jsx`:

```jsx
"use client";

import { formatMoney } from "../lib/itemHelpers";
import styles from "./CategoryBreakdown.module.css";

export function CategoryBreakdown({ categorias }) {
  if (categorias.length === 0) {
    return <p className={styles.vazio}>Nenhum gasto neste mês</p>;
  }

  const maior = Math.max(...categorias.map((categoria) => categoria.total));

  return (
    <ul className={styles.lista} aria-label="Quebra por categoria">
      {categorias.map((categoria) => (
        <li key={categoria.slug} className={styles.linha}>
          <div className={styles.cabecalho}>
            <span className={styles.nome}>{categoria.nome}</span>
            <span className={styles.valor}>{formatMoney(categoria.total)}</span>
          </div>
          <div className={styles.trilha}>
            <div
              className={styles.barra}
              style={{
                width: `${Math.round((categoria.total / maior) * 100)}%`,
                background: `var(--accent-${categoria.cor})`
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/CategoryBreakdown.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/components/CategoryBreakdown.jsx src/components/CategoryBreakdown.module.css src/components/CategoryBreakdown.test.jsx
git commit -m "feat: CategoryBreakdown, quebra de gasto por categoria em lista ranqueada"
```

---

### Task 5: `Dashboard` — composição da tela (seletor de mês, total, os dois gráficos)

**Files:**
- Create: `src/components/Dashboard.jsx`
- Create: `src/components/Dashboard.module.css`
- Create: `src/components/Dashboard.test.jsx`

**Interfaces:**
- Consumes: `formatMoney`, `monthKeyFromTime`, `formatMonthLabel` (`itemHelpers.js`); `totalsPorMes`, `totalPorCategoria`, `deslocarMes` (Task 2, `dashboardHelpers.js`); `MonthlyBarChart` (Task 3); `CategoryBreakdown` (Task 4).
- Produces: `<Dashboard items={item[]} categorias={categoria[]} />` — consumido por `page.jsx` (Task 7).

- [ ] **Step 1: Escrever os testes que falham**

Criar `src/components/Dashboard.test.jsx`:

```jsx
import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Dashboard } from "./Dashboard";

const categorias = [
  { slug: "mercado", nome: "Mercado", cor: "verde" },
  { slug: "farmacia", nome: "Farmácia", cor: "vermelho" }
];

const agora = Date.now();

function itemDoMesAtual(overrides) {
  return {
    id: "x",
    checked: true,
    categoria: "mercado",
    valorReal: null,
    valorEstimado: null,
    completedAt: agora,
    updatedAt: agora,
    createdAt: agora,
    ...overrides
  };
}

describe("Dashboard", () => {
  it("mostra estado vazio quando nenhum item foi comprado ainda", () => {
    render(<Dashboard items={[]} categorias={categorias} />);
    expect(screen.getByText(/nenhum gasto registrado ainda/i)).toBeInTheDocument();
  });

  it("mostra o total do mês selecionado e a quebra por categoria", () => {
    const items = [
      itemDoMesAtual({ categoria: "mercado", valorReal: 20 }),
      itemDoMesAtual({ categoria: "farmacia", valorReal: 50 })
    ];

    render(<Dashboard items={items} categorias={categorias} />);

    const cardTotal = screen.getByRole("region", { name: /total do mês selecionado/i });
    expect(within(cardTotal).getByText(/R\$\s*70,00/)).toBeInTheDocument();

    const quebraPorCategoria = screen.getByRole("list", { name: /quebra por categoria/i });
    expect(within(quebraPorCategoria).getByText("Mercado")).toBeInTheDocument();
    expect(within(quebraPorCategoria).getByText("Farmácia")).toBeInTheDocument();
  });

  it("desabilita o botão de próximo mês quando o mês selecionado é o atual", () => {
    render(<Dashboard items={[itemDoMesAtual({ valorReal: 10 })]} categorias={categorias} />);
    expect(screen.getByRole("button", { name: /próximo mês/i })).toBeDisabled();
  });

  it("clicar em mês anterior desliza a janela e mostra a quebra por categoria do mês anterior", async () => {
    const user = userEvent.setup();
    const dataAtual = new Date(agora);
    const mesPassado = new Date(dataAtual.getFullYear(), dataAtual.getMonth() - 1, 10).getTime();

    const items = [
      itemDoMesAtual({ categoria: "mercado", valorReal: 20 }),
      itemDoMesAtual({ categoria: "farmacia", valorReal: 99, completedAt: mesPassado, updatedAt: mesPassado })
    ];

    render(<Dashboard items={items} categorias={categorias} />);

    const quebraPorCategoria = screen.getByRole("list", { name: /quebra por categoria/i });
    expect(within(quebraPorCategoria).getByText("Mercado")).toBeInTheDocument();
    expect(within(quebraPorCategoria).queryByText("Farmácia")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /mês anterior/i }));

    expect(within(quebraPorCategoria).queryByText("Mercado")).not.toBeInTheDocument();
    expect(within(quebraPorCategoria).getByText("Farmácia")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/Dashboard.test.jsx`
Expected: FAIL — `src/components/Dashboard.jsx` ainda não existe.

- [ ] **Step 3: Criar `Dashboard.module.css`**

Criar `src/components/Dashboard.module.css`:

```css
.wrap {
  display: grid;
  gap: 16px;
}

.emptyState {
  padding: 24px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  text-align: center;
  color: var(--text-muted);
  font-family: var(--font-display);
}

.seletor {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
}

.mesLabel {
  font-family: var(--font-display);
  font-weight: 700;
  text-transform: capitalize;
  min-width: 160px;
  text-align: center;
}

.cardTotal {
  display: grid;
  gap: 4px;
  padding: 16px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  text-align: center;
}

.cardTotalRotulo {
  font-family: var(--font-display);
  font-size: 12px;
  color: var(--text-muted);
  text-transform: capitalize;
}

.cardTotalValor {
  font-family: var(--font-price);
  font-size: 28px;
}
```

- [ ] **Step 4: Criar `Dashboard.jsx`**

Criar `src/components/Dashboard.jsx`:

```jsx
"use client";

import { useState } from "react";
import { monthKeyFromTime, formatMonthLabel, formatMoney } from "../lib/itemHelpers";
import { totalsPorMes, totalPorCategoria, deslocarMes } from "../lib/dashboardHelpers";
import { MonthlyBarChart } from "./MonthlyBarChart";
import { CategoryBreakdown } from "./CategoryBreakdown";
import styles from "./Dashboard.module.css";

export function Dashboard({ items = [], categorias = [] }) {
  const [mesSelecionado, setMesSelecionado] = useState(() => monthKeyFromTime(Date.now()));

  const comprados = items.filter((item) => item.checked);

  if (comprados.length === 0) {
    return (
      <div className={styles.emptyState}>
        <strong>Nenhum gasto registrado ainda</strong>
        <p>Quando um item for comprado com valor confirmado, ele entra aqui organizado por mês.</p>
      </div>
    );
  }

  const mesAtual = monthKeyFromTime(Date.now());
  const meses = totalsPorMes(items, { mesReferencia: mesSelecionado });
  const categoriasDoMes = totalPorCategoria(items, mesSelecionado, categorias);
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

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/Dashboard.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/components/Dashboard.jsx src/components/Dashboard.module.css src/components/Dashboard.test.jsx
git commit -m "feat: Dashboard compoe seletor de mes, total, evolucao mensal e quebra por categoria"
```

---

### Task 6: `BottomNav` — terceiro item "Dashboard"

**Files:**
- Modify: `src/components/BottomNav.jsx`
- Modify: `src/components/BottomNav.test.jsx`

**Interfaces:**
- Produces: `BottomNav` agora emite `onSecaoChange("dashboard")` além de `"listas"`/`"mais"` — consumido por `page.jsx` (Task 7).

- [ ] **Step 1: Escrever o teste que falha**

Em `src/components/BottomNav.test.jsx`, depois do teste existente, adicionar:

```jsx

  it("mostra o item Dashboard entre Listas e Mais e troca de seção ao clicar", async () => {
    const user = userEvent.setup();
    const onSecaoChange = vi.fn();

    render(<BottomNav secaoAtiva="listas" onSecaoChange={onSecaoChange} />);

    const botoes = screen.getAllByRole("button");
    expect(botoes.map((botao) => botao.textContent)).toEqual([
      expect.stringContaining("Listas"),
      expect.stringContaining("Dashboard"),
      expect.stringContaining("Mais")
    ]);

    await user.click(screen.getByRole("button", { name: /dashboard/i }));
    expect(onSecaoChange).toHaveBeenCalledWith("dashboard");
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/BottomNav.test.jsx`
Expected: FAIL — só existem os itens "Listas" e "Mais" hoje.

- [ ] **Step 3: Adicionar o item "Dashboard" em `BottomNav.jsx`**

Em `src/components/BottomNav.jsx`, trocar:

```js
const ITENS = [
  { chave: "listas", rotulo: "Listas", icone: "🛒" },
  { chave: "mais", rotulo: "Mais", icone: "⋯" }
];
```

por:

```js
const ITENS = [
  { chave: "listas", rotulo: "Listas", icone: "🛒" },
  { chave: "dashboard", rotulo: "Dashboard", icone: "📊" },
  { chave: "mais", rotulo: "Mais", icone: "⋯" }
];
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/BottomNav.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add src/components/BottomNav.jsx src/components/BottomNav.test.jsx
git commit -m "feat: BottomNav ganha o item Dashboard entre Listas e Mais"
```

---

### Task 7: `page.jsx` — renderiza `Dashboard` como terceira seção

**Files:**
- Modify: `src/app/page.jsx`
- Modify: `src/app/page.test.jsx`

**Interfaces:**
- Consumes: `Dashboard` (Task 5); `BottomNav` já emitindo `"dashboard"` (Task 6).

- [ ] **Step 1: Escrever o teste que falha**

No final de `src/app/page.test.jsx`, depois do `describe("Page — confirmação de valor real sobrevive ao item ir pro histórico", ...)`, adicionar:

```jsx

describe("Page — navegação até o Dashboard", () => {
  it("clicar em Dashboard mostra a seção nova, clicar em Listas volta pra tela de itens", async () => {
    const user = userEvent.setup();
    render(<Page />);

    empurrarCategorias();
    empurrarItems([{ ...arrozAberto, checked: true, valorReal: 10, completedAt: Date.now() }]);

    await user.click(screen.getByRole("button", { name: /dashboard/i }));
    expect(screen.getByRole("region", { name: /total do mês selecionado/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /listas/i }));
    expect(screen.getByLabelText(/nome do item/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/app/page.test.jsx`
Expected: FAIL — clicar em "Dashboard" ainda não muda nada na tela (`page.jsx` só distingue "listas" de qualquer outra coisa, que hoje sempre renderiza `MoreMenu`).

- [ ] **Step 3: Atualizar `page.jsx`**

No topo, trocar:

```jsx
import { ItemForm } from "../components/ItemForm";
import { ItemList } from "../components/ItemList";
import { HistoryList } from "../components/HistoryList";
import { ConfirmarValorRealModal } from "../components/ConfirmarValorRealModal";
import { ConnectionStatus } from "../components/ConnectionStatus";
import { ShareLink } from "../components/ShareLink";
import { BottomNav } from "../components/BottomNav";
import { MoreMenu } from "../components/MoreMenu";
```

por:

```jsx
import { ItemForm } from "../components/ItemForm";
import { ItemList } from "../components/ItemList";
import { HistoryList } from "../components/HistoryList";
import { ConfirmarValorRealModal } from "../components/ConfirmarValorRealModal";
import { ConnectionStatus } from "../components/ConnectionStatus";
import { ShareLink } from "../components/ShareLink";
import { BottomNav } from "../components/BottomNav";
import { Dashboard } from "../components/Dashboard";
import { MoreMenu } from "../components/MoreMenu";
```

Trocar:

```jsx
      {secaoAtiva === "listas" ? (
        <>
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
            onPedirConfirmacao={setItemConfirmando}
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

por:

```jsx
      {secaoAtiva === "listas" && (
        <>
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
            onPedirConfirmacao={setItemConfirmando}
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
      )}

      {secaoAtiva === "dashboard" && <Dashboard items={items} categorias={categorias} />}

      {secaoAtiva === "mais" && (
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

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/app/page.test.jsx`
Expected: PASS em todos os testes.

- [ ] **Step 5: Rodar a suíte inteira e confirmar que nada quebrou**

Run: `npx vitest run`
Expected: PASS em tudo.

- [ ] **Step 6: Commit**

```bash
git add src/app/page.jsx src/app/page.test.jsx
git commit -m "feat: page.jsx renderiza o Dashboard como terceira secao, ao lado de listas e mais"
```

---

## Depois de todas as tasks

- [ ] **Verificação manual no navegador** (mesmo padrão dos planos anteriores — ver `project_lista_compras_dev_aponta_producao` na memória antes de começar, pra confirmar que o dev server está usando o emulador, não a produção): abrir a lista com itens comprados em meses diferentes, conferir que o total do card bate com a barra do mês no gráfico de evolução, que a quebra por categoria muda ao navegar entre meses, que a seta de próximo mês desabilita no mês atual, e que os temas claro/escuro renderizam as cores de categoria corretamente na barra horizontal.
- [ ] **Revisão final de branch** (`superpowers:requesting-code-review`), seguindo o mesmo processo já usado nos planos anteriores do projeto.
