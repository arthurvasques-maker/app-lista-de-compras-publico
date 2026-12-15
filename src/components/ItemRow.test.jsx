import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ItemRow } from "./ItemRow";

const baseItem = {
  id: "abc123",
  name: "Arroz",
  quantity: 2,
  categoria: "mercado",
  valorEstimado: 10,
  valorReal: null,
  checked: false,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  completedAt: null
};

describe("ItemRow", () => {
  it("mostra nome, quantidade e valor estimado multiplicado pela quantidade", () => {
    render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />);

    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.getByText(/2 unidades/i)).toBeInTheDocument();
    expect(screen.getByText(/R\$ 20,00/)).toBeInTheDocument();
  });

  it("trata o valor estimado como preço unitário (13 x 3 unidades = R$ 39,00)", () => {
    render(
      <ItemRow
        item={{ ...baseItem, quantity: 3, valorEstimado: 13 }}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );

    expect(screen.getByText(/R\$ 39,00/)).toBeInTheDocument();
  });

  it("valor real não multiplica pela quantidade (já é o total pago na linha)", () => {
    render(
      <ItemRow
        item={{ ...baseItem, quantity: 3, checked: true, valorReal: 13 }}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );

    expect(screen.getByText(/R\$ 13,00/)).toBeInTheDocument();
  });

  it("item comprado sem valor real nem estimado não mostra selo de preço nenhum", () => {
    render(
      <ItemRow
        item={{ ...baseItem, checked: true, valorEstimado: null, valorReal: null }}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
    expect(document.querySelector('[class*="valorPendente"]')).not.toBeInTheDocument();
  });

  it("marca como comprado chamando só onToggle, sem tocar em valorReal", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(<ItemRow item={baseItem} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} />);
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("abc123", { checked: true });
  });

  it("marcar como comprado não renderiza nenhum balão de confirmação", async () => {
    const user = userEvent.setup();
    render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />);
    await user.click(screen.getByRole("checkbox"));
    expect(screen.queryByText(/quanto pagou/i)).not.toBeInTheDocument();
  });

  it("desmarca sem enviar valorReal, preservando o valor já salvo", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(
      <ItemRow
        item={{ ...baseItem, checked: true, valorReal: 9.5 }}
        onToggle={onToggle}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("abc123", { checked: false });
  });

  it("desmarca dentro de 5 minutos de completedAt: chama só onToggle, nunca onReciclar", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const onReciclar = vi.fn();
    const item = { ...baseItem, checked: true, completedAt: Date.now() - 60 * 1000 };

    render(<ItemRow item={item} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} onReciclar={onReciclar} />);
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("abc123", { checked: false });
    expect(onReciclar).not.toHaveBeenCalled();
  });

  it("desmarca 5+ minutos depois de completedAt: chama onReciclar com o item, nunca onToggle", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const onReciclar = vi.fn();
    const item = { ...baseItem, checked: true, completedAt: Date.now() - 6 * 60 * 1000 };

    render(<ItemRow item={item} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} onReciclar={onReciclar} />);
    await user.click(screen.getByRole("checkbox"));

    expect(onReciclar).toHaveBeenCalledWith(item);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("a decisão de reciclar usa completedAt, não updatedAt — edição recente não evita a reciclagem", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const onReciclar = vi.fn();
    const item = {
      ...baseItem,
      checked: true,
      completedAt: Date.now() - 11 * 60 * 1000,
      updatedAt: Date.now() - 60 * 1000
    };

    render(<ItemRow item={item} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} onReciclar={onReciclar} />);
    await user.click(screen.getByRole("checkbox"));

    expect(onReciclar).toHaveBeenCalledWith(item);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("item sem completedAt válido trata desmarcar como dentro da janela (não recicla)", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const onReciclar = vi.fn();
    const item = { ...baseItem, checked: true, completedAt: null };

    render(<ItemRow item={item} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} onReciclar={onReciclar} />);
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("abc123", { checked: false });
    expect(onReciclar).not.toHaveBeenCalled();
  });

  it("linha arquivada mostra o checkbox desabilitado", () => {
    render(
      <ItemRow item={{ ...baseItem, checked: true }} arquivado onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />
    );

    expect(screen.getByRole("checkbox")).toBeDisabled();
  });

  it("linha não arquivada mostra o checkbox habilitado", () => {
    render(<ItemRow item={{ ...baseItem, checked: true }} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />);

    expect(screen.getByRole("checkbox")).toBeEnabled();
  });

  it("chama onRemove ao clicar em remover", async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();

    render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={onRemove} />);
    await user.click(screen.getByRole("button", { name: /remover/i }));

    expect(onRemove).toHaveBeenCalledWith("abc123");
  });

  it("aplica estilo compartilhado nos botões de ação", () => {
    render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />);

    expect(screen.getByRole("button", { name: /editar/i })).toHaveClass("btn", "btnSecondary");
    expect(screen.getByRole("button", { name: /remover/i })).toHaveClass("btn", "btnDanger");
  });

  it("aplica estilo compartilhado nos botões do formulário de edição", async () => {
    const user = userEvent.setup();
    render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /editar/i }));

    expect(screen.getByRole("button", { name: /salvar edição/i })).toHaveClass("btn", "btnPrimary");
    expect(screen.getByRole("button", { name: /cancelar edição/i })).toHaveClass("btn", "btnSecondary");
  });

  it("permite editar o valor estimado", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();

    render(
      <ItemRow
        item={baseItem}
        categorias={[{ slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 }]}
        onToggle={vi.fn()}
        onEdit={onEdit}
        onRemove={vi.fn()}
      />
    );

    await user.click(screen.getByRole("button", { name: /editar/i }));

    const valorInput = screen.getByLabelText(/editar valor estimado/i);
    await user.clear(valorInput);
    await user.type(valorInput, "15.90");
    await user.click(screen.getByRole("button", { name: /salvar edição/i }));

    expect(onEdit).toHaveBeenCalledWith("abc123", {
      name: "Arroz",
      quantity: "2",
      categoria: "mercado",
      valorEstimado: "15.9",
      valorReal: "",
      tags: {}
    });
  });

  it("permite editar o valor real", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();

    render(
      <ItemRow
        item={{ ...baseItem, checked: true, valorReal: 8 }}
        categorias={[{ slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 }]}
        onToggle={vi.fn()}
        onEdit={onEdit}
        onRemove={vi.fn()}
      />
    );

    await user.click(screen.getByRole("button", { name: /editar/i }));

    const valorRealInput = screen.getByLabelText(/editar valor real/i);
    await user.clear(valorRealInput);
    await user.type(valorRealInput, "39");
    await user.click(screen.getByRole("button", { name: /salvar edição/i }));

    expect(onEdit).toHaveBeenCalledWith("abc123", {
      name: "Arroz",
      quantity: "2",
      categoria: "mercado",
      valorEstimado: "10",
      valorReal: "39",
      tags: {}
    });
  });

  it("não mostra chips de tag na edição quando o pool está vazio", async () => {
    const user = userEvent.setup();
    render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /editar/i }));

    expect(document.querySelector('[class*="tagsRow"]')).not.toBeInTheDocument();
  });

  it("mostra as tags já marcadas do item ao entrar em edição", async () => {
    const user = userEvent.setup();
    const tags = [
      { slug: "hortifruti", nome: "Hortifruti" },
      { slug: "promocao", nome: "Promoção" }
    ];

    render(
      <ItemRow
        item={{ ...baseItem, tags: { hortifruti: true } }}
        tags={tags}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );

    await user.click(screen.getByRole("button", { name: /editar/i }));

    expect(screen.getByRole("button", { name: /hortifruti/i })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /promoção/i })).toHaveAttribute("aria-pressed", "false");
  });

  it("permite marcar uma tag nova e salva no onEdit", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const tags = [{ slug: "hortifruti", nome: "Hortifruti" }];

    render(
      <ItemRow
        item={baseItem}
        categorias={[{ slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 }]}
        tags={tags}
        onToggle={vi.fn()}
        onEdit={onEdit}
        onRemove={vi.fn()}
      />
    );

    await user.click(screen.getByRole("button", { name: /editar/i }));
    await user.click(screen.getByRole("button", { name: /hortifruti/i }));
    await user.click(screen.getByRole("button", { name: /salvar edição/i }));

    expect(onEdit).toHaveBeenCalledWith("abc123", {
      name: "Arroz",
      quantity: "2",
      categoria: "mercado",
      valorEstimado: "10",
      valorReal: "",
      tags: { hortifruti: true }
    });
  });

  it("esconde do seletor uma tag restrita a outra categoria", async () => {
    const user = userEvent.setup();
    const tags = [
      { slug: "hortifruti", nome: "Hortifruti", categorias: { mercado: true } },
      { slug: "generica", nome: "Genérica", categorias: {} }
    ];
    const categorias = [
      { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
    ];

    render(
      <ItemRow
        item={{ ...baseItem, categoria: "farmacia" }}
        categorias={categorias}
        tags={tags}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );
    await user.click(screen.getByRole("button", { name: /editar/i }));

    expect(screen.queryByRole("button", { name: /hortifruti/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /genérica/i })).toBeInTheDocument();
  });

  it("atualiza o seletor de tags ao trocar a categoria no mesmo formulário", async () => {
    const user = userEvent.setup();
    const tags = [{ slug: "hortifruti", nome: "Hortifruti", categorias: { mercado: true } }];
    const categorias = [
      { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
    ];

    render(
      <ItemRow item={baseItem} categorias={categorias} tags={tags} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />
    );
    await user.click(screen.getByRole("button", { name: /editar/i }));
    expect(screen.getByRole("button", { name: /hortifruti/i })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/editar categoria/i), "farmacia");
    expect(screen.queryByRole("button", { name: /hortifruti/i })).not.toBeInTheDocument();
  });

  it("salva uma tag já marcada mesmo que ela tenha saído do filtro depois da troca de categoria", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const tags = [{ slug: "hortifruti", nome: "Hortifruti", categorias: { mercado: true } }];
    const categorias = [
      { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
    ];

    render(
      <ItemRow
        item={{ ...baseItem, tags: { hortifruti: true } }}
        categorias={categorias}
        tags={tags}
        onToggle={vi.fn()}
        onEdit={onEdit}
        onRemove={vi.fn()}
      />
    );
    await user.click(screen.getByRole("button", { name: /editar/i }));
    await user.selectOptions(screen.getByLabelText(/editar categoria/i), "farmacia");
    await user.click(screen.getByRole("button", { name: /salvar edição/i }));

    expect(onEdit).toHaveBeenCalledWith(
      "abc123",
      expect.objectContaining({ categoria: "farmacia", tags: { hortifruti: true } })
    );
  });

  it("quantidade usa a cor da categoria do item", () => {
    const categorias = [
      { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
    ];

    const { rerender } = render(
      <ItemRow item={baseItem} categorias={categorias} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />
    );
    expect(screen.getByText(/2 unidades/i).className).toMatch(/quantityVerde/);

    rerender(
      <ItemRow
        item={{ ...baseItem, categoria: "farmacia" }}
        categorias={categorias}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );
    expect(screen.getByText(/2 unidades/i).className).toMatch(/quantityVermelho/);
  });

  it("funciona pra uma categoria nova, não só mercado/farmácia", () => {
    const categorias = [{ slug: "pet", nome: "Pet", cor: "azul", ordem: 0 }];

    render(
      <ItemRow item={{ ...baseItem, categoria: "pet" }} categorias={categorias} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />
    );

    expect(screen.getByText(/2 unidades/i).className).toMatch(/quantityAzul/);
  });

  it("mostra um seletor de categoria na edição, com a categoria atual selecionada", async () => {
    const user = userEvent.setup();
    const categorias = [
      { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
    ];

    render(
      <ItemRow item={baseItem} categorias={categorias} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />
    );

    await user.click(screen.getByRole("button", { name: /editar/i }));

    expect(screen.getByLabelText(/editar categoria/i)).toHaveValue("mercado");
  });

  it("permite trocar a categoria na edição e salva a nova categoria escolhida", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const categorias = [
      { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
    ];

    render(
      <ItemRow item={baseItem} categorias={categorias} onToggle={vi.fn()} onEdit={onEdit} onRemove={vi.fn()} />
    );

    await user.click(screen.getByRole("button", { name: /editar/i }));
    await user.selectOptions(screen.getByLabelText(/editar categoria/i), "farmacia");
    await user.click(screen.getByRole("button", { name: /salvar edição/i }));

    expect(onEdit).toHaveBeenCalledWith("abc123", {
      name: "Arroz",
      quantity: "2",
      categoria: "farmacia",
      valorEstimado: "10",
      valorReal: "",
      tags: {}
    });
  });

  it("item órfão abre a edição no placeholder e com o Salvar travado", async () => {
    const user = userEvent.setup();
    const categorias = [
      { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
    ];

    render(
      <ItemRow
        item={{ ...baseItem, categoria: "categoria-morta" }}
        categorias={categorias}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );

    await user.click(screen.getByRole("button", { name: /editar/i }));

    // O seletor não assume uma categoria válida silenciosamente: fica no placeholder.
    expect(screen.getByLabelText(/editar categoria/i)).toHaveValue("");
    expect(screen.getByRole("option", { name: /escolha uma categoria/i })).toBeDisabled();
    // E o Salvar fica travado enquanto o órfão não recebe uma categoria de verdade.
    expect(screen.getByRole("button", { name: /salvar edição/i })).toBeDisabled();
  });

  it("mostra os chips de tag do item na visualização normal, não clicáveis", () => {
    const tags = [
      { slug: "hortifruti", nome: "Hortifruti" },
      { slug: "promocao", nome: "Promoção" }
    ];
    render(
      <ItemRow
        item={{ ...baseItem, tags: { hortifruti: true } }}
        tags={tags}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );

    expect(screen.getByText("Hortifruti")).toBeInTheDocument();
    expect(screen.queryByText("Promoção")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /hortifruti/i })).not.toBeInTheDocument();
  });

  it("não renderiza a linha de tags quando o item não tem nenhuma", () => {
    render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />);
    expect(document.querySelector('[class*="tagsDisplay"]')).not.toBeInTheDocument();
  });

  it("item órfão só salva depois de escolher uma categoria válida", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const categorias = [
      { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
    ];

    render(
      <ItemRow
        item={{ ...baseItem, categoria: "categoria-morta" }}
        categorias={categorias}
        onToggle={vi.fn()}
        onEdit={onEdit}
        onRemove={vi.fn()}
      />
    );

    await user.click(screen.getByRole("button", { name: /editar/i }));
    await user.selectOptions(screen.getByLabelText(/editar categoria/i), "farmacia");

    const salvar = screen.getByRole("button", { name: /salvar edição/i });
    expect(salvar).toBeEnabled();

    await user.click(salvar);

    expect(onEdit).toHaveBeenCalledWith("abc123", {
      name: "Arroz",
      quantity: "2",
      categoria: "farmacia",
      valorEstimado: "10",
      valorReal: "",
      tags: {}
    });
  });
});
