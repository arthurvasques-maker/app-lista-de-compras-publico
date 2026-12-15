import { describe, it, expect } from "vitest";
import { APPLE_WEB_APP_METADATA, PWA_ICONS_METADATA, THEME_COLOR_VIEWPORT } from "./pwaMetadata.js";

describe("pwaMetadata", () => {
  it("define o app como tela cheia no iPhone, com o nome 'Lista de Compras'", () => {
    expect(APPLE_WEB_APP_METADATA).toEqual({
      capable: true,
      title: "Lista de Compras",
      statusBarStyle: "default"
    });
  });

  it("aponta pros icones gerados na Task 2", () => {
    expect(PWA_ICONS_METADATA).toEqual({
      apple: "/icons/icon-180.png",
      icon: "/icons/favicon-32.png"
    });
  });

  it("define a cor da barra do navegador pros dois temas", () => {
    expect(THEME_COLOR_VIEWPORT).toEqual([
      { media: "(prefers-color-scheme: light)", color: "#2F8F3B" },
      { media: "(prefers-color-scheme: dark)", color: "#3FA34C" }
    ]);
  });
});
