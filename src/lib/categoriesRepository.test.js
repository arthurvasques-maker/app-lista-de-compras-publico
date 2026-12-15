import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { initializeApp } from "firebase/app";
import { getDatabase, connectDatabaseEmulator, ref, set, get } from "firebase/database";
import { addItem } from "./itemsRepository";
import {
  subscribeToCategories,
  ensureDefaultCategories,
  addCategory,
  renameCategory,
  recolorCategory,
  reorderCategories,
  deleteCategoryWithItems
} from "./categoriesRepository";

let database;

beforeAll(() => {
  const app = initializeApp({ databaseURL: "http://127.0.0.1:9000/?ns=projeto-firebase-familia-a" });
  database = getDatabase(app);
  connectDatabaseEmulator(database, "127.0.0.1", 9000);
});

beforeEach(async () => {
  await set(ref(database, "shopping-lists/teste-vitest"), null);
});

async function pegarCategorias() {
  return new Promise((resolve) => {
    const unsubscribe = subscribeToCategories(database, "teste-vitest", (categorias) => {
      unsubscribe();
      resolve(categorias);
    });
  });
}

describe("ensureDefaultCategories", () => {
  it("semeia mercado e farmácia quando a lista não tem nenhuma categoria", async () => {
    await ensureDefaultCategories(database, "teste-vitest");

    const categorias = await pegarCategorias();
    const slugs = categorias.map((categoria) => categoria.slug).sort();
    expect(slugs).toEqual(["farmacia", "mercado"]);
  });

  it("não duplica quando já existem categorias", async () => {
    await ensureDefaultCategories(database, "teste-vitest");
    const existentes = await pegarCategorias();
    await addCategory(database, "teste-vitest", { nome: "Pet", cor: "azul", categoriasExistentes: existentes });

    await ensureDefaultCategories(database, "teste-vitest");

    const categorias = await pegarCategorias();
    expect(categorias).toHaveLength(3);
  });

  it("recria mercado e farmácia se todas as categorias forem excluídas", async () => {
    await ensureDefaultCategories(database, "teste-vitest");
    const categorias = await pegarCategorias();
    await Promise.all(
      categorias.map((categoria) => deleteCategoryWithItems(database, "teste-vitest", categoria.slug))
    );

    await ensureDefaultCategories(database, "teste-vitest");

    const recriadas = await pegarCategorias();
    const slugs = recriadas.map((categoria) => categoria.slug).sort();
    expect(slugs).toEqual(["farmacia", "mercado"]);
  });
});

describe("addCategory", () => {
  it("cria categoria com slug derivado do nome e ordem no fim da fila", async () => {
    await ensureDefaultCategories(database, "teste-vitest");
    const existentes = await pegarCategorias();

    const slug = await addCategory(database, "teste-vitest", {
      nome: "Pet",
      cor: "azul",
      categoriasExistentes: existentes
    });

    expect(slug).toBe("pet");
    const categorias = await pegarCategorias();
    const pet = categorias.find((categoria) => categoria.slug === "pet");
    expect(pet.nome).toBe("Pet");
    expect(pet.cor).toBe("azul");
    expect(pet.ordem).toBe(2);
  });
});

describe("renameCategory", () => {
  it("atualiza o nome sem mudar o slug", async () => {
    await ensureDefaultCategories(database, "teste-vitest");

    await renameCategory(database, "teste-vitest", "mercado", "Supermercado");

    const categorias = await pegarCategorias();
    const mercado = categorias.find((categoria) => categoria.slug === "mercado");
    expect(mercado.nome).toBe("Supermercado");
  });
});

describe("recolorCategory", () => {
  it("atualiza a cor da categoria", async () => {
    await ensureDefaultCategories(database, "teste-vitest");

    await recolorCategory(database, "teste-vitest", "mercado", "azul");

    const categorias = await pegarCategorias();
    const mercado = categorias.find((categoria) => categoria.slug === "mercado");
    expect(mercado.cor).toBe("azul");
  });
});

describe("reorderCategories", () => {
  it("grava a ordem sequencial das categorias informadas", async () => {
    await ensureDefaultCategories(database, "teste-vitest");

    await reorderCategories(database, "teste-vitest", ["farmacia", "mercado"]);

    const categorias = await pegarCategorias();
    expect(categorias[0].slug).toBe("farmacia");
    expect(categorias[1].slug).toBe("mercado");
  });

  it("não sobrescreve o ordem de uma categoria cuja posição final não muda, mesmo que outro cliente tenha alterado esse campo por fora", async () => {
    await ensureDefaultCategories(database, "teste-vitest");
    const existentes = await pegarCategorias();
    await addCategory(database, "teste-vitest", { nome: "Pet", cor: "azul", categoriasExistentes: existentes });

    const categorias = await pegarCategorias();
    const mercado = categorias.find((categoria) => categoria.slug === "mercado");
    const farmacia = categorias.find((categoria) => categoria.slug === "farmacia");
    const pet = categorias.find((categoria) => categoria.slug === "pet");

    await reorderCategories(database, "teste-vitest", [mercado.slug, farmacia.slug, pet.slug]);

    // Simula outro cliente gravando um "ordem" pra pet por fora, concorrente com a chamada abaixo.
    await set(ref(database, `shopping-lists/teste-vitest/categories/${pet.slug}/ordem`), 5);

    // Troca mercado e farmácia de lugar; pet continua na última posição do array desejado
    // (índice 2), ou seja, a posição final de pet não muda nesta chamada.
    await reorderCategories(database, "teste-vitest", [farmacia.slug, mercado.slug, pet.slug]);

    const reordenadas = await pegarCategorias();
    const porSlug = Object.fromEntries(reordenadas.map((categoria) => [categoria.slug, categoria]));

    expect(porSlug[farmacia.slug].ordem).toBe(0);
    expect(porSlug[mercado.slug].ordem).toBe(1);
    // pet não foi tocada nesta chamada — o valor gravado pelo "outro cliente" sobrevive.
    expect(porSlug[pet.slug].ordem).toBe(5);
  });
});

describe("deleteCategoryWithItems", () => {
  it("remove a categoria e todos os itens dela, sem afetar itens de outras categorias", async () => {
    await ensureDefaultCategories(database, "teste-vitest");
    await addItem(database, "teste-vitest", { name: "Dipirona", quantity: 1, categoria: "farmacia" });
    await addItem(database, "teste-vitest", { name: "Arroz", quantity: 1, categoria: "mercado" });

    await deleteCategoryWithItems(database, "teste-vitest", "farmacia");

    const categorias = await pegarCategorias();
    expect(categorias.find((categoria) => categoria.slug === "farmacia")).toBeUndefined();

    const itensSnapshot = await get(ref(database, "shopping-lists/teste-vitest/items"));
    const itens = [];
    itensSnapshot.forEach((child) => itens.push(child.val()));
    expect(itens).toHaveLength(1);
    expect(itens[0].name).toBe("Arroz");
  });
});

describe("deleteCategoryWithItems e tags", () => {
  it("remove a categoria excluída da lista de categorias de uma tag marcada nela", async () => {
    await set(ref(database, "shopping-lists/teste-vitest/tags/hortifruti"), {
      nome: "Hortifruti",
      categorias: { mercado: true, farmacia: true }
    });

    await deleteCategoryWithItems(database, "teste-vitest", "mercado");

    const snapshot = await get(ref(database, "shopping-lists/teste-vitest/tags/hortifruti/categorias"));
    expect(snapshot.val()).toEqual({ farmacia: true });
  });

  it("tag que fica sem nenhuma categoria marcada volta a ser universal (objeto vazio), não quebra", async () => {
    await set(ref(database, "shopping-lists/teste-vitest/tags/sazonal"), {
      nome: "Sazonal",
      categorias: { farmacia: true }
    });

    await deleteCategoryWithItems(database, "teste-vitest", "farmacia");

    // O Realtime Database não consegue persistir um objeto vazio ({}): ao remover a última
    // chave de "categorias", o próprio nó "categorias" é removido (vira null), não {}.
    // Isso é equivalente pra normalizeTag em tagsRepository.js, que já trata "categorias"
    // ausente como {} (tag universal) — o teste confere o valor real persistido.
    const snapshot = await get(ref(database, "shopping-lists/teste-vitest/tags/sazonal/categorias"));
    expect(snapshot.val()).toBeNull();
  });

  it("não afeta tags que não tinham a categoria excluída marcada", async () => {
    await set(ref(database, "shopping-lists/teste-vitest/tags/promocao"), { nome: "Promoção", categorias: {} });

    await deleteCategoryWithItems(database, "teste-vitest", "mercado");

    // Mesma ressalva do teste anterior: categorias: {} nunca chega a ser persistido pelo
    // Realtime Database (nó vazio é removido na escrita), então o valor real já era null
    // antes da exclusão — confirma que a tag não foi tocada nesta chamada.
    const snapshot = await get(ref(database, "shopping-lists/teste-vitest/tags/promocao/categorias"));
    expect(snapshot.val()).toBeNull();
  });
});
