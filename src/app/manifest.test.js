import { describe, it, expect, afterEach } from "vitest";
import manifest from "./manifest.js";

describe("manifest", () => {
  afterEach(() => {
    delete process.env.NEXT_PUBLIC_LIST_TOKEN;
  });

  it("usa o token do ambiente no start_url quando a variavel existe", () => {
    process.env.NEXT_PUBLIC_LIST_TOKEN = "abc123";
    expect(manifest().start_url).toBe("/?list=abc123");
  });

  it("cai pra '/' quando a variavel nao existe, sem lancar erro", () => {
    delete process.env.NEXT_PUBLIC_LIST_TOKEN;
    expect(() => manifest()).not.toThrow();
    expect(manifest().start_url).toBe("/");
  });

  it("usa o nome e as cores definidas no design", () => {
    const m = manifest();
    expect(m.name).toBe("Lista de Compras");
    expect(m.short_name).toBe("Lista de Compras");
    expect(m.display).toBe("standalone");
    expect(m.background_color).toBe("#FBF4E4");
    expect(m.theme_color).toBe("#2F8F3B");
  });

  it("declara os icones 192 e 512, com o 512 marcado como maskable tambem", () => {
    const m = manifest();
    expect(m.icons).toEqual([
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" }
    ]);
  });
});
