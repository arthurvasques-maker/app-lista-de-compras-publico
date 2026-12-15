// scripts/migrar-list-id.mjs
//
// Migra uma lista do Firebase Realtime Database de um listId adivinhável
// pra um token forte — ver docs/superpowers/specs/2026-11-30-lista-compras-seguranca-acesso-design.md,
// seção "Migração da família original".
//
// ⚠️ Por padrão roda em modo de LEITURA (dry-run): só mostra quantos itens/
// categorias/tags/compras cada listId tem, sem escrever nada. Só grava de
// verdade com a flag --executar — e mesmo assim nunca remove o listId
// antigo (isso é um passo manual separado, só depois que a família
// confirmar que já está usando o link novo).
//
// Autocontido de propósito: não importa nada de src/lib (o projeto não
// declara "type": "module" no package.json, e um script .mjs rodado com
// node puro não consegue importar um .js em ESM resolvido como CommonJS —
// ver Global Constraints do plano desta feature).
//
// Uso:
//   FIREBASE_DATABASE_URL=<url> node scripts/migrar-list-id.mjs <listIdAntigo> <listIdNovo>              (dry-run)
//   FIREBASE_DATABASE_URL=<url> node scripts/migrar-list-id.mjs <listIdAntigo> <listIdNovo> --executar   (grava de verdade)
//
// FIREBASE_DATABASE_URL é obrigatória e não tem valor padrão de propósito —
// pra nunca rodar contra o banco errado sem querer (ver o achado de
// infraestrutura "dev aponta pra produção" já registrado no projeto).
// Pra testar contra o emulador antes de usar em produção, aponte pra
// "http://127.0.0.1:9000/?ns=projeto-firebase-familia-a".

import { initializeApp } from "firebase/app";
import { getDatabase, ref, get, set } from "firebase/database";

function resumoDaLista(dado) {
  if (!dado) return { existe: false, itemsCount: 0, categoriesCount: 0, tagsCount: 0, comprasCount: 0 };
  return {
    existe: true,
    itemsCount: Object.keys(dado.items || {}).length,
    categoriesCount: Object.keys(dado.categories || {}).length,
    tagsCount: Object.keys(dado.tags || {}).length,
    comprasCount: Object.keys(dado.compras || {}).length
  };
}

const databaseURL = process.env.FIREBASE_DATABASE_URL;
const [, , listIdAntigo, listIdNovo, flag] = process.argv;

if (!databaseURL) {
  console.error("Defina FIREBASE_DATABASE_URL antes de rodar.");
  process.exit(1);
}

if (!listIdAntigo || !listIdNovo) {
  console.error("Uso: node scripts/migrar-list-id.mjs <listIdAntigo> <listIdNovo> [--executar]");
  process.exit(1);
}

console.log(`Conectando em: ${databaseURL}`);
const app = initializeApp({ databaseURL });
const database = getDatabase(app);

async function main() {
  const antigoSnapshot = await get(ref(database, `shopping-lists/${listIdAntigo}`));
  const antigo = resumoDaLista(antigoSnapshot.val());
  console.log(`Lista antiga (${listIdAntigo}):`, antigo);

  if (!antigo.existe) {
    throw new Error(`shopping-lists/${listIdAntigo} não existe — nada pra migrar.`);
  }

  if (flag !== "--executar") {
    const novoSnapshot = await get(ref(database, `shopping-lists/${listIdNovo}`));
    console.log(`Lista nova (${listIdNovo}) antes da migração:`, resumoDaLista(novoSnapshot.val()));
    console.log(
      "\nModo de leitura (dry-run) — nada foi escrito. Revise os números acima e rode de novo com --executar pra copiar de verdade."
    );
    return;
  }

  const novoSnapshotAntes = await get(ref(database, `shopping-lists/${listIdNovo}`));
  if (novoSnapshotAntes.exists()) {
    throw new Error(`shopping-lists/${listIdNovo} já tem dados — este script não sobrescreve uma lista existente.`);
  }

  const antigoData = antigoSnapshot.val();
  await set(ref(database, `shopping-lists/${listIdNovo}`), {
    ...antigoData,
    meta: { ...(antigoData.meta || {}), criadoEm: Date.now() }
  });

  const novoSnapshotDepois = await get(ref(database, `shopping-lists/${listIdNovo}`));
  const novo = resumoDaLista(novoSnapshotDepois.val());
  console.log(`Lista nova (${listIdNovo}) depois da migração:`, novo);

  const bateu =
    antigo.itemsCount === novo.itemsCount &&
    antigo.categoriesCount === novo.categoriesCount &&
    antigo.tagsCount === novo.tagsCount &&
    antigo.comprasCount === novo.comprasCount;

  console.log(
    bateu
      ? "\n✅ Contagens batem entre antiga e nova."
      : "\n⚠️ Contagens NÃO batem — confira manualmente antes de trocar o link da família."
  );
  console.log(
    `\nshopping-lists/${listIdAntigo} NÃO foi removida — isso é um passo manual, só depois de confirmar que a família já está usando o link novo.`
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Migração falhou:", err);
    process.exit(1);
  });
