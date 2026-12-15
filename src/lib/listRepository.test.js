import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { initializeApp } from "firebase/app";
import { getDatabase, connectDatabaseEmulator, ref, set, get } from "firebase/database";
import { checkListExists, markListAsCreated } from "./listRepository";

let database;

beforeAll(() => {
  const app = initializeApp({ databaseURL: "http://127.0.0.1:9000/?ns=projeto-firebase-familia-a" });
  database = getDatabase(app);
  connectDatabaseEmulator(database, "127.0.0.1", 9000);
});

beforeEach(async () => {
  await set(ref(database, "shopping-lists/teste-vitest"), null);
});

describe("checkListExists", () => {
  it("retorna false quando a lista nunca foi provisionada", async () => {
    expect(await checkListExists(database, "teste-vitest")).toBe(false);
  });

  it("retorna true depois que markListAsCreated grava o marcador", async () => {
    await markListAsCreated(database, "teste-vitest");
    expect(await checkListExists(database, "teste-vitest")).toBe(true);
  });
});

describe("markListAsCreated", () => {
  it("não sobrescreve o marcador se ele já existir", async () => {
    await markListAsCreated(database, "teste-vitest");
    const primeiro = (await get(ref(database, "shopping-lists/teste-vitest/meta/criadoEm"))).val();

    await new Promise((resolve) => setTimeout(resolve, 10));
    await markListAsCreated(database, "teste-vitest");
    const segundo = (await get(ref(database, "shopping-lists/teste-vitest/meta/criadoEm"))).val();

    expect(segundo).toBe(primeiro);
  });
});
