import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CategoryManager } from "./CategoryManager";

const categorias = [
  { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
  { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
];

function renderManager(props = {}) {
  return render(
    <CategoryManager
      categorias={categorias}
      onAdd={vi.fn()}
      onRename={vi.fn()}
      onRecolor={vi.fn()}
      onReorder={vi.fn()}
      onDelete={vi.fn()}
      itemCountPorCategoria={{}}
      {...props}
    />
  );
}

describe("CategoryManager", () => {
  it("lista as categorias existentes", () => {
    renderManager();

    expect(screen.getByText("Mercado")).toBeInTheDocument();
    expect(screen.getByText("Farmácia")).toBeInTheDocument();
  });

  it("cria uma categoria nova com a cor escolhida", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();

    renderManager({ onAdd });

    await user.type(screen.getByLabelText(/nome da nova categoria/i), "Pet");
    await user.click(screen.getByRole("button", { name: /escolher cor azul/i }));
    await user.click(screen.getByRole("button", { name: /\+ nova categoria/i }));

    expect(onAdd).toHaveBeenCalledWith({ nome: "Pet", cor: "azul" });
  });

  it("bloqueia nome duplicado (sem diferenciar maiúscula/minúscula) ao criar", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();

    renderManager({ onAdd });

    await user.type(screen.getByLabelText(/nome da nova categoria/i), "MERCADO");
    await user.click(screen.getByRole("button", { name: /\+ nova categoria/i }));

    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/já existe/i);
  });

  it("renomeia uma categoria existente", async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();

    renderManager({ onRename });

    await user.click(screen.getByRole("button", { name: /editar mercado/i }));
    const input = screen.getByLabelText(/editar nome de mercado/i);
    await user.clear(input);
    await user.type(input, "Supermercado");
    await user.click(screen.getByRole("button", { name: /^salvar$/i }));

    expect(onRename).toHaveBeenCalledWith("mercado", "Supermercado");
  });

  it("bloqueia nome duplicado (sem diferenciar maiúscula/minúscula) ao renomear", async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();

    renderManager({ onRename });

    await user.click(screen.getByRole("button", { name: /editar mercado/i }));
    const input = screen.getByLabelText(/editar nome de mercado/i);
    await user.clear(input);
    await user.type(input, "FARMÁCIA");
    await user.click(screen.getByRole("button", { name: /^salvar$/i }));

    expect(onRename).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/já existe/i);
  });

  it("bloqueia renomear categoria pra nome vazio", async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();

    renderManager({ onRename });

    await user.click(screen.getByRole("button", { name: /editar mercado/i }));
    const input = screen.getByLabelText(/editar nome de mercado/i);
    await user.clear(input);
    await user.click(screen.getByRole("button", { name: /^salvar$/i }));

    expect(onRename).not.toHaveBeenCalled();
  });

  it("troca a cor de uma categoria ao escolher uma nova no seletor", async () => {
    const user = userEvent.setup();
    const onRecolor = vi.fn();

    renderManager({ onRecolor });

    await user.click(screen.getByRole("button", { name: /cor de mercado: verde/i }));
    await user.click(screen.getByRole("button", { name: /^cor azul$/i }));

    expect(onRecolor).toHaveBeenCalledWith("mercado", "azul");
  });

  it("pede confirmação mostrando a contagem de itens antes de excluir", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);

    renderManager({ onDelete, itemCountPorCategoria: { farmacia: 5 } });

    await user.click(screen.getByRole("button", { name: /excluir farmácia/i }));

    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining("5 itens serão apagados"));
    expect(onDelete).toHaveBeenCalledWith("farmacia");

    confirmSpy.mockRestore();
  });

  it("não exclui se o usuário cancelar a confirmação", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);

    renderManager({ onDelete });

    await user.click(screen.getByRole("button", { name: /excluir mercado/i }));

    expect(onDelete).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });
});
