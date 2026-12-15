// Marca um listId novo como provisionado (grava meta/criadoEm), liberando
// o acesso pela tela de fallback. Reescreve em REST puro a mesma logica de
// src/lib/listRepository.js:markListAsCreated - ver nota de ESM/CJS no
// CLAUDE.md (2026-12-01), mesmo motivo de scripts/migrar-list-id.mjs ser
// autocontido.
//
// Uso: node scripts/provisionarLista.mjs <databaseURL> <listId>

const [databaseURL, listId] = process.argv.slice(2);

if (!databaseURL || !listId) {
  throw new Error("Uso: node scripts/provisionarLista.mjs <databaseURL> <listId>");
}

async function main() {
  const caminho = `${databaseURL}/shopping-lists/${listId}/meta/criadoEm.json`;

  const leitura = await fetch(caminho);
  if (!leitura.ok) throw new Error(`Leitura falhou: HTTP ${leitura.status}`);
  const existente = await leitura.json();
  if (existente !== null) {
    console.log(`Lista ${listId} ja estava provisionada (criadoEm: ${existente}).`);
    return;
  }

  const escrita = await fetch(caminho, { method: "PUT", body: JSON.stringify(Date.now()) });
  if (!escrita.ok) throw new Error(`Gravacao falhou: HTTP ${escrita.status}`);

  console.log(`Lista ${listId} provisionada com sucesso em ${databaseURL}.`);
}

main().catch((err) => {
  console.error("Provisionamento falhou:", err);
  process.exit(1);
});
