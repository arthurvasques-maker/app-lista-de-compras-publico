import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TagManager } from "./TagManager";

const tags = [
  { slug: "hortifruti", nome: "Hortifruti" },
  { slug: "promocao", nome: "Promoção" }
];

const categorias = [
  { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
  { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
];

function renderManager(props = {}) {
  return render(<TagManager tags={tags} onAdd={vi.fn()} onRename={vi.fn()} onDelete={vi.fn()} {...props} />);
}

describe("TagManager", () => {
  it("lista as tags existentes", () => {
    renderManager();
    expect(screen.getByText("Hortifruti")).toBeInTheDocument();
    expect(screen.getByText("Promoção")).toBeInTheDocument();
  });

  it("mostra estado vazio quando não há tags", () => {
    renderManager({ tags: [] });
    expect(screen.getByText(/nenhuma tag ainda/i)).toBeInTheDocument();
  });

  it("cria uma tag nova", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();

    renderManager({ onAdd });

    await user.type(screen.getByLabelText(/nome da nova tag/i), "Limpeza");
    await user.click(screen.getByRole("button", { name: /\+ nova tag/i }));

    expect(onAdd).toHaveBeenCalledWith({ nome: "Limpeza", categorias: {} });
  });

  it("bloqueia nome duplicado (sem diferenciar maiúscula/minúscula) ao criar", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();

    renderManager({ onAdd });

    await user.type(screen.getByLabelText(/nome da nova tag/i), "HORTIFRUTI");
    await user.click(screen.getByRole("button", { name: /\+ nova tag/i }));

    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/já existe/i);
  });

  it("renomeia uma tag existente", async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();

    renderManager({ onRename });

    await user.click(screen.getByRole("button", { name: /editar hortifruti/i }));
    const input = screen.getByLabelText(/editar nome de hortifruti/i);
    await user.clear(input);
    await user.type(input, "Frutas e Verduras");
    await user.click(screen.getByRole("button", { name: /^salvar$/i }));

    expect(onRename).toHaveBeenCalledWith("hortifruti", "Frutas e Verduras");
  });

  it("bloqueia nome duplicado ao renomear", async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();

    renderManager({ onRename });

    await user.click(screen.getByRole("button", { name: /editar hortifruti/i }));
    const input = screen.getByLabelText(/editar nome de hortifruti/i);
    await user.clear(input);
    await user.type(input, "PROMOÇÃO");
    await user.click(screen.getByRole("button", { name: /^salvar$/i }));

    expect(onRename).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/já existe/i);
  });

  it("bloqueia renomear tag pra nome vazio", async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();

    renderManager({ onRename });

    await user.click(screen.getByRole("button", { name: /editar hortifruti/i }));
    const input = screen.getByLabelText(/editar nome de hortifruti/i);
    await user.clear(input);
    await user.click(screen.getByRole("button", { name: /^salvar$/i }));

    expect(onRename).not.toHaveBeenCalled();
  });

  it("pede confirmação antes de excluir", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);

    renderManager({ onDelete });

    await user.click(screen.getByRole("button", { name: /excluir hortifruti/i }));

    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining("Hortifruti"));
    expect(onDelete).toHaveBeenCalledWith("hortifruti");

    confirmSpy.mockRestore();
  });

  it("não exclui se o usuário cancelar a confirmação", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);

    renderManager({ onDelete });

    await user.click(screen.getByRole("button", { name: /excluir hortifruti/i }));

    expect(onDelete).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it("cria uma tag sem marcar categoria nenhuma envia categorias vazio", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(
      <TagManager
        tags={tags}
        categorias={categorias}
        onAdd={onAdd}
        onRename={vi.fn()}
        onDelete={vi.fn()}
        onSetCategorias={vi.fn()}
      />
    );

    await user.type(screen.getByLabelText(/nome da nova tag/i), "Limpeza");
    await user.click(screen.getByRole("button", { name: /\+ nova tag/i }));

    expect(onAdd).toHaveBeenCalledWith({ nome: "Limpeza", categorias: {} });
  });

  it("cria uma tag marcando categorias envia o objeto marcado", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(
      <TagManager
        tags={tags}
        categorias={categorias}
        onAdd={onAdd}
        onRename={vi.fn()}
        onDelete={vi.fn()}
        onSetCategorias={vi.fn()}
      />
    );

    await user.type(screen.getByLabelText(/nome da nova tag/i), "Frutas");
    await user.click(screen.getByLabelText(/^mercado$/i));
    await user.click(screen.getByRole("button", { name: /\+ nova tag/i }));

    expect(onAdd).toHaveBeenCalledWith({ nome: "Frutas", categorias: { mercado: true } });
  });

  it("abre e salva as categorias de uma tag existente, sem alterar o nome", async () => {
    const user = userEvent.setup();
    const onSetCategorias = vi.fn();
    render(
      <TagManager
        tags={tags}
        categorias={categorias}
        onAdd={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
        onSetCategorias={onSetCategorias}
      />
    );

    await user.click(screen.getByRole("button", { name: /categorias de hortifruti/i }));
    await user.click(screen.getByLabelText(/^farmácia$/i));
    await user.click(screen.getByRole("button", { name: /salvar categorias/i }));

    expect(onSetCategorias).toHaveBeenCalledWith("hortifruti", { farmacia: true });
  });
});
