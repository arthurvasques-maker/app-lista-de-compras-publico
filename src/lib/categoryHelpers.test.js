import { describe, it, expect } from "vitest";
import { slugify, uniqueSlug, nomeDuplicado, corDaCategoria, CORES_PALETA } from "./categoryHelpers";

describe("slugify", () => {
  it("normaliza acentos, espaços e maiúsculas", () => {
    expect(slugify("Pet")).toBe("pet");
    expect(slugify("Açaí & Frutas")).toBe("acai-frutas");
  });

  it("usa 'categoria' como padrão pra valor vazio", () => {
    expect(slugify("")).toBe("categoria");
  });
});

describe("uniqueSlug", () => {
  const categoriasExistentes = [{ slug: "cafe", nome: "Café", cor: "verde", ordem: 0 }];

  it("usa o slug direto quando não há colisão", () => {
    expect(uniqueSlug("Pet", categoriasExistentes)).toBe("pet");
  });

  it("acrescenta sufixo numérico quando nomes diferentes colidem no mesmo slug", () => {
    expect(uniqueSlug("Cafe", categoriasExistentes)).toBe("cafe-2");
  });
});

describe("nomeDuplicado", () => {
  const categoriasExistentes = [{ slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 }];

  it("detecta nome duplicado ignorando maiúscula/minúscula", () => {
    expect(nomeDuplicado("MERCADO", categoriasExistentes)).toBe(true);
  });

  it("não considera duplicado quando ignora o próprio slug (renomear pro mesmo nome)", () => {
    expect(nomeDuplicado("Mercado", categoriasExistentes, "mercado")).toBe(false);
  });

  it("retorna falso pra nome novo", () => {
    expect(nomeDuplicado("Pet", categoriasExistentes)).toBe(false);
  });
});

describe("corDaCategoria", () => {
  const categorias = [{ slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 }];

  it("retorna a cor da categoria encontrada", () => {
    expect(corDaCategoria(categorias, "mercado")).toBe("verde");
  });

  it("usa a primeira cor da paleta como fallback quando não encontra a categoria", () => {
    expect(corDaCategoria(categorias, "inexistente")).toBe(CORES_PALETA[0]);
  });
});
