# Deploy na Netlify — kickoff (insumo pro brainstorming)

> **O que é este documento:** o ponto de partida pra sessão de brainstorming do deploy. **Não é spec nem plano** — é só o levantamento do que já se sabe e das decisões em aberto, pra a próxima sessão não precisar redescobrir tudo. As decisões de verdade saem do brainstorming e depois viram spec/plano no padrão de sempre.

## Onde estamos

O **Debugging Pré-Deploy fechou em 2026-07-30** — todos os 9 achados do diagnóstico corrigidos, revisados e verificados no navegador (os 5 checks da verificação manual passaram, nenhum bug). O código em `main` está pronto pra publicar. A **plataforma já foi decidida: Netlify** (2026-07-29, via `anthropic-skills:decision-council` — critério decisivo foi a experiência tranquila do Arthur com o app antigo lá). Falta planejar e executar o deploy em si.

**Contexto importante que o app antigo já estabeleceu:** a família usa hoje o `lista-compras.html` antigo, que aponta pro **mesmo projeto Firebase de produção** (`projeto-firebase-familia-a`) com o histórico real. O app novo lê/grava **o mesmo banco**. Ou seja, o deploy é uma **troca de front-end sobre os mesmos dados**, não um app do zero — isso muda como pensamos o corte (cutover) e o risco.

## Fatos técnicos já levantados (conferidos no repo em 2026-07-30)

- **Framework:** Next.js (App Router) — `next.config.mjs` está **vazio** (config padrão). Scripts: `build` = `next build`, `start` = `next start`.
- **Não existe `netlify.toml`** no repo ainda — a configuração de build pro Netlify precisa ser decidida/criada.
- **Variáveis de ambiente** (de `.env.local.example`): 7 chaves `NEXT_PUBLIC_FIREBASE_*` (API_KEY, AUTH_DOMAIN, DATABASE_URL, PROJECT_ID, STORAGE_BUCKET, MESSAGING_SENDER_ID, APP_ID). Todas `NEXT_PUBLIC_` (embarcadas no bundle do cliente). O `.env.local` real **não está no git** (correto) — os valores vão ter que ser cadastrados no painel do Netlify.
- **Flag do emulador:** `NEXT_PUBLIC_USE_FIREBASE_EMULATOR` só liga o emulador quando `=== "true"` (`src/lib/firebaseConfig.js`). Em produção ela **não pode existir / tem que ser diferente de "true"**, senão o app publicado tentaria falar com um emulador que não existe no servidor.
- **Seed sintético:** `scripts/seed-emulador-diagnostico.mjs` está rastreado no git. Ele mira **só o emulador** e **não é importado pelo app** (não vai pro bundle), então é inofensivo em produção — mas a spec do diagnóstico listou "remoção do seed sintético" como pendência pré-deploy. Decidir: remover antes de publicar, ou manter como ferramenta de dev.
- **Regras de segurança do banco:** já foram confirmadas seguras em 2026-07-24 (memória `project_lista_compras_firebase_regras_seguras`). Vale **reconferir** antes de expor o app publicamente.

## Decisões em aberto (pauta do brainstorming)

1. **Modo de build no Netlify.** Next.js App Router no Netlify normalmente usa o runtime oficial do Next (plugin `@netlify/plugin-nextjs`). Mas este app é essencialmente client-side (Firebase client SDK, páginas `"use client"`) — dá pra cogitar **static export** (`output: "export"`) e servir como site estático puro? Trade-offs a discutir: simplicidade/custo vs. compatibilidade com o App Router e futuras features (nota fiscal, versão pública).
2. **Como cadastrar as 7 variáveis de ambiente** no Netlify (painel vs. `netlify.toml` — nunca commitar os valores) e conferir que a flag do emulador fica desligada em produção.
3. **Seed sintético:** remover `scripts/seed-emulador-diagnostico.mjs` antes do deploy ou manter?
4. **Domínio / URL.** Subdomínio `*.netlify.app` ou domínio próprio? Existe um site Netlify antigo (do `lista-compras.html`) pra **substituir/reaproveitar**, ou cria um site novo? Como a família recebe o link novo (o app é acessado por link com `?list=...`).
5. **Cutover sobre o mesmo banco de produção.** Como fazer a troca do app antigo pro novo sem sustos, já que os dois falam com o mesmo Firebase. Testar em preview/staging do Netlify antes de mandar o link definitivo pra família? Precisa de backup do banco antes (como nas Tasks 1/10 do porte)?
6. **Checklist de "go-live":** build passando, testes verdes, regras de segurança conferidas, variáveis certas, seed removido (se decidido), e um smoke test no ambiente publicado antes de divulgar.

## Fora do escopo do deploy

⑤ Nota fiscal e toda a versão pública (contas/Firestore/Auth/Play Store) continuam pós-deploy — não entram nesta sessão.

## Ao abrir o brainstorming

Rodar `superpowers:brainstorming` usando este documento como insumo. Ao fechar as decisões, gerar a spec e o plano no padrão do projeto (arquivo em `docs/superpowers/` + cópia resumida no cofre Obsidian `E:\lista-financas\Projeto Lista de Compras\`), como combinado. Ver também `docs/superpowers/specs/2026-07-23-lista-compras-roadmap-design.md` (seção da plataforma de deploy) e a memória `project_lista_compras_reformulacao`.
