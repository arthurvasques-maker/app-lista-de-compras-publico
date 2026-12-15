import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ItemForm } from "./ItemForm";

describe("ItemForm", () => {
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

  it("não tem mais campo de categoria", () => {
    render(<ItemForm onSubmit={vi.fn()} />);
    expect(screen.queryByLabelText(/categoria/i)).not.toBeInTheDocument();
  });

  it("não chama onSubmit se o nome estiver vazio", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ItemForm onSubmit={onSubmit} />);
    await user.click(screen.getByRole("button", { name: /adicionar/i }));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("botão Adicionar usa a cor da categoria ativa", () => {
    const categorias = [
      { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
    ];

    const { rerender } = render(
      <ItemForm onSubmit={vi.fn()} categoriaAtiva="mercado" categorias={categorias} />
    );
    expect(screen.getByRole("button", { name: /adicionar/i }).className).toMatch(/btnPrimaryVerde/);

    rerender(<ItemForm onSubmit={vi.fn()} categoriaAtiva="farmacia" categorias={categorias} />);
    expect(screen.getByRole("button", { name: /adicionar/i }).className).toMatch(/btnPrimaryVermelho/);
  });

  it("funciona pra uma categoria nova, não só mercado/farmácia", () => {
    const categorias = [{ slug: "pet", nome: "Pet", cor: "azul", ordem: 0 }];

    render(<ItemForm onSubmit={vi.fn()} categoriaAtiva="pet" categorias={categorias} />);

    expect(screen.getByRole("button", { name: /adicionar/i }).className).toMatch(/btnPrimaryAzul/);
  });
});
