import { describe, it, expect } from "vitest";
import {
  normalizeText,
  normalizeQuantity,
  normalizeValor,
  normalizeItem,
  normalizeTags,
  formatMoney,
  monthKeyFromTime,
  formatMonthLabel,
  weekKeyFromTime,
  formatWeekLabel,
  semesterKeyFromTime,
  formatSemesterLabel,
  yearKeyFromTime,
  formatYearLabel,
  slugifyListId
} from "./itemHelpers";

describe("normalizeValor", () => {
  it("aceita vírgula decimal brasileira", () => {
    expect(normalizeValor("39,90")).toBe(39.9);
    expect(normalizeValor("8,5")).toBe(8.5);
  });

  it("continua aceitando ponto e número", () => {
    expect(normalizeValor("12.50")).toBe(12.5);
    expect(normalizeValor(8.5)).toBe(8.5);
  });

  it("trata zero como valor válido", () => {
    expect(normalizeValor("0")).toBe(0);
    expect(normalizeValor(0)).toBe(0);
  });

  it("retorna null pra vazio, nulo ou texto inválido", () => {
    expect(normalizeValor("")).toBeNull();
    expect(normalizeValor(null)).toBeNull();
    expect(normalizeValor(undefined)).toBeNull();
    expect(normalizeValor("abc")).toBeNull();
  });
});

describe("normalizeText", () => {
  it("remove espaços extras e nas pontas", () => {
    expect(normalizeText("  arroz   integral  ")).toBe("arroz integral");
  });

  it("retorna string vazia pra valores nulos", () => {
    expect(normalizeText(null)).toBe("");
    expect(normalizeText(undefined)).toBe("");
  });
});

describe("normalizeQuantity", () => {
  it("usa 1 como padrão quando inválido", () => {
    expect(normalizeQuantity("abc")).toBe(1);
    expect(normalizeQuantity(0)).toBe(1);
    expect(normalizeQuantity(-5)).toBe(1);
  });

  it("limita o máximo em 999", () => {
    expect(normalizeQuantity(5000)).toBe(999);
  });

  it("aceita valor válido", () => {
    expect(normalizeQuantity("7")).toBe(7);
  });

  it("trunca no primeiro caractere não numérico quando a quantidade tem vírgula decimal (comportamento aceito, quantidade é sempre inteira)", () => {
    expect(normalizeQuantity("3,5")).toBe(3);
  });
});

describe("normalizeItem", () => {
  it("preenche categoria padrão como mercado quando ausente", () => {
    const item = normalizeItem("abc123", { name: "Arroz", quantity: 2 });
    expect(item.categoria).toBe("mercado");
  });

  it("aceita categoria farmacia explícita", () => {
    const item = normalizeItem("abc123", { name: "Dipirona", quantity: 1, categoria: "farmacia" });
    expect(item.categoria).toBe("farmacia");
  });

  it("mantém valorEstimado e valorReal como null quando ausentes", () => {
    const item = normalizeItem("abc123", { name: "Arroz", quantity: 2 });
    expect(item.valorEstimado).toBeNull();
    expect(item.valorReal).toBeNull();
  });

  it("preserva valorEstimado e valorReal numéricos", () => {
    const item = normalizeItem("abc123", {
      name: "Arroz",
      quantity: 2,
      valorEstimado: 12.5,
      valorReal: 13.9
    });
    expect(item.valorEstimado).toBe(12.5);
    expect(item.valorReal).toBe(13.9);
  });

  it("mantém ordem null quando ausente", () => {
    const item = normalizeItem("abc123", { name: "Arroz", quantity: 2 });
    expect(item.ordem).toBeNull();
  });

  it("preserva o campo ordem quando presente", () => {
    const item = normalizeItem("abc123", { name: "Arroz", quantity: 2, ordem: 3 });
    expect(item.ordem).toBe(3);
  });

  it("aceita qualquer slug de categoria, não só mercado/farmacia", () => {
    const item = normalizeItem("abc123", { name: "Ração", quantity: 1, categoria: "pet" });
    expect(item.categoria).toBe("pet");
  });

  it("inclui tags normalizadas, mapa vazio quando ausente", () => {
    const item = normalizeItem("abc123", { name: "Arroz", quantity: 2 });
    expect(item.tags).toEqual({});
  });

  it("preserva tags marcadas como true, descarta as demais", () => {
    const item = normalizeItem("abc123", {
      name: "Arroz",
      quantity: 2,
      tags: { hortifruti: true, promocao: false }
    });
    expect(item.tags).toEqual({ hortifruti: true });
  });
});

describe("normalizeTags", () => {
  it("retorna mapa vazio quando o valor está ausente", () => {
    expect(normalizeTags(undefined)).toEqual({});
  });

  it("filtra chaves com valor diferente de true", () => {
    expect(normalizeTags({ hortifruti: true, promocao: false, limpeza: null })).toEqual({ hortifruti: true });
  });

  it("mantém múltiplas tags marcadas", () => {
    expect(normalizeTags({ hortifruti: true, promocao: true })).toEqual({ hortifruti: true, promocao: true });
  });
});

describe("formatMoney", () => {
  it("formata número como moeda brasileira", () => {
    expect(formatMoney(39.9)).toMatch(/R\$\s*39,90/);
    expect(formatMoney(0)).toMatch(/R\$\s*0,00/);
  });

  it("retorna null pra valor nulo ou indefinido", () => {
    expect(formatMoney(null)).toBeNull();
    expect(formatMoney(undefined)).toBeNull();
  });
});

describe("monthKeyFromTime", () => {
  it("gera chave ano-mês", () => {
    const time = new Date(2026, 6, 19).getTime();
    expect(monthKeyFromTime(time)).toBe("2026-07");
  });
});

describe("formatMonthLabel", () => {
  it("formata o rótulo do mês em português", () => {
    expect(formatMonthLabel("2026-07")).toMatch(/julho/i);
  });
});

describe("weekKeyFromTime", () => {
  it("usa o domingo que inicia a semana como chave", () => {
    // sábado 2026-11-28 pertence à semana que começou no domingo 2026-11-22
    expect(weekKeyFromTime(new Date(2026, 10, 28).getTime())).toBe("2026-11-22");
  });
  it("um domingo é o início da própria semana", () => {
    expect(weekKeyFromTime(new Date(2026, 10, 22).getTime())).toBe("2026-11-22");
  });
});

describe("semesterKeyFromTime", () => {
  it("primeiro semestre (jan-jun)", () => {
    expect(semesterKeyFromTime(new Date(2026, 2, 15).getTime())).toBe("2026-S1");
  });
  it("segundo semestre (jul-dez)", () => {
    expect(semesterKeyFromTime(new Date(2026, 10, 28).getTime())).toBe("2026-S2");
  });
});

describe("yearKeyFromTime", () => {
  it("retorna o ano como string", () => {
    expect(yearKeyFromTime(new Date(2026, 10, 28).getTime())).toBe("2026");
  });
});

describe("rótulos de período", () => {
  it("formatWeekLabel mostra o intervalo de dias", () => {
    expect(formatWeekLabel("2026-11-22")).toMatch(/22\/11.*28\/11/);
  });
  it("formatSemesterLabel", () => {
    expect(formatSemesterLabel("2026-S1")).toBe("1º semestre de 2026");
    expect(formatSemesterLabel("2026-S2")).toBe("2º semestre de 2026");
  });
  it("formatYearLabel", () => {
    expect(formatYearLabel("2026")).toBe("2026");
  });
});

describe("slugifyListId", () => {
  it("normaliza acentos e espaços", () => {
    expect(slugifyListId("Lista da Família")).toBe("lista-da-familia");
  });

  it("retorna null pra valor vazio ou ausente, em vez de um padrão adivinhável", () => {
    expect(slugifyListId("")).toBeNull();
    expect(slugifyListId(null)).toBeNull();
    expect(slugifyListId(undefined)).toBeNull();
  });

  it("retorna null quando a normalização zera o valor (ex.: só caracteres inválidos)", () => {
    expect(slugifyListId("???")).toBeNull();
    expect(slugifyListId("   ")).toBeNull();
  });
});
