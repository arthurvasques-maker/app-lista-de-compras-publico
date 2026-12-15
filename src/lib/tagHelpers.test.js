import { describe, it, expect } from "vitest";
import { slugify, uniqueSlug, nomeDuplicado } from "./tagHelpers";

describe("slugify", () => {
  it("normaliza acentos, espaços e maiúsculas", () => {
    expect(slugify("Hortifruti")).toBe("hortifruti");
    expect(slugify("Promoção Relâmpago")).toBe("promocao-relampago");
  });

  it("usa 'tag' como padrão pra valor vazio", () => {
    expect(slugify("")).toBe("tag");
  });
});

describe("uniqueSlug", () => {
  const existentes = [{ slug: "cafe", nome: "Café" }];

  it("usa o slug direto quando não há colisão", () => {
    expect(uniqueSlug("Hortifruti", existentes)).toBe("hortifruti");
  });

  it("acrescenta sufixo numérico quando nomes diferentes colidem no mesmo slug", () => {
    expect(uniqueSlug("Cafe", existentes)).toBe("cafe-2");
  });
});

describe("nomeDuplicado", () => {
  const existentes = [{ slug: "hortifruti", nome: "Hortifruti" }];

  it("detecta nome duplicado ignorando maiúscula/minúscula", () => {
    expect(nomeDuplicado("HORTIFRUTI", existentes)).toBe(true);
  });

  it("retorna falso pra nome novo", () => {
    expect(nomeDuplicado("Limpeza", existentes)).toBe(false);
  });
});
