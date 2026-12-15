# Debugging Pré-Deploy — verificação manual CONCLUÍDA (2026-07-30)

> **✅ FECHADO em 2026-07-30.** Todos os 5 checks foram verificados no navegador (emulador, lista `verificacao-debug`). Checks 1/3/4 verificados em 2026-07-29; check 2 (reordenação concorrente) e o restante do check 5 verificados pelo Arthur em 2026-07-30, mais um passe automatizado de reforço via Claude-in-Chrome (filtro de tag AND na lista e no histórico, Dashboard = R$ 43,50 com quebra Farmácia 30 / Mercado 13,50). Nenhum bug em nenhum cenário. O check 1 tinha revelado um bug real (seletor do órfão), já corrigido e commitado. **Próximo passo: deploy na Netlify.** O restante deste documento é o histórico do roteiro.

---

# Debugging Pré-Deploy — o que falta (para o Arthur, manhã de 2026-07-29)

**Status:** as 13 tasks de código estão **concluídas, revisadas e commitadas em `main`** (commits `65d6975`..`1203a30`). A revisão final de branch (modelo Opus) deu **"Ready to merge: Yes"**, com os 9 achados do diagnóstico corrigidos e zero problema Critical/Important. A suíte inteira (25 arquivos de teste) passou verde (rodada em lotes).

**Só falta a verificação manual no navegador** (Task 14, Steps 1-2 do plano) — que **não dá pra automatizar** (o gesto de arrastar do Framer Motion não é disparável por automação, e os diálogos `window.confirm` de exclusão bloqueiam o navegador controlado). É isso que você faz de manhã.

**Progresso 2026-07-29 (sessão guiada com Claude-in-Chrome):** os checks **1 (item órfão)**, **3 (histórico com filtro)** e **4 (BottomNav fixa)** foram verificados no navegador e passaram. O check 1 revelou um **bug real** (não só papercut) que foi **corrigido, testado e commitado** — ver seção 1 abaixo.

**Progresso 2026-07-30 — CONCLUÍDO:** os checks **2 (reordenação concorrente)** e **5 (regressão geral)** foram verificados — o 2 pelo Arthur (arrastar em duas abas, sem sobrescrita) e o 5 por ele + um passe automatizado de reforço (filtro de tag AND na lista e no histórico, Dashboard R$ 43,50 conferido). **Todos os 5 checks passaram, nenhum bug. Verificação manual fechada → próximo é o deploy na Netlify.**

---

## Antes de começar (SEM ISSO, NÃO TESTE)

Confirmar que o dev server aponta pro **emulador**, não pra produção (ver memória `project_lista_compras_dev_aponta_producao`):

1. `.env.local` tem `NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true`.
2. O emulador está rodando: `npm run emulators` (porta 9000). *(Deixei um emulador rodando nesta sessão; se você reiniciou a máquina, suba de novo.)*
3. Só então `npm run dev` e abrir com uma lista de teste na URL (ex.: `?list=verificacao-debug`), **nunca** a lista real "compartilhada" da família.

---

## Roteiro de verificação

### 1. Item órfão — Important 2 ✅ VERIFICADO (2026-07-29, com fix)
Verificado no navegador (Claude-in-Chrome, emulador, lista `verificacao-debug`). Achados:
- Confirmado que **excluir categoria já apaga os itens dela em cascata** (`deleteCategoryWithItems`) — no fluxo normal de 1 cliente **não sobra órfão**. O órfão só nasce da corrida entre 2 aparelhos (form aberto num, categoria excluída no outro). Pra testar a rede de segurança, injetou-se um órfão real direto no emulador.
- ✅ Com um órfão de verdade, a aba **"Sem categoria"** aparece e o item fica resgatável; **escolher uma categoria válida no seletor** tira ele do fallback e leva pra aba certa (`categoria` gravada corretamente, conferido no banco).
- 🐛 **BUG REAL ENCONTRADO E CORRIGIDO (não era só papercut):** o seletor não abria "em branco" como a revisão supunha — abria mostrando **"Mercado"** (uma categoria válida aparente), mas por baixo ainda guardava a categoria morta. Salvar **sem tocar no seletor** regravava a categoria inexistente → **item continuava órfão sem avisar**. Como o propósito da tela é *resgatar* o órfão, uma UI que engana anula a feature. **Corrigido** (decisão do Arthur via pergunta: "placeholder + trava"): o seletor de um órfão inicia em **"— escolha uma categoria —"** e o botão **Salvar fica desabilitado** até escolher uma categoria válida (guard também no submit via Enter). 2 testes novos em `ItemRow.test.jsx` (26/26 verde) + verificado no navegador. Ver `ItemRow.jsx`.

### 2. Reordenação concorrente — Important 3 ✅ VERIFICADO (2026-07-30, pelo Arthur)
- Abrir a **mesma lista em duas abas** do navegador.
- Selecionar **"Minha ordem"** nas duas.
- Arrastar itens **diferentes** em cada aba, com poucos segundos de diferença.
- ✅ Confirmado pelo Arthur com o cenário semeado (6 itens abertos no Mercado): a ordem dos **dois** itens se manteve — um não apagou o do outro. A correção do `reorderByPath` (regrava só o intervalo movido, lendo a ordem atual antes) segura a concorrência como esperado.

### 3. Histórico com filtro — Minor 1 ✅ VERIFICADO (2026-07-29)
Verificado no navegador (emulador, dados semeados: Mercado com Arroz/aberto+tag, Feijao/comprado+tag, Macarrao/comprado sem tag; Farmácia com Dipirona/comprado+tag).
- ✅ Aba Mercado sem filtro: histórico mostra Feijao + Macarrao; **Dipirona (Farmácia) não aparece** — histórico já respeita a aba de categoria.
- ✅ Ligando o chip de tag **Promocao**: histórico passa a mostrar **só o Feijao** (Macarrao, sem a tag, some) — respeita categoria **E** tag ao mesmo tempo (filtro AND).

### 4. BottomNav fixa — Minor 2 ✅ VERIFICADO (2026-07-29)
- Abrir a tela "Mais" (conteúdo curto).
- ✅ Confirmado no navegador: com a tela "Mais" (conteúdo curto), a barra **Listas | Dashboard | Mais** fica **colada no rodapé** da janela, não flutuando no meio.

### 5. Regressão geral ✅ VERIFICADO (2026-07-30)
- Adicionar/editar/remover item, marcar como comprado com confirmação de valor real, CRUD de categorias/tags, filtro de tags AND, Dashboard — tudo continua funcionando.
- ✅ Testado pelo Arthur (add/editar/remover, marcar comprado, CRUD) sem nenhum bug nos cenários que ele pensou.
- ✅ Passe automatizado de reforço (Claude-in-Chrome, seed limpo): **filtro de tag AND** na lista de abertos (chip Promoção → só Feijão) **e no histórico** (só Açúcar; Óleo, sem a tag, some) — Minor 1 conferido nas duas superfícies; toggle do chip liga/desliga limpo. **Dashboard**: total de Jul/26 = **R$ 43,50** (Óleo 8,50 + Açúcar 5 + Vitamina C 30), quebra por categoria Farmácia R$ 30,00 / Mercado R$ 13,50, meses anteriores R$ 0,00 — agregação mensal e por categoria corretas, `valorReal` usado nos comprados.

---

## Decisões de polimento opcionais (sua escolha — nenhuma bloqueia o deploy)

A revisão final apontou 2 papercuts Minor "aceitáveis pra subir". Decida de manhã se quer que eu resolva antes do deploy ou deixe pro pós-deploy:

1. ~~**Seletor de categoria em branco pro órfão** (`ItemRow.jsx`)~~ ✅ **RESOLVIDO em 2026-07-29** — a verificação manual mostrou que não era só cosmético (o seletor mostrava "Mercado" mas salvava a categoria morta, mantendo o órfão sem avisar). Corrigido de vez: placeholder "— escolha uma categoria —" + Salvar travado até escolher categoria válida. Ver seção 1 do roteiro acima e `ItemRow.jsx`.
2. **Aba "Sem categoria" vazia depois de reatribuir o último órfão** (`page.jsx`): ao reatribuir o último órfão, a aba fica selecionada mas some o botão, mostrando área vazia até você clicar em outra aba. Melhoria possível: quando não houver mais órfão, o `page.jsx` cair de volta pra primeira categoria automaticamente. *(Aceitável como está.)*

Outros Minor da revisão foram triados como aceitáveis sem ação (ordem de 2 testes no arquivo; escrita parcial de `ordem` assumir ids persistidos — inofensivo pros chamadores atuais).

---

## Depois da verificação manual

Se tudo passar: a sessão de Debugging Pré-Deploy fecha, e o próximo item do roadmap é o **deploy na Netlify** (decisão fechada em 2026-07-29 via `anthropic-skills:decision-council` — ver `2026-07-23-lista-compras-roadmap-design.md`), seguido de **⑤ Nota fiscal** no pós-deploy.

Se algo falhar: me avise o quê e eu abro uma sessão de correção (`systematic-debugging`).

## Nota de infraestrutura de teste (pra não estranhar)
Rodar `npx vitest run` (suíte inteira, 24+ arquivos) **trava** neste ambiente quando o terminal manda o comando pro background — é uma peculiaridade do harness com o worker pool do vitest sobre stdio destacado, **não** um teste quebrado. Rodar em **lotes pequenos** (≤6 arquivos) funciona sempre. Registrado no ledger e na memória.
