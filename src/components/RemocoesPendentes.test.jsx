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
