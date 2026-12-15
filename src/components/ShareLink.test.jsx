import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ShareLink } from "./ShareLink";

describe("ShareLink", () => {
  it("mostra o link com estilo compartilhado e copia ao clicar no botão", async () => {
    const user = userEvent.setup();
    // userEvent.setup() já anexa seu próprio stub de clipboard a navigator.clipboard
    // (com writeText real, não espionável), então o mock precisa ser instalado
    // depois do setup(), senão o stub do user-event sobrescreve o mock.
    vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);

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
