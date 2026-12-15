import { describe, it, expect } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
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

  it("mostra abas de granularidade Semana/Mês/Semestre/Ano", () => {
    render(<Dashboard items={[itemDoMesAtual({ valorReal: 10 })]} categorias={categorias} />);
    ["Semana", "Mês", "Semestre", "Ano"].forEach((rotulo) => {
      expect(screen.getByRole("tab", { name: rotulo })).toBeInTheDocument();
    });
  });

  it("mostra a quebra por categoria do período selecionado por padrão", () => {
    const items = [
      itemDoMesAtual({ categoria: "mercado", valorReal: 20 }),
      itemDoMesAtual({ categoria: "farmacia", valorReal: 50 })
    ];

    render(<Dashboard items={items} categorias={categorias} />);

    const quebraPorCategoria = screen.getByRole("list", { name: /quebra por categoria/i });
    expect(within(quebraPorCategoria).getByText("Mercado")).toBeInTheDocument();
    expect(within(quebraPorCategoria).getByText("Farmácia")).toBeInTheDocument();
  });

  it("alterna entre a visão por categoria e a visão de total", () => {
    const items = [
      itemDoMesAtual({ categoria: "mercado", valorReal: 20 }),
      itemDoMesAtual({ categoria: "farmacia", valorReal: 50 })
    ];

    render(<Dashboard items={items} categorias={categorias} />);

    expect(screen.getByLabelText(/quebra por categoria/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^total$/i }));

    expect(screen.queryByLabelText(/quebra por categoria/i)).not.toBeInTheDocument();
    const cardTotal = screen.getByRole("region", { name: /total do período selecionado/i });
    expect(within(cardTotal).getByText(/R\$\s*70,00/)).toBeInTheDocument();
    expect(screen.getByText(/total gasto/i)).toBeInTheDocument();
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

  it("não mostra estado vazio quando só existem registros arquivados em compras (nenhum item comprado em items)", () => {
    const compras = [
      { id: "c1", checked: true, valorReal: 10, valorEstimado: null, quantity: 1, categoria: "mercado", completedAt: agora }
    ];

    render(<Dashboard items={[]} compras={compras} categorias={categorias} />);

    expect(screen.queryByText(/nenhum gasto registrado ainda/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^total$/i }));
    expect(screen.getByRole("region", { name: /total do período selecionado/i })).toBeInTheDocument();
  });

  it("soma compras arquivadas junto com items comprados no total do período", () => {
    const items = [itemDoMesAtual({ categoria: "mercado", valorReal: 20 })];
    const compras = [
      { id: "c1", checked: true, valorReal: 15, valorEstimado: null, quantity: 1, categoria: "farmacia", completedAt: agora }
    ];

    render(<Dashboard items={items} compras={compras} categorias={categorias} />);

    fireEvent.click(screen.getByRole("button", { name: /^total$/i }));

    const cardTotal = screen.getByRole("region", { name: /total do período selecionado/i });
    expect(within(cardTotal).getByText(/R\$\s*35,00/)).toBeInTheDocument();
  });

  it("o grafico de evolucao de 6 meses continua presente independente da granularidade escolhida", () => {
    render(<Dashboard items={[itemDoMesAtual({ valorReal: 10 })]} categorias={categorias} />);
    fireEvent.click(screen.getByRole("tab", { name: "Semana" }));
    expect(screen.getByLabelText(/evolução/i)).toBeInTheDocument();
  });
});
