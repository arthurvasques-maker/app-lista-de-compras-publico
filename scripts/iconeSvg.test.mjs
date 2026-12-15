import { describe, it, expect } from "vitest";
import { ICONE_SVG } from "./iconeSvg.mjs";

describe("ICONE_SVG", () => {
  it("usa o verde do Mercado (#2F8F3B) no traço", () => {
    expect(ICONE_SVG).toContain("#2F8F3B");
  });

  it("usa o creme de fundo (#FBF4E4)", () => {
    expect(ICONE_SVG).toContain("#FBF4E4");
  });

  it("é um svg válido com viewBox 512x512", () => {
    expect(ICONE_SVG).toContain("<svg");
    expect(ICONE_SVG).toContain('viewBox="0 0 512 512"');
    expect(ICONE_SVG).toContain("</svg>");
  });
});
