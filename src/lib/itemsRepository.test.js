import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { initializeApp } from "firebase/app";
import { getDatabase, connectDatabaseEmulator, ref, set } from "firebase/database";
import {
  subscribeToItems,
  addItem,
  updateItemDetails,
  setItemPurchased,
  setItemValorReal,
  removeItem,
  reorderItems
} from "./itemsRepository";

let database;

beforeAll(() => {
  const app = initializeApp({ databaseURL: "http://127.0.0.1:9000/?ns=projeto-firebase-familia-a" });
  database = getDatabase(app);
  connectDatabaseEmulator(database, "127.0.0.1", 9000);
});

beforeEach(async () => {
  await set(ref(database, "shopping-lists/teste-vitest"), null);
});

describe("addItem", () => {
  it("cria um item com categoria padrão mercado", async () => {
    await addItem(database, "teste-vitest", { name: "Arroz", quantity: 2 });

    const items = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(items).toHaveLength(1);
    expect(items[0].name).toBe("Arroz");
    expect(items[0].categoria).toBe("mercado");
    expect(items[0].valorEstimado).toBeNull();
  });

  it("cria um item de farmácia com valor estimado", async () => {
    await addItem(database, "teste-vitest", {
      name: "Dipirona",
      quantity: 1,
      categoria: "farmacia",
      valorEstimado: 9.9
    });

    const items = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(items[0].categoria).toBe("farmacia");
    expect(items[0].valorEstimado).toBe(9.9);
  });

  it("cria um item com tags marcadas", async () => {
    await addItem(database, "teste-vitest", { name: "Alface", quantity: 1, tags: { hortifruti: true } });

    const items = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(items[0].tags).toEqual({ hortifruti: true });
  });

  it("cria um item sem tags quando tags não é informado", async () => {
    await addItem(database, "teste-vitest", { name: "Arroz", quantity: 1 });

    const items = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(items[0].tags).toEqual({});
  });
});

describe("setItemPurchased", () => {
  it("marca como comprado e salva o valor real", async () => {
    await addItem(database, "teste-vitest", { name: "Feijão", quantity: 1 });

    const [item] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    await setItemPurchased(database, "teste-vitest", item.id, { checked: true, valorReal: 8.5 });

    const [updated] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(updated.checked).toBe(true);
    expect(updated.valorReal).toBe(8.5);
    expect(updated.completedAt).not.toBeNull();
  });

  it("desmarcar sem informar valorReal preserva o valor já salvo", async () => {
    await addItem(database, "teste-vitest", { name: "Feijão", quantity: 1 });
    const [item] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    await setItemPurchased(database, "teste-vitest", item.id, { checked: true, valorReal: 8.5 });
    await setItemPurchased(database, "teste-vitest", item.id, { checked: false });

    const [atualizado] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(atualizado.checked).toBe(false);
    expect(atualizado.valorReal).toBe(8.5);
    expect(atualizado.completedAt).toBeNull();
  });

  it("marcar de novo sem informar valorReal mantém o valor existente", async () => {
    await addItem(database, "teste-vitest", { name: "Feijão", quantity: 1 });
    const [item] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    await setItemPurchased(database, "teste-vitest", item.id, { checked: true, valorReal: 8.5 });
    await setItemPurchased(database, "teste-vitest", item.id, { checked: false });
    await setItemPurchased(database, "teste-vitest", item.id, { checked: true });

    const [atualizado] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(atualizado.checked).toBe(true);
    expect(atualizado.valorReal).toBe(8.5);
  });

  it("apaga o valor real quando informado explicitamente como null", async () => {
    await addItem(database, "teste-vitest", { name: "Feijão", quantity: 1 });
    const [item] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    await setItemPurchased(database, "teste-vitest", item.id, { checked: true, valorReal: 8.5 });
    await setItemPurchased(database, "teste-vitest", item.id, { checked: true, valorReal: null });

    const [atualizado] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(atualizado.valorReal).toBeNull();
  });
});

describe("setItemValorReal", () => {
  it("atualiza só o valorReal, sem tocar em name/quantity/tags", async () => {
    await addItem(database, "teste-vitest", { name: "Leite", quantity: 2, categoria: "mercado", tags: { promocao: true } });
    const [antes] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    await setItemValorReal(database, "teste-vitest", antes.id, 12.5);

    const [depois] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });
    expect(depois.valorReal).toBe(12.5);
    expect(depois.name).toBe("Leite");
    expect(depois.quantity).toBe(2);
    expect(depois.tags.promocao).toBe(true);
  });
});

describe("removeItem", () => {
  it("remove o item da lista", async () => {
    await addItem(database, "teste-vitest", { name: "Leite", quantity: 1 });

    const [item] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    await removeItem(database, "teste-vitest", item.id);

    const items = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(items).toHaveLength(0);
  });
});

describe("reorderItems", () => {
  it("grava a ordem sequencial dos itens informados", async () => {
    await addItem(database, "teste-vitest", { name: "Arroz", quantity: 1 });
    await addItem(database, "teste-vitest", { name: "Feijão", quantity: 1 });

    const items = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    const [primeiro, segundo] = items;
    await reorderItems(database, "teste-vitest", [segundo.id, primeiro.id]);

    const reordenados = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    const porId = Object.fromEntries(reordenados.map((item) => [item.id, item]));
    expect(porId[segundo.id].ordem).toBe(0);
    expect(porId[primeiro.id].ordem).toBe(1);
  });

  it("não sobrescreve o ordem de um item cuja posição final não muda, mesmo que outro cliente tenha alterado esse campo por fora nesse meio-tempo", async () => {
    await addItem(database, "teste-vitest", { name: "A", quantity: 1 });
    await addItem(database, "teste-vitest", { name: "B", quantity: 1 });
    await addItem(database, "teste-vitest", { name: "C", quantity: 1 });

    const items = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });
    const a = items.find((item) => item.name === "A");
    const b = items.find((item) => item.name === "B");
    const c = items.find((item) => item.name === "C");

    await reorderItems(database, "teste-vitest", [a.id, b.id, c.id]);

    // Simula outro cliente gravando um "ordem" pra C por fora, concorrente com a chamada abaixo.
    await set(ref(database, `shopping-lists/teste-vitest/items/${c.id}/ordem`), 5);

    // Troca A e B de lugar; C continua na última posição do array desejado (índice 2),
    // ou seja, a posição final de C não muda nesta chamada.
    await reorderItems(database, "teste-vitest", [b.id, a.id, c.id]);

    const reordenados = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });
    const porId = Object.fromEntries(reordenados.map((item) => [item.id, item]));

    expect(porId[b.id].ordem).toBe(0);
    expect(porId[a.id].ordem).toBe(1);
    // C não foi tocado nesta chamada — o valor gravado pelo "outro cliente" sobrevive.
    expect(porId[c.id].ordem).toBe(5);
  });
});

describe("updateItemDetails", () => {
  it("atualiza o mapa de tags do item", async () => {
    await addItem(database, "teste-vitest", { name: "Alface", quantity: 1 });
    const [item] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    await updateItemDetails(database, "teste-vitest", item.id, {
      name: "Alface",
      quantity: 1,
      categoria: "mercado",
      valorEstimado: null,
      tags: { hortifruti: true, promocao: true }
    });

    const [atualizado] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(atualizado.tags).toEqual({ hortifruti: true, promocao: true });
  });

  it("grava o valor real digitado na edição", async () => {
    await addItem(database, "teste-vitest", { name: "Alface", quantity: 1 });
    const [item] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    await updateItemDetails(database, "teste-vitest", item.id, {
      name: "Alface",
      quantity: 1,
      categoria: "mercado",
      valorEstimado: null,
      valorReal: "8.5",
      tags: {}
    });

    const [atualizado] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(atualizado.valorReal).toBe(8.5);
  });
});
