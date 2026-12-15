# Deploy na Netlify — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publicar o app novo (Next.js) num site Netlify novo, servindo a mesma lista de dados que a família já usa, e aposentar o site do `lista-compras.html` sem perder dado nem acesso.

**Architecture:** O app vira um **site estático** (`output: "export"` → pasta `out/`), servido pela Netlify sem nenhuma função serverless. O Firebase Realtime Database continua sendo o único back-end, falado direto do navegador. O cutover é uma troca de front-end sobre o mesmo nó do banco (`shopping-lists/compartilhada`), com o site antigo mantido no ar como rollback até a família confirmar a migração.

**Tech Stack:** Next.js 14 (App Router, static export), React 18, Firebase Realtime Database (SDK cliente), Vitest + Testing Library, Netlify.

**Spec:** `docs/superpowers/specs/2026-07-30-lista-compras-deploy-netlify-design.md`

## Global Constraints

- **Static export obrigatório.** Nada de rota de API, Server Component com dados, `next/image` ou `revalidate`. Qualquer coisa assim quebra o `output: "export"`.
- **Nenhum valor de variável de ambiente pode ser commitado.** As 7 chaves `NEXT_PUBLIC_FIREBASE_*` vivem no `.env.local` (fora do git) e no painel da Netlify. `netlify.toml` é versionado e não recebe valores.
- **`NEXT_PUBLIC_USE_FIREBASE_EMULATOR` nunca é cadastrada na Netlify.** Ausente = produção. O código só liga o emulador quando o valor é exatamente a string `"true"` (`src/lib/firebaseConfig.js`).
- **`.env.local` volta a `NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true` ao final da Task 6.** Só a Task 6 desliga a flag, e ela mesma restaura.
- **Nenhum teste contra a lista real.** Todo teste manual usa `?list=teste-deploy`, e a lista de teste é apagada ao final da tarefa que a criou.
- **A lista real é `compartilhada`** — 87 itens (3 abertos, 84 comprados), histórico de maio a julho de 2026. Confirmado por leitura em 2026-07-30.
- **Ações no painel da Netlify e mensagens à família são do Arthur.** As tasks 7, 9 e 10 são pontos de parada, não tarefas de código. Nenhum agente deve tentar executá-las.
- **Toda ação que escreve no Firebase de produção exige confirmação explícita do Arthur antes de rodar.**
- **A suíte de testes roda em lotes de ≤6 arquivos.** `npx vitest run` na suíte inteira trava neste ambiente (peculiaridade do harness com o worker pool sobre stdio destacado, não teste quebrado).
- **Os testes de repositório precisam do emulador ligado** (`npm run emulators` em outro terminal): `categoriesRepository.test.js`, `itemsRepository.test.js`, `tagsRepository.test.js` gravam em `shopping-lists/teste-vitest`.

---

## Estrutura de arquivos

| Arquivo | O que muda | Task |
|---|---|---|
| `next.config.mjs` | Passa a declarar `output: "export"` | 4 |
| `netlify.toml` | **Criado** — comando de build, pasta publicada, versão do Node | 4 |
| `.gitignore` | Ganha `out/` (saída do static export não pode ser commitada) | 4 |
| `scripts/seed-emulador-diagnostico.mjs` | Ganha cabeçalho declarando que é exclusivo de emulador | 5 |
| `.env.local` | Flag do emulador desligada e **restaurada** dentro da Task 6 | 6 |
| `backups/` | Recebe o export JSON de produção | 2 |
| `CLAUDE.md` | Fechamento do deploy no final | 10 |

Nenhum arquivo de `src/` é modificado. **Isso é intencional**: a spec concluiu que o código está pronto e que os itens legados já aparecem corretamente sob Mercado, sem migração de dados nem correção de código.

---

### Task 1: Baseline — suíte de testes verde

Antes de tocar em qualquer configuração, provar que o ponto de partida está limpo. Se algo já estiver vermelho aqui, **pare e investigue** — não siga para o deploy.

**Files:**
- Nenhum arquivo modificado. Task de verificação.

**Interfaces:**
- Consumes: nada.
- Produces: a certeza de que qualquer falha nas tasks seguintes foi introduzida por elas.

- [ ] **Step 1: Ligar o emulador do Firebase**

Em um terminal separado, que fica aberto durante toda a task:

```bash
npm run emulators
```

Esperado: log subindo e a porta `9000` ficando disponível. O log demora alguns segundos a aparecer — conferir a porta 9000 se a saída parecer travada.

- [ ] **Step 2: Rodar o lote 1 (5 arquivos)**

```bash
npx vitest run src/lib/itemHelpers.test.js src/lib/dbPaths.test.js src/lib/slugHelpers.test.js src/lib/tagHelpers.test.js src/lib/categoryHelpers.test.js
```

Esperado: `Test Files 5 passed`, exit code 0.

- [ ] **Step 3: Rodar o lote 2 (4 arquivos — precisam do emulador)**

```bash
npx vitest run src/lib/itemsRepository.test.js src/lib/categoriesRepository.test.js src/lib/tagsRepository.test.js src/lib/dashboardHelpers.test.js
```

Esperado: `Test Files 4 passed`. Se der erro de conexão, o emulador do Step 1 não está de pé.

- [ ] **Step 4: Rodar o lote 3 (6 arquivos)**

```bash
npx vitest run src/components/ItemRow.test.jsx src/components/ItemList.test.jsx src/components/ItemForm.test.jsx src/components/HistoryList.test.jsx src/components/ConfirmarValorRealModal.test.jsx src/components/ConnectionStatus.test.jsx
```

Esperado: `Test Files 6 passed`.

- [ ] **Step 5: Rodar o lote 4 (6 arquivos)**

```bash
npx vitest run src/components/CategoryManager.test.jsx src/components/CategoryBreakdown.test.jsx src/components/TagManager.test.jsx src/components/TagChip.test.jsx src/components/MonthlyBarChart.test.jsx src/components/Dashboard.test.jsx
```

Esperado: `Test Files 6 passed`.

- [ ] **Step 6: Rodar o lote 5 (4 arquivos)**

```bash
npx vitest run src/components/BottomNav.test.jsx src/components/MoreMenu.test.jsx src/components/ShareLink.test.jsx src/app/page.test.jsx
```

Esperado: `Test Files 4 passed`.

- [ ] **Step 7: Conferir a soma**

5 + 4 + 6 + 6 + 4 = **25 arquivos**, que é o total de arquivos de teste no repositório. Se a conta não fechar, algum arquivo ficou de fora — listar com `git ls-files "*.test.jsx" "*.test.js"` e rodar o que faltou.

Não há commit nesta task: nada foi modificado.

---

### Task 2: Backup do banco de produção

**PONTO DE PARADA — ação do Arthur.** Nenhum agente executa esta task.

**Files:**
- Create: `backups/projeto-firebase-familia-a-2026-07-30.json`

**Interfaces:**
- Consumes: nada.
- Produces: o arquivo de restauração que autoriza todas as tasks seguintes a tocarem produção.

- [ ] **Step 1: Exportar o JSON pelo console do Firebase**

No [Firebase Console](https://console.firebase.google.com/), abrir o projeto `projeto-firebase-familia-a` → **Realtime Database** → menu de três pontinhos no topo → **Export JSON**. É o mesmo procedimento da Task 1 do plano do porte.

Salvar como `E:\Projeto\backups\projeto-firebase-familia-a-2026-07-30.json`.

A pasta `backups/` já existe e já está no `.gitignore` — o arquivo **não** vai pro git, e é isso mesmo que se quer (dado real da família não entra no repositório).

- [ ] **Step 2: Conferir que o backup não está vazio**

```bash
node -e "const d=require('./backups/projeto-firebase-familia-a-2026-07-30.json'); const i=d['shopping-lists'].compartilhada.items; console.log('itens:', Object.keys(i).length)"
```

Esperado: `itens: 87` (ou mais, se a família tiver usado a lista entre a leitura de 2026-07-30 e o backup). **Se sair 0, `undefined` ou erro, o export falhou — refazer antes de seguir.**

- [ ] **Step 3: Confirmar com o Arthur**

Só depois de o backup existir e a contagem bater, as tasks seguintes podem tocar produção.

Não há commit: o backup é gitignored de propósito.

---

### Task 3: Reconferir as regras de segurança em produção

O `database.rules.json` do repositório diz uma coisa; o que está **aplicado** no banco pode ser outra. Só o console diz a verdade, e o app vai ficar publicamente acessível por link.

**Files:**
- Read-only: `database.rules.json`
- Nenhum arquivo modificado, a menos que as regras estejam divergentes (aí a task vira uma correção e o Arthur decide).

**Interfaces:**
- Consumes: nada.
- Produces: confirmação de que a superfície pública do app é a esperada.

- [ ] **Step 1: Ler as regras aplicadas no console**

Firebase Console → projeto `projeto-firebase-familia-a` → **Realtime Database** → aba **Regras**.

- [ ] **Step 2: Comparar com o esperado**

O conteúdo tem que ser equivalente a:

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

O que **tem** que ser verdade:
- A raiz nega leitura e escrita (`".read": false`, `".write": false` no nível de cima).
- A liberação existe **apenas** dentro de `shopping-lists/$listId`.

O que seria **problema** e obriga a parar: `".read": true` ou `".write": true` na raiz, ou qualquer regra fora de `shopping-lists`.

- [ ] **Step 3: Verificação independente por REST**

Este comando prova que a raiz está fechada, sem depender de leitura visual:

```bash
curl -s -o /dev/null -w "%{http_code}\n" "https://projeto-firebase-familia-a-default-rtdb.firebaseio.com/.json"
```

Esperado: `401` (permissão negada). **Se sair `200`, a raiz está aberta — pare e corrija as regras antes de qualquer outra coisa.**

- [ ] **Step 4: Registrar o resultado**

Se conferiu, seguir. Se divergiu, o Arthur decide se corrige agora (aplicando o `database.rules.json` do repositório) antes de continuar o deploy.

Não há commit se nada divergiu.

---

### Task 4: Static export, `netlify.toml` e `.gitignore`

A única mudança de configuração de build do plano inteiro.

**Files:**
- Modify: `next.config.mjs`
- Create: `netlify.toml`
- Modify: `.gitignore`

**Interfaces:**
- Consumes: nada.
- Produces: a pasta `out/` como artefato de build (usada pelas Tasks 6 e 7), e o contrato de build que a Netlify vai ler.

- [ ] **Step 1: Provar que o build atual NÃO gera `out/`**

Este é o "teste vermelho" da task: mostrar que o comportamento desejado ainda não existe.

```bash
rm -rf out .next && npm run build && ls out
```

Esperado: o build passa, mas `ls out` falha com "No such file or directory". O Next escreveu em `.next/`, não em `out/`.

- [ ] **Step 2: Adicionar `output: "export"` ao `next.config.mjs`**

Substituir o conteúdo inteiro de `next.config.mjs` por:

```js
/** @type {import('next').NextConfig} */
const nextConfig = {
  // Gera um site 100% estático em out/ — a Netlify só serve arquivos,
  // sem nenhuma função serverless. Ver decisão 1 da spec do deploy.
  output: "export"
};

export default nextConfig;
```

- [ ] **Step 3: Rodar o build e verificar que `out/` aparece**

```bash
rm -rf out .next && npm run build && ls out
```

Esperado: build passa e `ls out` lista pelo menos `index.html` e a pasta `_next`.

Se falhar com uma mensagem sobre `useSearchParams` e Suspense, algo mudou em `src/app/page.jsx` — o `<Suspense>` da linha 178 é o que torna o export possível.

- [ ] **Step 4: Verificar que o HTML gerado tem o app dentro**

```bash
node -e "const h=require('fs').readFileSync('out/index.html','utf8'); console.log('tem titulo:', h.includes('Lista de Compras')); console.log('tamanho:', h.length)"
```

Esperado: `tem titulo: true` e um tamanho de alguns milhares de caracteres.

- [ ] **Step 5: Criar o `netlify.toml`**

Criar `netlify.toml` na raiz do repositório:

```toml
# Configuração de build da Netlify, versionada de propósito: o repositório
# é a fonte da verdade, não o painel. Ver decisão 2 da spec do deploy.
#
# NENHUM valor de variável de ambiente entra aqui — este arquivo é público.
# As 7 chaves NEXT_PUBLIC_FIREBASE_* ficam no painel da Netlify.

[build]
  command = "npm run build"
  publish = "out"

[build.environment]
  # Next 14 é testado contra o Node 20 LTS. O ambiente local do Arthur roda
  # Node 24; fixar 20 aqui evita que a Netlify escolha sozinha uma versão
  # diferente a cada build. A divergência local/Netlify é conhecida e
  # aceita — o log do deploy e o smoke test cobrem o risco.
  NODE_VERSION = "20"
```

- [ ] **Step 6: Adicionar `out/` ao `.gitignore`**

O `.gitignore` já ignora `.next/`, mas **não** ignora `out/`. Sem isso, a saída do build inteira entraria num commit.

Adicionar a linha `out/` logo abaixo de `.next/`, deixando o arquivo assim:

```
node_modules/
.next/
out/
.env.local
backups/
.claude/worktrees/
*.log
.superpowers/
```

- [ ] **Step 7: Provar que `out/` está mesmo sendo ignorado**

```bash
git status --porcelain
```

Esperado: aparecem `next.config.mjs` (modificado), `netlify.toml` (novo) e `.gitignore` (modificado). **A pasta `out/` NÃO pode aparecer.** Se aparecer, o `.gitignore` não pegou.

- [ ] **Step 8: Rodar um lote de testes pra provar que a config não quebrou nada**

```bash
npx vitest run src/app/page.test.jsx src/lib/itemHelpers.test.js src/components/ItemList.test.jsx
```

Esperado: `Test Files 3 passed`. O Vitest não lê o `next.config.mjs`, então isso é uma checagem de sanidade barata, não uma cobertura nova.

- [ ] **Step 9: Commit**

```bash
git add next.config.mjs netlify.toml .gitignore
git commit -m "build: static export + netlify.toml para o deploy"
```

---

### Task 5: Marcar o seed sintético como exclusivo de emulador

A spec decidiu manter `scripts/seed-emulador-diagnostico.mjs` como ferramenta de dev, com uma ação associada: deixar explícito no arquivo que ele nunca deve apontar pra produção.

**Files:**
- Modify: `scripts/seed-emulador-diagnostico.mjs` (apenas o cabeçalho)

**Interfaces:**
- Consumes: nada.
- Produces: nada consumido por outras tasks. É documentação.

- [ ] **Step 1: Ler o começo do arquivo**

```bash
head -20 scripts/seed-emulador-diagnostico.mjs
```

Serve pra ver se já existe um cabeçalho e onde encaixar o novo texto sem duplicar o que já está lá.

- [ ] **Step 2: Inserir o cabeçalho no topo do arquivo**

Colocar este bloco como as primeiras linhas do arquivo, antes de qualquer `import`:

```js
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
```

- [ ] **Step 3: Verificar que o script continua sintaticamente válido**

```bash
node --check scripts/seed-emulador-diagnostico.mjs
```

Esperado: nenhuma saída e exit code 0. Qualquer erro de sintaxe apareceria aqui.

- [ ] **Step 4: Commit**

```bash
git add scripts/seed-emulador-diagnostico.mjs
git commit -m "docs: marca o seed sintetico como exclusivo de emulador"
```

---

### Task 6: Portão de verdade — build local apontando para produção

**A task mais importante do plano.** Como agora é static export, o `out/` gerado aqui é o **mesmo artefato** que a Netlify vai servir. Quase todo modo de falha do deploy aparece nesta task, antes de qualquer coisa ir pro ar.

**⚠️ Esta task escreve em produção** (cria a lista `teste-deploy`) e **modifica o `.env.local`**. Confirmar com o Arthur antes de começar.

**Files:**
- Modify (temporário, restaurado no Step 9): `.env.local`
- Create (temporário): `out/`, apagado implicitamente no próximo build

**Interfaces:**
- Consumes: o `output: "export"` da Task 4.
- Produces: a confiança de que o artefato funciona contra o Firebase real.

- [ ] **Step 1: Entender a armadilha antes de mexer**

O `.env.local` tem hoje, na linha 9:

```
NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true
```

Como a variável tem prefixo `NEXT_PUBLIC_`, o valor é **embutido no bundle no momento do build**. Um `npm run build` com o arquivo assim gera um `out/` que fala com `localhost:9000` — o teste passaria e não teria provado **nada** sobre produção.

- [ ] **Step 2: Desligar a flag do emulador**

Editar `.env.local` e trocar a linha 9 por:

```
NEXT_PUBLIC_USE_FIREBASE_EMULATOR=false
```

- [ ] **Step 3: Confirmar que a flag está desligada**

```bash
grep -n "USE_FIREBASE_EMULATOR" .env.local
```

Esperado: `9:NEXT_PUBLIC_USE_FIREBASE_EMULATOR=false`

- [ ] **Step 4: Build limpo**

```bash
rm -rf out .next && npm run build
```

Esperado: build passa e `out/` é criado.

- [ ] **Step 5: Provar pelo bundle que o app vai falar com produção**

Esta é a verificação que substitui a confiança. Ela lê o JavaScript gerado e procura os dois sinais:

```bash
node -e "
const fs=require('fs'),path=require('path');
let txt='';
(function walk(d){for(const f of fs.readdirSync(d,{withFileTypes:true})){
  const p=path.join(d,f.name);
  if(f.isDirectory())walk(p); else if(/\.(js|html)$/.test(f.name))txt+=fs.readFileSync(p,'utf8');
}})('out');
console.log('aponta pra producao:', txt.includes('projeto-firebase-familia-a-default-rtdb'));
console.log('resquicio de emulador:', /localhost.{0,6}9000|127\.0\.0\.1.{0,6}9000/.test(txt));
"
```

Esperado, exatamente:

```
aponta pra producao: true
resquicio de emulador: false
```

**Se `resquicio de emulador` sair `true`, pare.** O build pegou a flag antiga — apagar `.next/` e `out/` e refazer do Step 4.

- [ ] **Step 6: Servir a pasta `out/` localmente**

Em um terminal separado, que fica aberto:

```bash
npx --yes serve out --listen 4173
```

Esperado: mensagem indicando que está servindo em `http://localhost:4173`.

- [ ] **Step 7: Teste manual no navegador, contra a lista descartável**

Abrir **`http://localhost:4173/?list=teste-deploy`**. Nunca abrir sem o `?list=`, porque sem ele o padrão é `compartilhada` — a lista real da família.

Percorrer, nesta ordem:

1. A página carrega e o indicador de conexão fica **verde**.
2. As abas **Mercado** e **Farmácia** aparecem (a semeadura de categorias rodou na lista de teste).
3. Adicionar um item com valor estimado.
4. Marcar como comprado → o balão de confirmação de valor real aparece **e persiste** (não pisca e some — essa é a regressão do bug de arquitetura de 2026-07-26).
5. Confirmar um valor → o item aparece no **Histórico** com o valor, agrupado por mês.
6. Abrir o **Dashboard** → o valor confirmado está somado.
7. Abrir `http://localhost:4173/?list=teste-deploy` numa segunda aba e confirmar que uma alteração numa aba aparece na outra sem recarregar.

**Qualquer falha aqui bloqueia o deploy** — é exatamente para isso que esta task existe.

- [ ] **Step 8: Apagar a lista de teste do banco de produção**

```bash
curl -s -X DELETE "https://projeto-firebase-familia-a-default-rtdb.firebaseio.com/shopping-lists/teste-deploy.json"
```

Conferir que sumiu:

```bash
curl -s "https://projeto-firebase-familia-a-default-rtdb.firebaseio.com/shopping-lists/teste-deploy.json"
```

Esperado: `null`

- [ ] **Step 9: RESTAURAR a flag do emulador**

Editar `.env.local` e voltar a linha 9 para:

```
NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true
```

**Este passo não é opcional.** Sem ele, todo `npm run dev` e toda verificação manual futura passam a gravar direto na lista real da família — exatamente o acidente registrado na memória `project_lista_compras_dev_aponta_producao`.

- [ ] **Step 10: Confirmar a restauração**

```bash
grep -n "USE_FIREBASE_EMULATOR" .env.local
```

Esperado: `9:NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true`

- [ ] **Step 11: Confirmar que nada de produção vazou pro git**

```bash
git status --porcelain
```

Esperado: **saída vazia.** O `.env.local` é gitignored e voltou ao valor original; `out/` é gitignored desde a Task 4. Se algo aparecer, investigar antes de seguir.

Não há commit: nenhuma mudança rastreada foi feita nesta task.

---

### Task 6A: Publicar o repositório no GitHub (privado)

**Acrescentada em 2026-07-31**, depois de descobrir que o projeto não tinha repositório remoto — a Task 7 presumia um GitHub que não existia. Ver decisão 4b da spec.

**PONTO DE PARADA PARCIAL:** a criação do repositório é ação do Arthur (o `gh` CLI não está instalado nesta máquina). O `git remote add` e o `push` podem ser feitos por comando depois que o repositório existir.

**Files:**
- Nenhum arquivo do repositório muda. O que muda é a configuração do git local (`remote`).

**Interfaces:**
- Consumes: nada.
- Produces: a URL do repositório, que a Task 7 Step 1 usa para conectar a Netlify.

- [ ] **Step 1: Confirmar que o histórico está limpo antes de publicar**

Publicar histórico é irreversível na prática. Rodar:

```bash
git log --all --diff-filter=A --name-only --pretty=format: | sort -u | grep -Ei "backup|\.env|secret|credential|serviceaccount"
```

Esperado: **apenas** `.env.local.example`. Conferir que ele tem só as chaves vazias:

```bash
cat .env.local.example
```

Esperado: 7 linhas terminando em `=`, sem nenhum valor depois do sinal de igual.

**Se aparecer qualquer arquivo de backup ou um `.env` com valores, pare** — o histórico precisaria ser reescrito antes de publicar.

- [ ] **Step 2: Criar o repositório vazio no GitHub**

*(Ação do Arthur, em github.com.)* Criar um repositório **privado**, sem README, sem `.gitignore` e sem licença — o repositório local já tem tudo, e qualquer arquivo inicial criaria conflito no primeiro push.

Sugestão de nome: `lista-de-compras`.

Anotar a URL (ex.: `https://github.com/<usuario>/lista-de-compras.git`).

- [ ] **Step 3: Ligar o repositório local ao remoto**

Substituir `<URL>` pela URL do Step 2:

```bash
git remote add origin <URL>
git remote -v
```

Esperado: duas linhas, `origin` para fetch e para push.

- [ ] **Step 4: Push da branch `main`**

```bash
git push -u origin main
```

Se o Windows pedir autenticação, o Git Credential Manager abre uma janela do navegador para entrar no GitHub. Se pedir senha no terminal, **não** é a senha da conta — o GitHub exige um Personal Access Token.

- [ ] **Step 5: Confirmar que subiu inteiro**

```bash
git status -sb
```

Esperado: `## main...origin/main` sem `ahead`/`behind`.

E conferir no site que `netlify.toml`, `next.config.mjs` e a pasta `src/` estão lá, e que **não** existe nem `.env.local` nem `backups/`.

Não há commit: só configuração de remote.

---

### Task 7: Criar o site na Netlify e publicar

**PONTO DE PARADA — ação do Arthur, no painel da Netlify.** Nenhum agente executa esta task.

**Files:**
- Nenhum arquivo do repositório. Configuração no painel.

**Interfaces:**
- Consumes: `netlify.toml` da Task 4; o `.env.local` como fonte dos valores.
- Produces: a URL pública nova, usada nas Tasks 8 e 9.

- [ ] **Step 1: Criar o site a partir do repositório**

Netlify → **Add new site** → **Import an existing project** → **GitHub** → autorizar o acesso → escolher o repositório criado na **Task 6A** → branch de produção: `main`.

Se o repositório privado não aparecer na lista, é porque a autorização da Netlify foi concedida só para repositórios selecionados — nesse caso, editar a permissão do app da Netlify no GitHub e incluir este repositório.

O comando de build e a pasta publicada **já vêm do `netlify.toml`** (`npm run build` e `out`). Se o painel sugerir algo diferente, o `netlify.toml` prevalece — não é preciso corrigir na tela.

- [ ] **Step 2: Escolher o subdomínio**

Em **Site configuration → Change site name**, escolher um nome. A URL fica `https://<nome>.netlify.app`. Anotar — é o link que vai pra família.

- [ ] **Step 3: Cadastrar as 7 variáveis de ambiente**

Em **Site configuration → Environment variables**, adicionar uma a uma, copiando os valores do `.env.local`:

```
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_DATABASE_URL
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
NEXT_PUBLIC_FIREBASE_APP_ID
```

**NÃO cadastrar `NEXT_PUBLIC_USE_FIREBASE_EMULATOR`.** Ausente significa produção. Cadastrar essa flag com o valor `"true"` faria o app publicado tentar falar com um emulador que não existe no servidor.

- [ ] **Step 4: Disparar o deploy**

**Deploys → Trigger deploy → Deploy site.** Se o site já tentou buildar antes de as variáveis existirem, este redeploy é necessário — variáveis só entram em builds novos.

- [ ] **Step 5: Confirmar que o deploy terminou com sucesso**

Esperado: o deploy fica **Published**. Se falhar, ir direto pra Task 8 Step 1, que é a leitura do log.

---

### Task 8: Log do deploy e smoke test na URL publicada

**Files:**
- Nenhum. Task de verificação, contra a lista descartável.

**Interfaces:**
- Consumes: a URL da Task 7.
- Produces: o sinal verde para enviar o link à família (Task 9).

- [ ] **Step 1: Ler o log do deploy**

Netlify → **Deploys** → abrir o deploy mais recente → **Deploy log**.

O que **tem** que estar lá:
- `npm run build` rodando e terminando sem erro.
- Menção a publicar o diretório `out`.
- Node 20 sendo usado (do `NODE_VERSION` do `netlify.toml`).

O que seria **sinal de problema**: o `@netlify/plugin-nextjs` criando funções serverless / edge functions. Com `output: "export"` ele deve se comportar como passa-a-diante. Se aparecerem funções sendo criadas, **parar e ajustar a configuração antes de divulgar o link** — a spec previu exatamente esta checagem (decisão 2).

- [ ] **Step 2: Confirmar que o site publicado aponta pra produção**

Substituir `<URL>` pela URL do site novo:

```bash
curl -s "<URL>/" | head -c 400
```

Esperado: HTML da página (não um erro 404 ou uma página de erro da Netlify).

- [ ] **Step 3: Smoke test no navegador, contra a lista descartável**

Abrir **`<URL>/?list=teste-deploy`**. De novo: **nunca sem o `?list=`**, que cairia na lista real.

Repetir o mesmo roteiro da Task 6 Step 7:

1. Página carrega, indicador de conexão **verde**.
2. Abas Mercado e Farmácia aparecem.
3. Adicionar item com valor estimado.
4. Marcar como comprado → balão aparece **e persiste**.
5. Confirmar valor → item no Histórico com o valor, agrupado por mês.
6. Dashboard soma o valor.
7. Segunda aba (ou o celular, que é o alvo real) sincroniza em tempo real.

- [ ] **Step 4: Testar no celular**

O app é usado no celular. Abrir `<URL>/?list=teste-deploy` num aparelho e conferir que a **BottomNav fica fixa** e que o layout não estoura horizontalmente.

- [ ] **Step 5: Apagar a lista de teste**

```bash
curl -s -X DELETE "https://projeto-firebase-familia-a-default-rtdb.firebaseio.com/shopping-lists/teste-deploy.json"
curl -s "https://projeto-firebase-familia-a-default-rtdb.firebaseio.com/shopping-lists/teste-deploy.json"
```

Esperado do segundo comando: `null`

- [ ] **Step 6: Confirmar que a lista real segue intacta**

```bash
node -e "
fetch('https://projeto-firebase-familia-a-default-rtdb.firebaseio.com/shopping-lists/compartilhada/items.json')
  .then(r=>r.json()).then(d=>console.log('itens na lista real:', Object.keys(d||{}).length));
"
```

Esperado: **87** (ou mais, se a família tiver usado o app antigo nesse meio-tempo — o que é normal, já que ele continua no ar). O que **não** pode acontecer é o número cair.

---

### Task 9: Enviar o link à família e confirmar a migração

**PONTO DE PARADA — ação do Arthur.** Nenhum agente executa esta task.

**Files:**
- Nenhum.

**Interfaces:**
- Consumes: a URL validada na Task 8.
- Produces: a confirmação que autoriza a Task 10.

- [ ] **Step 1: Montar o link definitivo**

`https://<nome>.netlify.app/?list=compartilhada`

O `?list=compartilhada` é o mesmo de hoje — é o que faz os 87 itens reais aparecerem de cara.

- [ ] **Step 2: Enviar com os dois avisos**

Rascunho pronto para adaptar:

> Pessoal, a lista de compras mudou de endereço e ficou bem melhor. Link novo: `<link>`
>
> Salvem esse no lugar do antigo — o antigo vai sair do ar em alguns dias.
>
> Duas coisas: tudo que já estava lá continua lá, incluindo o histórico dos meses passados. E as compras antigas aparecem sem preço, porque na versão antiga não dava pra registrar valor — daqui pra frente dá, e o app pergunta o preço quando vocês marcam um item como comprado.
>
> Enquanto o link antigo ainda funcionar, usem só o novo pra comprar, senão o resumo de gastos fica errado.

- [ ] **Step 3: Confirmar aparelho por aparelho**

Esperar cada pessoa confirmar que abriu o link novo e que **vê os itens dela**. Não é formalidade: é a única verificação de que o app funciona no navegador real de cada uma, que pode ser diferente do que foi testado.

- [ ] **Step 4: Ponto de decisão sobre a vírgula decimal**

Pedir que alguém tente digitar um preço com **vírgula** (ex.: `12,50`) no balão de valor real. O balão já trata vírgula (`type="text"` + `normalizeValor`), mas os campos de valor estimado do formulário de adicionar e da edição ainda são `type="number"` — e o comportamento com vírgula depende do locale do aparelho.

Se alguém reclamar, é a mesma troca já feita no balão, e vira item do pós-deploy — **não** motivo pra travar o deploy.

---

### Task 10: Despublicar o site antigo e fechar a documentação

**Só rodar depois da confirmação da Task 9 Step 3.** Enquanto o site antigo estiver no ar, o rollback é não-ação: basta a família voltar ao link velho.

**Files:**
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: a confirmação da Task 9.
- Produces: o estado final documentado do projeto.

- [ ] **Step 1: Despublicar — NÃO excluir — o site antigo**

*(Ação do Arthur, no painel.)* Netlify → site antigo → **Site configuration → Status → Stop publishing** (ou o equivalente de despublicar).

**Não excluir o site.** Despublicar mantém o histórico de deploys, então republicar o HTML antigo continua sendo um clique. Excluir descarta tudo e o rollback passaria a exigir recriar o site do zero. Excluir de vez é decisão separada, para semanas depois, e está fora do escopo deste plano (decisão 4 da spec).

- [ ] **Step 2: Confirmar que o site antigo saiu do ar**

```bash
curl -s -o /dev/null -w "%{http_code}\n" "<URL-DO-SITE-ANTIGO>"
```

Esperado: um código de erro (`404`, ou o que a Netlify devolver para site despublicado), **não** `200`.

- [ ] **Step 3: Conferir a lista real uma última vez**

```bash
node -e "
fetch('https://projeto-firebase-familia-a-default-rtdb.firebaseio.com/shopping-lists/compartilhada/items.json')
  .then(r=>r.json()).then(d=>{
    const i=Object.values(d||{});
    console.log('total:', i.length, '| abertos:', i.filter(x=>!x.checked).length, '| comprados:', i.filter(x=>x.checked).length);
  });
"
```

Esperado: o total é **≥ 87**. Serve pra confirmar, por número, que a migração não perdeu nada.

- [ ] **Step 4: Atualizar o `CLAUDE.md`**

Na seção **"Prioridade ativa"**, logo depois do parágrafo que começa com **"Verificação manual no navegador (Task 14) CONCLUÍDA em 2026-07-30"**, inserir:

```markdown
**DEPLOY CONCLUÍDO em 2026-07-30** (spec `docs/superpowers/specs/2026-07-30-lista-compras-deploy-netlify-design.md`, plano `docs/superpowers/plans/2026-07-30-lista-compras-deploy-netlify.md`). O app está no ar num site Netlify novo, servindo a mesma lista (`?list=compartilhada`) que a família já usava. Modo de build: **static export** (`output: "export"` + `netlify.toml`, publicando `out/`) — sem função serverless. As 7 variáveis `NEXT_PUBLIC_FIREBASE_*` vivem no painel da Netlify; `NEXT_PUBLIC_USE_FIREBASE_EMULATOR` não foi cadastrada de propósito. O site antigo do `lista-compras.html` foi **despublicado, não excluído** (rollback continua a um clique); excluir de vez é decisão futura. Nenhuma migração de dados foi necessária: os 87 itens legados já aparecem sob Mercado, porque `normalizeCategoria` devolve `"mercado"` quando o campo está ausente. As 84 compras antigas aparecem sem preço e o Dashboard mostra R$ 0 em mai/jun/jul — **decisão do Arthur: fica assim**, sem correção retroativa. **Próximo item do roadmap: ⑤ Nota fiscal (pós-deploy).**
```

- [ ] **Step 5: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: deploy na Netlify concluido — app no ar, site antigo despublicado"
```

- [ ] **Step 6: Espelhar no cofre Obsidian**

Atualizar `E:\lista-financas\Projeto Lista de Compras\Lista de Compras - Deploy na Netlify.md` com uma seção final "Resultado", registrando a URL nova, a data do go-live e o que ficou pro pós-deploy. É o fluxo já combinado com o Arthur: toda spec/plano fechado ganha cópia resumida no cofre.

---

## Pós-deploy — itens registrados, fora deste plano

Não fazer nada disso aqui. Está listado para não se perder:

1. **⑤ Nota fiscal** — primeiro item do roadmap pós-deploy.
2. **Excluir de vez o site antigo** na Netlify, semanas depois (Task 10 apenas despublica).
3. **Vírgula decimal nos campos `type="number"`** de valor estimado (formulário de adicionar e edição), se a família reclamar — ver Task 9 Step 4.
4. **Papercut da aba "Sem categoria" vazia** após reatribuir o último órfão — conhecido e aceito desde 2026-07-30.
5. **Assimetria cru vs. normalizado** em `deleteCategoryWithItems` (`src/lib/categoriesRepository.js:83`), registrada como residual não bloqueante na spec.
6. **PWA / atalho de tela inicial** com manifest e ícone, se a família pedir.

---

## Autorrevisão do plano

**Cobertura da spec:**

| Item da spec | Task |
|---|---|
| Decisão 1 — static export | Task 4 (Steps 1-4) |
| Decisão 2 — `netlify.toml` versionado + checagem do log | Task 4 (Step 5), Task 8 (Step 1) |
| Decisão 3 — variáveis no painel, flag do emulador ausente | Task 7 (Step 3) |
| Decisão 4 — site novo, link novo, despublicar não excluir | Tasks 7, 9, 10 |
| Decisão 5 — seed fica, com cabeçalho | Task 5 |
| Decisão 6 — subdomínio `*.netlify.app` | Task 7 (Step 2) |
| Segurança — reconferir regras no console | Task 3 |
| Sequência passo 1 — suíte verde | Task 1 |
| Sequência passo 2 — backup | Task 2 |
| Sequência passo 4 — portão de verdade + armadilha da flag | Task 6 |
| Sequência passo 5 — limpar lista de teste + restaurar flag | Task 6 (Steps 8-10) |
| Smoke test na URL publicada | Task 8 |
| Comunicação com a família (2 avisos + pedido prático) | Task 9 (Step 2) |
| Rollback é não-ação até o passo 10 | Task 10 (cabeçalho e Step 1) |

Sem lacunas.

**Placeholders:** nenhum "TBD"/"TODO". Todo passo que muda código mostra o conteúdo final; todo comando traz a saída esperada. Os únicos valores não preenchidos são `<URL>` e `<URL-DO-SITE-ANTIGO>`, que só existem depois da Task 7 e são anotados lá (Task 7 Step 2).

**Consistência:** `?list=teste-deploy` é o mesmo identificador nas Tasks 6 e 8, e é apagado em ambas. `?list=compartilhada` aparece só na Task 9, como link definitivo. `NEXT_PUBLIC_USE_FIREBASE_EMULATOR` é desligada e restaurada dentro da mesma task (6), e nunca cadastrada na Netlify (7). A pasta publicada é `out` no `netlify.toml` (Task 4), no `.gitignore` (Task 4) e no log do deploy (Task 8).
