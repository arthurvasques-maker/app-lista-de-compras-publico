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
