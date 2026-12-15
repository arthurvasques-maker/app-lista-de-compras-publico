import { describe, it, expect } from "vitest";
import { casarItensDaNota } from "./notaFiscalMatching";

function itemNota(overrides) {
  return { nome: "SALG RUFFLES 68G CEBOLA E SALSA", codigo: "377201", quantidade: 1, unidade: "UN", valorUnitario: 6.99, valorTotal: 6.99, ...overrides };
}
function historicoEntry(overrides) {
  return { id: "h1", name: "Ruffles", completedAt: new Date(2026, 10, 28, 10, 0).getTime(), ...overrides };
}

describe("casarItensDaNota", () => {
  it("casa por nome quando a data é o mesmo dia da emissão", () => {
    const emissao = new Date(2026, 10, 28, 17, 11, 30).getTime();
    const resultado = casarItensDaNota([itemNota()], [historicoEntry()], emissao);
    expect(resultado[0].sugestao.id).toBe("h1");
  });

  it("não sugere nada quando não há candidato nem no mesmo dia nem no dia seguinte/anterior", () => {
    const emissao = new Date(2026, 10, 28, 17, 11, 30).getTime();
    const foraDaJanela = historicoEntry({ completedAt: new Date(2026, 10, 20, 10, 0).getTime() });
    const resultado = casarItensDaNota([itemNota()], [foraDaJanela], emissao);
    expect(resultado[0].sugestao).toBeNull();
  });

  it("relaxa pra janela de ±1 dia quando não há candidato no mesmo dia", () => {
    const emissao = new Date(2026, 10, 28, 0, 30).getTime(); // madrugada, compra pode ter ficado registrada no dia anterior
    const diaAnterior = historicoEntry({ completedAt: new Date(2026, 10, 27, 22, 0).getTime() });
    const resultado = casarItensDaNota([itemNota()], [diaAnterior], emissao);
    expect(resultado[0].sugestao.id).toBe("h1");
  });

  it("não casa quando os nomes não têm nenhuma palavra em comum", () => {
    const emissao = new Date(2026, 10, 28, 17, 11, 30).getTime();
    const semRelacao = historicoEntry({ name: "Sabão em pó" });
    const resultado = casarItensDaNota([itemNota()], [semRelacao], emissao);
    expect(resultado[0].sugestao).toBeNull();
  });
});
