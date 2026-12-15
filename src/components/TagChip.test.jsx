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

  it("renderiza como span não clicável quando somenteExibicao é true", () => {
    render(<TagChip tag={tag} somenteExibicao />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("Hortifruti")).toBeInTheDocument();
    expect(screen.getByText("Hortifruti").tagName).toBe("SPAN");
  });

  it("não mostra o pontinho na variante somenteExibicao", () => {
    render(<TagChip tag={tag} somenteExibicao />);
    expect(document.querySelector('[class*="dot"]')).not.toBeInTheDocument();
  });
});
