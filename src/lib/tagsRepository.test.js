import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { initializeApp } from "firebase/app";
import { getDatabase, connectDatabaseEmulator, ref, set, get } from "firebase/database";
import { subscribeToTags, addTag, renameTag, deleteTagEverywhere, setTagCategorias } from "./tagsRepository";

let database;

beforeAll(() => {
  const app = initializeApp({ databaseURL: "http://127.0.0.1:9000/?ns=projeto-firebase-familia-a" });
  database = getDatabase(app);
  connectDatabaseEmulator(database, "127.0.0.1", 9000);
});

beforeEach(async () => {
  await set(ref(database, "shopping-lists/teste-vitest"), null);
});

async function pegarTags() {
  return new Promise((resolve) => {
    const unsubscribe = subscribeToTags(database, "teste-vitest", (tags) => {
      unsubscribe();
      resolve(tags);
    });
  });
}

describe("addTag", () => {
  it("cria tag com slug derivado do nome", async () => {
    const slug = await addTag(database, "teste-vitest", { nome: "Hortifruti", tagsExistentes: [] });

    expect(slug).toBe("hortifruti");
    const tags = await pegarTags();
    expect(tags).toEqual([{ slug: "hortifruti", nome: "Hortifruti", categorias: {} }]);
  });
});

describe("addTag com categorias", () => {
  it("grava categorias quando informado", async () => {
    await addTag(database, "teste-vitest", {
      nome: "Hortifruti",
      tagsExistentes: [],
      categorias: { mercado: true }
    });
    const tags = await pegarTags();
    expect(tags).toEqual([{ slug: "hortifruti", nome: "Hortifruti", categorias: { mercado: true } }]);
  });

  it("categorias ausente vira objeto vazio (universal)", async () => {
    await addTag(database, "teste-vitest", { nome: "Promoção", tagsExistentes: [] });
    const tags = await pegarTags();
    expect(tags).toEqual([{ slug: "promocao", nome: "Promoção", categorias: {} }]);
  });
});

describe("setTagCategorias", () => {
  it("substitui o conjunto de categorias de uma tag existente", async () => {
    await addTag(database, "teste-vitest", { nome: "Hortifruti", tagsExistentes: [], categorias: { mercado: true } });

    await setTagCategorias(database, "teste-vitest", "hortifruti", { mercado: true, farmacia: true });

    const tags = await pegarTags();
    expect(tags[0].categorias).toEqual({ mercado: true, farmacia: true });
  });

  it("aceita objeto vazio pra voltar a ser universal", async () => {
    await addTag(database, "teste-vitest", { nome: "Hortifruti", tagsExistentes: [], categorias: { mercado: true } });

    await setTagCategorias(database, "teste-vitest", "hortifruti", {});

    const tags = await pegarTags();
    expect(tags[0].categorias).toEqual({});
  });
});

describe("subscribeToTags", () => {
  it("retorna as tags em ordem alfabética pelo nome", async () => {
    await addTag(database, "teste-vitest", { nome: "Promoção", tagsExistentes: [] });
    await addTag(database, "teste-vitest", {
      nome: "Hortifruti",
      tagsExistentes: [{ slug: "promocao", nome: "Promoção" }]
    });

    const tags = await pegarTags();
    expect(tags.map((tag) => tag.nome)).toEqual(["Hortifruti", "Promoção"]);
  });
});

describe("renameTag", () => {
  it("atualiza o nome sem mudar o slug", async () => {
    await addTag(database, "teste-vitest", { nome: "Hortifruti", tagsExistentes: [] });

    await renameTag(database, "teste-vitest", "hortifruti", "Frutas e Verduras");

    const tags = await pegarTags();
    expect(tags).toEqual([{ slug: "hortifruti", nome: "Frutas e Verduras", categorias: {} }]);
  });
});

describe("deleteTagEverywhere", () => {
  it("remove a tag do pool e desmarca ela de todo item que a tinha, sem apagar os itens", async () => {
    await addTag(database, "teste-vitest", { nome: "Hortifruti", tagsExistentes: [] });
    await set(ref(database, "shopping-lists/teste-vitest/items/item1"), {
      name: "Alface",
      quantity: 1,
      categoria: "mercado",
      tags: { hortifruti: true },
      checked: false
    });
    await set(ref(database, "shopping-lists/teste-vitest/items/item2"), {
      name: "Arroz",
      quantity: 1,
      categoria: "mercado",
      tags: {},
      checked: false
    });

    await deleteTagEverywhere(database, "teste-vitest", "hortifruti");

    const tags = await pegarTags();
    expect(tags).toEqual([]);

    const item1Snapshot = await get(ref(database, "shopping-lists/teste-vitest/items/item1"));
    expect(item1Snapshot.val().tags).toBeUndefined();
    expect(item1Snapshot.val().name).toBe("Alface");

    const item2Snapshot = await get(ref(database, "shopping-lists/teste-vitest/items/item2"));
    expect(item2Snapshot.val().name).toBe("Arroz");
  });
});
