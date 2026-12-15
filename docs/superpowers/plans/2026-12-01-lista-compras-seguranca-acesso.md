# Segurança de Acesso (token forte + tela de fallback + backup) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar o `listId` adivinhável (`"compartilhada"`) por um token forte, garantir que nenhum `listId` sem provisionamento explícito mostra ou cria dado, e deixar o banco com backup diário recuperável — sem introduzir login.

**Architecture:** Um marcador `shopping-lists/{listId}/meta/criadoEm`, escrito uma única vez na criação da lista, passa a ser a prova de "essa lista existe de verdade". `page.jsx` checa esse marcador (`checkListExists`) antes de assinar qualquer repositório ou chamar `ensureDefaultCategories` — enquanto não confirmado, mostra um de três estados (carregando / lista não encontrada / erro de conexão), nunca o conteúdo real. Um módulo novo `listRepository.js` concentra a checagem/marcação de existência, usado pelo app em runtime. Um script de migração standalone (`scripts/migrar-list-id.mjs`, mesmo padrão do `seed-emulador-diagnostico.mjs` já existente, mas autocontido — ver Global Constraints) migra a família original pro token novo. Um backup diário roda fora do Firebase, via GitHub Action, lendo o caminho exato do `listId` via REST e commitando num repositório GitHub privado separado do código-fonte.

**Tech Stack:** Next.js (App Router) + React, JavaScript puro, Firebase Realtime Database, Vitest + React Testing Library + Firebase Local Emulator Suite, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-11-30-lista-compras-seguranca-acesso-design.md`

## Global Constraints

- Sem TypeScript (JavaScript puro), conforme `CLAUDE.md`.
- `slugifyListId(valor)` deixa de ter um fallback escondido pra `"compartilhada"` — valor ausente, ou que normaliza pra uma string vazia, retorna `null`. Qualquer chamador precisa tratar `null` explicitamente, nunca presumir que o retorno é sempre uma string.
- Nenhum efeito em `page.jsx` assina um repositório ou chama `ensureDefaultCategories` antes de `checkListExists` confirmar que a lista existe — essa é a garantia central desta frente: nenhum `listId` chutado por um bot ganha estrutura nova.
- `database.rules.json` **não muda** nesta frente — a proteção é o token forte + a tela de fallback, não uma regra nova (decisão já fechada na spec, seções "Non-goals"/"Approaches", Abordagem B descartada).
- O `<h1>Lista compartilhada</h1>` em `page.jsx` é só texto de interface (nome de exibição), não o valor do `listId` — não faz parte do literal `"compartilhada"` que esta frente remove, e não deve ser alterado.
- Scripts em `scripts/` usam extensão `.mjs` e rodam via `node`, fora do bundle do Next.js — mesma convenção do `scripts/seed-emulador-diagnostico.mjs` já existente.
- **Restrição de ambiente descoberta no pré-voo deste plano, importante pra quem for implementar:** o `package.json` da raiz do projeto não declara `"type": "module"`. Dentro do Next.js e do Vitest isso não importa (os dois têm bundler/transform próprios que entendem `export`/`import` em qualquer arquivo `.js`), mas um script rodado com `node` puro (fora desses dois) segue as regras nativas do Node — e por elas, um arquivo `.js` sem `"type": "module"` no `package.json` mais próximo é tratado como CommonJS. Como `src/lib/*.js` usa sintaxe `export`/`import` (ESM), **um script `.mjs` em `scripts/` não pode importar nada de `src/lib`** — quebraria em tempo de execução (ainda que `node --check` não detecte isso, por só validar sintaxe do próprio arquivo, sem seguir imports). Por isso `scripts/migrar-list-id.mjs` (Task 6) é autocontido, com sua própria versão pequena da lógica de resumo/cópia, em vez de reaproveitar `listRepository.js`. Isso não vale pra scripts importando de outro script (`.mjs` importando `.mjs`, Task 7/8) — a extensão `.mjs` já basta pra forçar ESM dos dois lados, sem depender do `package.json`.
- **Decisão do builder:** `migrar-list-id.mjs` usa o SDK cliente do Firebase (`firebase/database`) direto, em vez de `fetch` bruto contra a REST como a spec sugeria como opção no "O que fica pro builder decidir" — o ponto da spec era evitar o Admin SDK (que exigiria credencial de serviço), e o SDK cliente já é "o mesmo canal público que o app usa" (mesmo padrão do `seed-emulador-diagnostico.mjs`). Já `scripts/backup-lista-compras.mjs` (Task 8), que roda dentro de uma GitHub Action, usa `fetch` puro contra a REST — ali faz sentido não trazer a dependência inteira do SDK só pra uma leitura, e não há o problema de import acima porque não importa nada de `src/lib`.
- `scripts/migrar-list-id.mjs` e `scripts/backup-lista-compras.mjs` tocam o banco de produção real (ou um repositório GitHub real) quando executados de verdade. **Nenhum dos dois deve ser rodado contra produção por um subagente autônomo** — a execução real é manual, com o Arthur presente (Task 9), seguindo a regra geral do projeto de confirmação explícita antes de qualquer ação em dado real de produção.
- Esta frente só constrói as peças **reaproveitáveis** pra uma 2ª família nascer com token forte + marcador desde o primeiro dia (`markListAsCreated`) — a criação do projeto Firebase dela e o deploy em si são da frente separada "Distribuição+PWA", fora de escopo aqui.
- Testes de repositório (`listRepository.test.js`) rodam contra o emulador Firebase (`127.0.0.1:9000`) — confirmar que `npm run emulators` está de pé antes.
- `npx vitest run` na suíte inteira trava neste ambiente (peculiaridade do harness, não teste quebrado) — rodar em lotes de ≤6 arquivos.
- CSS Modules por componente (`Nome.module.css`), seguindo o padrão já usado (`BottomNav.module.css`, etc.). Layout exato da tela de fallback segue `docs/superpowers/specs/2026-07-19-lista-compras-design-visual.md` (e a emenda de 2026-07-22) — deixado pro builder dentro desse sistema.

## Review Focus

- `listId` presente na URL mas correspondente a uma lista real sem o marcador (lista criada antes desta feature, ou um bot chutando uma string qualquer) — tem que cair na tela de "não existe", sem travar nem criar nada. (Task 5)
- Enquanto a checagem de existência ainda não respondeu, o app não pode mostrar nem o conteúdo real nem a tela de erro — precisa de um estado de "carregando" distinto, pra não dar um flash da tela errada. (Task 5)
- Entrada de URL inválida ou só com caracteres especiais (`?list=%20%20%20`, `?list=???`) não pode sobrar como string vazia que colide silenciosamente com a lista de outra pessoa — tem que normalizar pra `null` e cair no mesmo caminho de "sem listId". (Task 3)
- Falha de rede/permissão ao checar `checkListExists` (Firebase fora do ar) não pode ser confundida com "lista não existe" — a família real não pode ver essa mensagem errada só porque a internet caiu. (Task 5)
- Rodar o script de migração duas vezes (por engano, ou numa tentativa anterior que falhou no meio) não pode sobrescrever silenciosamente uma lista nova que já tem dados — precisa falhar alto e exigir conferência manual antes de gravar. (Task 6)

---

## Task 1: `dbPaths.js` — `listMetaPath`

**Files:**
- Modify: `src/lib/dbPaths.js`
- Modify: `src/lib/dbPaths.test.js`

**Interfaces:**
- Produces: `listMetaPath(listId)` → `shopping-lists/{listId}/meta`. Usado por `listRepository.js` (Task 2).

- [ ] **Step 1: Escrever o teste que falha**

Em `src/lib/dbPaths.test.js`, adicionar `listMetaPath` ao import existente e acrescentar:

```js
describe("listMetaPath", () => {
  it("monta o caminho do metadado da lista a partir do listId", () => {
    expect(listMetaPath("compartilhada")).toBe("shopping-lists/compartilhada/meta");
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/dbPaths.test.js`
Expected: FAIL — `listMetaPath` não existe ainda (erro de import).

- [ ] **Step 3: Implementar `listMetaPath`**

Em `src/lib/dbPaths.js`, acrescentar:

```js
export function listMetaPath(listId) {
  return `shopping-lists/${listId}/meta`;
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/dbPaths.test.js`
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add src/lib/dbPaths.js src/lib/dbPaths.test.js
git commit -m "feat: adiciona listMetaPath em dbPaths.js"
```

---

## Task 2: `listRepository.js` — `checkListExists` e `markListAsCreated`

**Files:**
- Create: `src/lib/listRepository.js`
- Create: `src/lib/listRepository.test.js`

**Interfaces:**
- Consumes: `listMetaPath` (Task 1).
- Produces: `checkListExists(database, listId)` → `Promise<boolean>` (true só se `meta/criadoEm` existir); `markListAsCreated(database, listId)` → `Promise<void>`, grava `meta/criadoEm` só se ainda não existir (idempotente). Usados por `page.jsx` (Task 5).

- [ ] **Step 1: Confirmar que o emulador está rodando**

Run: `netstat -ano | grep :9000` (Git Bash) — se não retornar nada, rodar `npm run emulators` em outro terminal e esperar a porta aparecer.

- [ ] **Step 2: Escrever os testes que falham**

Criar `src/lib/listRepository.test.js`:

```js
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
```

- [ ] **Step 3: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/listRepository.test.js`
Expected: FAIL — `listRepository.js` não existe ainda.

- [ ] **Step 4: Implementar `checkListExists` e `markListAsCreated`**

Criar `src/lib/listRepository.js`:

```js
import { ref, get, set } from "firebase/database";
import { listMetaPath } from "./dbPaths";

export async function checkListExists(database, listId) {
  const snapshot = await get(ref(database, `${listMetaPath(listId)}/criadoEm`));
  return snapshot.exists();
}

export async function markListAsCreated(database, listId) {
  const criadoEmRef = ref(database, `${listMetaPath(listId)}/criadoEm`);
  const snapshot = await get(criadoEmRef);
  if (snapshot.exists()) return;
  await set(criadoEmRef, Date.now());
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/listRepository.test.js`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/lib/listRepository.js src/lib/listRepository.test.js
git commit -m "feat: adiciona checkListExists e markListAsCreated em listRepository.js"
```

---

## Task 3: `slugifyListId` sem fallback escondido pra "compartilhada"

**Files:**
- Modify: `src/lib/itemHelpers.js`
- Modify: `src/lib/itemHelpers.test.js`

**Interfaces:**
- Produces: `slugifyListId(value)` → `string | null`. Valor vazio, ausente, ou que normaliza pra string vazia retorna `null` (em vez do literal `"compartilhada"`). Consumido por `page.jsx` (Task 5).

- [ ] **Step 1: Escrever os testes que falham**

Em `src/lib/itemHelpers.test.js`, substituir o bloco `describe("slugifyListId", ...)` existente por:

```js
describe("slugifyListId", () => {
  it("normaliza acentos e espaços", () => {
    expect(slugifyListId("Lista da Família")).toBe("lista-da-familia");
  });

  it("retorna null pra valor vazio ou ausente, em vez de um padrão adivinhável", () => {
    expect(slugifyListId("")).toBeNull();
    expect(slugifyListId(null)).toBeNull();
    expect(slugifyListId(undefined)).toBeNull();
  });

  it("retorna null quando a normalização zera o valor (ex.: só caracteres inválidos)", () => {
    expect(slugifyListId("???")).toBeNull();
    expect(slugifyListId("   ")).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/itemHelpers.test.js`
Expected: FAIL — os dois novos testes esperam `null`, o código ainda devolve `"compartilhada"`.

- [ ] **Step 3: Remover o fallback de `slugifyListId`**

Em `src/lib/itemHelpers.js`, substituir a função `slugifyListId` por:

```js
export function slugifyListId(value) {
  const normalizado = String(value || "")
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalizado || null;
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/itemHelpers.test.js`
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add src/lib/itemHelpers.js src/lib/itemHelpers.test.js
git commit -m "fix: slugifyListId retorna null em vez do literal 'compartilhada'"
```

---

## Task 4: Componente `ListaNaoEncontrada`

**Files:**
- Create: `src/components/ListaNaoEncontrada.jsx`
- Create: `src/components/ListaNaoEncontrada.module.css`
- Create: `src/components/ListaNaoEncontrada.test.jsx`

**Interfaces:**
- Produces: `ListaNaoEncontrada()` — componente sem props, renderiza um heading "Essa lista não existe" e o texto "Peça o link certo pra quem te convidou.". Usado por `page.jsx` (Task 5).

- [ ] **Step 1: Escrever o teste que falha**

Criar `src/components/ListaNaoEncontrada.test.jsx`:

```jsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ListaNaoEncontrada } from "./ListaNaoEncontrada";

describe("ListaNaoEncontrada", () => {
  it("mostra a mensagem de lista não encontrada, sem nenhum dado real", () => {
    render(<ListaNaoEncontrada />);

    expect(screen.getByRole("heading", { name: /essa lista não existe/i })).toBeInTheDocument();
    expect(screen.getByText(/peça o link certo pra quem te convidou/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/ListaNaoEncontrada.test.jsx`
Expected: FAIL — o componente não existe ainda.

- [ ] **Step 3: Implementar `ListaNaoEncontrada`**

Criar `src/components/ListaNaoEncontrada.jsx`:

```jsx
import styles from "./ListaNaoEncontrada.module.css";

export function ListaNaoEncontrada() {
  return (
    <main className={styles.container}>
      <h1>Essa lista não existe</h1>
      <p>Peça o link certo pra quem te convidou.</p>
    </main>
  );
}
```

Criar `src/components/ListaNaoEncontrada.module.css` com um layout simples, centralizado, seguindo os tokens de cor/tipografia do sistema visual (`docs/superpowers/specs/2026-07-19-lista-compras-design-visual.md`) — exato a critério do builder, sem mostrar nenhum dado dinâmico.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/ListaNaoEncontrada.test.jsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/ListaNaoEncontrada.jsx src/components/ListaNaoEncontrada.module.css src/components/ListaNaoEncontrada.test.jsx
git commit -m "feat: adiciona tela de fallback ListaNaoEncontrada"
```

---

## Task 5: Resolver o `listId` e checar existência antes de renderizar `page.jsx`

**Files:**
- Modify: `src/app/page.jsx`
- Modify: `src/app/page.test.jsx`

**Interfaces:**
- Consumes: `slugifyListId` (Task 3), `checkListExists` (Task 2), `ListaNaoEncontrada` (Task 4).

- [ ] **Step 1: Atualizar os mocks de `page.test.jsx` pra simular um listId real por padrão**

Substituir:

```js
// next/navigation: listId cai no default "compartilhada".
vi.mock("next/navigation", () => ({
  useSearchParams: () => ({ get: () => null })
}));
```

por:

```js
// next/navigation: por padrão simula ?list=lista-teste; os testes da seção
// "resolução de listId" sobrescrevem mockSearchParamsGet pra simular
// ausência de parâmetro.
let mockSearchParamsGet = () => "lista-teste";
vi.mock("next/navigation", () => ({
  useSearchParams: () => ({ get: (...args) => mockSearchParamsGet(...args) })
}));
```

Logo antes de `import Page from "./page";`, acrescentar um mock novo pra `listRepository`:

```js
// listRepository: por padrão resolve que a lista existe; os testes da seção
// "resolução de listId" sobrescrevem mockCheckListExists.
let mockCheckListExists = () => Promise.resolve(true);
vi.mock("../lib/listRepository", () => ({
  checkListExists: (...args) => mockCheckListExists(...args)
}));
```

- [ ] **Step 2: Acrescentar um helper de render que espera a checagem resolver, e resetar os mocks a cada teste**

Depois da função `empurrarItems`, acrescentar:

```js
async function renderPagina() {
  render(<Page />);
  await waitFor(() => expect(screen.queryByText(/carregando/i)).not.toBeInTheDocument());
}

beforeEach(() => {
  mockSearchParamsGet = () => "lista-teste";
  mockCheckListExists = () => Promise.resolve(true);
});
```

- [ ] **Step 3: Trocar todo `render(<Page />);` por `await renderPagina();`, e todo `"compartilhada"` por `"lista-teste"`, nos testes já existentes**

São 8 ocorrências de `render(<Page />);` (uma por `it`) e 6 ocorrências do literal `"compartilhada"` em asserções (`setItemPurchased`, `updateItemDetails`, `archiveCompra`) espalhadas pelos `describe` já existentes no arquivo — trocar cada uma.

- [ ] **Step 4: Escrever os testes novos que falham, pra cobrir o Review Focus**

Ao final do arquivo, acrescentar:

```js
describe("Page — resolução de listId antes de mostrar qualquer conteúdo", () => {
  it("sem ?list= na URL mostra a tela de lista não encontrada, sem assinar nenhum repositório", async () => {
    mockSearchParamsGet = () => null;
    render(<Page />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /essa lista não existe/i })).toBeInTheDocument();
    });
    expect(screen.queryByLabelText(/nome do item/i)).not.toBeInTheDocument();
  });

  it("checkListExists resolvendo false mostra a tela de lista não encontrada", async () => {
    mockCheckListExists = () => Promise.resolve(false);
    render(<Page />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /essa lista não existe/i })).toBeInTheDocument();
    });
  });

  it("checkListExists rejeitando mostra mensagem de erro, não a tela de não encontrada", async () => {
    mockCheckListExists = () => Promise.reject(new Error("rede fora"));
    render(<Page />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/não consegui verificar/i);
    });
    expect(screen.queryByRole("heading", { name: /essa lista não existe/i })).not.toBeInTheDocument();
  });

  it("enquanto verifica, mostra 'Carregando...' e não mostra o formulário nem a tela de erro", () => {
    mockCheckListExists = () => new Promise(() => {});
    render(<Page />);

    expect(screen.getByText(/carregando/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/nome do item/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /essa lista não existe/i })).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 5: Rodar e confirmar que falha**

Run: `npx vitest run src/app/page.test.jsx`
Expected: FAIL — `page.jsx` ainda não resolve `listId` como `null`, não importa `checkListExists`, e não tem os três estados novos.

- [ ] **Step 6: Implementar a resolução de `listId` e o estado de existência em `page.jsx`**

Acrescentar os imports:

```js
import { checkListExists } from "../lib/listRepository";
import { ListaNaoEncontrada } from "../components/ListaNaoEncontrada";
```

Substituir:

```js
const listId = slugifyListId(searchParams.get("list") || "compartilhada");
```

por:

```js
const rawListId = searchParams.get("list");
const listId = rawListId ? slugifyListId(rawListId) : null;
```

Acrescentar o estado novo junto aos `useState` já existentes:

```js
const [status, setStatus] = useState("verificando"); // "verificando" | "encontrada" | "nao-encontrada" | "erro"
```

Substituir o primeiro `useEffect` (o que hoje só chama `ensureDefaultCategories`) por dois efeitos:

```js
useEffect(() => {
  if (!listId) {
    setStatus("nao-encontrada");
    return;
  }

  let cancelado = false;
  setStatus("verificando");
  const database = getFirebaseDatabase();

  checkListExists(database, listId)
    .then((existe) => {
      if (!cancelado) setStatus(existe ? "encontrada" : "nao-encontrada");
    })
    .catch(() => {
      if (!cancelado) setStatus("erro");
    });

  return () => {
    cancelado = true;
  };
}, [listId]);

useEffect(() => {
  if (status !== "encontrada") return;
  const database = getFirebaseDatabase();
  ensureDefaultCategories(database, listId);
}, [listId, status]);
```

No `useEffect` seguinte (o bloco com as quatro `subscribeTo*`), acrescentar a guarda de `status` no topo e `status` no array de dependências — a assinatura da função não muda, só a primeira linha do corpo e o array final:

```js
useEffect(() => {
  if (status !== "encontrada") return;
  const database = getFirebaseDatabase();

  // ... resto do corpo do efeito permanece idêntico ...

}, [listId, status]);
```

Por fim, logo antes do `return (<main className="app">`, acrescentar:

```js
if (status === "verificando") {
  return <p>Carregando...</p>;
}

if (status === "nao-encontrada") {
  return <ListaNaoEncontrada />;
}

if (status === "erro") {
  return <p role="alert">Não consegui verificar essa lista agora. Confira sua conexão e recarregue a página.</p>;
}
```

- [ ] **Step 7: Rodar e confirmar que passa**

Run: `npx vitest run src/app/page.test.jsx`
Expected: PASS em todos os testes (os já existentes, adaptados, e os quatro novos).

- [ ] **Step 8: Rodar a suíte inteira em lotes pra garantir que nada mais quebrou**

Run: `npx vitest run src/lib src/components src/app` (ou em lotes de ≤6 arquivos, conforme a nota de infra do projeto).
Expected: PASS em tudo.

- [ ] **Step 9: Commit**

```bash
git add src/app/page.jsx src/app/page.test.jsx
git commit -m "feat: page.jsx checa existência da lista antes de mostrar qualquer conteúdo"
```

---

## Task 6: Script `scripts/migrar-list-id.mjs`

**Files:**
- Create: `scripts/migrar-list-id.mjs`

**Interfaces:**
- Nenhuma — autocontido de propósito (ver Global Constraints sobre a restrição de ESM/CommonJS entre `scripts/` e `src/lib`).

- [ ] **Step 1: Criar o script**

```js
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

  await set(ref(database, `shopping-lists/${listIdNovo}`), antigoSnapshot.val());
  await set(ref(database, `shopping-lists/${listIdNovo}/meta/criadoEm`), Date.now());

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
```

- [ ] **Step 2: Verificar que o arquivo não tem erro de sintaxe**

Run: `node --check scripts/migrar-list-id.mjs`
Expected: sem saída (sucesso) — este comando só verifica sintaxe do próprio arquivo, não resolve imports nem conecta em nenhum banco.

- [ ] **Step 3: Commit**

```bash
git add scripts/migrar-list-id.mjs
git commit -m "feat: adiciona script de migração de listId (dry-run por padrão)"
```

---

## Task 7: `scripts/backupHelpers.mjs` — retenção de backups

**Files:**
- Create: `scripts/backupHelpers.mjs`
- Create: `scripts/backupHelpers.test.mjs`

**Interfaces:**
- Produces: `arquivosParaRemover(nomesArquivos, manter = 30)` → `string[]`, lista (ordenada, mais antigos primeiro) dos arquivos que excedem a quantidade a manter. Usado por `scripts/backup-lista-compras.mjs` (Task 8).

- [ ] **Step 1: Escrever os testes que falham**

Criar `scripts/backupHelpers.test.mjs`:

```js
import { describe, it, expect } from "vitest";
import { arquivosParaRemover } from "./backupHelpers.mjs";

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
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run scripts/backupHelpers.test.mjs`
Expected: FAIL — `backupHelpers.mjs` não existe ainda.

- [ ] **Step 3: Implementar `arquivosParaRemover`**

Criar `scripts/backupHelpers.mjs`:

```js
// scripts/backupHelpers.mjs
//
// Nomes de arquivo no formato YYYY-MM-DD.json ordenam cronologicamente
// como string, então um sort() simples já coloca os mais antigos primeiro.
export function arquivosParaRemover(nomesArquivos, manter = 30) {
  const ordenados = [...nomesArquivos].sort();
  if (ordenados.length <= manter) return [];
  return ordenados.slice(0, ordenados.length - manter);
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run scripts/backupHelpers.test.mjs`
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add scripts/backupHelpers.mjs scripts/backupHelpers.test.mjs
git commit -m "feat: adiciona lógica de retenção de backups (arquivosParaRemover)"
```

---

## Task 8: Backup diário via GitHub Action

**Files:**
- Create: `scripts/backup-lista-compras.mjs`
- Create: `.github/workflows/backup-lista-compras.yml`

**Interfaces:**
- Consumes: `arquivosParaRemover` (Task 7).

**Nota:** este script só funciona com segredos reais de uma GitHub Action (URL do Firebase, listId, repositório e token de backup) — não tem teste automatizado contra dado real, mesma situação já aceita no projeto pra scripts operacionais (ex.: o toast de reciclagem, verificado manualmente). A única lógica pura dele (retenção) já foi testada na Task 7. A verificação real acontece na Task 9, disparando a Action manualmente (`workflow_dispatch`) depois que os segredos existirem.

- [ ] **Step 1: Criar o script de backup**

```js
// scripts/backup-lista-compras.mjs
//
// Rodado pela GitHub Action .github/workflows/backup-lista-compras.yml,
// uma vez por dia. Lê shopping-lists/<listId exato> (nunca o nó pai — uma
// leitura rasa em shopping-lists.json é negada pelas regras, ver
// docs/superpowers/specs/2026-11-30-lista-compras-seguranca-acesso-design.md,
// seção C) e commita num repositório GitHub privado SEPARADO do código,
// dedicado só a backups.
//
// Variáveis de ambiente obrigatórias (Secrets da Action):
//   BACKUP_DATABASE_URL  — databaseURL do Firebase (ex.: https://<projeto>-default-rtdb.firebaseio.com)
//   BACKUP_LIST_ID       — o listId (token forte) a ser copiado
//   BACKUP_REPO          — "owner/repo" do repositório privado de backups
//   BACKUP_REPO_TOKEN    — Personal Access Token com permissão de escrita nesse repositório
//
// Uso: node scripts/backup-lista-compras.mjs

import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { arquivosParaRemover } from "./backupHelpers.mjs";

const { BACKUP_DATABASE_URL, BACKUP_LIST_ID, BACKUP_REPO, BACKUP_REPO_TOKEN } = process.env;

for (const [nome, valor] of Object.entries({ BACKUP_DATABASE_URL, BACKUP_LIST_ID, BACKUP_REPO, BACKUP_REPO_TOKEN })) {
  if (!valor) throw new Error(`Variável de ambiente ${nome} não definida.`);
}

function run(comando, opcoes) {
  execSync(comando, { stdio: "inherit", ...opcoes });
}

async function main() {
  const resposta = await fetch(`${BACKUP_DATABASE_URL}/shopping-lists/${BACKUP_LIST_ID}.json`);
  if (!resposta.ok) throw new Error(`Leitura do Firebase falhou: HTTP ${resposta.status}`);
  const dados = await resposta.text();

  const pastaRepo = "backup-repo-clone";
  run(`git clone https://x-access-token:${BACKUP_REPO_TOKEN}@github.com/${BACKUP_REPO}.git ${pastaRepo}`);

  mkdirSync(`${pastaRepo}/backups`, { recursive: true });
  const hoje = new Date().toISOString().slice(0, 10);
  writeFileSync(`${pastaRepo}/backups/${hoje}.json`, dados);

  const arquivos = readdirSync(`${pastaRepo}/backups`);
  for (const arquivo of arquivosParaRemover(arquivos, 30)) {
    rmSync(`${pastaRepo}/backups/${arquivo}`);
  }

  run("git add -A", { cwd: pastaRepo });
  run(`git -c user.email="backup@lista-compras" -c user.name="Backup Lista de Compras" commit -m "backup ${hoje}" --allow-empty`, {
    cwd: pastaRepo
  });
  run("git push", { cwd: pastaRepo });

  console.log(`Backup de ${hoje} salvo em ${BACKUP_REPO}/backups/${hoje}.json`);
}

main().catch((err) => {
  console.error("Backup falhou:", err);
  process.exit(1);
});
```

- [ ] **Step 2: Verificar que o arquivo não tem erro de sintaxe**

Run: `node --check scripts/backup-lista-compras.mjs`
Expected: sem saída (sucesso).

- [ ] **Step 3: Criar o workflow**

Criar `.github/workflows/backup-lista-compras.yml`:

```yaml
name: Backup diário da lista de compras

on:
  schedule:
    - cron: "0 7 * * *"
  workflow_dispatch: {}

jobs:
  backup:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          sparse-checkout: |
            scripts/backup-lista-compras.mjs
            scripts/backupHelpers.mjs
          sparse-checkout-cone-mode: false
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: node scripts/backup-lista-compras.mjs
        env:
          BACKUP_DATABASE_URL: ${{ secrets.BACKUP_DATABASE_URL }}
          BACKUP_LIST_ID: ${{ secrets.BACKUP_LIST_ID }}
          BACKUP_REPO: ${{ secrets.BACKUP_REPO }}
          BACKUP_REPO_TOKEN: ${{ secrets.BACKUP_REPO_TOKEN }}
```

- [ ] **Step 4: Commit**

```bash
git add scripts/backup-lista-compras.mjs .github/workflows/backup-lista-compras.yml
git commit -m "feat: adiciona backup diário via GitHub Action"
```

---

## Task 9: Execução real (manual, com o Arthur) — migração + ativação do backup

**Não deve ser disparada por um subagente autônomo.** Esta é uma sequência de ações manuais, feitas pelo Arthur com o Claude ao lado, tocando o banco de produção real da família e criando recursos fora deste repositório (repositório de backup, token, secrets). Nenhum passo aqui é "código a revisar" — é um checklist operacional.

- [x] **Passo 1:** Gerar o token novo (string aleatória ≥16 caracteres — ex.: `node -e "console.log(crypto.randomUUID())"`). **Concluído em 2026-12-02** — token gerado: `TOKEN-EXEMPLO-FAMILIA-A`.
- [x] **Passo 2:** Rodar `scripts/migrar-list-id.mjs` em modo dry-run (sem `--executar`) contra produção, apontando `FIREBASE_DATABASE_URL` pro banco real, e revisar os números com o Arthur. **Concluído em 2026-12-02** — `compartilhada`: 308 itens / 3 categorias / 7 tags / 77 compras; destino novo vazio (esperado).
- [x] **Passo 3:** Rodar com `--executar`. Conferir manualmente que as contagens bateram (o script já compara e avisa). **Concluído em 2026-12-02** — contagens bateram 100% (308/3/7/77 nos dois lados).
- [x] **Passo 4:** Trocar o link enviado à família pelo novo (`<url>/?list=<token-novo>`); confirmar que cada pessoa consegue abrir e ver os itens dela. **Concluído em 2026-12-02** — domínio `https://app-familia-a.netlify.app`; Arthur e o resto da família confirmaram, cada um vendo a lista certa pelo link novo.
- [x] **Passo 5:** Só depois de confirmado que todos já usam o link novo, remover `shopping-lists/compartilhada` — recomendado fazer isso direto no Firebase Console (ação manual, visual, com confirmação), não por script, por ser destrutivo e único. **Concluído em 2026-12-02** — removido pelo Arthur no Firebase Console. Checagem read-only pós-exclusão confirmou: `compartilhada` não existe mais (0 em tudo); token novo continua com 308/3/7/77 intactos. **Achado relevante, não um bug:** o link antigo com `?list=compartilhada` já tinha parado de funcionar *antes* dessa exclusão — porque `checkListExists` (Task 2) verifica o marcador `meta/criadoEm`, e a lista legada `compartilhada` nunca recebeu esse marcador (ela existe desde antes dessa feature). Ou seja, o deploy do código novo já havia fechado o acesso por `compartilhada` no momento em que foi publicado, mesmo com o nó ainda fisicamente presente no banco — a exclusão manual foi só a limpeza final, não o que de fato bloqueou o acesso.
- [x] **Passo 6:** Criar o repositório GitHub privado dedicado a backups (ação do Arthur). **Concluído em 2026-12-02** — repositório criado: `arthurvasques-maker/lista-compras-backups` (privado, sem README).
- [x] **Passo 7:** Gerar um Personal Access Token com escrita nesse repositório, e cadastrar os 4 secrets (`BACKUP_DATABASE_URL`, `BACKUP_LIST_ID` = token novo, `BACKUP_REPO`, `BACKUP_REPO_TOKEN`) no repositório do código. **Concluído em 2026-12-03** — na primeira tentativa a Action falhou (`Variável de ambiente BACKUP_DATABASE_URL não definida`); causa real não confirmada em detalhe (provável aba/local errado no GitHub), corrigido recadastrando os 4 secrets com os nomes exatos na aba "Secrets" (não "Variables") do repositório do código.
- [x] **Passo 8:** Disparar a Action manualmente (`workflow_dispatch`) e confirmar que o arquivo de backup do dia apareceu no repositório de backups. **Concluído em 2026-12-03** — após o fix do Passo 7, a Action rodou verde. Verificado por clone direto do repositório de backup (credencial já salva na máquina do Arthur): `backups/2026-12-03.json` presente, 63475 bytes, conteúdo real (categorias, compras, etc.) consistente com a lista migrada.
- [x] **Passo 9:** Atualizar `CLAUDE.md` e os espelhos no Obsidian marcando esta frente (Segurança de acesso) como concluída, com a data e o resultado. **Concluído em 2026-12-03 — ver abaixo.**

## Task 9 — FECHADA em 2026-12-03

Todos os 9 passos concluídos com o Arthur presente em cada etapa. Resultado: `listId` forte em produção (`TOKEN-EXEMPLO-FAMILIA-A`), `"compartilhada"` removida do banco, backup diário automático validado de ponta a ponta. **Frente "Segurança de Acesso" (1ª das 4 decididas em 2026-11-30) está CONCLUÍDA.** Próxima da fila: "UX core".

**Decisão tomada em 2026-12-02 (durante o Passo 6):** o repositório de backup (`arthurvasques-maker/lista-compras-backups`) será **compartilhado** entre a família original e a 2ª família (ainda não existente), em vez de um repositório por família. Avaliado via discussão de trade-offs (não `anthropic-skills:decision-council` — decisão simples, resolvida direto com o Arthur): **Opção B escolhida — subpastas por família dentro do mesmo repo** (ex.: `backups/familia-1/<data>.json`, `backups/familia-2/<data>.json`), com a lógica de retenção (`arquivosParaRemover`) aplicada **por subpasta**, não globalmente — evita a colisão de nome de arquivo (hoje só `<data>.json`, sem identificar a família) e evita que "manter 30" vire efetivamente "~15 dias por família" se os arquivos das duas famílias ficassem misturados numa pasta só.

**Implementação do ajuste (Opção B) fica explicitamente adiada** pra quando a frente "Distribuição+PWA" criar o projeto Firebase e o deploy da 2ª família de fato — é código novo (mudança em `backup-lista-compras.mjs` pra receber a subpasta, e possivelmente o workflow do GitHub Actions pra rodar com dois conjuntos de secrets), e código novo segue TDD, não é pra resolver de passagem durante a execução manual da Task 9. **Enquanto isso não acontece, os Passos 7-9 abaixo configuram o backup só da família original**, escrevendo direto na raiz de `backups/` (sem subpasta ainda) — não é retrabalho: quando a Opção B for implementada, os arquivos já existentes na raiz continuam válidos como o histórico da família 1 antes da reorganização, e passam a opcionalmente ser movidos pra `backups/familia-1/` junto da mudança de código.
