import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HistoryList } from "./HistoryList";
import { SEM_CATEGORIA_TAB } from "./ItemList";

const itemComprado = {
  id: "1",
  name: "Arroz",
  quantity: 1,
  categoria: "mercado",
  valorEstimado: null,
  checked: true,
  valorReal: 8.5,
  completedAt: new Date(2026, 6, 15).getTime(),
  updatedAt: new Date(2026, 6, 15).getTime(),
  createdAt: new Date(2026, 6, 15).getTime()
};

describe("HistoryList", () => {
  it("mostra mensagem quando não há itens comprados", () => {
    render(
      <HistoryList items={[]} categoriaAtiva="mercado" onToggle={() => {}} onEdit={() => {}} onRemove={() => {}} />
    );
    expect(screen.getByText(/nenhum item comprado ainda/i)).toBeInTheDocument();
  });

  it("agrupa itens comprados por mês e mostra o valor real", () => {
    render(
      <HistoryList
        items={[itemComprado]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText(/julho/i)).toBeInTheDocument();
    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.getByText(/R\$ 8,50/)).toBeInTheDocument();
  });

  it("desmarcar um item comprado há mais de 5 minutos recicla (onReciclar), em vez de desmarcar direto", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const onReciclar = vi.fn();

    render(
      <HistoryList
        items={[itemComprado]}
        categoriaAtiva="mercado"
        onToggle={onToggle}
        onEdit={() => {}}
        onRemove={() => {}}
        onReciclar={onReciclar}
      />
    );
    await user.click(screen.getByRole("checkbox"));

    expect(onReciclar).toHaveBeenCalledWith(expect.objectContaining({ id: "1" }));
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("permite remover um item comprado", async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();

    render(
      <HistoryList
        items={[itemComprado]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={onRemove}
      />
    );
    await user.click(screen.getByRole("button", { name: /remover/i }));

    expect(onRemove).toHaveBeenCalledWith("1");
  });

  it("repassa categorias pro ItemRow, colorindo a quantidade certa", () => {
    const categorias = [{ slug: "mercado", nome: "Mercado", cor: "azul", ordem: 0 }];

    render(
      <HistoryList
        items={[itemComprado]}
        categorias={categorias}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText(/1 unidade/i).className).toMatch(/quantityAzul/);
  });

  it("repassa tags pro ItemRow, permitindo editar as tags de um item já comprado", async () => {
    const user = userEvent.setup();
    const tags = [{ slug: "promocao", nome: "Promoção" }];

    render(
      <HistoryList
        items={[{ ...itemComprado, tags: { promocao: true } }]}
        categoriaAtiva="mercado"
        tags={tags}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    await user.click(screen.getByRole("button", { name: /editar/i }));

    expect(screen.getByRole("button", { name: /promoção/i })).toHaveAttribute("aria-pressed", "true");
  });

  it("filtra o histórico pela categoria ativa, escondendo itens comprados de outras categorias", () => {
    const itemFarmacia = { ...itemComprado, id: "2", name: "Dipirona", categoria: "farmacia" };

    const { rerender } = render(
      <HistoryList
        items={[itemComprado, itemFarmacia]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );
    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.queryByText("Dipirona")).not.toBeInTheDocument();

    rerender(
      <HistoryList
        items={[itemComprado, itemFarmacia]}
        categoriaAtiva="farmacia"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );
    expect(screen.getByText("Dipirona")).toBeInTheDocument();
    expect(screen.queryByText("Arroz")).not.toBeInTheDocument();
  });

  it("aba 'Sem categoria' mostra itens comprados cuja categoria não existe mais", () => {
    const itemOrfaoComprado = { ...itemComprado, id: "3", name: "Zapato", categoria: "descontinuada" };
    const categorias = [{ slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 }];

    render(
      <HistoryList
        items={[itemComprado, itemOrfaoComprado]}
        categorias={categorias}
        categoriaAtiva={SEM_CATEGORIA_TAB}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText("Zapato")).toBeInTheDocument();
    expect(screen.queryByText("Arroz")).not.toBeInTheDocument();
  });

  it("respeita o filtro de tags (AND), igual à lista de itens abertos", () => {
    const itemComTag = { ...itemComprado, id: "2", name: "Sabonete", tags: { promocao: true } };

    render(
      <HistoryList
        items={[itemComprado, itemComTag]}
        categoriaAtiva="mercado"
        tagsFiltro={new Set(["promocao"])}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText("Sabonete")).toBeInTheDocument();
    expect(screen.queryByText("Arroz")).not.toBeInTheDocument();
  });

  it("mostra mensagem de filtro vazio (não 'nenhum comprado ainda') quando existe histórico mas nada bate com o filtro atual", () => {
    render(
      <HistoryList items={[itemComprado]} categoriaAtiva="farmacia" onToggle={() => {}} onEdit={() => {}} onRemove={() => {}} />
    );

    expect(screen.getByText(/nenhum item comprado nesse filtro/i)).toBeInTheDocument();
    expect(screen.queryByText(/nenhum item comprado ainda/i)).not.toBeInTheDocument();
  });

  it("mostra os meses do mais recente pro mais antigo, mesmo quando o item de um mês antigo foi criado primeiro no banco", () => {
    const itemMaio = { ...itemComprado, id: "1", name: "Maio-item", completedAt: new Date(2026, 4, 10).getTime() };
    const itemJulho = { ...itemComprado, id: "2", name: "Julho-item", completedAt: new Date(2026, 6, 20).getTime() };
    const itemJunho = { ...itemComprado, id: "3", name: "Junho-item", completedAt: new Date(2026, 5, 5).getTime() };

    // Ordem de entrada em `items` propositalmente fora de ordem cronológica
    // (simula a ordem de chaves do Firebase, que não segue completedAt).
    render(
      <HistoryList
        items={[itemMaio, itemJulho, itemJunho]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    const titulos = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titulos).toEqual([expect.stringMatching(/julho/i), expect.stringMatching(/junho/i), expect.stringMatching(/maio/i)]);
  });

  it("dentro do mesmo mês, mostra os itens do mais recente pro mais antigo (por data de compra)", () => {
    const itemAntigo = { ...itemComprado, id: "1", name: "Comprado-primeiro", completedAt: new Date(2026, 6, 5).getTime() };
    const itemRecente = { ...itemComprado, id: "2", name: "Comprado-depois", completedAt: new Date(2026, 6, 25).getTime() };

    render(
      <HistoryList
        items={[itemAntigo, itemRecente]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    const nomes = screen.getAllByText(/^Comprado-/).map((el) => el.textContent);
    expect(nomes).toEqual(["Comprado-depois", "Comprado-primeiro"]);
  });

  it("mescla itens comprados (items) e registros arquivados (compras) no mesmo agrupamento por mês", () => {
    const compraArquivada = {
      id: "c1",
      name: "Feijão",
      quantity: 1,
      categoria: "mercado",
      valorEstimado: null,
      valorReal: 12,
      tags: {},
      checked: true,
      completedAt: new Date(2026, 6, 20).getTime()
    };

    render(
      <HistoryList
        items={[itemComprado]}
        compras={[compraArquivada]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.getByText("Feijão")).toBeInTheDocument();
  });

  it("linha vinda de compras mostra o checkbox desabilitado; linha vinda de items continua funcional", () => {
    const compraArquivada = {
      id: "c1",
      name: "Feijão",
      quantity: 1,
      categoria: "mercado",
      valorEstimado: null,
      valorReal: 12,
      tags: {},
      checked: true,
      completedAt: new Date(2026, 6, 20).getTime()
    };

    render(
      <HistoryList
        items={[itemComprado]}
        compras={[compraArquivada]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(2);
    expect(checkboxes.filter((checkbox) => checkbox.disabled)).toHaveLength(1);
  });

  it("editar uma linha arquivada chama onEditCompra, não onEdit", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onEditCompra = vi.fn();
    const compraArquivada = {
      id: "c1",
      name: "Feijão",
      quantity: 1,
      categoria: "mercado",
      valorEstimado: 10,
      valorReal: null,
      tags: {},
      checked: true,
      completedAt: new Date(2026, 6, 20).getTime()
    };

    render(
      <HistoryList
        items={[]}
        compras={[compraArquivada]}
        categorias={[{ slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 }]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={onEdit}
        onEditCompra={onEditCompra}
        onRemove={() => {}}
      />
    );

    await user.click(screen.getByRole("button", { name: /editar/i }));
    await user.click(screen.getByRole("button", { name: /salvar edição/i }));

    expect(onEditCompra).toHaveBeenCalled();
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("remover uma linha arquivada chama onRemoveCompra, não onRemove", async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    const onRemoveCompra = vi.fn();
    const compraArquivada = {
      id: "c1",
      name: "Feijão",
      quantity: 1,
      categoria: "mercado",
      valorEstimado: 10,
      valorReal: null,
      tags: {},
      checked: true,
      completedAt: new Date(2026, 6, 20).getTime()
    };

    render(
      <HistoryList
        items={[]}
        compras={[compraArquivada]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={onRemove}
        onRemoveCompra={onRemoveCompra}
      />
    );

    await user.click(screen.getByRole("button", { name: /remover/i }));

    expect(onRemoveCompra).toHaveBeenCalledWith("c1");
    expect(onRemove).not.toHaveBeenCalled();
  });

  it("estado vazio não aparece quando só existem registros em compras (nenhum item checked em items)", () => {
    const compraArquivada = {
      id: "c1",
      name: "Feijão",
      quantity: 1,
      categoria: "mercado",
      valorEstimado: null,
      valorReal: 12,
      tags: {},
      checked: true,
      completedAt: new Date(2026, 6, 20).getTime()
    };

    render(
      <HistoryList
        items={[]}
        compras={[compraArquivada]}
        categoriaAtiva="mercado"
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.queryByText(/nenhum item comprado ainda/i)).not.toBeInTheDocument();
    expect(screen.getByText("Feijão")).toBeInTheDocument();
  });
});
