# Distribuição pra 2ª família + PWA — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer a Família B usar o mesmo app da Família A com dados 100% separados (Firebase/Netlify próprios), e deixar o app instalável na tela de início em Android e iPhone com o mesmo ícone/nome pras duas famílias, sem suporte offline.

**Architecture:** O app já é 100% estático (`output: "export"`) e já lê toda configuração de variável de ambiente — então "mesmo código, dados separados" já é mecânico, basta um segundo site Netlify com suas próprias variáveis. O PWA usa só o arquivo de convenção `app/manifest.js` do Next (gerado em build-time, sem Service Worker) mais tags de meta pro iPhone; nenhum código de cache é escrito. Os backups diários passam a escrever numa subpasta por família dentro do mesmo repositório privado de backup.

**Tech Stack:** Next.js 14 (App Router, `output: "export"`), React, Firebase Realtime Database (SDK cliente + REST), Vitest, `sharp` (rasterização de ícone, nova devDependency), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-11-lista-compras-distribuicao-pwa-design.md`

## Global Constraints

- App 100% estático (`output: "export"` em `next.config.mjs`) — nenhuma função de servidor, nenhuma lógica que não possa rodar em build-time ou no navegador.
- Sem worktree — implementação direto na `main`, mesma convenção de todas as frentes anteriores deste projeto.
- Sem Service Worker, sem código de cache, sem suporte offline — decisão de 2026-11-30, reconfirmada no design.
- Nome do app idêntico pras duas famílias: `"Lista de Compras"` (manifest `name`/`short_name` e `apple-mobile-web-app-title`).
- Cores exatas (copiadas de `docs/superpowers/specs/2026-07-19-lista-compras-design-visual.md`): tema claro `--accent-mercado #2F8F3B` / `--bg #FBF4E4`; tema escuro `--accent-mercado #3FA34C`.
- Nomes de pasta de backup por família (decisão do Arthur): `familia-a` e `familia-b`.
- `NEXT_PUBLIC_LIST_TOKEN` ausente nunca pode quebrar o build — cai pra `start_url: "/"` (comportamento de hoje), nunca lança erro.
- A variável `NEXT_PUBLIC_LIST_TOKEN` tem que estar cadastrada no painel da Netlify da Família A **antes** do código da Task 4 ser mesclado na `main` (a Netlify da Família A builda automaticamente a cada push) — ordem de tasks já reflete isso, não inverter.
- Scripts de I/O puro (`backup-lista-compras.mjs`, `provisionarLista.mjs`) seguem o precedente já estabelecido no projeto: sem teste unitário direto, verificados rodando de verdade contra o ambiente real.

## Review Focus

- `NEXT_PUBLIC_LIST_TOKEN` ausente ou vazio no build não deve gerar `"/?list=undefined"` nem lançar erro — testado explicitamente na Task 4 (achado do builder check da fase de design).
- Ícone "maskable" do Android sem margem de segurança suficiente fica cortado estranho pelo sistema — a Task 1 já fixa a margem (~20%+) no próprio SVG, e a Task 2 confirma as dimensões geradas.
- Os dois jobs do backup lendo o secret errado (ex. Família A lendo o banco da Família B por troca de sufixo) — a Task 13 exige confirmar o conteúdo de cada arquivo gerado contra o banco certo, não só "a Action ficou verde".
- A retenção de 30 dias (`arquivosParaRemover`) aplicada sobre a lista de arquivos da pasta errada (raiz em vez da subpasta da família) apagaria o histórico de backup sem ninguém notar — coberto pelo teste de `caminhoBackup` (Task 9) e pela mudança explícita do `readdirSync` na Task 10.
- Abrir a URL nova da Família B sem o `?list=` (ou com um token errado) tem que cair na tela de fallback, nunca criar uma lista nova "no ar" — comportamento já garantido pelo `checkListExists`/`markListAsCreated` existentes; a Task 7 verifica isso explicitamente antes de provisionar a lista de verdade.

---

## Task 1: SVG do ícone (ícone C, aprovado)

**Files:**
- Create: `scripts/iconeSvg.mjs`
- Test: `scripts/iconeSvg.test.mjs`

**Interfaces:**
- Produces: `ICONE_SVG` (string) — usado pela Task 2.

- [ ] **Step 1: Escrever o teste**

```js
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
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx vitest run scripts/iconeSvg.test.mjs`
Expected: FAIL com "Cannot find module './iconeSvg.mjs'" (ou equivalente).

- [ ] **Step 3: Criar `scripts/iconeSvg.mjs` com o SVG exato (ícone C, escolhido nos mockups)**

```js
export const ICONE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#FBF4E4"/>
  <g transform="translate(88,88) scale(14)" fill="none" stroke="#2F8F3B" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <rect x="4" y="2.5" width="16" height="19" rx="2"/>
    <path d="M8 8l1.3 1.3L11 7.5" stroke-width="1.6"/>
    <line x1="13" y1="8" x2="17" y2="8"/>
    <path d="M8 13l1.3 1.3L11 12.5" stroke-width="1.6"/>
    <line x1="13" y1="13" x2="17" y2="13"/>
    <line x1="8" y1="17.5" x2="17" y2="17.5" opacity="0.4"/>
  </g>
</svg>`;
```

(A margem de 88px de cada lado num canvas de 512px deixa o desenho bem dentro da zona segura de qualquer máscara "adaptável" do Android.)

- [ ] **Step 4: Rodar o teste e confirmar que passa**

Run: `npx vitest run scripts/iconeSvg.test.mjs`
Expected: PASS (3 testes)

- [ ] **Step 5: Commit**

```bash
git add scripts/iconeSvg.mjs scripts/iconeSvg.test.mjs
git commit -m "feat: adiciona o SVG do icone do app (opcao C aprovada)"
```

---

## Task 2: Gerar os arquivos de ícone (PNG) a partir do SVG

**Files:**
- Create: `scripts/gerarIcones.mjs`
- Modify: `package.json` (nova devDependency `sharp`)
- Create (gerado pelo script, não escrito à mão): `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/icon-180.png`, `public/icons/favicon-32.png`

**Interfaces:**
- Consumes: `ICONE_SVG` de `scripts/iconeSvg.mjs` (Task 1).
- Produces: os 4 arquivos PNG em `public/icons/`, usados pela Task 4 (manifest) e Task 5 (layout.jsx).

- [ ] **Step 1: Instalar o `sharp` como devDependency**

Run: `npm install --save-dev sharp`

- [ ] **Step 2: Criar `scripts/gerarIcones.mjs`**

```js
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { ICONE_SVG } from "./iconeSvg.mjs";

const OUT_DIR = "public/icons";
const TAMANHOS = [
  { nome: "icon-192.png", tamanho: 192 },
  { nome: "icon-512.png", tamanho: 512 },
  { nome: "icon-180.png", tamanho: 180 },
  { nome: "favicon-32.png", tamanho: 32 }
];

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const buffer = Buffer.from(ICONE_SVG);
  for (const { nome, tamanho } of TAMANHOS) {
    await sharp(buffer).resize(tamanho, tamanho).png().toFile(`${OUT_DIR}/${nome}`);
    console.log(`Gerado ${OUT_DIR}/${nome} (${tamanho}x${tamanho})`);
  }
}

main().catch((err) => {
  console.error("Geracao de icones falhou:", err);
  process.exit(1);
});
```

- [ ] **Step 3: Rodar o script**

Run: `node scripts/gerarIcones.mjs`
Expected: 4 linhas "Gerado public/icons/....png (NxN)", um arquivo real criado por linha.

- [ ] **Step 4: Verificar as dimensões geradas**

Run:
```bash
node -e "import('sharp').then(async({default:sharp})=>{for (const f of ['icon-192.png','icon-512.png','icon-180.png','favicon-32.png']){const m=await sharp('public/icons/'+f).metadata();console.log(f, m.width, m.height);}})"
```
Expected: `icon-192.png 192 192`, `icon-512.png 512 512`, `icon-180.png 180 180`, `favicon-32.png 32 32`.

- [ ] **Step 5: Commit**

```bash
git add scripts/gerarIcones.mjs package.json package-lock.json public/icons/
git commit -m "feat: gera os icones PWA (192/512/180/favicon) a partir do SVG aprovado"
```

---

## Task 3 (MANUAL, com o Arthur presente): cadastrar `NEXT_PUBLIC_LIST_TOKEN` na Netlify da Família A

**Por quê antes de qualquer outra coisa:** a Netlify da Família A builda automaticamente a cada push nesta branch. Se o código da Task 4 (que lê essa variável) for mesclado antes dela existir no painel, o pior cenário é um `start_url` quebrado silenciosamente — o código já é defensivo pra isso — mas a ordem correta evita qualquer janela de comportamento incorreto em produção.

- [ ] **Step 1:** Arthur acessa o painel da Netlify do site da Família A → **Site settings → Environment variables**.
- [ ] **Step 2:** Adiciona a variável `NEXT_PUBLIC_LIST_TOKEN`, com o valor do token forte que a família já usa hoje pra acessar a lista (o mesmo da URL que eles têm salva).
- [ ] **Step 3:** Confirma, olhando a lista de variáveis no painel, que `NEXT_PUBLIC_LIST_TOKEN` está salva.
- [ ] **Checkable:** variável visível no painel da Netlify da Família A, antes de seguir pra Task 4.

---

## Task 4: `app/manifest.js` (manifest do PWA, com fallback seguro)

**Files:**
- Create: `src/app/manifest.js`
- Test: `src/app/manifest.test.js`

**Interfaces:**
- Consumes: os arquivos de `public/icons/` (Task 2), a variável de ambiente `NEXT_PUBLIC_LIST_TOKEN` (cadastrada na Task 3 pra Família A).
- Produces: nada que outra task importe — é o arquivo de convenção do Next.js App Router, lido automaticamente pelo framework pra gerar `/manifest.webmanifest`.

- [ ] **Step 1: Escrever o teste**

```js
import { describe, it, expect, beforeEach, afterEach } from "vitest";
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
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx vitest run src/app/manifest.test.js`
Expected: FAIL com "Cannot find module './manifest.js'" (ou equivalente).

- [ ] **Step 3: Implementar `src/app/manifest.js`**

```js
export default function manifest() {
  const token = process.env.NEXT_PUBLIC_LIST_TOKEN;
  const startUrl = token ? `/?list=${token}` : "/";

  return {
    name: "Lista de Compras",
    short_name: "Lista de Compras",
    start_url: startUrl,
    display: "standalone",
    background_color: "#FBF4E4",
    theme_color: "#2F8F3B",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" }
    ]
  };
}
```

- [ ] **Step 4: Rodar o teste e confirmar que passa**

Run: `npx vitest run src/app/manifest.test.js`
Expected: PASS (4 testes)

- [ ] **Step 5: Verificar no build estático real**

Run: `npm run build`
Expected: build termina sem erro; `out/manifest.webmanifest` existe e contém `"name":"Lista de Compras"`.

- [ ] **Step 6: Commit**

```bash
git add src/app/manifest.js src/app/manifest.test.js
git commit -m "feat: adiciona manifest do PWA com fallback seguro de start_url"
```

---

## Task 5: Tags de meta pro iPhone + cor do navegador (claro/escuro) no `layout.jsx`

**Files:**
- Create: `src/lib/pwaMetadata.js`
- Test: `src/lib/pwaMetadata.test.js`
- Modify: `src/app/layout.jsx`

**Interfaces:**
- Consumes: os arquivos de `public/icons/` (Task 2).
- Produces: `APPLE_WEB_APP_METADATA`, `PWA_ICONS_METADATA`, `THEME_COLOR_VIEWPORT` — usados só dentro desta mesma task, pelo `layout.jsx`.

**Nota sobre por quê extrair pra um arquivo separado:** `layout.jsx` importa `next/font/google`, que só funciona dentro do pipeline de build do Next — importar `layout.jsx` direto num teste Vitest quebra com `TypeError: Poppins is not a function` (confirmado). Por isso os valores novos (que são só dados, sem `next/font`) ficam num módulo próprio testável, e o `layout.jsx` em si continua sem teste direto, como já era antes desta task.

- [ ] **Step 1: Escrever o teste**

```js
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
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx vitest run src/lib/pwaMetadata.test.js`
Expected: FAIL com "Cannot find module './pwaMetadata.js'" (ou equivalente).

- [ ] **Step 3: Criar `src/lib/pwaMetadata.js`**

```js
export const APPLE_WEB_APP_METADATA = {
  capable: true,
  title: "Lista de Compras",
  statusBarStyle: "default"
};

export const PWA_ICONS_METADATA = {
  apple: "/icons/icon-180.png",
  icon: "/icons/favicon-32.png"
};

export const THEME_COLOR_VIEWPORT = [
  { media: "(prefers-color-scheme: light)", color: "#2F8F3B" },
  { media: "(prefers-color-scheme: dark)", color: "#3FA34C" }
];
```

- [ ] **Step 4: Rodar o teste e confirmar que passa**

Run: `npx vitest run src/lib/pwaMetadata.test.js`
Expected: PASS (3 testes)

- [ ] **Step 5: Modificar `src/app/layout.jsx`** — importar os três valores e usá-los no `metadata`/`viewport` já existentes:

```jsx
import { APPLE_WEB_APP_METADATA, PWA_ICONS_METADATA, THEME_COLOR_VIEWPORT } from "../lib/pwaMetadata";
// ... imports existentes de fonte continuam iguais

export const metadata = {
  title: "Lista de Compras Compartilhada",
  description: "Lista de compras em tempo real da família",
  appleWebApp: APPLE_WEB_APP_METADATA,
  icons: PWA_ICONS_METADATA
};

export const viewport = {
  themeColor: THEME_COLOR_VIEWPORT
};
```

(O resto do arquivo — `RootLayout`, as fontes `poppins`/`spaceMono` — não muda.)

- [ ] **Step 6: Verificar no build estático real**

Run: `npm run build`
Expected: build termina sem erro; `out/index.html` contém `apple-touch-icon` e `theme-color`.

- [ ] **Step 7: Commit**

```bash
git add src/lib/pwaMetadata.js src/lib/pwaMetadata.test.js src/app/layout.jsx
git commit -m "feat: adiciona meta tags do iPhone e cor do navegador claro/escuro"
```

---

## Task 6 (MANUAL, com o Arthur presente): criar o projeto Firebase da Família B

- [ ] **Step 1:** Arthur cria um projeto novo no [console do Firebase](https://console.firebase.google.com) (nome livre, sugestão: algo que identifique "Família B").
- [ ] **Step 2:** Ativa o Realtime Database nesse projeto novo (modo "bloqueado"/padrão).
- [ ] **Step 3:** Registra um alias novo no Firebase CLI local pra esse projeto (ex. `firebase use --add`, apelido `familia-b`), sem remover o alias que já existe pra Família A.
- [ ] **Step 4:** Publica as regras de segurança já existentes (`database.rules.json` — o mesmo arquivo da Família A, sem nenhuma mudança) nesse projeto novo:

Run: `firebase deploy --only database --project familia-b`
Expected: saída confirma "deploy complete" / regras publicadas.

- [ ] **Checkable:** console do Firebase mostra as mesmas regras (`shopping-lists/$listId` com leitura/escrita liberada, raiz bloqueada) aplicadas no projeto da Família B.

---

## Task 7 (MANUAL, com o Arthur presente): criar o site Netlify da Família B

- [ ] **Step 1:** Arthur cria um site novo na Netlify, conectado ao mesmo repositório GitHub, branch `main`.
- [ ] **Step 2:** Gera um token forte novo (não reaproveitar o da Família A):

Run: `node -e "console.log(crypto.randomUUID())"`

- [ ] **Step 3:** Cadastra no painel desse site novo: as 7 variáveis `NEXT_PUBLIC_FIREBASE_*` (valores do projeto Firebase da Família B, criado na Task 6), `NEXT_PUBLIC_USE_FIREBASE_EMULATOR=false`, e `NEXT_PUBLIC_LIST_TOKEN=<token gerado no Step 2>`.
- [ ] **Step 4:** Dispara o deploy e confirma que o build termina com sucesso.
- [ ] **Step 5:** Abre a URL do site novo **sem** nenhum `?list=` na barra de endereço.
- [ ] **Checkable:** aparece a tela de fallback "lista não encontrada" (`ListaNaoEncontrada`) — confirma que nenhuma lista foi criada à toa só por o site existir, igual ao comportamento já garantido pra Família A.

---

## Task 8: Provisionar a lista da Família B (script de uso único)

**Files:**
- Create: `scripts/provisionarLista.mjs`

**Interfaces:**
- Nenhuma — script autocontido (sem import de `src/lib/*`, pelo mesmo motivo documentado em `scripts/migrar-list-id.mjs`: um `.mjs` rodado direto pelo `node` não importa um `.js` em sintaxe ESM quando o `package.json` não declara `"type": "module"`). Reescreve em REST puro a mesma lógica de `checkListExists`/`markListAsCreated`.

- [ ] **Step 1: Criar `scripts/provisionarLista.mjs`**

```js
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
```

- [ ] **Step 2 (MANUAL, com o Arthur presente): rodar contra o banco real da Família B**

Run: `node scripts/provisionarLista.mjs <databaseURL-da-Família B> <token-gerado-na-Task-7>`
Expected: "Lista ... provisionada com sucesso ..."

- [ ] **Step 3 (MANUAL): abrir a URL real da Família B com `?list=<token>`**

Expected: carrega a tela normal da lista (não o fallback), com as categorias padrão (Mercado/Farmácia) já semeadas automaticamente por `ensureDefaultCategories`.

- [ ] **Step 4: Commit**

```bash
git add scripts/provisionarLista.mjs
git commit -m "feat: adiciona script de provisionamento de lista nova (uso unico)"
```

---

## Task 9: `caminhoBackup` — caminho do arquivo de backup por família (TDD)

**Files:**
- Modify: `scripts/backupHelpers.mjs`
- Modify: `scripts/backupHelpers.test.mjs`

**Interfaces:**
- Produces: `caminhoBackup(pastaFamilia: string, data?: Date) -> string` (ex. `"familia-a/2026-12-11.json"`) — usado pela Task 10.

- [ ] **Step 1: Escrever o teste (adicionar ao arquivo existente)**

```js
import { arquivosParaRemover, caminhoBackup } from "./backupHelpers.mjs";

describe("caminhoBackup", () => {
  it("monta o caminho relativo dentro da pasta da familia", () => {
    expect(caminhoBackup("familia-a", new Date("2026-12-11T10:00:00Z"))).toBe("familia-a/2026-12-11.json");
  });

  it("usa a data de hoje quando nao recebe uma data", () => {
    const hoje = new Date().toISOString().slice(0, 10);
    expect(caminhoBackup("familia-b")).toBe(`familia-b/${hoje}.json`);
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx vitest run scripts/backupHelpers.test.mjs`
Expected: FAIL com "caminhoBackup is not a function" (ou equivalente).

- [ ] **Step 3: Implementar `caminhoBackup` em `scripts/backupHelpers.mjs`**

```js
export function caminhoBackup(pastaFamilia, data = new Date()) {
  const iso = data.toISOString().slice(0, 10);
  return `${pastaFamilia}/${iso}.json`;
}
```

- [ ] **Step 4: Rodar o teste e confirmar que passa**

Run: `npx vitest run scripts/backupHelpers.test.mjs`
Expected: PASS (todos os testes do arquivo, antigos + 2 novos)

- [ ] **Step 5: Commit**

```bash
git add scripts/backupHelpers.mjs scripts/backupHelpers.test.mjs
git commit -m "feat: adiciona caminhoBackup para separar backups por familia"
```

---

## Task 10: `backup-lista-compras.mjs` escreve e lê dentro da subpasta da família

**Files:**
- Modify: `scripts/backup-lista-compras.mjs`

**Interfaces:**
- Consumes: `caminhoBackup` e `arquivosParaRemover` de `scripts/backupHelpers.mjs` (Task 9).

- [ ] **Step 1: Adicionar `BACKUP_FAMILY_FOLDER` à validação de variáveis obrigatórias**

```js
import { arquivosParaRemover, caminhoBackup } from "./backupHelpers.mjs";

const { BACKUP_DATABASE_URL, BACKUP_LIST_ID, BACKUP_FAMILY_FOLDER, BACKUP_REPO, BACKUP_REPO_TOKEN } = process.env;

for (const [nome, valor] of Object.entries({ BACKUP_DATABASE_URL, BACKUP_LIST_ID, BACKUP_FAMILY_FOLDER, BACKUP_REPO, BACKUP_REPO_TOKEN })) {
  if (!valor) throw new Error(`Variavel de ambiente ${nome} nao definida.`);
}
```

- [ ] **Step 2: Trocar a escrita e a limpeza de retenção pra usar a subpasta da família**

Substituir o trecho que hoje escreve em `${pastaRepo}/backups/${hoje}.json`, lê `readdirSync(`${pastaRepo}/backups`)`, e a linha de log final, por:

```js
const pastaFamilia = `${pastaRepo}/backups/${BACKUP_FAMILY_FOLDER}`;
const caminho = caminhoBackup(BACKUP_FAMILY_FOLDER);
mkdirSync(pastaFamilia, { recursive: true });
writeFileSync(`${pastaRepo}/backups/${caminho}`, dados);

const arquivos = readdirSync(pastaFamilia);
for (const arquivo of arquivosParaRemover(arquivos, 30)) {
  rmSync(`${pastaFamilia}/${arquivo}`);
}
```

(Remover a linha antiga `mkdirSync(`${pastaRepo}/backups`, ...)` e a variável `hoje` antiga — `caminho`, de `caminhoBackup`, já carrega a data e substitui as duas.)

- [ ] **Step 3: Atualizar a mensagem final de log pra citar o caminho com a família**

```js
console.log(`Backup salvo em ${BACKUP_REPO}/backups/${caminho}`);
```

- [ ] **Step 4: Rodar a suíte de testes existente, confirmar que nada quebrou**

Run: `npx vitest run scripts/backupHelpers.test.mjs`
Expected: PASS (este arquivo não muda a lógica testada, só quem a chama)

- [ ] **Step 5: Commit**

```bash
git add scripts/backup-lista-compras.mjs
git commit -m "feat: separa os backups diarios por subpasta de familia"
```

---

## Task 11 (MANUAL, com o Arthur presente): migrar os backups existentes da Família A pra `backups/familia-a/`

**Por quê:** hoje os backups da Família A estão direto na raiz de `backups/` no repositório privado de backup. Antes do workflow novo (Task 12/13) rodar, esses arquivos precisam estar na subpasta certa, senão a Task 10's `readdirSync(pastaFamilia)` não vai achá-los pra aplicar a retenção de 30 dias corretamente.

- [ ] **Step 1:** Clonar o repositório privado de backup (`arthurvasques-maker/lista-compras-backups`) localmente.
- [ ] **Step 2:** `mkdir backups/familia-a` e mover todo `.json` que está direto em `backups/` pra dentro de `backups/familia-a/` (`git mv`).
- [ ] **Step 3:** Commit + push.
- [ ] **Checkable:** no GitHub, `backups/familia-a/` tem todos os arquivos antigos, e `backups/` não tem mais nenhum `.json` direto na raiz.

---

## Task 12: Workflow do GitHub Action roda o backup das duas famílias

**Files:**
- Modify: `.github/workflows/backup-lista-compras.yml`

- [ ] **Step 1: Reescrever o workflow com dois steps, um por família**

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
      - name: Backup Família A
        run: node scripts/backup-lista-compras.mjs
        env:
          BACKUP_DATABASE_URL: ${{ secrets.BACKUP_DATABASE_URL_FAMILIA_A }}
          BACKUP_LIST_ID: ${{ secrets.BACKUP_LIST_ID_FAMILIA_A }}
          BACKUP_FAMILY_FOLDER: familia-a
          BACKUP_REPO: ${{ secrets.BACKUP_REPO }}
          BACKUP_REPO_TOKEN: ${{ secrets.BACKUP_REPO_TOKEN }}
      - name: Backup Família B
        run: node scripts/backup-lista-compras.mjs
        env:
          BACKUP_DATABASE_URL: ${{ secrets.BACKUP_DATABASE_URL_FAMILIA_B }}
          BACKUP_LIST_ID: ${{ secrets.BACKUP_LIST_ID_FAMILIA_B }}
          BACKUP_FAMILY_FOLDER: familia-b
          BACKUP_REPO: ${{ secrets.BACKUP_REPO }}
          BACKUP_REPO_TOKEN: ${{ secrets.BACKUP_REPO_TOKEN }}
```

- [ ] **Step 2: Commit**

```bash
git add .github/workflows/backup-lista-compras.yml
git commit -m "feat: workflow de backup passa a rodar as duas familias"
```

---

## Task 13 (MANUAL, com o Arthur presente): cadastrar os segredos novos no GitHub e confirmar a Action

- [ ] **Step 1:** No repositório do código, em **Settings → Secrets and variables → Actions**, renomear (ou recriar) os segredos existentes: `BACKUP_DATABASE_URL` → `BACKUP_DATABASE_URL_FAMILIA_A`, `BACKUP_LIST_ID` → `BACKUP_LIST_ID_FAMILIA_A`.
- [ ] **Step 2:** Cadastrar os segredos novos da Família B: `BACKUP_DATABASE_URL_FAMILIA_B` (databaseURL do projeto Firebase da Família B, Task 6), `BACKUP_LIST_ID_FAMILIA_B` (o token gerado na Task 7).
- [ ] **Step 3:** Manter `BACKUP_REPO` e `BACKUP_REPO_TOKEN` como estão (compartilhados pelas duas famílias).
- [ ] **Step 4:** Disparar o workflow manualmente (`workflow_dispatch`, aba Actions do GitHub).
- [ ] **Checkable:** a Action termina verde, e aparecem dois arquivos novos no repositório de backup — um em `backups/familia-a/<hoje>.json` com o conteúdo do banco da Família A, outro em `backups/familia-b/<hoje>.json` com o conteúdo do banco da Família B (confirmar o conteúdo de cada um bate com o banco certo, não invertido).

---

## Task 14: Revisão final + verificação manual combinada

- [ ] **Step 1: Rodar a suíte de testes inteira, em lotes de até 6 arquivos** (peculiaridade já documentada deste ambiente)

Run: `npx vitest run <lote de arquivos>` (repetir por lote)
Expected: todos os lotes verdes (exceto o hang pré-existente e já documentado de `ItemList.test.jsx` isolado, sem relação com esta frente).

- [ ] **Step 2: Revisão final de branch** — dispatch de um revisor independente (modelo mais capaz disponível) sobre todos os commits desta frente acumulados na `main`, seguindo o mesmo processo das frentes anteriores (Segurança, UX Core, Nota Fiscal).

- [ ] **Step 3 (MANUAL, com o Arthur presente): teste de instalação no Android, site da Família A**
  - Abrir o site da Família A num Android de verdade; confirmar que o navegador oferece "Instalar app"/"Adicionar à tela inicial".
  - Instalar; confirmar que o ícone (desenho da lista com itens marcados, verde sobre creme) aparece nítido na tela inicial, com o nome "Lista de Compras" embaixo.
  - Abrir o ícone instalado; confirmar que abre em tela cheia (sem barra de endereço) **direto na lista da Família A**, sem precisar digitar nada.

- [ ] **Step 4 (MANUAL, com o Arthur presente): confirmar visualmente o tema claro/escuro**
  - Alternar o tema do sistema (claro/escuro) com o app aberto; confirmar que a cor da barra do navegador/status acompanha (verde claro `#2F8F3B` / verde escuro `#3FA34C`).

- [ ] **Nota de fechamento da frente (não é uma task de código — registrar e parar aqui):** o teste de instalação no **iPhone**, pela própria Família B, é **obrigatório pra considerar esta frente fechada**, mas só pode acontecer na hora real da entrega do app pra eles (decisão do Arthur: "vamos ter que pedir quando chegar a hora", sem acesso a um iPhone de teste até então). Até lá, código, infraestrutura (Firebase/Netlify/backups da Família B) e o lado Android do PWA estão prontos e verificados — mas o `CLAUDE.md` só deve marcar "Distribuição + PWA" como **FECHADA** depois desse teste real confirmado.
