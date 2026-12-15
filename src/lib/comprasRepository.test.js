import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { initializeApp } from "firebase/app";
import { getDatabase, connectDatabaseEmulator, ref, set, get } from "firebase/database";
import {
  subscribeToCompras,
  archiveCompra,
  updateCompraDetails,
  removeCompra,
  setCompraValorReal,
  archiveCompraAvulsa
} from "./comprasRepository";
import { NAO_ESPECIFICADO } from "./itemHelpers";

let database;

beforeAll(() => {
  const app = initializeApp({ databaseURL: "http://127.0.0.1:9000/?ns=projeto-firebase-familia-a" });
  database = getDatabase(app);
  connectDatabaseEmulator(database, "127.0.0.1", 9000);
});

beforeEach(async () => {
  await set(ref(database, "shopping-lists/teste-vitest"), null);
});

async function pegarCompras() {
  return new Promise((resolve) => {
    const unsubscribe = subscribeToCompras(database, "teste-vitest", (compras) => {
      unsubscribe();
      resolve(compras);
    });
  });
}

const itemParaArquivar = {
  id: "item1",
  name: "Arroz",
  quantity: 2,
  categoria: "mercado",
  valorEstimado: 10,
  valorReal: 18.5,
  tags: { promocao: true },
  checked: true,
  completedAt: new Date(2026, 6, 10).getTime(),
  updatedAt: new Date(2026, 6, 10).getTime(),
  createdAt: new Date(2026, 6, 10).getTime()
};

describe("archiveCompra", () => {
  it("grava uma foto da compra com os campos esperados", async () => {
    await archiveCompra(database, "teste-vitest", itemParaArquivar);

    const compras = await pegarCompras();
    expect(compras).toHaveLength(1);
    expect(compras[0]).toMatchObject({
      name: "Arroz",
      quantity: 2,
      categoria: "mercado",
      valorEstimado: 10,
      valorReal: 18.5,
      tags: { promocao: true },
      completedAt: itemParaArquivar.completedAt,
      checked: true
    });
  });

  it("não toca em items — só escreve em compras", async () => {
    await archiveCompra(database, "teste-vitest", itemParaArquivar);

    const itemsSnapshot = await get(ref(database, "shopping-lists/teste-vitest/items"));
    expect(itemsSnapshot.exists()).toBe(false);
  });
});

describe("updateCompraDetails", () => {
  it("atualiza os campos de um registro arquivado", async () => {
    await archiveCompra(database, "teste-vitest", itemParaArquivar);
    const [compra] = await pegarCompras();

    await updateCompraDetails(database, "teste-vitest", compra.id, {
      name: "Arroz Integral",
      quantity: 3,
      categoria: "mercado",
      valorEstimado: 12,
      valorReal: 20,
      tags: {}
    });

    const [atualizada] = await pegarCompras();
    expect(atualizada.name).toBe("Arroz Integral");
    expect(atualizada.quantity).toBe(3);
    expect(atualizada.valorReal).toBe(20);
    expect(atualizada.tags).toEqual({});
  });
});

describe("setCompraValorReal", () => {
  it("atualiza só o valorReal", async () => {
    await archiveCompra(database, "teste-vitest", itemParaArquivar);
    const [compra] = await pegarCompras();

    await setCompraValorReal(database, "teste-vitest", compra.id, 22.3);

    const [atualizada] = await pegarCompras();
    expect(atualizada.valorReal).toBe(22.3);
    expect(atualizada.name).toBe("Arroz");
    expect(atualizada.quantity).toBe(2);
  });
});

describe("archiveCompraAvulsa", () => {
  it("grava uma despesa avulsa com a categoria e a origem da nota", async () => {
    await archiveCompraAvulsa(database, "teste-vitest", {
      name: "BOMBOM LACTA OURO BRANCO 1KG",
      quantity: 1,
      categoria: NAO_ESPECIFICADO,
      valorReal: 39.9,
      completedAt: new Date(2026, 10, 28).getTime(),
      notaFiscalId: "nota-1"
    });

    const [compra] = await pegarCompras();
    expect(compra.categoria).toBe(NAO_ESPECIFICADO);
    expect(compra.valorReal).toBe(39.9);
    expect(compra.checked).toBe(true);
  });
});

describe("removeCompra", () => {
  it("remove o registro sem afetar outros", async () => {
    await archiveCompra(database, "teste-vitest", itemParaArquivar);
    await archiveCompra(database, "teste-vitest", { ...itemParaArquivar, name: "Feijão" });

    const [primeira] = await pegarCompras();
    await removeCompra(database, "teste-vitest", primeira.id);

    const restantes = await pegarCompras();
    expect(restantes).toHaveLength(1);
    expect(restantes[0].name).toBe("Feijão");
  });
});
