import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MoreMenu } from "./MoreMenu";

const categorias = [
  { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
  { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
];

const tags = [{ slug: "hortifruti", nome: "Hortifruti" }];

function renderMenu(props = {}) {
  return render(
    <MoreMenu
      categorias={categorias}
      onAddCategory={vi.fn()}
      onRenameCategory={vi.fn()}
      onRecolorCategory={vi.fn()}
      onReorderCategories={vi.fn()}
      onDeleteCategory={vi.fn()}
      itemCountPorCategoria={{}}
      tags={tags}
      onAddTag={vi.fn()}
      onRenameTag={vi.fn()}
      onDeleteTag={vi.fn()}
      {...props}
    />
  );
}

describe("MoreMenu", () => {
  it("mostra o menu com a entrada Categorias e abre o gerenciador ao clicar", async () => {
    const user = userEvent.setup();

    renderMenu();

    await user.click(screen.getByRole("button", { name: /^categorias$/i }));

    expect(screen.getByRole("heading", { name: /categorias/i })).toBeInTheDocument();
  });

  it("volta pro menu ao clicar em Voltar a partir de Categorias", async () => {
    const user = userEvent.setup();

    renderMenu();

    await user.click(screen.getByRole("button", { name: /^categorias$/i }));
    await user.click(screen.getByRole("button", { name: /voltar/i }));

    expect(screen.getByRole("button", { name: /^categorias$/i })).toBeInTheDocument();
  });

  it("mostra a entrada Tags e abre o gerenciador ao clicar", async () => {
    const user = userEvent.setup();

    renderMenu();

    await user.click(screen.getByRole("button", { name: /^tags$/i }));

    expect(screen.getByRole("heading", { name: /tags/i })).toBeInTheDocument();
  });

  it("volta pro menu ao clicar em Voltar a partir de Tags", async () => {
    const user = userEvent.setup();

    renderMenu();

    await user.click(screen.getByRole("button", { name: /^tags$/i }));
    await user.click(screen.getByRole("button", { name: /voltar/i }));

    expect(screen.getByRole("button", { name: /^tags$/i })).toBeInTheDocument();
  });

  it("repassa categorias e onSetTagCategorias pro TagManager", async () => {
    const user = userEvent.setup();
    const onSetTagCategorias = vi.fn();
    render(
      <MoreMenu
        categorias={[{ slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 }]}
        itemCountPorCategoria={{}}
        tags={[{ slug: "hortifruti", nome: "Hortifruti", categorias: {} }]}
        onAddTag={vi.fn()}
        onRenameTag={vi.fn()}
        onDeleteTag={vi.fn()}
        onSetTagCategorias={onSetTagCategorias}
      />
    );

    await user.click(screen.getByRole("button", { name: /^tags$/i }));
    await user.click(screen.getByRole("button", { name: /categorias de hortifruti/i }));
    await user.click(screen.getByLabelText(/^mercado$/i));
    await user.click(screen.getByRole("button", { name: /salvar categorias/i }));

    expect(onSetTagCategorias).toHaveBeenCalledWith("hortifruti", { mercado: true });
  });

  it("mostra a entrada Nota fiscal e abre o fluxo de colar ao clicar", async () => {
    const user = userEvent.setup();

    renderMenu();

    await user.click(screen.getByRole("button", { name: /^nota fiscal$/i }));

    expect(screen.getByRole("heading", { name: /colar nota fiscal/i })).toBeInTheDocument();
  });

  it("volta pro menu ao clicar em Voltar a partir de Nota fiscal, avisando o cancelamento", async () => {
    const user = userEvent.setup();
    const onCancelarNotaFiscal = vi.fn();

    renderMenu({ onCancelarNotaFiscal });

    await user.click(screen.getByRole("button", { name: /^nota fiscal$/i }));
    await user.click(screen.getByRole("button", { name: /voltar/i }));

    expect(screen.getByRole("button", { name: /^nota fiscal$/i })).toBeInTheDocument();
    expect(onCancelarNotaFiscal).toHaveBeenCalled();
  });

  it("quando há uma nota em conferência, mostra ConferenciaNotaFiscal em vez do fluxo de colar", async () => {
    const user = userEvent.setup();
    const onConfirmarNotaFiscal = vi.fn();
    const notaFiscalParaConferencia = {
      nota: { estabelecimento: { nome: "Mercado Teste" }, emissao: Date.now(), valorTotalDeclarado: 10 },
      correspondencias: [
        {
          itemNota: { nome: "Item teste", codigo: "1", quantidade: 1, unidade: "UN", valorUnitario: 10, valorTotal: 10 },
          sugestao: null
        }
      ],
      historico: []
    };

    renderMenu({ notaFiscalParaConferencia, onConfirmarNotaFiscal });

    await user.click(screen.getByRole("button", { name: /^nota fiscal$/i }));

    expect(screen.getByRole("heading", { name: /conferir nota fiscal/i })).toBeInTheDocument();

    await user.selectOptions(screen.getByRole("combobox", { name: /categoria da nota/i }), "mercado");
    await user.click(screen.getByRole("button", { name: /confirmar e salvar/i }));

    expect(onConfirmarNotaFiscal).toHaveBeenCalledWith(
      expect.objectContaining({ categoriaDaNota: "mercado" })
    );
  });
});
