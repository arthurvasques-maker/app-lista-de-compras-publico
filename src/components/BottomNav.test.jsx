import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BottomNav } from "./BottomNav";

describe("BottomNav", () => {
  it("marca a seção ativa e chama onSecaoChange ao clicar em Mais", async () => {
    const user = userEvent.setup();
    const onSecaoChange = vi.fn();

    render(<BottomNav secaoAtiva="listas" onSecaoChange={onSecaoChange} />);

    expect(screen.getByRole("button", { name: /listas/i })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: /mais/i })).not.toHaveAttribute("aria-current");

    await user.click(screen.getByRole("button", { name: /mais/i }));
    expect(onSecaoChange).toHaveBeenCalledWith("mais");
  });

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
});
