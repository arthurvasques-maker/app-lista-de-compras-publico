import { describe, it, expect } from "vitest";
import { itemsPath, comprasPath, listMetaPath, notasFiscaisPath } from "./dbPaths";

describe("itemsPath", () => {
  it("monta o caminho de items da lista a partir do listId", () => {
    expect(itemsPath("compartilhada")).toBe("shopping-lists/compartilhada/items");
  });
});

describe("comprasPath", () => {
  it("monta o caminho de compras arquivadas da lista a partir do listId", () => {
    expect(comprasPath("compartilhada")).toBe("shopping-lists/compartilhada/compras");
  });
});

describe("listMetaPath", () => {
  it("monta o caminho do metadado da lista a partir do listId", () => {
    expect(listMetaPath("compartilhada")).toBe("shopping-lists/compartilhada/meta");
  });
});

describe("notasFiscaisPath", () => {
  it("monta o caminho da coleção de notas fiscais", () => {
    expect(notasFiscaisPath("minha-lista")).toBe("shopping-lists/minha-lista/notasFiscais");
  });
});
