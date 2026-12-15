# Roadmap — Versão Família — Design

Data: 2026-07-23

**Emendado em 2026-07-27:** reprioritização pra acelerar o caminho até o deploy — ver seção "Reprioritização decidida em 2026-07-27" abaixo. A ordem priorizada e as seções ③, ⑤ e "Próximos passos" foram atualizadas; o restante do documento (①, ②, ④, navegação mobile) continua valendo como registro histórico dessas decisões.

## Contexto

Os três planos anteriores da versão família — porte do app antigo, simplificação do fluxo de compra, polimento visual — estão concluídos e commitados em `main`. Este documento organiza a fila do que vem a seguir, ainda dentro da versão família (a versão pública/SaaS continua fora de escopo, ver "Fora de escopo" abaixo).

Este é um documento de **sequenciamento**, não a spec detalhada de cada feature. Cada item da fila ganha sua própria spec (via `superpowers:brainstorming`) quando chegar a vez dele.

## Princípio geral

Todas as features abaixo são **aditivas**: não alteram nem removem comportamento ou design já existente, só constroem em cima do que já está pronto. O estado atual do app está bom — a navegação, o sistema de botões, a cor por categoria e as animações definidos em `2026-07-22-lista-compras-polimento-visual-design.md` continuam valendo e devem ser seguidos, não redesenhados.

## Ordem priorizada

**(histórico, válido até 2026-07-26) ① Categorias customizáveis → ② Tags de setor → ④ Dashboard de gastos mensais → ⑤ Nota fiscal → ③ Revisão de arquitetura e design (pré-deploy)**

**Atual (desde 2026-07-27) — ① Categorias customizáveis → ② Tags de setor → ④ Dashboard de gastos mensais → ③ Revisão de arquitetura e design (diagnóstico) → Sessão de debugging pré-deploy → Deploy → ⑤ Nota fiscal (pós-deploy)**

Critério original: esforço, risco e dependência técnica, da mais simples/isolada para a mais arriscada. Ver "Reprioritização decidida em 2026-07-27" abaixo pro motivo da mudança mais recente.

- **① e ②** usam a estrutura que já existe (item, formulário, filtro), sem dependência externa — são a base estrutural pras outras duas, e são as duas mudanças mais estruturais do roadmap (modelo de dados dinâmico, navegação nova).
- **③ foi adiada** (decisão de 2026-07-26) — deixou de ficar logo depois de ① e ② e passou a ser a última etapa antes do deploy. Em 2026-07-27, ③ foi dividida em duas sessões (diagnóstico + debugging) — ver seção própria abaixo.
- **④** foi construído com os dados que a lista já grava hoje (valor real + data de compra por item) — **concluído em 2026-07-26**.
- **⑤ deixou de ser um item do caminho crítico em 2026-07-27** — passa a ser o primeiro item do pós-deploy. Continua arriscada pelo mesmo motivo de sempre (depende de scraping de um portal externo do governo, sem API oficial, que pode mudar de layout sem aviso — risco registrado desde a spec de 2026-07-19), e esse risco nunca foi o motivo do adiamento atual — o motivo foi liberar a fila do Arthur pra outros projetos e chegar ao deploy mais rápido.

## ① Categorias customizáveis

Hoje o campo `categoria` do item é fixo (`mercado` | `farmacia`) e decide a aba onde o item aparece e a cor do selo. Isso passa a ser criável pelo usuário: ele pode adicionar novas categorias (ex. "Pet", "Casa"), cada uma virando sua própria aba com cor própria, do mesmo jeito que mercado e farmácia funcionam hoje. Mercado e farmácia deixam de ser valores fixos no código e viram **categorias padrão, editáveis** — continuam existindo por padrão, mas o usuário pode renomeá-las/ajustá-las como qualquer categoria criada por ele.

Escopo detalhado (onde criar/editar, cor automática vs. escolhida pelo usuário, o que acontece com itens de uma categoria excluída) fica pra spec própria — ver "Próximos passos".

## ② Tags de setor

Campo novo, de múltiplos valores, no item — inspirado nas `#tags` do Obsidian (ex: `#hortifruti`, `#limpeza`, `#promoção`). É uma camada separada da categoria: a categoria continua decidindo a aba (estrutura macro, escolha única), as tags filtram dentro dela (múltipla escolha). Objetivo: na hora da compra, filtrar rapidamente todos os itens de um mesmo setor do supermercado.

## ③ Revisão de arquitetura e design

Adicionada em 2026-07-24, depois que uma autorrevisão da spec de Categorias customizáveis (item ①) achou 2 inconsistências reais antes de qualquer código ser escrito (tokens CSS que precisavam ser renomeados sem a spec dizer isso; falta de trava pra não ficar com zero categorias — ver `2026-07-24-lista-compras-categorias-customizaveis-design.md`). Isso levantou a dúvida se existem problemas parecidos escondidos no app já construído ou no resto do roadmap.

Decisão de **posição e escopo** tomada via `anthropic-skills:decision-council` (conselho com 4 perspectivas: Líder Técnico, Líder de Produto, Gestor de Risco, Cético). Pontos principais do conselho:
- Revisar **antes** de Categorias (ficaria no lugar do item ①) teria pouco o que encontrar de novo — o app atual já passou por revisão de branch em cada um dos 3 planos concluídos.
- Revisar só **depois de tudo** (no fim da fila) deixaria Dashboard e Nota Fiscal construídos em cima de uma fundação (categoria dinâmica, navegação nova) ainda não validada.
- O Cético alertou que uma "mega revisão" sem escopo definido tende a virar um item que nunca termina ou nunca acontece — por isso o escopo abaixo é definido, não "revisar tudo".

**Escopo original (2026-07-24, histórico):** o modelo de dados e a navegação criados pelos itens ① e ② (coleção `categories`, tokens de cor, barra fixa Listas/Mais, chips de tag), cruzados com o resto do app que já existia antes deles — não uma auditoria aberta do projeto inteiro.

**Adiamento decidido em 2026-07-26:** o Arthur pediu pra pular esta etapa por ora e reencaixá-la no fim da fila, como uma sessão de debugging/revisão geral logo antes do deploy (Vercel ou Netlify), em vez de logo depois de ① e ②. Raciocínio: a essa altura ④ (Dashboard) e ⑤ (Nota fiscal) também já terão sido construídos em cima da mesma fundação de ① e ②, então uma revisão única no fim cobre tudo de uma vez, em vez de revisar a fundação agora e potencialmente revisar de novo depois que mais features forem erguidas em cima dela. Trade-off aceito conscientemente (o ponto que o conselho de 2026-07-24 tinha levantado contra "revisar só no fim"): ④ e ⑤ serão construídos sobre uma fundação (categoria dinâmica, navegação nova) ainda não revisada em profundidade — mas cada um desses planos já passa por sua própria revisão final de branch ao ser concluído, o que mitiga parcialmente o risco. O escopo desta revisão (definido acima) continua valendo; só a posição na fila mudou.

**Escopo expandido e dividido em duas sessões (decisão de 2026-07-27):** com ⑤ (Nota fiscal) saindo do caminho crítico (ver "Reprioritização decidida em 2026-07-27" abaixo), ③ deixa de ficar restrita ao modelo de dados/navegação de ① e ② e passa a cobrir **o app inteiro construído até aqui** — porte do app antigo, simplificação de fluxo, polimento visual, categorias customizáveis, tags de setor, registro de valor real da compra e Dashboard de gastos. Motivo: essa é literalmente a última checagem antes de produção, então uma revisão restrita deixaria partes do app sem nunca passar por uma revisão de conjunto (cada plano já teve sua revisão final de branch isolada, mas nunca todos juntos).

Além disso, ③ deixa de ser uma sessão única que revisa e corrige ao mesmo tempo, e passa a ser **só a etapa de diagnóstico**: uma varredura de código ativa, procurando bugs e inconsistências novas no app inteiro — não um checklist que só reconfirma achados de revisões anteriores já feitas (as revisões finais de branch de cada plano concluído). O resultado de ③ é uma lista de achados (bugs, riscos, inconsistências), sem mexer em código durante essa sessão. A correção do que for encontrado fica pra uma etapa própria, descrita a seguir.

## Sessão de debugging pré-deploy (nova etapa, 2026-07-27)

Etapa nova, criada na reprioritização de 2026-07-27, entre ③ (diagnóstico) e o deploy. Corrige, um a um, os achados que ③ apontou — só entra em código depois que o diagnóstico de ③ está fechado. Ao terminar, o app está pronto para o deploy.

Detalhamento de como conduzir essa sessão (ex. ordem de correção por severidade, se cada fix leva teste de regressão próprio) fica pra quando chegar a vez do item — provavelmente segue o mesmo padrão de TDD e revisão já usado nos planos anteriores, aplicado a cada bug em vez de a uma feature nova.

## ④ Dashboard de gastos mensais

Nova aba de primeiro nível pra visualizar e comparar gastos ao longo do tempo, usando o histórico de compras que já existe (valor real + data por item). Escopo detalhado — que comparações, que período, que gráficos — fica pra spec própria, a ser levantada com mais detalhe quando chegar a vez deste item.

**Ordem Dashboard × Nota fiscal reavaliada em 2026-07-26 (via `anthropic-skills:decision-council`, 4 perspectivas — Líder Técnico, Líder de Produto, Gestor de Risco, Cético):** o Arthur levantou a dúvida se ⑤ (Nota fiscal) deveria vir antes de ④, já que o Dashboard idealmente mostraria gasto **real**, não estimado. O conselho recomendou **manter a ordem atual** (④ antes de ⑤) em vez de inverter, pelo seguinte raciocínio:
- Inverter a ordem puxaria pra cedo a feature de maior risco técnico do roadmap (Nota Fiscal depende de scraping de um portal externo do governo sem API oficial, que pode mudar de layout sem aviso — risco já registrado desde a spec de 2026-07-19), contrariando o critério original de esforço/risco crescente sem necessidade técnica real.
- A alternativa que resolve a preocupação do Arthur sem esse custo: desenhar a spec do Dashboard, desde o brainstorming inicial, com uma **abstração de fonte de valor** — hoje alimentado pelo valor por item que a lista já grava (estimado/real digitado na hora da compra), preparado pra trocar ou complementar essa fonte por dado de nota fiscal quando ⑤ existir, sem que uma feature bloqueie a outra.
- Essa recomendação dependia de checar se o valor "real" hoje é de fato preenchido pela família (não só o estimado) — Arthur confirmou que os familiares preenchem o valor ao olhar o produto e registrá-lo na hora da compra, o que sustenta a premissa: já existe uma base de dado real (mesmo que digitado manualmente, não de nota fiscal) suficiente pra um Dashboard v1 fazer sentido antes de ⑤ existir.
- **Decisão travada:** ordem do roadmap não muda (④ antes de ⑤). Requisito novo pra quando o brainstorming da spec do Dashboard acontecer: modelar a fonte do valor usado nos gráficos como algo substituível/extensível, não hard-coded pro campo de valor do item — preparando o terreno pra nota fiscal alimentar o mesmo dashboard no futuro sem redesenho.

## ⑤ Nota fiscal

Mantém o escopo já detalhado em `2026-07-19-lista-compras-reformulacao-design.md` (seção "Escaneamento da nota fiscal"): leitura de QR code pela câmera, Netlify Function pra contornar CORS do portal fiscal do DF, tela de conferência antes de salvar. Risco conhecido: o portal pode mudar de layout sem aviso.

**Reposicionada em 2026-07-27:** deixou de ser um item do caminho crítico antes do deploy. Passa a ser o **primeiro item do pós-deploy** — não abandonada, só não bloqueia mais a chegada em produção. Ver "Reprioritização decidida em 2026-07-27" abaixo.

## Reprioritização decidida em 2026-07-27

Motivo: novos projetos (fora deste app) entraram na fila do Arthur, então a prioridade passou a ser reduzir o escopo ativo deste roadmap e chegar ao deploy o mais rápido possível, sem abrir mão de qualidade na revisão final.

Mudanças decididas:
1. **⑤ Nota fiscal sai do caminho crítico** e vira o primeiro item do pós-deploy (não descartada — continua com o escopo já detalhado, só sem bloquear o deploy).
2. **③ Revisão de arquitetura e design tem o escopo expandido** do modelo de dados/navegação de ①/② pro app inteiro construído até aqui.
3. **③ é dividida em duas sessões**: diagnóstico (só encontra e lista problemas, sem corrigir) e uma sessão nova, "Debugging pré-deploy" (só corrige o que foi encontrado). Motivo da divisão: evitar que revisar e corrigir ao mesmo tempo vire uma sessão longa e confusa, misturando "achar" com "consertar".
4. **Plataforma de deploy (Vercel ou Netlify) fica em aberto**, decidida quando chegar a etapa — não é uma decisão bloqueante agora.

### Plataforma de deploy — decisão fechada em 2026-07-29

Decidida via `anthropic-skills:decision-council` (4 perspectivas: Líder Técnico, Operador, Gestor de Risco, Cético), na sessão de debugging pré-deploy. O conselho inicialmente pendeu pra **Vercel** (suporte nativo a recursos do Next.js, sem depender de adaptador de terceiros) — mas o critério decisivo veio do Arthur: o projeto antigo já rodou na **Netlify** e o processo foi simples, sem nunca dar problema. Experiência real e de baixo atrito pesou mais que a vantagem técnica marginal da Vercel, especialmente considerando que quem mantém o app é iniciante em programação.

**Decisão: Netlify.** Isso também resolve, sem mudança nenhuma, a dependência que a spec da Nota Fiscal (seção ⑤ abaixo) já presumia — "Netlify Function" pra contornar CORS do portal fiscal do DF — que o conselho havia identificado como o único risco real de trocar de plataforma.

Nova ordem completa: ① → ② → ④ (concluídos) → **③ diagnóstico** → **debugging pré-deploy** → **deploy** → ⑤ Nota fiscal (pós-deploy).

## Navegação mobile (decisão transversal)

Decidida via mockups comparativos (três padrões: abas roláveis, barra fixa com seletor, chips de filtro único) — ver `.superpowers/brainstorm/736-1784858638/content/` para os mockups originais. Estrutura escolhida, mesclando abas roláveis (já existentes) com uma barra fixa:

- **Topo — abas de categoria**, roláveis, escolha única (continua exatamente como a navegação por aba de hoje, mercado/farmácia, só que extensível).
- **Logo abaixo — chips de tag**, múltipla escolha, filtrando dentro da categoria ativa.
- **Barra fixa embaixo**, três itens estáveis: **Listas | Dashboard | Mais**.
  - "Listas" é a tela padrão (abas de categoria + chips de tag, acima).
  - "Dashboard" é a nova aba de gastos (item ④), cidadã de primeira classe, não compete por espaço com categoria/tag.
  - "Mais" guarda ações raras — criar/editar categoria, criar/editar tag — que não precisam ocupar espaço na navegação usada todo dia.

Essa estrutura vale como diretriz para as specs dos itens ① e ②; ajustes finos de UI (cores, espaçamento, texto exato) ficam pra quando cada spec for detalhada, seguindo o sistema visual já estabelecido.

## Pendências de manutenção

Nenhuma pendente no momento. Verificação manual no navegador das animações/drag do polimento visual e das categorias customizáveis foi concluída em 2026-07-24 (Task 13 do plano de categorias customizáveis) — tudo confirmado funcionando, incluindo o arrastar (categorias e itens em "Minha ordem").

## Fora de escopo deste roadmap

- **Versão pública/SaaS** (conta, Firestore, convite, distribuição Android/Play Store) — fase futura sem prazo definido, registrada em `2026-07-19-lista-compras-reformulacao-design.md`.
- **Ordenação dos itens por corredor/setor de um supermercado específico** (ideia vista pelo Arthur no Reddit) — tecnicamente viável em cima da base que já existe (`categoria` + campo `ordem`/drag manual), mas não é um item ativo deste roadmap; registrar aqui só pra não perder a ideia.

## Próximos passos

Cada item vira sua própria spec (`superpowers:brainstorming` → design → `superpowers:writing-plans`) quando chegar a vez dele. **Próximo passo imediato (desde 2026-07-27): brainstorming da spec da sessão de diagnóstico do item ③** (escopo: app inteiro, ver seção própria acima) — a "Sessão de debugging pré-deploy" só começa depois que o diagnóstico de ③ estiver fechado, e o deploy só depois do debugging. ⑤ (Nota fiscal) fica registrada como primeiro item do pós-deploy.
