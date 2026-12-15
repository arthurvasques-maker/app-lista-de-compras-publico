import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { initializeApp } from "firebase/app";
import { getDatabase, connectDatabaseEmulator, ref, set, get } from "firebase/database";
import { existeNotaDuplicada, salvarNotaFiscal } from "./notasFiscaisRepository";
import { subscribeToItems, addItem, setItemPurchased } from "./itemsRepository";
import { subscribeToCompras } from "./comprasRepository";
import { notasFiscaisPath } from "./dbPaths";

let database;

beforeAll(() => {
  const app = initializeApp({ databaseURL: "http://127.0.0.1:9000/?ns=projeto-firebase-familia-a" });
  database = getDatabase(app);
  connectDatabaseEmulator(database, "127.0.0.1", 9000);
});

beforeEach(async () => {
  await set(ref(database, "shopping-lists/teste-vitest"), null);
});

const EMISSAO_FIXA = new Date(2026, 10, 28, 19, 30).getTime();

function itemNotaDeTeste(overrides = {}) {
  return {
    nome: "Ruffles",
    codigo: "123",
    quantidade: 1,
    unidade: "UN",
    valorUnitario: 6.99,
    valorTotal: 6.99,
    ...overrides
  };
}

function notaDeTeste(overrides = {}) {
  return {
    estabelecimento: { nome: "Mercado Teste", cnpj: "07.738.069/0002-47" },
    emissao: EMISSAO_FIXA,
    itens: [itemNotaDeTeste()],
    valorTotalDeclarado: 1202.29,
    categoriaDaNota: "mercado",
    decisoesPorItem: [],
    ...overrides
  };
}

describe("existeNotaDuplicada", () => {
  it("retorna true quando já existe uma nota com o mesmo cnpj+emissão+valor total", async () => {
    await salvarNotaFiscal(database, "teste-vitest", notaDeTeste());
    const duplicada = await existeNotaDuplicada(database, "teste-vitest", {
      cnpj: "07.738.069/0002-47", emissao: EMISSAO_FIXA, valorTotalDeclarado: 1202.29
    });
    expect(duplicada).toBe(true);
  });

  it("retorna false quando o valor total difere (nota diferente do mesmo estabelecimento)", async () => {
    await salvarNotaFiscal(database, "teste-vitest", notaDeTeste());
    const duplicada = await existeNotaDuplicada(database, "teste-vitest", {
      cnpj: "07.738.069/0002-47", emissao: EMISSAO_FIXA, valorTotalDeclarado: 50
    });
    expect(duplicada).toBe(false);
  });
});

describe("salvarNotaFiscal", () => {
  it("grava o registro da nota e atualiza valorReal de item casado, sem desconto (valorPago === valorTotalDeclarado)", async () => {
    await addItem(database, "teste-vitest", { name: "Ruffles", quantity: 1, categoria: "mercado" });
    const [itemCriado] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => { unsubscribe(); resolve(items); });
    });
    await setItemPurchased(database, "teste-vitest", itemCriado.id, { checked: true });

    await salvarNotaFiscal(database, "teste-vitest", notaDeTeste({
      decisoesPorItem: [{ itemNota: itemNotaDeTeste(), matchId: itemCriado.id, matchArquivado: false }]
    }));

    const [itemAtualizado] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => { unsubscribe(); resolve(items); });
    });
    expect(itemAtualizado.valorReal).toBe(6.99);
  });

  it("quando a nota tem desconto, grava o valorReal de item casado já ajustado proporcionalmente (não o valor bruto da linha)", async () => {
    await addItem(database, "teste-vitest", { name: "Ruffles", quantity: 1, categoria: "mercado" });
    const [itemCriado] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => { unsubscribe(); resolve(items); });
    });
    await setItemPurchased(database, "teste-vitest", itemCriado.id, { checked: true });

    // valorTotalDeclarado 100, valorPago 90 -> desconto de 10%. A linha
    // bruta é 6.99; o valor ajustado é 6.99 * 0.9 = 6.291, arredondado pra
    // 6.29 -- não os 6.99 brutos.
    await salvarNotaFiscal(database, "teste-vitest", notaDeTeste({
      valorTotalDeclarado: 100,
      valorPago: 90,
      decisoesPorItem: [{ itemNota: itemNotaDeTeste(), matchId: itemCriado.id, matchArquivado: false }]
    }));

    const [itemAtualizado] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => { unsubscribe(); resolve(items); });
    });
    expect(itemAtualizado.valorReal).toBe(6.29);
  });

  it("grava item não casado como despesa avulsa com a categoria da nota", async () => {
    await salvarNotaFiscal(database, "teste-vitest", notaDeTeste({
      categoriaDaNota: "farmacia",
      decisoesPorItem: [{ itemNota: itemNotaDeTeste(), matchId: null, matchArquivado: false }]
    }));
    const compras = await new Promise((resolve) => {
      const unsubscribe = subscribeToCompras(database, "teste-vitest", (compras) => { unsubscribe(); resolve(compras); });
    });
    expect(compras.some((c) => c.categoria === "farmacia" && c.valorReal === 6.99)).toBe(true);
  });

  it("aplica o desconto proporcionalmente ao valorReal de uma despesa avulsa (não só de item casado)", async () => {
    // valorTotalDeclarado 50, valorPago 40 -> fator 0.8. Linha de 10 vira 8.
    await salvarNotaFiscal(database, "teste-vitest", notaDeTeste({
      categoriaDaNota: "farmacia",
      valorTotalDeclarado: 50,
      valorPago: 40,
      decisoesPorItem: [{ itemNota: itemNotaDeTeste({ valorTotal: 10 }), matchId: null, matchArquivado: false }]
    }));
    const compras = await new Promise((resolve) => {
      const unsubscribe = subscribeToCompras(database, "teste-vitest", (compras) => { unsubscribe(); resolve(compras); });
    });
    expect(compras.some((c) => c.categoria === "farmacia" && c.valorReal === 8)).toBe(true);
  });

  it("grava valorPago no registro da nota, além do valorTotalDeclarado (auditoria)", async () => {
    await salvarNotaFiscal(database, "teste-vitest", notaDeTeste({ valorTotalDeclarado: 100, valorPago: 90 }));

    const snapshot = await get(ref(database, notasFiscaisPath("teste-vitest")));
    const notasGravadas = [];
    snapshot.forEach((child) => notasGravadas.push(child.val()));
    expect(notasGravadas.some((n) => n.valorTotalDeclarado === 100 && n.valorPago === 90)).toBe(true);
  });

  it("sem valorPago informado, assume que não houve desconto (fator 1, igual ao comportamento antigo)", async () => {
    await salvarNotaFiscal(database, "teste-vitest", notaDeTeste({
      categoriaDaNota: "farmacia",
      decisoesPorItem: [{ itemNota: itemNotaDeTeste({ valorTotal: 10 }), matchId: null, matchArquivado: false }]
    }));
    const compras = await new Promise((resolve) => {
      const unsubscribe = subscribeToCompras(database, "teste-vitest", (compras) => { unsubscribe(); resolve(compras); });
    });
    expect(compras.some((c) => c.categoria === "farmacia" && c.valorReal === 10)).toBe(true);
  });
});
