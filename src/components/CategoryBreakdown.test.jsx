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
