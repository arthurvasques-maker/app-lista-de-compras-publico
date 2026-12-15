import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { ItemList, mesclarOrdemCompleta, SEM_CATEGORIA_TAB } from "./ItemList";

// Framer Motion's Reorder.Group/Reorder.Item não dão pra "simular arrasto" de forma
// confiável em jsdom (limitação já documentada no projeto). Em vez de tentar simular o
// gesto de drag, substituímos os componentes por versões simples que expõem as props
// onReorder/onDragEnd, permitindo chamá-las diretamente pra testar a integração real do
// ItemList com a lógica de mesclagem, sem depender da física de drag do framer-motion.
const reorderRefs = vi.hoisted(() => ({ setCustomOrder: null, latestValues: [], onDragEndByItemId: new Map() }));

vi.mock("framer-motion", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    Reorder: {
      Group: ({ children, onReorder, values }) => {
        reorderRefs.setCustomOrder = onReorder;
        reorderRefs.latestValues = values;
        return <ul>{children}</ul>;
      },
      Item: ({ children, onDragEnd, value }) => {
        reorderRefs.onDragEndByItemId.set(value.id, onDragEnd);
        return <li>{children}</li>;
      }
    }
  };
});

const items = [
  { id: "1", name: "Arroz", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 1, updatedAt: 1, completedAt: null },
  { id: "2", name: "Dipirona", quantity: 1, categoria: "farmacia", valorEstimado: null, valorReal: null, checked: false, createdAt: 2, updatedAt: 2, completedAt: null },
  { id: "3", name: "Feijão", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: true, createdAt: 3, updatedAt: 3, completedAt: 3 }
];

const categorias = [
  { slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 },
  { slug: "farmacia", nome: "Farmácia", cor: "vermelho", ordem: 1 }
];

function ItemListComFiltro(props) {
  const [tagsFiltro, setTagsFiltro] = useState(new Set());
  return <ItemList {...props} tagsFiltro={tagsFiltro} onTagsFiltroChange={setTagsFiltro} />;
}

describe("ItemList", () => {
  it("mostra só itens não comprados, filtrando pela categoriaAtiva recebida", () => {
    render(
      <ItemList
        items={items}
        categorias={categorias}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.queryByText("Dipirona")).not.toBeInTheDocument();
    expect(screen.queryByText("Feijão")).not.toBeInTheDocument();
  });

  it("não mostra a aba 'Sem categoria' quando não há item órfão", () => {
    render(
      <ItemList
        items={items}
        categorias={categorias}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.queryByRole("tab", { name: /sem categoria/i })).not.toBeInTheDocument();
  });

  it("mostra a aba 'Sem categoria' quando existe item aberto cuja categoria não corresponde a nenhuma categoria existente", () => {
    const itemOrfao = {
      id: "9",
      name: "Zapato",
      quantity: 1,
      categoria: "descontinuada",
      valorEstimado: null,
      valorReal: null,
      checked: false,
      createdAt: 9,
      updatedAt: 9,
      completedAt: null
    };

    render(
      <ItemList
        items={[...items, itemOrfao]}
        categorias={categorias}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByRole("tab", { name: /sem categoria/i })).toBeInTheDocument();
  });

  it("aba 'Sem categoria' selecionada mostra só os itens órfãos, não os das categorias normais", () => {
    const itemOrfao = {
      id: "9",
      name: "Zapato",
      quantity: 1,
      categoria: "descontinuada",
      valorEstimado: null,
      valorReal: null,
      checked: false,
      createdAt: 9,
      updatedAt: 9,
      completedAt: null
    };

    render(
      <ItemList
        items={[...items, itemOrfao]}
        categorias={categorias}
        categoriaAtiva={SEM_CATEGORIA_TAB}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText("Zapato")).toBeInTheDocument();
    expect(screen.queryByText("Arroz")).not.toBeInTheDocument();
  });

  it("mostra itens da farmácia quando categoriaAtiva é farmacia", () => {
    render(
      <ItemList
        items={items}
        categorias={categorias}
        categoriaAtiva="farmacia"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText("Dipirona")).toBeInTheDocument();
    expect(screen.queryByText("Arroz")).not.toBeInTheDocument();
  });

  it("chama onCategoriaChange ao clicar na aba farmácia", async () => {
    const user = userEvent.setup();
    const onCategoriaChange = vi.fn();

    render(
      <ItemList
        items={items}
        categorias={categorias}
        categoriaAtiva="mercado"
        onCategoriaChange={onCategoriaChange}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    await user.click(screen.getByRole("tab", { name: /farmácia/i }));

    expect(onCategoriaChange).toHaveBeenCalledWith("farmacia");
  });

  it("aplica estilo compartilhado no campo de ordenar", () => {
    render(
      <ItemList
        items={items}
        categorias={categorias}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByLabelText(/ordenar/i)).toHaveClass("field");
  });

  it("aba ativa usa a cor de destaque da categoria correspondente", () => {
    render(
      <ItemList
        items={items}
        categorias={categorias}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByRole("tab", { name: /mercado/i }).className).toMatch(/tabActiveVerde/);
  });

  it("aba Farmácia ativa usa a cor de destaque própria, diferente do mercado", () => {
    render(
      <ItemList
        items={items}
        categorias={categorias}
        categoriaAtiva="farmacia"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByRole("tab", { name: /farmácia/i }).className).toMatch(/tabActiveVermelho/);
    expect(screen.getByRole("tab", { name: /mercado/i }).className).not.toMatch(/tabActiveVerde/);
  });

  it("renderiza uma aba por categoria recebida, não só mercado/farmácia", () => {
    const categoriasComPet = [...categorias, { slug: "pet", nome: "Pet", cor: "azul", ordem: 2 }];

    render(
      <ItemList
        items={items}
        categorias={categoriasComPet}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByRole("tab", { name: /pet/i })).toBeInTheDocument();
  });

  it("mostra a opção 'Minha ordem' e ordena os itens pelo campo ordem nesse modo", async () => {
    const user = userEvent.setup();
    const itemsComOrdem = [
      { id: "1", name: "Arroz", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 1, updatedAt: 1, completedAt: null, ordem: 1 },
      { id: "2", name: "Banana", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 5, updatedAt: 5, completedAt: null, ordem: 0 }
    ];

    render(
      <ItemList
        items={itemsComOrdem}
        categorias={categorias}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    await user.selectOptions(screen.getByLabelText(/ordenar/i), "custom");

    const nomes = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(nomes[0]).toMatch(/Banana/);
    expect(nomes[1]).toMatch(/Arroz/);
  });

  it("mostra a alça de arrastar só no modo 'Minha ordem'", async () => {
    const user = userEvent.setup();
    render(
      <ItemList
        items={items}
        categorias={categorias}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(document.querySelector('[class*="dragHandle"]')).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/ordenar/i), "custom");

    expect(document.querySelector('[class*="dragHandle"]')).toBeInTheDocument();
  });

  it("modo 'Minha ordem' aceita a prop onReorder sem quebrar a renderização", async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn();

    render(
      <ItemList
        items={items}
        categorias={categorias}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
        onReorder={onReorder}
      />
    );

    await user.selectOptions(screen.getByLabelText(/ordenar/i), "custom");

    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(onReorder).not.toHaveBeenCalled();
  });

  it("mostra chips de tag só das tags em uso pelos itens abertos da aba ativa", () => {
    const itemsComTag = [
      ...items,
      {
        id: "4",
        name: "Alface",
        quantity: 1,
        categoria: "mercado",
        valorEstimado: null,
        valorReal: null,
        checked: false,
        createdAt: 4,
        updatedAt: 4,
        completedAt: null,
        tags: { hortifruti: true }
      }
    ];
    const tagsPool = [
      { slug: "hortifruti", nome: "Hortifruti" },
      { slug: "limpeza", nome: "Limpeza" }
    ];

    render(
      <ItemList
        items={itemsComTag}
        categorias={categorias}
        categoriaAtiva="mercado"
        tags={tagsPool}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByRole("button", { name: /hortifruti/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /limpeza/i })).not.toBeInTheDocument();
  });

  it("filtra itens que têm todas as tags marcadas (AND)", async () => {
    const user = userEvent.setup();
    const itemsComTags = [
      {
        id: "1",
        name: "Alface",
        quantity: 1,
        categoria: "mercado",
        valorEstimado: null,
        valorReal: null,
        checked: false,
        createdAt: 1,
        updatedAt: 1,
        completedAt: null,
        tags: { hortifruti: true, promocao: true }
      },
      {
        id: "2",
        name: "Banana",
        quantity: 1,
        categoria: "mercado",
        valorEstimado: null,
        valorReal: null,
        checked: false,
        createdAt: 2,
        updatedAt: 2,
        completedAt: null,
        tags: { hortifruti: true }
      }
    ];
    const tagsPool = [
      { slug: "hortifruti", nome: "Hortifruti" },
      { slug: "promocao", nome: "Promoção" }
    ];

    render(
      <ItemListComFiltro
        items={itemsComTags}
        categorias={categorias}
        categoriaAtiva="mercado"
        tags={tagsPool}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    await user.click(screen.getByRole("button", { name: /hortifruti/i }));
    await user.click(screen.getByRole("button", { name: /promoção/i }));

    expect(screen.getByText("Alface")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText("Banana")).not.toBeInTheDocument();
    });
  });

  it("trocar de aba de categoria reseta o filtro de tags", async () => {
    const user = userEvent.setup();
    const itemsComTag = [
      {
        id: "1",
        name: "Alface",
        quantity: 1,
        categoria: "mercado",
        valorEstimado: null,
        valorReal: null,
        checked: false,
        createdAt: 1,
        updatedAt: 1,
        completedAt: null,
        tags: { hortifruti: true }
      },
      {
        id: "2",
        name: "Banana",
        quantity: 1,
        categoria: "mercado",
        valorEstimado: null,
        valorReal: null,
        checked: false,
        createdAt: 2,
        updatedAt: 2,
        completedAt: null,
        tags: {}
      },
      {
        id: "3",
        name: "Dipirona",
        quantity: 1,
        categoria: "farmacia",
        valorEstimado: null,
        valorReal: null,
        checked: false,
        createdAt: 3,
        updatedAt: 3,
        completedAt: null,
        tags: {}
      }
    ];
    const tagsPool = [{ slug: "hortifruti", nome: "Hortifruti" }];

    const { rerender } = render(
      <ItemListComFiltro
        items={itemsComTag}
        categorias={categorias}
        categoriaAtiva="mercado"
        tags={tagsPool}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    await user.click(screen.getByRole("button", { name: /hortifruti/i }));
    await waitFor(() => {
      expect(screen.queryByText("Banana")).not.toBeInTheDocument();
    });

    rerender(
      <ItemListComFiltro
        items={itemsComTag}
        categorias={categorias}
        categoriaAtiva="farmacia"
        tags={tagsPool}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );
    rerender(
      <ItemListComFiltro
        items={itemsComTag}
        categorias={categorias}
        categoriaAtiva="mercado"
        tags={tagsPool}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText("Banana")).toBeInTheDocument();
  });

  it("remove automaticamente do filtro uma tag que deixou de estar em uso na aba", async () => {
    const user = userEvent.setup();
    const tagsPool = [{ slug: "hortifruti", nome: "Hortifruti" }];
    const itemsComTag = [
      {
        id: "1",
        name: "Alface",
        quantity: 1,
        categoria: "mercado",
        valorEstimado: null,
        valorReal: null,
        checked: false,
        createdAt: 1,
        updatedAt: 1,
        completedAt: null,
        tags: { hortifruti: true }
      },
      {
        id: "2",
        name: "Banana",
        quantity: 1,
        categoria: "mercado",
        valorEstimado: null,
        valorReal: null,
        checked: false,
        createdAt: 2,
        updatedAt: 2,
        completedAt: null,
        tags: {}
      }
    ];

    const { rerender } = render(
      <ItemListComFiltro
        items={itemsComTag}
        categorias={categorias}
        categoriaAtiva="mercado"
        tags={tagsPool}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    await user.click(screen.getByRole("button", { name: /hortifruti/i }));
    await waitFor(() => {
      expect(screen.queryByText("Banana")).not.toBeInTheDocument();
    });

    const itemsSemTag = [{ ...itemsComTag[0], tags: {} }, itemsComTag[1]];

    rerender(
      <ItemListComFiltro
        items={itemsSemTag}
        categorias={categorias}
        categoriaAtiva="mercado"
        tags={tagsPool}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
      />
    );

    expect(screen.getByText("Banana")).toBeInTheDocument();
    expect(screen.getByText("Alface")).toBeInTheDocument();
  });

  it("com filtro de tag ativo, arrastar mescla a nova ordem visível de volta na ordem completa da aba, sem embaralhar os itens escondidos", async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn();
    const itemsComOrdemETags = [
      { id: "1", name: "A - com promo", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 1, updatedAt: 1, completedAt: null, ordem: 0, tags: { promo: true } },
      { id: "2", name: "B - sem tag", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 2, updatedAt: 2, completedAt: null, ordem: 1, tags: {} },
      { id: "3", name: "C - com promo", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 3, updatedAt: 3, completedAt: null, ordem: 2, tags: { promo: true } },
      { id: "4", name: "D - sem tag", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 4, updatedAt: 4, completedAt: null, ordem: 3, tags: {} }
    ];
    const tagsPool = [{ slug: "promo", nome: "Promoção" }];

    render(
      <ItemListComFiltro
        items={itemsComOrdemETags}
        categorias={categorias}
        categoriaAtiva="mercado"
        tags={tagsPool}
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
        onReorder={onReorder}
      />
    );

    await user.selectOptions(screen.getByLabelText(/ordenar/i), "custom");
    await user.click(screen.getByRole("button", { name: /promoção/i }));

    await waitFor(() => {
      expect(reorderRefs.latestValues.map((item) => item.id)).toEqual(["1", "3"]);
    });

    // Simula o arrasto invertendo a ordem do subconjunto visível (A, C) -> (C, A).
    const [visivelA, visivelC] = reorderRefs.latestValues;
    act(() => {
      reorderRefs.setCustomOrder([visivelC, visivelA]);
    });

    await waitFor(() => {
      expect(reorderRefs.onDragEndByItemId.get("1")).toBeTruthy();
    });

    act(() => {
      reorderRefs.onDragEndByItemId.get("1")();
    });

    expect(onReorder).toHaveBeenCalledTimes(1);
    const idsGravados = onReorder.mock.calls[0][0];

    // Todos os 4 itens da aba são gravados, não só os 2 visíveis.
    expect(idsGravados).toEqual(["3", "2", "1", "4"]);
    // B (id 2) e D (id 4) — escondidos pelo filtro — mantêm sua posição relativa
    // (B ainda antes de D), só A e C (visíveis) trocaram de lugar entre si.
    expect(idsGravados.indexOf("2")).toBeLessThan(idsGravados.indexOf("4"));
  });

  it("sem filtro de tag ativo, arrastar continua gravando todos os ids da aba (sem regressão)", async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn();
    const itemsComOrdem = [
      { id: "1", name: "Arroz", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 1, updatedAt: 1, completedAt: null, ordem: 0 },
      { id: "2", name: "Banana", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 2, updatedAt: 2, completedAt: null, ordem: 1 },
      { id: "3", name: "Feijão aberto", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 3, updatedAt: 3, completedAt: null, ordem: 2 }
    ];

    render(
      <ItemList
        items={itemsComOrdem}
        categorias={categorias}
        categoriaAtiva="mercado"
        onCategoriaChange={() => {}}
        onToggle={() => {}}
        onEdit={() => {}}
        onRemove={() => {}}
        onReorder={onReorder}
      />
    );

    await user.selectOptions(screen.getByLabelText(/ordenar/i), "custom");

    await waitFor(() => {
      expect(reorderRefs.latestValues.map((item) => item.id)).toEqual(["1", "2", "3"]);
    });

    const [item1, item2, item3] = reorderRefs.latestValues;
    act(() => {
      reorderRefs.setCustomOrder([item3, item1, item2]);
    });

    await waitFor(() => {
      expect(reorderRefs.onDragEndByItemId.get("1")).toBeTruthy();
    });

    act(() => {
      reorderRefs.onDragEndByItemId.get("1")();
    });

    expect(onReorder).toHaveBeenCalledTimes(1);
    expect(onReorder).toHaveBeenCalledWith(["3", "1", "2"]);
  });
});

describe("mesclarOrdemCompleta", () => {
  it("é um no-op quando todos os itens completos estão visíveis (sem filtro)", () => {
    const completos = [{ id: "a" }, { id: "b" }, { id: "c" }];
    const novaOrdemVisivel = [{ id: "c" }, { id: "a" }, { id: "b" }];

    const resultado = mesclarOrdemCompleta(completos, novaOrdemVisivel);

    expect(resultado.map((item) => item.id)).toEqual(["c", "a", "b"]);
  });

  it("mescla um subconjunto visível reordenado de volta na ordem completa, preservando a posição dos itens escondidos", () => {
    const a = { id: "1" };
    const b = { id: "2" };
    const c = { id: "3" };
    const d = { id: "4" };
    const completos = [a, b, c, d]; // ordem antes do arrasto
    const novaOrdemVisivel = [c, a]; // usuário inverteu a ordem de A e C (B e D escondidos pelo filtro)

    const resultado = mesclarOrdemCompleta(completos, novaOrdemVisivel);

    expect(resultado.map((item) => item.id)).toEqual(["3", "2", "1", "4"]);
  });

  it("quando o subconjunto visível tem só 1 item, mantém tudo igual (nenhuma posição a trocar)", () => {
    const a = { id: "1" };
    const b = { id: "2" };
    const completos = [a, b];
    const novaOrdemVisivel = [a];

    const resultado = mesclarOrdemCompleta(completos, novaOrdemVisivel);

    expect(resultado.map((item) => item.id)).toEqual(["1", "2"]);
  });
});
