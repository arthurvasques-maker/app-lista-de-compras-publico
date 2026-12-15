# Lista de Compras — Família: Porte do App Antigo + Valor/Categorias — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Portar o app de lista de compras da família (hoje um arquivo único `lista-compras.html` com Firebase Realtime Database) pra dentro de um projeto Next.js novo, preservando 100% do comportamento atual, e adicionar três campos novos aos itens: `categoria` (mercado/farmácia), `valorEstimado` e `valorReal`.

**Architecture:** Aplicação Next.js (App Router) renderizada no navegador ("Client Component"), falando direto com o Firebase Realtime Database via SDK do Firebase (mesma abordagem do arquivo antigo — sem servidor/API própria nessa fase, porque não há login nem Firestore ainda). Usa o **mesmo projeto Firebase** (`projeto-firebase-familia-a`) que a família já usa, pra não perder o histórico real.

**Tech Stack:** Next.js 14 (App Router), React 18, Firebase JS SDK v10 (Realtime Database), JavaScript puro (sem TypeScript — mantendo simples igual ao código antigo, sem adicionar uma linguagem nova nesta fase). Testes: Vitest + React Testing Library, com o **Firebase Local Emulator Suite** pra nunca testar contra o banco de produção real da família.

> **O que é o Firebase Local Emulator Suite?** É uma cópia do Firebase que roda na sua própria máquina, fingindo ser o banco de dados de verdade — assim os testes escrevem/leem/apagam dados nessa cópia local, nunca no banco real que sua família usa. Instalado via `firebase-tools` (ferramenta de linha de comando do Firebase).

## Global Constraints

- Design visual definido e aprovado (decidido via skill `frontend-design`, doc completo em `docs/superpowers/specs/2026-07-19-lista-compras-design-visual.md`): paleta "feira & farmácia" (creme/verde no claro, quase-preto no escuro via `prefers-color-scheme`), tipografia Poppins (nomes/rótulos) + Space Mono (só no selo de preço), quantidade sempre em destaque (negrito, cor de acento), preço sempre no selo âmbar com texto quase preto. Já aplicado no CSS/JSX de todas as tasks abaixo — não é preciso redecidir isso, só seguir o que já está escrito.
- Nunca reescrever a lógica do zero — portar a lógica de `C:\Users\Arthur\Desktop\ESTUDO PROGRAMNG\lista-compras.html`, preservando todo o comportamento observado (indicador de conexão, edição inline, ordenação, histórico por mês, toasts de feedback).
- Mesma configuração do Firebase do arquivo antigo (projeto `projeto-firebase-familia-a`), sem criar um projeto novo.
- Sem login, acesso por link (`?list=...`), igual a hoje — nenhuma mudança nesse modelo nesta fase.
- Nunca testar contra o banco de produção real — todo teste automatizado roda contra o Firebase Emulator local.
- Antes de qualquer mudança que toque o banco real (Tasks 1 e 10), avisar e confirmar com o Arthur antes de agir — é o banco que a família usa todo dia.
- Sem TypeScript nesta fase — JavaScript puro, consistente com o código antigo.

---

## Task 1: Backup dos dados reais e correção das regras de segurança do Firebase (ação manual, guiada)

Esta tarefa não escreve código — é uma ação de segurança que precisa ser feita antes de tocar em qualquer coisa, porque as regras atuais do banco (`{"read": true, "write": true}`) permitem que qualquer pessoa na internet leia ou apague os dados reais da família.

**Arquivos:** nenhum (ação feita no Firebase Console, fora do repositório).

- [ ] **Passo 1: Exportar um backup dos dados atuais**

No [Firebase Console](https://console.firebase.google.com/), abrir o projeto `projeto-firebase-familia-a` → **Realtime Database** → menu de três pontinhos no topo → **Export JSON**. Salvar esse arquivo em `E:\Projeto\backups\projeto-firebase-familia-a-2026-07-19.json` (criar a pasta `backups` se não existir). Esse arquivo é a cópia de segurança — se algo der errado depois, dá pra restaurar a partir dele.

- [ ] **Passo 2: Restringir as regras de segurança**

Ainda no Realtime Database, aba **Regras**, substituir o conteúdo atual por:

```json
{
  "rules": {
    "shopping-lists": {
      "$listId": {
        ".read": true,
        ".write": true,
        ".indexOn": ["createdAt"]
      }
    },
    ".read": false,
    ".write": false
  }
}
```

> **Por que ainda deixei `.read`/`.write: true` dentro de `shopping-lists/$listId`, e não travei tudo?** Porque a versão família continua sem login — quem tem o link precisa continuar conseguindo ler/escrever sem autenticação, isso não muda nesta fase. O que essa regra corrige é o problema real: hoje `.read`/`.write: true` está no **nível raiz** do banco, ou seja, vale pra absolutamente qualquer caminho, incluindo caminhos que nem existem ainda. Com essa mudança, só o caminho `shopping-lists/<id-da-lista>` fica acessível — alguém ainda pode acessar uma lista se souber o id dela (igual hoje, é o modelo por link), mas não pode mais escrever em qualquer parte aleatória do banco nem descobrir outras listas por acaso.

- [ ] **Passo 3: Confirmar que o app antigo continua funcionando**

Abrir https://glittering-biscuit-4b3571.netlify.app/?list=compartilhada no navegador, adicionar um item de teste, confirmar que aparece normalmente, depois remover esse item de teste. Isso confirma que a regra nova não quebrou o app em produção.

- [ ] **Passo 4: Avisar que este passo foi concluído antes de seguir pra Task 2**

Este é um checkpoint manual — confirme comigo que os passos 1-3 foram feitos antes de eu prosseguir com o código.

---

## Task 2: Scaffold do projeto Next.js + configuração do Firebase + emulador local

**Files:**
- Create: `E:\Projeto\package.json`
- Create: `E:\Projeto\next.config.mjs`
- Create: `E:\Projeto\.gitignore`
- Create: `E:\Projeto\.env.local`
- Create: `E:\Projeto\.env.local.example`
- Create: `E:\Projeto\firebase.json`
- Create: `E:\Projeto\.firebaserc`
- Create: `E:\Projeto\vitest.config.js`
- Create: `E:\Projeto\vitest.setup.js`
- Create: `E:\Projeto\src\lib\firebaseConfig.js`
- Create: `E:\Projeto\src\app\layout.jsx`
- Create: `E:\Projeto\src\app\globals.css`

**Interfaces:**
- Produces: `getFirebaseDatabase()` — função exportada de `src/lib/firebaseConfig.js`, usada por todas as tasks seguintes pra pegar a instância do banco (Realtime Database) já configurada.

- [ ] **Passo 1: Criar `package.json`**

```json
{
  "name": "lista-de-compras",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "test": "vitest run",
    "test:watch": "vitest",
    "emulators": "firebase emulators:start --only database"
  },
  "dependencies": {
    "next": "^14.2.5",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "firebase": "^10.12.4"
  },
  "devDependencies": {
    "vitest": "^1.6.0",
    "@vitejs/plugin-react": "^4.3.1",
    "@testing-library/react": "^16.0.0",
    "@testing-library/jest-dom": "^6.4.8",
    "@testing-library/user-event": "^14.5.2",
    "jsdom": "^24.1.1"
  }
}
```

> **O que é cada dependência nova?** `firebase` é o SDK (kit de ferramentas) do Firebase pro navegador. `vitest` roda os testes. `@testing-library/react` simula um usuário clicando/digitando nos componentes React pra testar como se fosse gente de verdade usando. `jsdom` finge ser um navegador dentro do terminal, pra rodar testes sem abrir o Chrome.

- [ ] **Passo 2: Instalar as dependências**

Run: `npm install`
Expected: instala tudo sem erro, cria a pasta `node_modules` e o `package-lock.json`.

- [ ] **Passo 3: Criar `next.config.mjs`**

```javascript
/** @type {import('next').NextConfig} */
const nextConfig = {};

export default nextConfig;
```

- [ ] **Passo 4: Criar `.gitignore`**

```
node_modules/
.next/
.env.local
backups/
```

- [ ] **Passo 5: Criar `.env.local.example` (modelo, vai pro git) e `.env.local` (valores reais, não vai pro git)**

`.env.local.example`:
```
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_DATABASE_URL=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
```

`.env.local` (valores reais, copiados do arquivo antigo `lista-compras.html`):
```
NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSyEXEMPLO0000000000000000000000
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=projeto-firebase-familia-a.firebaseapp.com
NEXT_PUBLIC_FIREBASE_DATABASE_URL=https://projeto-firebase-familia-a-default-rtdb.firebaseio.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=projeto-firebase-familia-a
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=projeto-firebase-familia-a.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=933068919603
NEXT_PUBLIC_FIREBASE_APP_ID=1:933068919603:web:e7ce7db571ee781742e446
```

> **Por que colocar isso num arquivo `.env.local` em vez de escrever direto no código, se não é um segredo?** Duas razões: (1) é mais fácil trocar entre o banco real e o emulador de teste sem mudar código; (2) é o jeito padrão do Next.js de configurar esse tipo de valor. O prefixo `NEXT_PUBLIC_` é obrigatório — sem ele, o Next.js não deixa esse valor chegar até o navegador.

- [ ] **Passo 6: Criar `firebase.json` (configuração do emulador)**

```json
{
  "database": {
    "rules": "database.rules.json"
  },
  "emulators": {
    "database": {
      "port": 9000
    },
    "ui": {
      "enabled": true,
      "port": 4000
    }
  }
}
```

- [ ] **Passo 7: Criar `database.rules.json` (mesma regra da Task 1, usada pelo emulador)**

```json
{
  "rules": {
    "shopping-lists": {
      "$listId": {
        ".read": true,
        ".write": true,
        ".indexOn": ["createdAt"]
      }
    },
    ".read": false,
    ".write": false
  }
}
```

- [ ] **Passo 8: Criar `.firebaserc`**

```json
{
  "projects": {
    "default": "projeto-firebase-familia-a"
  }
}
```

- [ ] **Passo 9: Criar `src/lib/firebaseConfig.js`**

```javascript
import { initializeApp, getApps } from "firebase/app";
import { getDatabase, connectDatabaseEmulator } from "firebase/database";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID
};

let cachedDatabase = null;

export function getFirebaseDatabase() {
  if (cachedDatabase) return cachedDatabase;

  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  cachedDatabase = getDatabase(app);

  if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR === "true") {
    connectDatabaseEmulator(cachedDatabase, "127.0.0.1", 9000);
  }

  return cachedDatabase;
}
```

> **O que é `getApps().length ? getApps()[0] : initializeApp(...)`?** O Firebase reclama se você tentar inicializar o app duas vezes (ex.: quando o React re-renderiza um componente). Essa linha diz "se já existe um app do Firebase iniciado, reaproveita ele; senão, cria um novo".

- [ ] **Passo 10: Criar `src/app/layout.jsx` (com as fontes Poppins + Space Mono via `next/font/google`)**

```jsx
import { Poppins, Space_Mono } from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-poppins"
});

const spaceMono = Space_Mono({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-space-mono"
});

export const metadata = {
  title: "Lista de Compras Compartilhada",
  description: "Lista de compras em tempo real da família"
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR" className={`${poppins.variable} ${spaceMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
```

> **O que é `next/font/google`?** É o jeito recomendado pelo Next.js de carregar fontes do Google Fonts — ele baixa a fonte durante o build e serve ela junto com o site (sem precisar de uma tag `<link>` separada indo buscar em outro servidor toda vez que a página abre). Isso deixa o carregamento mais rápido e evita a página "pular" enquanto a fonte carrega.

- [ ] **Passo 11: Criar `src/app/globals.css` (paleta e tipografia da direção "feira & farmácia", decidida na skill frontend-design)**

```css
:root {
  color-scheme: light;
  --bg: #fbf4e4;
  --surface: #ffffff;
  --text: #2a2a2a;
  --text-muted: #8a8472;
  --accent-mercado: #2f8f3b;
  --accent-mercado-on: #ffffff;
  --tab-inactive-bg: #eadfc4;
  --tab-inactive-text: #6b6350;
  --price-bg: #f2b705;
  --price-text: #221700;
  --quantity-accent: #1f6b28;
  --font-display: var(--font-poppins), ui-sans-serif, system-ui, sans-serif;
  --font-price: var(--font-space-mono), ui-monospace, monospace;
  --radius-lg: 12px;
  --radius-md: 10px;
}

@media (prefers-color-scheme: dark) {
  :root {
    color-scheme: dark;
    --bg: #121110;
    --surface: #1c1b18;
    --text: #edeae0;
    --text-muted: #8f8b85;
    --accent-mercado: #3fa34c;
    --accent-mercado-on: #0a1a0c;
    --tab-inactive-bg: #242322;
    --tab-inactive-text: #8f8b85;
    --price-bg: #f2b705;
    --price-text: #221700;
    --quantity-accent: #5fcb6e;
  }
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  min-height: 100vh;
  font-family: var(--font-display);
  background: var(--bg);
  color: var(--text);
}
```

> **Por que `--price-bg` e `--price-text` são os mesmos valores no claro e no escuro?** Foi uma escolha de design: o selo de preço em âmbar fica igual nos dois modos, funcionando quase como "a placa da loja acesa à noite" no modo escuro — o contraste dele contra qualquer um dos dois fundos já é alto o bastante.

> O CSS específico de cada componente (`.item-row`, botão de adicionar, abas) é adicionado junto de cada componente nas próximas tasks, todos usando essas variáveis — assim cada componente já nasce com o estilo final combinado.

- [ ] **Passo 12: Criar `vitest.config.js`**

```javascript
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.js"],
    globals: true
  }
});
```

- [ ] **Passo 13: Criar `vitest.setup.js`**

```javascript
import "@testing-library/jest-dom/vitest";
```

- [ ] **Passo 14: Rodar o projeto pra confirmar que sobe sem erro**

Run: `npm run dev`
Expected: servidor sobe em `http://localhost:3000`, sem erros no terminal (a página vai estar em branco ainda, isso é esperado — ainda não criamos `src/app/page.jsx`, vem na Task 9).

- [ ] **Passo 15: Commit**

```bash
git init
git add package.json next.config.mjs .gitignore .env.local.example firebase.json database.rules.json .firebaserc vitest.config.js vitest.setup.js src/lib/firebaseConfig.js src/app/layout.jsx src/app/globals.css
git commit -m "chore: scaffold do projeto Next.js com configuração do Firebase e ambiente de testes"
```

> Note que `.env.local` **não** entra no commit (está no `.gitignore`) — só o `.env.local.example` (sem valores reais) vai pro git.

---

## Task 3: Funções puras de normalização e formatação (portadas do código antigo)

**Files:**
- Create: `E:\Projeto\src\lib\itemHelpers.js`
- Test: `E:\Projeto\src\lib\itemHelpers.test.js`

**Interfaces:**
- Consumes: nada (funções puras, sem dependência externa).
- Produces: `normalizeText(value)`, `normalizeQuantity(value)`, `normalizeItem(id, value)`, `monthKeyFromTime(value)`, `formatMonthLabel(key)`, `formatDateTime(value)`, `slugifyListId(value)` — usadas pela Task 4 (itemsRepository) e pelos componentes das Tasks 5-8.

- [ ] **Passo 1: Escrever os testes que falham**

```javascript
import { describe, it, expect } from "vitest";
import {
  normalizeText,
  normalizeQuantity,
  normalizeItem,
  monthKeyFromTime,
  formatMonthLabel,
  slugifyListId
} from "./itemHelpers";

describe("normalizeText", () => {
  it("remove espaços extras e nas pontas", () => {
    expect(normalizeText("  arroz   integral  ")).toBe("arroz integral");
  });

  it("retorna string vazia pra valores nulos", () => {
    expect(normalizeText(null)).toBe("");
    expect(normalizeText(undefined)).toBe("");
  });
});

describe("normalizeQuantity", () => {
  it("usa 1 como padrão quando inválido", () => {
    expect(normalizeQuantity("abc")).toBe(1);
    expect(normalizeQuantity(0)).toBe(1);
    expect(normalizeQuantity(-5)).toBe(1);
  });

  it("limita o máximo em 999", () => {
    expect(normalizeQuantity(5000)).toBe(999);
  });

  it("aceita valor válido", () => {
    expect(normalizeQuantity("7")).toBe(7);
  });
});

describe("normalizeItem", () => {
  it("preenche categoria padrão como mercado quando ausente", () => {
    const item = normalizeItem("abc123", { name: "Arroz", quantity: 2 });
    expect(item.categoria).toBe("mercado");
  });

  it("aceita categoria farmacia explícita", () => {
    const item = normalizeItem("abc123", { name: "Dipirona", quantity: 1, categoria: "farmacia" });
    expect(item.categoria).toBe("farmacia");
  });

  it("mantém valorEstimado e valorReal como null quando ausentes", () => {
    const item = normalizeItem("abc123", { name: "Arroz", quantity: 2 });
    expect(item.valorEstimado).toBeNull();
    expect(item.valorReal).toBeNull();
  });

  it("preserva valorEstimado e valorReal numéricos", () => {
    const item = normalizeItem("abc123", {
      name: "Arroz",
      quantity: 2,
      valorEstimado: 12.5,
      valorReal: 13.9
    });
    expect(item.valorEstimado).toBe(12.5);
    expect(item.valorReal).toBe(13.9);
  });
});

describe("monthKeyFromTime", () => {
  it("gera chave ano-mês", () => {
    const time = new Date(2026, 6, 19).getTime();
    expect(monthKeyFromTime(time)).toBe("2026-07");
  });
});

describe("formatMonthLabel", () => {
  it("formata o rótulo do mês em português", () => {
    expect(formatMonthLabel("2026-07")).toMatch(/julho/i);
  });
});

describe("slugifyListId", () => {
  it("normaliza acentos e espaços", () => {
    expect(slugifyListId("Lista da Família")).toBe("lista-da-familia");
  });

  it("usa 'compartilhada' como padrão pra valor vazio", () => {
    expect(slugifyListId("")).toBe("compartilhada");
  });
});
```

- [ ] **Passo 2: Rodar os testes e confirmar que falham**

Run: `npm test`
Expected: FALHA com erro tipo "Failed to resolve import ./itemHelpers" (o arquivo ainda não existe).

- [ ] **Passo 3: Implementar `src/lib/itemHelpers.js`**

```javascript
export function normalizeText(value) {
  return String(value ?? "").trim().replace(/\s+/g, " ");
}

export function normalizeQuantity(value) {
  const quantity = Number.parseInt(value, 10);
  if (!Number.isFinite(quantity) || quantity < 1) return 1;
  if (quantity > 999) return 999;
  return quantity;
}

export function normalizeValor(value) {
  if (value === null || value === undefined || value === "") return null;
  const valor = Number.parseFloat(value);
  return Number.isFinite(valor) ? valor : null;
}

export function normalizeCategoria(value) {
  return value === "farmacia" ? "farmacia" : "mercado";
}

export function normalizeItem(id, value) {
  return {
    id,
    name: normalizeText(value.name),
    quantity: normalizeQuantity(value.quantity ?? 1),
    categoria: normalizeCategoria(value.categoria),
    valorEstimado: normalizeValor(value.valorEstimado),
    valorReal: normalizeValor(value.valorReal),
    checked: Boolean(value.checked),
    createdAt: Number.isFinite(Number(value.createdAt)) ? Number(value.createdAt) : Date.now(),
    updatedAt: Number.isFinite(Number(value.updatedAt)) ? Number(value.updatedAt) : Date.now(),
    completedAt: Number.isFinite(Number(value.completedAt)) ? Number(value.completedAt) : null
  };
}

export function monthKeyFromTime(value) {
  const date = new Date(Number(value) || Date.now());
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function capitalize(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

export function formatMonthLabel(key) {
  const [year, month] = key.split("-");
  const date = new Date(Number(year), Number(month) - 1, 1);
  return capitalize(date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }));
}

export function formatDateTime(value) {
  const date = new Date(Number(value) || Date.now());
  return capitalize(
    date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
  );
}

export function slugifyListId(value) {
  return (
    String(value || "compartilhada")
      .toLowerCase()
      .trim()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-+|-+$/g, "") || "compartilhada"
  );
}
```

> Isso é quase idêntico ao script do arquivo antigo — só acrescentei `normalizeValor` e `normalizeCategoria`, e o `normalizeItem` agora também guarda `categoria`, `valorEstimado` e `valorReal`.

- [ ] **Passo 4: Rodar os testes e confirmar que passam**

Run: `npm test`
Expected: PASS em todos os testes de `itemHelpers.test.js`.

- [ ] **Passo 5: Commit**

```bash
git add src/lib/itemHelpers.js src/lib/itemHelpers.test.js
git commit -m "feat: funções de normalização com suporte a categoria e valor"
```

---

## Task 4: Camada de dados — `itemsRepository.js` (com os campos novos)

**Files:**
- Create: `E:\Projeto\src\lib\itemsRepository.js`
- Test: `E:\Projeto\src\lib\itemsRepository.test.js`

**Interfaces:**
- Consumes: `getFirebaseDatabase()` de `src/lib/firebaseConfig.js` (Task 2); `normalizeItem` de `src/lib/itemHelpers.js` (Task 3).
- Produces: `subscribeToItems(database, listId, onItems, onError)`, `addItem(database, listId, {name, quantity, categoria, valorEstimado})`, `updateItemDetails(database, listId, itemId, {name, quantity, categoria, valorEstimado})`, `setItemPurchased(database, listId, itemId, {checked, valorReal})`, `removeItem(database, listId, itemId)` — usadas pelos componentes das Tasks 5-8.

> **Antes desta task, rodar o emulador numa aba de terminal separada:** `npm run emulators` — deixa ele rodando no fundo enquanto os testes desta task rodam noutra aba.

- [ ] **Passo 1: Escrever os testes que falham**

```javascript
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { initializeApp } from "firebase/app";
import { getDatabase, connectDatabaseEmulator, ref, set } from "firebase/database";
import {
  subscribeToItems,
  addItem,
  updateItemDetails,
  setItemPurchased,
  removeItem
} from "./itemsRepository";

let database;

beforeAll(() => {
  const app = initializeApp({ databaseURL: "http://127.0.0.1:9000/?ns=projeto-firebase-familia-a" });
  database = getDatabase(app);
  connectDatabaseEmulator(database, "127.0.0.1", 9000);
});

beforeEach(async () => {
  await set(ref(database, "shopping-lists/teste-vitest"), null);
});

describe("addItem", () => {
  it("cria um item com categoria padrão mercado", async () => {
    await addItem(database, "teste-vitest", { name: "Arroz", quantity: 2 });

    const items = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(items).toHaveLength(1);
    expect(items[0].name).toBe("Arroz");
    expect(items[0].categoria).toBe("mercado");
    expect(items[0].valorEstimado).toBeNull();
  });

  it("cria um item de farmácia com valor estimado", async () => {
    await addItem(database, "teste-vitest", {
      name: "Dipirona",
      quantity: 1,
      categoria: "farmacia",
      valorEstimado: 9.9
    });

    const items = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(items[0].categoria).toBe("farmacia");
    expect(items[0].valorEstimado).toBe(9.9);
  });
});

describe("setItemPurchased", () => {
  it("marca como comprado e salva o valor real", async () => {
    await addItem(database, "teste-vitest", { name: "Feijão", quantity: 1 });

    const [item] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    await setItemPurchased(database, "teste-vitest", item.id, { checked: true, valorReal: 8.5 });

    const [updated] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(updated.checked).toBe(true);
    expect(updated.valorReal).toBe(8.5);
    expect(updated.completedAt).not.toBeNull();
  });
});

describe("removeItem", () => {
  it("remove o item da lista", async () => {
    await addItem(database, "teste-vitest", { name: "Leite", quantity: 1 });

    const [item] = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    await removeItem(database, "teste-vitest", item.id);

    const items = await new Promise((resolve) => {
      const unsubscribe = subscribeToItems(database, "teste-vitest", (items) => {
        unsubscribe();
        resolve(items);
      });
    });

    expect(items).toHaveLength(0);
  });
});
```

> **Por que os testes conectam no emulador manualmente (`connectDatabaseEmulator`) em vez de usar `getFirebaseDatabase()`?** Porque `getFirebaseDatabase()` lê variável de ambiente do Next.js, que não existe rodando dentro do Vitest puro. Aqui conectamos direto pro emulador, garantindo 100% de certeza que o teste nunca toca o banco real.

- [ ] **Passo 2: Rodar os testes e confirmar que falham**

Run: `npm test`
Expected: FALHA com erro "Failed to resolve import ./itemsRepository".

- [ ] **Passo 3: Implementar `src/lib/itemsRepository.js`**

```javascript
import { ref, push, set, update, remove, onValue } from "firebase/database";
import { normalizeItem, normalizeCategoria, normalizeQuantity, normalizeText, normalizeValor } from "./itemHelpers";

function itemsPath(listId) {
  return `shopping-lists/${listId}/items`;
}

export function subscribeToItems(database, listId, onItems, onError) {
  const itemsRef = ref(database, itemsPath(listId));

  return onValue(
    itemsRef,
    (snapshot) => {
      const items = [];
      snapshot.forEach((child) => {
        items.push(normalizeItem(child.key, child.val() || {}));
      });
      onItems(items);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function addItem(database, listId, { name, quantity, categoria, valorEstimado }) {
  const itemsRef = ref(database, itemsPath(listId));
  const newItemRef = push(itemsRef);
  const now = Date.now();

  await set(newItemRef, {
    name: normalizeText(name),
    quantity: normalizeQuantity(quantity),
    categoria: normalizeCategoria(categoria),
    valorEstimado: normalizeValor(valorEstimado),
    valorReal: null,
    checked: false,
    createdAt: now,
    updatedAt: now,
    completedAt: null
  });

  return newItemRef.key;
}

export async function updateItemDetails(database, listId, itemId, { name, quantity, categoria, valorEstimado }) {
  const itemRef = ref(database, `${itemsPath(listId)}/${itemId}`);

  await update(itemRef, {
    name: normalizeText(name),
    quantity: normalizeQuantity(quantity),
    categoria: normalizeCategoria(categoria),
    valorEstimado: normalizeValor(valorEstimado),
    updatedAt: Date.now()
  });
}

export async function setItemPurchased(database, listId, itemId, { checked, valorReal }) {
  const itemRef = ref(database, `${itemsPath(listId)}/${itemId}`);

  await update(itemRef, {
    checked,
    valorReal: checked ? normalizeValor(valorReal) : null,
    updatedAt: Date.now(),
    completedAt: checked ? Date.now() : null
  });
}

export async function removeItem(database, listId, itemId) {
  const itemRef = ref(database, `${itemsPath(listId)}/${itemId}`);
  await remove(itemRef);
}
```

- [ ] **Passo 4: Rodar os testes e confirmar que passam**

Run: `npm test`
Expected: PASS em todos os testes de `itemsRepository.test.js` (com o emulador rodando).

- [ ] **Passo 5: Commit**

```bash
git add src/lib/itemsRepository.js src/lib/itemsRepository.test.js
git commit -m "feat: camada de dados do Realtime Database com categoria e valor"
```

---

## Task 5: Componente `ItemForm` (adicionar item com categoria e valor estimado)

**Files:**
- Create: `E:\Projeto\src\components\ItemForm.jsx`
- Create: `E:\Projeto\src\components\ItemForm.module.css`
- Test: `E:\Projeto\src\components\ItemForm.test.jsx`

**Interfaces:**
- Consumes: nada de outras tasks diretamente (recebe `onSubmit` como prop).
- Produces: `<ItemForm onSubmit={({name, quantity, categoria, valorEstimado}) => {}} />` — usado pela Task 9 (página principal).

- [ ] **Passo 1: Escrever o teste que falha**

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ItemForm } from "./ItemForm";

describe("ItemForm", () => {
  it("chama onSubmit com os dados preenchidos", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ItemForm onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText(/nome do item/i), "Arroz");
    await user.clear(screen.getByLabelText(/quantidade/i));
    await user.type(screen.getByLabelText(/quantidade/i), "3");
    await user.selectOptions(screen.getByLabelText(/categoria/i), "farmacia");
    await user.type(screen.getByLabelText(/valor estimado/i), "12.50");
    await user.click(screen.getByRole("button", { name: /adicionar/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      name: "Arroz",
      quantity: "3",
      categoria: "farmacia",
      valorEstimado: "12.50"
    });
  });

  it("não chama onSubmit se o nome estiver vazio", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ItemForm onSubmit={onSubmit} />);
    await user.click(screen.getByRole("button", { name: /adicionar/i }));

    expect(onSubmit).not.toHaveBeenCalled();
  });
});
```

- [ ] **Passo 2: Rodar o teste e confirmar que falha**

Run: `npm test`
Expected: FALHA com erro "Failed to resolve import ./ItemForm".

- [ ] **Passo 3: Implementar `src/components/ItemForm.jsx`**

```jsx
"use client";

import { useState } from "react";
import styles from "./ItemForm.module.css";

export function ItemForm({ onSubmit }) {
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [categoria, setCategoria] = useState("mercado");
  const [valorEstimado, setValorEstimado] = useState("");

  function handleSubmit(event) {
    event.preventDefault();

    if (!name.trim()) return;

    onSubmit({ name, quantity, categoria, valorEstimado });

    setName("");
    setQuantity("1");
    setCategoria("mercado");
    setValorEstimado("");
  }

  return (
    <form className={styles.addForm} onSubmit={handleSubmit}>
      <label className={styles.visuallyHidden} htmlFor="nameInput">
        Nome do item
      </label>
      <input
        id="nameInput"
        className={styles.field}
        type="text"
        maxLength={80}
        placeholder="Nome do item"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />

      <label className={styles.visuallyHidden} htmlFor="quantityInput">
        Quantidade
      </label>
      <input
        id="quantityInput"
        className={styles.fieldQuantity}
        type="number"
        min={1}
        max={999}
        value={quantity}
        onChange={(event) => setQuantity(event.target.value)}
      />

      <label className={styles.visuallyHidden} htmlFor="categoriaInput">
        Categoria
      </label>
      <select
        id="categoriaInput"
        className={styles.selectField}
        value={categoria}
        onChange={(event) => setCategoria(event.target.value)}
      >
        <option value="mercado">Mercado</option>
        <option value="farmacia">Farmácia</option>
      </select>

      <label className={styles.visuallyHidden} htmlFor="valorEstimadoInput">
        Valor estimado
      </label>
      <input
        id="valorEstimadoInput"
        className={styles.field}
        type="number"
        step="0.01"
        min="0"
        placeholder="Valor estimado (opcional)"
        value={valorEstimado}
        onChange={(event) => setValorEstimado(event.target.value)}
      />

      <button className={styles.primaryBtn} type="submit">
        Adicionar
      </button>
    </form>
  );
}
```

- [ ] **Passo 4: Criar `src/components/ItemForm.module.css` (portado do arquivo antigo)**

```css
.addForm {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 96px 140px 160px auto;
  gap: 10px;
  align-items: start;
}

.field,
.fieldQuantity,
.selectField {
  min-width: 0;
  width: 100%;
  border: 0;
  border-radius: var(--radius-md);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-display);
  min-height: 54px;
  padding: 0 16px;
  outline: none;
}

.fieldQuantity {
  text-align: center;
  font-weight: 700;
}

.primaryBtn {
  min-height: 54px;
  padding: 0 18px;
  border: 0;
  border-radius: var(--radius-md);
  background: var(--accent-mercado);
  color: var(--accent-mercado-on);
  font-family: var(--font-display);
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}

.visuallyHidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
```

- [ ] **Passo 5: Rodar o teste e confirmar que passa**

Run: `npm test`
Expected: PASS nos dois testes de `ItemForm.test.jsx`.

- [ ] **Passo 6: Commit**

```bash
git add src/components/ItemForm.jsx src/components/ItemForm.module.css src/components/ItemForm.test.jsx
git commit -m "feat: formulário de adicionar item com categoria e valor estimado"
```

---

## Task 6: Componente `ItemRow` (exibir, editar, marcar comprado com valor real)

**Files:**
- Create: `E:\Projeto\src\components\ItemRow.jsx`
- Create: `E:\Projeto\src\components\ItemRow.module.css`
- Test: `E:\Projeto\src\components\ItemRow.test.jsx`

**Interfaces:**
- Consumes: item no formato retornado por `normalizeItem` (Task 3): `{id, name, quantity, categoria, valorEstimado, valorReal, checked, createdAt, updatedAt, completedAt}`.
- Produces: `<ItemRow item={item} onToggle={(id, {checked, valorReal}) => {}} onEdit={(id, details) => {}} onRemove={(id) => {}} />` — usado pelas Tasks 7 e 8.

- [ ] **Passo 1: Escrever o teste que falha**

```jsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ItemRow } from "./ItemRow";

const baseItem = {
  id: "abc123",
  name: "Arroz",
  quantity: 2,
  categoria: "mercado",
  valorEstimado: 10,
  valorReal: null,
  checked: false,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  completedAt: null
};

describe("ItemRow", () => {
  it("mostra nome, quantidade e valor estimado", () => {
    render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />);

    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.getByText(/2 unidades/i)).toBeInTheDocument();
    expect(screen.getByText(/R\$ 10,00/)).toBeInTheDocument();
  });

  it("pede o valor real ao marcar como comprado", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    window.prompt = vi.fn(() => "9.50");

    render(<ItemRow item={baseItem} onToggle={onToggle} onEdit={vi.fn()} onRemove={vi.fn()} />);
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("abc123", { checked: true, valorReal: "9.50" });
  });

  it("remove sem pedir valor ao desmarcar", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(
      <ItemRow
        item={{ ...baseItem, checked: true, valorReal: 9.5 }}
        onToggle={onToggle}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />
    );
    await user.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledWith("abc123", { checked: false, valorReal: null });
  });

  it("chama onRemove ao clicar em remover", async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();

    render(<ItemRow item={baseItem} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={onRemove} />);
    await user.click(screen.getByRole("button", { name: /remover/i }));

    expect(onRemove).toHaveBeenCalledWith("abc123");
  });
});
```

- [ ] **Passo 2: Rodar o teste e confirmar que falha**

Run: `npm test`
Expected: FALHA com erro "Failed to resolve import ./ItemRow".

- [ ] **Passo 3: Implementar `src/components/ItemRow.jsx`**

```jsx
"use client";

import { useState } from "react";
import styles from "./ItemRow.module.css";

function formatMoney(value) {
  if (value === null || value === undefined) return null;
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function ItemRow({ item, onToggle, onEdit, onRemove }) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState(item.name);
  const [draftQuantity, setDraftQuantity] = useState(String(item.quantity));

  function handleToggle(event) {
    const checked = event.target.checked;

    if (checked) {
      const valorReal = window.prompt("Quanto custou esse item?", item.valorEstimado ?? "");
      if (valorReal === null) {
        event.target.checked = false;
        return;
      }
      onToggle(item.id, { checked: true, valorReal });
    } else {
      onToggle(item.id, { checked: false, valorReal: null });
    }
  }

  function handleSaveEdit(event) {
    event.preventDefault();
    onEdit(item.id, {
      name: draftName,
      quantity: draftQuantity,
      categoria: item.categoria,
      valorEstimado: item.valorEstimado
    });
    setIsEditing(false);
  }

  const valorExibido = item.valorReal ?? item.valorEstimado;
  const valorLabel = formatMoney(valorExibido);

  if (isEditing) {
    return (
      <li className={styles.itemRow}>
        <form onSubmit={handleSaveEdit} className={styles.editForm}>
          <input
            className={styles.field}
            value={draftName}
            onChange={(event) => setDraftName(event.target.value)}
            aria-label="Editar nome"
          />
          <input
            className={styles.fieldQuantity}
            type="number"
            min={1}
            max={999}
            value={draftQuantity}
            onChange={(event) => setDraftQuantity(event.target.value)}
            aria-label="Editar quantidade"
          />
          <button type="submit" aria-label="Salvar edição">
            Salvar
          </button>
          <button type="button" aria-label="Cancelar edição" onClick={() => setIsEditing(false)}>
            Cancelar
          </button>
        </form>
      </li>
    );
  }

  return (
    <li className={`${styles.itemRow} ${item.checked ? styles.checked : ""}`}>
      <input type="checkbox" checked={item.checked} onChange={handleToggle} aria-label={`Marcar ${item.name} como comprado`} />
      <div className={styles.itemCopy}>
        <div className={styles.itemTitle}>{item.name}</div>
        <span className={styles.quantity}>
          {item.quantity} {item.quantity === 1 ? "unidade" : "unidades"}
        </span>
      </div>
      {valorLabel && <span className={styles.priceBadge}>{valorLabel}</span>}
      <div className={styles.rowActions}>
        <button type="button" aria-label={`Editar ${item.name}`} onClick={() => setIsEditing(true)}>
          Editar
        </button>
        <button type="button" aria-label={`Remover ${item.name}`} onClick={() => onRemove(item.id)}>
          Remover
        </button>
      </div>
    </li>
  );
}
```

> **Por que `window.prompt` pra pedir o valor real, em vez de um campo bonito?** É a forma mais simples de pedir uma informação rápida no meio de uma ação — igual o `confirm()`/`prompt()` que o arquivo antigo já não usava, mas é o padrão mais simples do navegador. Dá pra trocar por um modal mais bonito depois, numa passada de design — por enquanto o foco é o comportamento funcionar igual ao esperado.

- [ ] **Passo 4: Criar `src/components/ItemRow.module.css`**

```css
.itemRow {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  gap: 12px;
  align-items: center;
  padding: 11px 12px;
  border: 0;
  border-radius: var(--radius-lg);
  background: var(--surface);
  list-style: none;
}

.itemRow.checked {
  opacity: 0.6;
}

.itemTitle {
  font-family: var(--font-display);
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.quantity {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 13px;
  color: var(--quantity-accent);
}

.priceBadge {
  background: var(--price-bg);
  color: var(--price-text);
  font-family: var(--font-price);
  font-weight: 700;
  font-size: 15px;
  padding: 7px 12px;
  border-radius: var(--radius-md);
  white-space: nowrap;
}

.rowActions {
  display: inline-flex;
  gap: 8px;
}

.editForm {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 96px auto auto;
  gap: 10px;
  grid-column: 1 / -1;
}

.field,
.fieldQuantity {
  border: 0;
  border-radius: var(--radius-md);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-display);
  padding: 0 12px;
  min-height: 46px;
}
```

- [ ] **Passo 5: Rodar o teste e confirmar que passa**

Run: `npm test`
Expected: PASS em todos os testes de `ItemRow.test.jsx`.

- [ ] **Passo 6: Commit**

```bash
git add src/components/ItemRow.jsx src/components/ItemRow.module.css src/components/ItemRow.test.jsx
git commit -m "feat: linha de item com edição e valor real ao marcar como comprado"
```

---

## Task 7: Componente `ItemList` (abas mercado/farmácia + ordenação)

**Files:**
- Create: `E:\Projeto\src\components\ItemList.jsx`
- Create: `E:\Projeto\src\components\ItemList.module.css`
- Test: `E:\Projeto\src\components\ItemList.test.jsx`

**Interfaces:**
- Consumes: `<ItemRow />` (Task 6); lista de itens no formato de `normalizeItem` (Task 3).
- Produces: `<ItemList items={items} onToggle={fn} onEdit={fn} onRemove={fn} />` — usado pela Task 9.

- [ ] **Passo 1: Escrever o teste que falha**

```jsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ItemList } from "./ItemList";

const items = [
  { id: "1", name: "Arroz", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: false, createdAt: 1, updatedAt: 1, completedAt: null },
  { id: "2", name: "Dipirona", quantity: 1, categoria: "farmacia", valorEstimado: null, valorReal: null, checked: false, createdAt: 2, updatedAt: 2, completedAt: null },
  { id: "3", name: "Feijão", quantity: 1, categoria: "mercado", valorEstimado: null, valorReal: null, checked: true, createdAt: 3, updatedAt: 3, completedAt: 3 }
];

describe("ItemList", () => {
  it("mostra só itens não comprados, filtrando por aba mercado", () => {
    render(<ItemList items={items} onToggle={() => {}} onEdit={() => {}} onRemove={() => {}} />);

    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.queryByText("Dipirona")).not.toBeInTheDocument();
    expect(screen.queryByText("Feijão")).not.toBeInTheDocument();
  });

  it("troca pra aba farmácia", async () => {
    const user = userEvent.setup();
    render(<ItemList items={items} onToggle={() => {}} onEdit={() => {}} onRemove={() => {}} />);

    await user.click(screen.getByRole("tab", { name: /farmácia/i }));

    expect(screen.getByText("Dipirona")).toBeInTheDocument();
    expect(screen.queryByText("Arroz")).not.toBeInTheDocument();
  });
});
```

- [ ] **Passo 2: Rodar o teste e confirmar que falha**

Run: `npm test`
Expected: FALHA com erro "Failed to resolve import ./ItemList".

- [ ] **Passo 3: Implementar `src/components/ItemList.jsx`**

```jsx
"use client";

import { useState } from "react";
import { ItemRow } from "./ItemRow";
import styles from "./ItemList.module.css";

export function ItemList({ items, onToggle, onEdit, onRemove }) {
  const [categoriaAtiva, setCategoriaAtiva] = useState("mercado");
  const [ordenacao, setOrdenacao] = useState("recent");

  const itensDaAba = items.filter((item) => !item.checked && item.categoria === categoriaAtiva);

  const itensOrdenados = [...itensDaAba].sort((a, b) => {
    if (ordenacao === "alpha") {
      return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
    }
    return b.createdAt - a.createdAt;
  });

  return (
    <section>
      <div role="tablist" className={styles.tabs}>
        <button
          role="tab"
          aria-selected={categoriaAtiva === "mercado"}
          className={categoriaAtiva === "mercado" ? styles.tabActive : styles.tab}
          onClick={() => setCategoriaAtiva("mercado")}
        >
          Mercado
        </button>
        <button
          role="tab"
          aria-selected={categoriaAtiva === "farmacia"}
          className={categoriaAtiva === "farmacia" ? styles.tabActive : styles.tab}
          onClick={() => setCategoriaAtiva("farmacia")}
        >
          Farmácia
        </button>
      </div>

      <label>
        Ordenar
        <select value={ordenacao} onChange={(event) => setOrdenacao(event.target.value)}>
          <option value="recent">Recentemente adicionados</option>
          <option value="alpha">Ordem alfabética</option>
        </select>
      </label>

      {itensOrdenados.length === 0 ? (
        <div className={styles.emptyState}>
          <strong>Nenhum item aberto nessa aba</strong>
        </div>
      ) : (
        <ul className={styles.itemList}>
          {itensOrdenados.map((item) => (
            <ItemRow key={item.id} item={item} onToggle={onToggle} onEdit={onEdit} onRemove={onRemove} />
          ))}
        </ul>
      )}
    </section>
  );
}
```

- [ ] **Passo 4: Criar `src/components/ItemList.module.css`**

```css
.tabs {
  display: flex;
  gap: 6px;
  margin-bottom: 14px;
}

.tab,
.tabActive {
  padding: 5px 12px;
  border-radius: 8px;
  border: 0;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 12px;
  cursor: pointer;
}

.tab {
  background: var(--tab-inactive-bg);
  color: var(--tab-inactive-text);
}

.tabActive {
  background: var(--accent-mercado);
  color: var(--accent-mercado-on);
}

.itemList {
  list-style: none;
  padding: 0;
  display: grid;
  gap: 10px;
}

.emptyState {
  padding: 24px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  text-align: center;
  color: var(--text-muted);
  font-family: var(--font-display);
}
```

- [ ] **Passo 5: Rodar o teste e confirmar que passa**

Run: `npm test`
Expected: PASS nos dois testes de `ItemList.test.jsx`.

- [ ] **Passo 6: Commit**

```bash
git add src/components/ItemList.jsx src/components/ItemList.module.css src/components/ItemList.test.jsx
git commit -m "feat: lista de itens com abas mercado/farmácia e ordenação"
```

---

## Task 8: Componente `HistoryList` (histórico por mês, com valor real)

**Files:**
- Create: `E:\Projeto\src\components\HistoryList.jsx`
- Create: `E:\Projeto\src\components\HistoryList.module.css`
- Test: `E:\Projeto\src\components\HistoryList.test.jsx`

**Interfaces:**
- Consumes: `formatMonthLabel`, `monthKeyFromTime`, `formatDateTime` de `src/lib/itemHelpers.js` (Task 3); lista de itens comprados.
- Produces: `<HistoryList items={items} />` — usado pela Task 9.

- [ ] **Passo 1: Escrever o teste que falha**

```jsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { HistoryList } from "./HistoryList";

describe("HistoryList", () => {
  it("mostra mensagem quando não há itens comprados", () => {
    render(<HistoryList items={[]} />);
    expect(screen.getByText(/nenhum item comprado ainda/i)).toBeInTheDocument();
  });

  it("agrupa itens comprados por mês e mostra o valor real", () => {
    const items = [
      {
        id: "1",
        name: "Arroz",
        quantity: 1,
        checked: true,
        valorReal: 8.5,
        completedAt: new Date(2026, 6, 15).getTime(),
        updatedAt: new Date(2026, 6, 15).getTime(),
        createdAt: new Date(2026, 6, 15).getTime()
      }
    ];

    render(<HistoryList items={items} />);

    expect(screen.getByText(/julho/i)).toBeInTheDocument();
    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.getByText(/R\$ 8,50/)).toBeInTheDocument();
  });
});
```

- [ ] **Passo 2: Rodar o teste e confirmar que falha**

Run: `npm test`
Expected: FALHA com erro "Failed to resolve import ./HistoryList".

- [ ] **Passo 3: Implementar `src/components/HistoryList.jsx`**

```jsx
import { monthKeyFromTime, formatMonthLabel, formatDateTime } from "../lib/itemHelpers";
import styles from "./HistoryList.module.css";

function formatMoney(value) {
  if (value === null || value === undefined) return null;
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function HistoryList({ items }) {
  const comprados = items.filter((item) => item.checked);

  if (comprados.length === 0) {
    return (
      <div className={styles.emptyState}>
        <strong>Nenhum item comprado ainda</strong>
        <p>Quando um item for marcado, ele entra aqui organizado por mês.</p>
      </div>
    );
  }

  const grupos = new Map();
  comprados.forEach((item) => {
    const chave = monthKeyFromTime(item.completedAt || item.updatedAt || item.createdAt);
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(item);
  });

  return (
    <div className={styles.wrap}>
      {[...grupos.entries()].map(([chave, itensDoMes]) => (
        <section key={chave} className={styles.monthGroup}>
          <h3 className={styles.monthTitle}>{formatMonthLabel(chave)}</h3>
          <ul className={styles.itemList}>
            {itensDoMes.map((item) => (
              <li key={item.id} className={styles.itemRow}>
                <div className={styles.itemCopy}>
                  <span className={styles.itemTitle}>{item.name}</span>
                  <span className={styles.itemMeta}>
                    {item.quantity} {item.quantity === 1 ? "unidade" : "unidades"} · {formatDateTime(item.completedAt || item.updatedAt)}
                  </span>
                </div>
                {formatMoney(item.valorReal) && <span className={styles.priceBadge}>{formatMoney(item.valorReal)}</span>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
```

- [ ] **Passo 4: Criar `src/components/HistoryList.module.css`**

```css
.wrap {
  display: grid;
  gap: 12px;
}

.monthGroup {
  padding: 14px;
  border-radius: var(--radius-lg);
  background: var(--surface);
}

.monthTitle {
  font-family: var(--font-display);
  font-size: 13px;
  font-weight: 700;
  color: var(--quantity-accent);
  text-transform: capitalize;
  margin: 0 0 10px;
}

.itemList {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 8px;
}

.itemRow {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.itemCopy {
  display: grid;
  gap: 2px;
}

.itemTitle {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 14px;
  color: var(--text);
}

.itemMeta {
  color: var(--text-muted);
  font-family: var(--font-display);
  font-size: 12px;
}

.priceBadge {
  background: var(--price-bg);
  color: var(--price-text);
  font-family: var(--font-price);
  font-weight: 700;
  font-size: 14px;
  padding: 6px 10px;
  border-radius: var(--radius-md);
  white-space: nowrap;
}

.emptyState {
  padding: 24px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  text-align: center;
  color: var(--text-muted);
  font-family: var(--font-display);
}
```

- [ ] **Passo 5: Rodar o teste e confirmar que passa**

Run: `npm test`
Expected: PASS nos dois testes de `HistoryList.test.jsx`.

- [ ] **Passo 6: Commit**

```bash
git add src/components/HistoryList.jsx src/components/HistoryList.module.css src/components/HistoryList.test.jsx
git commit -m "feat: histórico de compras agrupado por mês com valor real"
```

---

## Task 9: Página principal — monta tudo, indicador de conexão, copiar link

**Files:**
- Create: `E:\Projeto\src\components\ConnectionStatus.jsx`
- Create: `E:\Projeto\src\components\ShareLink.jsx`
- Create: `E:\Projeto\src\app\page.jsx`
- Test: `E:\Projeto\src\components\ConnectionStatus.test.jsx`

**Interfaces:**
- Consumes: `getFirebaseDatabase()` (Task 2), `subscribeToItems`/`addItem`/`updateItemDetails`/`setItemPurchased`/`removeItem` (Task 4), `ItemForm` (Task 5), `ItemList` (Task 7), `HistoryList` (Task 8).
- Produces: a página `/` completa, funcional no navegador.

- [ ] **Passo 1: Escrever o teste do `ConnectionStatus` que falha**

```jsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ConnectionStatus } from "./ConnectionStatus";

describe("ConnectionStatus", () => {
  it("mostra Online quando conectado", () => {
    render(<ConnectionStatus connected={true} />);
    expect(screen.getByText("Online")).toBeInTheDocument();
  });

  it("mostra Sem conexão quando desconectado", () => {
    render(<ConnectionStatus connected={false} />);
    expect(screen.getByText(/sem conexão/i)).toBeInTheDocument();
  });

  it("mostra Conectando quando ainda não sabe", () => {
    render(<ConnectionStatus connected={null} />);
    expect(screen.getByText(/conectando/i)).toBeInTheDocument();
  });
});
```

- [ ] **Passo 2: Rodar o teste e confirmar que falha**

Run: `npm test`
Expected: FALHA com erro "Failed to resolve import ./ConnectionStatus".

- [ ] **Passo 3: Implementar `src/components/ConnectionStatus.jsx`**

```jsx
export function ConnectionStatus({ connected }) {
  let label = "Conectando...";
  if (connected === true) label = "Online";
  if (connected === false) label = "Sem conexão";

  return (
    <span role="status" aria-live="polite">
      {label}
    </span>
  );
}
```

- [ ] **Passo 4: Rodar o teste e confirmar que passa**

Run: `npm test`
Expected: PASS nos três testes de `ConnectionStatus.test.jsx`.

- [ ] **Passo 5: Implementar `src/components/ShareLink.jsx` (sem teste dedicado — só encapsula `navigator.clipboard`, comportamento coberto na verificação manual do Passo 8)**

```jsx
"use client";

import { useState } from "react";

export function ShareLink({ url }) {
  const [mensagem, setMensagem] = useState("");

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url);
      setMensagem("Link copiado");
    } catch {
      setMensagem("Selecione o link pra copiar");
    }
  }

  return (
    <div>
      <input type="text" readOnly value={url} aria-label="Link da lista" />
      <button type="button" onClick={handleCopy}>
        Copiar link
      </button>
      {mensagem && <span role="status">{mensagem}</span>}
    </div>
  );
}
```

- [ ] **Passo 6: Implementar `src/app/page.jsx`**

```jsx
"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getFirebaseDatabase } from "../lib/firebaseConfig";
import { slugifyListId } from "../lib/itemHelpers";
import {
  subscribeToItems,
  addItem,
  updateItemDetails,
  setItemPurchased,
  removeItem
} from "../lib/itemsRepository";
import { ItemForm } from "../components/ItemForm";
import { ItemList } from "../components/ItemList";
import { HistoryList } from "../components/HistoryList";
import { ConnectionStatus } from "../components/ConnectionStatus";
import { ShareLink } from "../components/ShareLink";

function ListaDeComprasContent() {
  const searchParams = useSearchParams();
  const listId = slugifyListId(searchParams.get("list") || "compartilhada");

  const [items, setItems] = useState([]);
  const [connected, setConnected] = useState(null);

  useEffect(() => {
    const database = getFirebaseDatabase();

    const unsubscribeItems = subscribeToItems(
      database,
      listId,
      (novosItems) => {
        setItems(novosItems);
        setConnected(true);
      },
      () => setConnected(false)
    );

    return () => unsubscribeItems();
  }, [listId]);

  const database = getFirebaseDatabase();

  return (
    <main className="app">
      <header>
        <h1>Lista compartilhada</h1>
        <p>Todo mundo com o mesmo link vê e edita os itens em tempo real.</p>
        <ConnectionStatus connected={connected} />
      </header>

      <ItemForm onSubmit={(details) => addItem(database, listId, details)} />

      <ShareLink url={typeof window !== "undefined" ? window.location.href : ""} />

      <ItemList
        items={items}
        onToggle={(itemId, patch) => setItemPurchased(database, listId, itemId, patch)}
        onEdit={(itemId, details) => updateItemDetails(database, listId, itemId, details)}
        onRemove={(itemId) => removeItem(database, listId, itemId)}
      />

      <HistoryList items={items} />
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p>Carregando...</p>}>
      <ListaDeComprasContent />
    </Suspense>
  );
}
```

> **Por que envolver com `<Suspense>`?** O hook `useSearchParams()` (que lê o `?list=...` da URL) exige isso no Next.js App Router — sem o `Suspense`, o build reclama. É um detalhe específico do Next.js, não algo que você precisa decorar agora, só saber que existe esse motivo.

- [ ] **Passo 7: Rodar todos os testes automatizados**

Run: `npm test`
Expected: PASS em todos os arquivos de teste.

- [ ] **Passo 8: Verificação manual no navegador (com o emulador OU com uma lista de teste no banco real)**

Rodar `npm run dev`, abrir `http://localhost:3000/?list=teste-manual` e conferir manualmente:
- Adicionar um item de mercado e um de farmácia, confirmar que aparecem só na aba certa.
- Marcar um item como comprado, confirmar que pede o valor e ele aparece no histórico.
- Editar um item, remover um item.
- Copiar o link e confirmar que cola certo.
- Abrir a mesma URL em duas abas e confirmar que uma vê a mudança da outra (tempo real).

- [ ] **Passo 9: Commit**

```bash
git add src/components/ConnectionStatus.jsx src/components/ConnectionStatus.test.jsx src/components/ShareLink.jsx src/app/page.jsx
git commit -m "feat: página principal integrando formulário, lista, histórico e status de conexão"
```

---

## Task 10: Migração dos itens já existentes no banco real (adicionar categoria/valor aos dados antigos)

Os itens que já existem no banco real da família (criados pelo app antigo) não têm os campos `categoria`, `valorEstimado`, `valorReal` — essa task garante que eles continuem aparecendo direito no app novo.

**Files:**
- Create: `E:\Projeto\scripts\migrarItensAntigos.mjs`

- [ ] **Passo 1: Confirmar que a Task 1 (backup) já foi feita**

Este script só deve rodar depois de confirmado que existe um backup em `E:\Projeto\backups\`. Se não tiver certeza, pare e confirme com o Arthur antes de continuar.

- [ ] **Passo 2: Escrever o script de migração**

```javascript
import { initializeApp } from "firebase/app";
import { getDatabase, ref, get, update } from "firebase/database";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
};

const app = initializeApp(firebaseConfig);
const database = getDatabase(app);

const listId = process.argv[2];
if (!listId) {
  console.error("Uso: node scripts/migrarItensAntigos.mjs <listId>");
  process.exit(1);
}

const itemsRef = ref(database, `shopping-lists/${listId}/items`);
const snapshot = await get(itemsRef);

if (!snapshot.exists()) {
  console.log("Nenhum item encontrado pra essa lista.");
  process.exit(0);
}

const updates = {};
let contador = 0;

snapshot.forEach((child) => {
  const value = child.val() || {};
  if (value.categoria === undefined) {
    updates[`${child.key}/categoria`] = "mercado";
    contador += 1;
  }
  if (value.valorEstimado === undefined) {
    updates[`${child.key}/valorEstimado`] = null;
  }
  if (value.valorReal === undefined) {
    updates[`${child.key}/valorReal`] = null;
  }
});

if (Object.keys(updates).length === 0) {
  console.log("Nenhum item precisava de migração.");
  process.exit(0);
}

await update(itemsRef, updates);
console.log(`Migração concluída: ${contador} itens receberam categoria "mercado" como padrão.`);
```

> **Por que rodar isso manualmente com `node`, em vez de deixar automático?** Porque é uma mudança que toca o banco de produção real — pelo combinado ("Como gosto de trabalhar"), qualquer ação assim precisa de confirmação explícita antes, não deve rodar sozinha.

- [ ] **Passo 3: Confirmar com o Arthur antes de rodar contra o banco real**

Este é um checkpoint manual — antes de rodar o comando abaixo, confirme comigo que está tudo certo (backup feito, regras corrigidas na Task 1).

- [ ] **Passo 4: Rodar a migração contra a lista real da família**

Run: `node scripts/migrarItensAntigos.mjs compartilhada`
Expected: mensagem `Migração concluída: N itens receberam categoria "mercado" como padrão.`

- [ ] **Passo 5: Verificar manualmente no navegador**

Abrir `http://localhost:3000/?list=compartilhada`, com o app novo rodando (`npm run dev`), e confirmar que todos os itens antigos aparecem certinho na aba "Mercado", com quantidade correta.

- [ ] **Passo 6: Commit**

```bash
git add scripts/migrarItensAntigos.mjs
git commit -m "chore: script de migração pra adicionar categoria/valor aos itens antigos"
```

---

## Self-Review (checagem feita antes de considerar o plano pronto)

- **Cobertura da spec:** arquitetura Next.js + RTDB (Task 2), campos categoria/valorEstimado/valorReal (Tasks 3-8), reaproveitamento do código antigo em vez de reescrever do zero (Tasks 3-9 portam a lógica original), backup + correção das regras de segurança abertas (Task 1), migração dos dados existentes (Task 10), design visual "feira & farmácia" com modo claro/escuro aplicado em todo CSS/JSX das Tasks 2, 5, 6, 7 e 8 (atualizado em 2026-07-19 após aprovação via skill frontend-design). Nota fiscal e tudo da versão pública ficam pro Plano 2 e fases futuras, como já combinado.
- **Placeholders:** nenhum "TBD"/"implementar depois" — todo código está completo.
- **Consistência de tipos:** `normalizeItem` (Task 3) define o formato do item usado em `itemsRepository` (Task 4), `ItemRow`/`ItemList`/`HistoryList` (Tasks 6-8) e `page.jsx` (Task 9) — os nomes de campo (`categoria`, `valorEstimado`, `valorReal`, `checked`, `completedAt`) são os mesmos em todos os arquivos.
