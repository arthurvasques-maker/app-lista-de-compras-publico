import { describe, it, expect } from "vitest";
import { slugify, uniqueSlug, nomeDuplicado } from "./slugHelpers";

describe("slugify", () => {
  it("normaliza acentos, espaços e maiúsculas", () => {
    expect(slugify("Pet", "item")).toBe("pet");
    expect(slugify("Açaí & Frutas", "item")).toBe("acai-frutas");
  });

  it("usa o fallback informado pra valor vazio", () => {
    expect(slugify("", "tag")).toBe("tag");
    expect(slugify("", "categoria")).toBe("categoria");
  });
});

describe("uniqueSlug", () => {
  const existentes = [{ slug: "cafe", nome: "Café" }];

  it("usa o slug direto quando não há colisão", () => {
    expect(uniqueSlug("Pet", existentes, "item")).toBe("pet");
  });

  it("acrescenta sufixo numérico quando nomes diferentes colidem no mesmo slug", () => {
    expect(uniqueSlug("Cafe", existentes, "item")).toBe("cafe-2");
  });
});

describe("nomeDuplicado", () => {
  const existentes = [{ slug: "mercado", nome: "Mercado" }];

  it("detecta nome duplicado ignorando maiúscula/minúscula", () => {
    expect(nomeDuplicado("MERCADO", existentes)).toBe(true);
  });

  it("não considera duplicado quando ignora o próprio slug (renomear pro mesmo nome)", () => {
    expect(nomeDuplicado("Mercado", existentes, "mercado")).toBe(false);
  });

  it("retorna falso pra nome novo", () => {
    expect(nomeDuplicado("Pet", existentes)).toBe(false);
  });
});
