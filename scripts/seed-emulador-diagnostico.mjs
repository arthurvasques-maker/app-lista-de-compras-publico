// ⚠️ EXCLUSIVO DE EMULADOR — NUNCA APONTAR PARA PRODUÇÃO.
//
// Este script grava dado sintético para testar Dashboard e histórico sem
// depender do histórico real da família. Ele mira o emulador local
// (localhost:9000) e não é importado por nenhum arquivo do app, então não
// entra no bundle publicado.
//
// Antes de rodar: confirmar que o emulador está de pé (`npm run emulators`).
// A spec do deploy (decisão 5, 2026-07-30) decidiu mantê-lo no repositório
// justamente por ser inofensivo em produção e útil em dev.

// scripts/seed-emulador-diagnostico.mjs
//
// Popula o emulador do Firebase (nunca produção) com dado SINTÉTICO pra
// testar o Dashboard de gastos e os fluxos gerais durante o diagnóstico
// pré-deploy. Não existe histórico real da família nesta versão do app
// ainda — ver docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-pre-deploy-design.md,
// seção "Dados de seed".
//
// Descartável: este script sai do repositório antes do deploy (ver
// "Próximos passos" da spec acima) — não é uma ferramenta permanente.
//
// Pré-requisito: rodar `npm run emulators` numa aba separada antes de
// executar este script.
//
// Uso: node scripts/seed-emulador-diagnostico.mjs

import { initializeApp } from "firebase/app";
import { getDatabase, connectDatabaseEmulator, ref, set, get, push } from "firebase/database";

const LIST_ID = "compartilhada";

// Mesmo databaseURL de produção que src/lib/firebaseConfig.js usa — é o
// que faz o SDK derivar o namespace "projeto-firebase-familia-a-default-rtdb"
// (o mesmo que o app em dev usa). connectDatabaseEmulator() redireciona
// a CONEXÃO pro emulador local; o NAMESPACE já foi resolvido a partir
// desta URL. Ver "Contexto de dados" no topo do plano.
const app = initializeApp({
  databaseURL: "https://projeto-firebase-familia-a-default-rtdb.firebaseio.com"
});
const database = getDatabase(app);
connectDatabaseEmulator(database, "127.0.0.1", 9000);

function timestampMonthsAgo(monthsAgo, day = 10) {
  const data = new Date();
  data.setDate(1); // evita bug de overflow de mês (ex: rodar dia 31 e subtrair mês)
  data.setMonth(data.getMonth() - monthsAgo);
  data.setDate(day);
  data.setHours(12, 0, 0, 0);
  return data.getTime();
}

function itemComprado({ name, quantity, categoria, valorEstimado, valorReal, tags = {}, monthsAgo }) {
  const completedAt = timestampMonthsAgo(monthsAgo);
  return {
    name,
    quantity,
    categoria,
    valorEstimado,
    valorReal,
    tags,
    checked: true,
    createdAt: completedAt,
    updatedAt: completedAt,
    completedAt
  };
}

function itemAberto({ name, quantity, categoria, valorEstimado, tags = {} }) {
  const now = Date.now();
  return {
    name,
    quantity,
    categoria,
    valorEstimado,
    valorReal: null,
    tags,
    checked: false,
    createdAt: now,
    updatedAt: now,
    completedAt: null
  };
}

async function main() {
  const existentes = await get(ref(database, `shopping-lists/${LIST_ID}/items`));
  if (existentes.exists()) {
    throw new Error(
      `shopping-lists/${LIST_ID} já tem itens no emulador. Reinicie o emulador com estado limpo ` +
      `("npm run emulators", sem --import de dado antigo) antes de rodar este seed, pra não misturar ` +
      "com dado de outra sessão de teste."
    );
  }

  await set(ref(database, `shopping-lists/${LIST_ID}/categories`), {
    mercado: { nome: "Mercado", cor: "verde", ordem: 0 },
    farmacia: { nome: "Farmácia", cor: "vermelho", ordem: 1 },
    pet: { nome: "Pet", cor: "roxo", ordem: 2 }
  });

  await set(ref(database, `shopping-lists/${LIST_ID}/tags`), {
    promocao: { nome: "Promoção" },
    hortifruti: { nome: "Hortifruti" }
  });

  const itensComprados = [
    itemComprado({ name: "Arroz 5kg", quantity: 1, categoria: "mercado", valorEstimado: 28, valorReal: 25.5, tags: { promocao: true }, monthsAgo: 0 }),
    itemComprado({ name: "Dipirona", quantity: 1, categoria: "farmacia", valorEstimado: 12, valorReal: 0, monthsAgo: 0 }),
    itemComprado({ name: "Feijão 1kg", quantity: 2, categoria: "mercado", valorEstimado: 10, valorReal: null, tags: { hortifruti: true }, monthsAgo: 1 }),
    itemComprado({ name: "Ração de gato", quantity: 1, categoria: "pet", valorEstimado: null, valorReal: null, monthsAgo: 2 }),
    itemComprado({ name: "Sabonete", quantity: 3, categoria: "mercado", valorEstimado: 15, valorReal: 40, monthsAgo: 3 }),
    // monthsAgo: 4 fica sem nenhum item de propósito — testa "mês vazio" no gráfico do Dashboard
    itemComprado({ name: "Protetor solar", quantity: 1, categoria: "farmacia", valorEstimado: 35, valorReal: 15, monthsAgo: 5 })
  ];

  const itensAbertos = [
    itemAberto({ name: "Leite", quantity: 2, categoria: "mercado", valorEstimado: 6 }),
    itemAberto({ name: "Vitamina C", quantity: 1, categoria: "farmacia", valorEstimado: 20, tags: { promocao: true } })
  ];

  const itemsRef = ref(database, `shopping-lists/${LIST_ID}/items`);
  for (const item of [...itensComprados, ...itensAbertos]) {
    await set(push(itemsRef), item);
  }

  console.log(`Seed concluído em shopping-lists/${LIST_ID} (emulador, namespace projeto-firebase-familia-a-default-rtdb).`);
  console.log(`${itensComprados.length} itens comprados (5 meses com dado, 1 mês vazio de propósito) + ${itensAbertos.length} itens em aberto.`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Seed falhou:", err);
    process.exit(1);
  });
