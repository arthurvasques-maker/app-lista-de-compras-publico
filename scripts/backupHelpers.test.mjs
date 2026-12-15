import { describe, it, expect } from "vitest";
import { arquivosParaRemover, caminhoBackup } from "./backupHelpers.mjs";

describe("arquivosParaRemover", () => {
  it("retorna lista vazia quando tem menos arquivos que o limite", () => {
    expect(arquivosParaRemover(["2026-11-29.json", "2026-11-30.json"], 30)).toEqual([]);
  });

  it("retorna os mais antigos quando passa do limite, mantendo os mais recentes", () => {
    const arquivos = Array.from({ length: 32 }, (_, i) => `2026-01-${String(i + 1).padStart(2, "0")}.json`);
    expect(arquivosParaRemover(arquivos, 30)).toEqual(["2026-01-01.json", "2026-01-02.json"]);
  });

  it("não depende da ordem de entrada — ordena por nome antes de decidir", () => {
    const embaralhado = ["2026-01-03.json", "2026-01-01.json", "2026-01-02.json"];
    expect(arquivosParaRemover(embaralhado, 2)).toEqual(["2026-01-01.json"]);
  });
});

describe("caminhoBackup", () => {
  it("monta o caminho relativo dentro da pasta da familia", () => {
    expect(caminhoBackup("familia-a", new Date("2026-12-11T10:00:00Z"))).toBe("familia-a/2026-12-11.json");
  });

  it("usa a data de hoje quando nao recebe uma data", () => {
    const hoje = new Date().toISOString().slice(0, 10);
    expect(caminhoBackup("familia-b")).toBe(`familia-b/${hoje}.json`);
  });
});
