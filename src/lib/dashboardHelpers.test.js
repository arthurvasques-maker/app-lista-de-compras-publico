import { describe, it, expect } from "vitest";
import {
  deslocarMes,
  deslocarSemana,
  deslocarSemestre,
  deslocarAno,
  totalsPorMes,
  totalPorCategoriaNoPeriodo,
  GRANULARIDADES
} from "./dashboardHelpers";
import { NAO_ESPECIFICADO, monthKeyFromTime, weekKeyFromTime } from "./itemHelpers";

describe("totalsPorMes — soma por item (valorGastoItem virou função interna, não exportada; cobre os casos que antes eram testados direto nela, inclusive a paridade com o valor exibido na lista)", () => {
  function totalDoItem(overrides) {
    const meses = totalsPorMes([itemComprado({ completedAt: new Date(2026, 6, 10).getTime(), ...overrides })], [], {
      mesReferencia: "2026-07",
      quantidadeMeses: 1
    });
    return meses[0].total;
  }

  it("usa valorReal quando existe", () => {
    expect(totalDoItem({ valorReal: 39.9, valorEstimado: 45 })).toBe(39.9);
  });

  it("trata valorReal igual a 0 como valor confirmado, não cai pro estimado", () => {
    expect(totalDoItem({ valorReal: 0, valorEstimado: 50 })).toBe(0);
  });

  it("cai pro valorEstimado × quantidade quando valorReal é nulo (mesma regra que ItemRow usa pra exibir na lista)", () => {
    expect(totalDoItem({ valorReal: null, valorEstimado: 12.5, quantity: 2 })).toBe(25);
  });

  it("retorna 0 quando os dois são nulos", () => {
    expect(totalDoItem({ valorReal: null, valorEstimado: null })).toBe(0);
  });
});

describe("deslocarMes", () => {
  it("avança um mês", () => {
    expect(deslocarMes("2026-07", 1)).toBe("2026-08");
  });

  it("volta um mês", () => {
    expect(deslocarMes("2026-07", -1)).toBe("2026-06");
  });

  it("vira o ano ao voltar de janeiro", () => {
    expect(deslocarMes("2026-01", -1)).toBe("2025-12");
  });

  it("vira o ano ao avançar de dezembro", () => {
    expect(deslocarMes("2025-12", 1)).toBe("2026-01");
  });
});

function itemComprado(overrides) {
  return {
    id: "x",
    checked: true,
    valorReal: null,
    valorEstimado: null,
    categoria: "mercado",
    completedAt: null,
    updatedAt: null,
    createdAt: Date.now(),
    ...overrides
  };
}

function compraArquivada(overrides) {
  return {
    id: "c1",
    checked: true,
    valorReal: null,
    valorEstimado: null,
    quantity: 1,
    categoria: "mercado",
    completedAt: null,
    ...overrides
  };
}

describe("totalsPorMes", () => {
  it("soma o valor gasto por mês, usando valorReal com fallback pro estimado", () => {
    const items = [
      itemComprado({ valorReal: 39.9, completedAt: new Date(2026, 6, 10).getTime() }),
      itemComprado({ valorEstimado: 10, completedAt: new Date(2026, 6, 15).getTime() })
    ];

    const meses = totalsPorMes(items, [], { mesReferencia: "2026-07", quantidadeMeses: 1 });

    expect(meses).toEqual([{ mesKey: "2026-07", label: expect.stringMatching(/julho/i), total: 49.9 }]);
  });

  it("inclui meses sem nenhum item comprado com total 0", () => {
    const meses = totalsPorMes([], [], { mesReferencia: "2026-07", quantidadeMeses: 3 });

    expect(meses.map((mes) => mes.mesKey)).toEqual(["2026-05", "2026-06", "2026-07"]);
    expect(meses.every((mes) => mes.total === 0)).toBe(true);
  });

  it("ignora itens ainda não comprados", () => {
    const items = [itemComprado({ checked: false, valorReal: 100, completedAt: new Date(2026, 6, 10).getTime() })];

    const meses = totalsPorMes(items, [], { mesReferencia: "2026-07", quantidadeMeses: 1 });

    expect(meses[0].total).toBe(0);
  });

  it("usa o mês atual como mesReferencia padrão quando não informado", () => {
    const meses = totalsPorMes([], []);
    expect(meses).toHaveLength(6);
  });

  it("soma um registro de compras arquivadas no mesmo mês que um item comprado", () => {
    const items = [itemComprado({ valorReal: 20, completedAt: new Date(2026, 6, 5).getTime() })];
    const compras = [compraArquivada({ valorReal: 15, completedAt: new Date(2026, 6, 20).getTime() })];

    const meses = totalsPorMes(items, compras, { mesReferencia: "2026-07", quantidadeMeses: 1 });

    expect(meses[0].total).toBe(35);
  });

  it("soma corretamente quando o item já foi reciclado (não está mais comprado em items) e só existe em compras", () => {
    const compras = [compraArquivada({ valorReal: 25, completedAt: new Date(2026, 6, 12).getTime() })];

    const meses = totalsPorMes([], compras, { mesReferencia: "2026-07", quantidadeMeses: 1 });

    expect(meses[0].total).toBe(25);
  });
});

describe("totalPorCategoriaNoPeriodo", () => {
  const categorias = [
    { slug: "mercado", nome: "Mercado", cor: "verde" },
    { slug: "farmacia", nome: "Farmácia", cor: "vermelho" }
  ];

  it("soma por categoria usando a função de chave de período informada (ex.: semana)", () => {
    const items = [itemComprado({ categoria: "mercado", valorReal: 20, completedAt: new Date(2026, 10, 24).getTime() })];
    const resultado = totalPorCategoriaNoPeriodo(
      items,
      [],
      weekKeyFromTime(new Date(2026, 10, 24).getTime()),
      categorias,
      weekKeyFromTime
    );
    expect(resultado).toEqual([{ slug: "mercado", nome: "Mercado", cor: "verde", total: 20 }]);
  });

  it("rotula NAO_ESPECIFICADO como 'Não especificado', não como o slug cru", () => {
    const items = [itemComprado({ categoria: NAO_ESPECIFICADO, valorReal: 15, completedAt: new Date(2026, 10, 24).getTime() })];
    const resultado = totalPorCategoriaNoPeriodo(
      items,
      [],
      monthKeyFromTime(new Date(2026, 10, 24).getTime()),
      categorias,
      monthKeyFromTime
    );
    expect(resultado).toEqual([{ slug: NAO_ESPECIFICADO, nome: "Não especificado", cor: expect.any(String), total: 15 }]);
  });

  it("com monthKeyFromTime como chave, reproduz o mesmo comportamento que totalPorCategoria tinha antes", () => {
    const items = [
      itemComprado({ categoria: "mercado", valorReal: 20, completedAt: new Date(2026, 6, 5).getTime() }),
      itemComprado({ categoria: "farmacia", valorReal: 50, completedAt: new Date(2026, 6, 6).getTime() }),
      itemComprado({ categoria: "mercado", valorReal: 10, completedAt: new Date(2026, 5, 6).getTime() })
    ];

    const resultado = totalPorCategoriaNoPeriodo(items, [], "2026-07", categorias, monthKeyFromTime);

    expect(resultado).toEqual([
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", total: 50 },
      { slug: "mercado", nome: "Mercado", cor: "verde", total: 20 }
    ]);
  });

  it("retorna lista vazia quando nenhum item comprado naquele mês", () => {
    expect(totalPorCategoriaNoPeriodo([], [], "2026-07", categorias, monthKeyFromTime)).toEqual([]);
  });

  it("não inclui categoria cujos itens somam exatamente 0", () => {
    const items = [
      itemComprado({ categoria: "farmacia", valorReal: 50, completedAt: new Date(2026, 6, 6).getTime() }),
      itemComprado({ categoria: "mercado", valorReal: 0, completedAt: new Date(2026, 6, 7).getTime() })
    ];

    const resultado = totalPorCategoriaNoPeriodo(items, [], "2026-07", categorias, monthKeyFromTime);

    expect(resultado).toEqual([{ slug: "farmacia", nome: "Farmácia", cor: "vermelho", total: 50 }]);
  });

  it("soma compras arquivadas na categoria correta, junto com items comprados", () => {
    const items = [itemComprado({ categoria: "mercado", valorReal: 20, completedAt: new Date(2026, 6, 5).getTime() })];
    const compras = [compraArquivada({ categoria: "farmacia", valorReal: 50, completedAt: new Date(2026, 6, 6).getTime() })];

    const resultado = totalPorCategoriaNoPeriodo(items, compras, "2026-07", categorias, monthKeyFromTime);

    expect(resultado).toEqual([
      { slug: "farmacia", nome: "Farmácia", cor: "vermelho", total: 50 },
      { slug: "mercado", nome: "Mercado", cor: "verde", total: 20 }
    ]);
  });
});

describe("deslocarSemana/deslocarSemestre/deslocarAno", () => {
  it("deslocarSemana avança 7 dias", () => {
    expect(deslocarSemana("2026-11-22", 1)).toBe("2026-11-29");
  });
  it("deslocarSemestre vira o ano", () => {
    expect(deslocarSemestre("2026-S2", 1)).toBe("2027-S1");
  });
  it("deslocarAno", () => {
    expect(deslocarAno("2026", 1)).toBe("2027");
    expect(deslocarAno("2026", -1)).toBe("2025");
  });
});

describe("GRANULARIDADES", () => {
  it("cada entrada expõe chave/label/deslocar coerentes com mes já existente", () => {
    expect(GRANULARIDADES.mes.chave).toBe(monthKeyFromTime);
    expect(GRANULARIDADES.mes.deslocar).toBe(deslocarMes);
  });
});
