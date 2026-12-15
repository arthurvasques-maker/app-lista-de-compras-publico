import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ListaNaoEncontrada } from "./ListaNaoEncontrada";

describe("ListaNaoEncontrada", () => {
  it("mostra a mensagem de lista não encontrada, sem nenhum dado real", () => {
    render(<ListaNaoEncontrada />);

    expect(screen.getByRole("heading", { name: /essa lista não existe/i })).toBeInTheDocument();
    expect(screen.getByText(/peça o link certo pra quem te convidou/i)).toBeInTheDocument();
  });
});
