# Lista de Compras — Redesenho UX + Distribuição pra 2ª família — Brainstorming (sessão em andamento)

**Status: sessão pausada em 2026-11-30, a pedido do Arthur ("voltamos amanhã de manhã"). Não é spec aprovada, não é plano. Nenhuma linha de código foi escrita. É o registro de tudo decidido até aqui, pra retomar sem perder contexto.**

## Contexto — por que essa sessão começou

O projeto estava pausado desde a reciclagem de item (2026-08-01). Arthur retomou em 2026-11-30 com três pedidos:

1. **Abandonar de vez a visão de SaaS/público futuro** (contas, Firestore, Auth, Play Store) — nunca foi construída, só estava registrada como "visão distante" na spec original.
2. **Repensar a UX** do app e a abordagem de features futuras, com uma proposta diferente.
3. Depois da melhoria de UX: **atualizar o site atual** (família original) **e criar um site novo**, cópia de distribuição, pra uma outra família (conhecida do Arthur, mora no DF/entorno, usa iPhone/iOS) — pensando nas features pra que os dois sites aproveitem o melhor.

## Decisão 1 — SaaS/público abandonado

Confirmado por Arthur. Não é mais "fase futura", é abandonado. CLAUDE.md e a spec de 2026-07-19 foram atualizados com uma nota de emenda (ver final deste documento).

## O problema real por trás do pedido de UX

Diagnóstico do Arthur, confirmado como o fio condutor de toda a sessão: o campo de valor real (`valorReal`), pensado pra alimentar o Dashboard com dado preciso, **na prática não é preenchido** — no mercado, com pressa, ninguém tem tempo/paciência de digitar o valor na hora de marcar um item como comprado. Resultado: o Dashboard mostra uma realidade que não bate com a realidade de verdade.

## Princípio arquitetural decidido (resolve a UX **e** a tensão entre as duas famílias)

**Separar o momento da compra (rápido, uma mão, zero fricção) do momento de registro financeiro (com calma, depois, assíncrono).** Hoje essas duas coisas estão misturadas na mesma ação (marcar como comprado). A separação:

- **Marcar como comprado nunca mais abre um balão de preço.** Zero interrupção, pra qualquer família.
- **O valor real passa a vir principalmente da leitura da nota fiscal**, feita depois, com calma — não force ninguém a digitar nada no meio da correria.
- Quem quiser digitar o valor manualmente ainda pode, só que na tela de "Editar" — nunca forçado.

Isso também resolve o ponto 3 (duas famílias com prioridades diferentes — a original quer velocidade, a nova quer controle de gastos) **sem precisar de nenhuma tela de configuração**: é o mesmo app, o mesmo fluxo, pras duas. Quem nunca escaneia nota fiscal nunca é incomodado; quem escaneia depois de cada compra ganha um Dashboard preciso. O "meio-termo" é a arquitetura, não um botão.

## Decisões concretas de interação

### Marcar como comprado
Nunca mais interrompe com balão de preço (ver princípio acima). `ConfirmarValorRealModal` deixa de ser acionado nesse momento.

### Apagar item errado
Dois problemas identificados: o botão "Remover" é grande e, se tocado por acidente, apaga na hora sem a pessoa perceber. Decisão:
- **Lista ativa (itens ainda não comprados):** troca confirmação-antes-de-apagar por **"desfazer"** — o item some na hora (zero fricção pra quem quis apagar de propósito), mas aparece um aviso rápido embaixo por alguns segundos com um botão "Desfazer". Escolhido sobre popup de confirmação porque não interrompe quem está certo, só dá rede de segurança pra quem errou.
- **Histórico (itens já comprados):** continua exatamente como é hoje — remoção direta, sem popup nem desfazer. O risco de toque errado é baixo ali (revisão calma, não durante a correria).

### Tags — dois achados reais no código (confirmados lendo `ItemRow.jsx`)
1. **Gap real, não é feature:** `TagChip` só é renderizado dentro do formulário de edição (`ItemRow.jsx`, dentro do bloco `isEditing`) — na visualização normal da lista, as tags do item nunca aparecem. Só são "vistas" indiretamente pelo filtro. **Fix decidido:** mostrar os chips de tag na visualização normal do item (ver layout abaixo).
2. **Não é bug, é decisão documentada** (spec de 2026-07-25, "Pool único pra lista inteira, não por categoria") — mas na prática, conforme o pool de tags cresce (frutas, carne, limpeza...), o seletor de tags mostra tags irrelevantes pra categoria atual (ex.: tags de Mercado aparecendo ao editar um item de Farmácia), poluindo a tela. **Fix decidido:** ao criar uma tag em "Mais → Tags", um campo opcional de checkboxes ("em quais categorias essa tag costuma aparecer?"). Se ninguém marcar nada, a tag continua aparecendo em todas as categorias — **sem regressão pra quem não usar o campo**. Só quem marcar uma categoria específica (ex.: `#frutas` → Mercado) ganha o filtro. Tags cruzadas (`#promoção`) continuam sem marcação, visíveis em tudo. Tags já existentes (frutas, carne) precisariam ser editadas manualmente uma vez pra ganhar o benefício.
   - **Por que não foi escolhida uma regra automática (baseada em uso)?** Testada e descartada: uma tag nova, nunca usada, não teria histórico pra basear o filtro — e uma tag cruzada (`#promoção`) usada pela primeira vez em Mercado passaria a ser escondida de Farmácia por engano, quebrando justamente o caso que devia continuar fácil.
   - **Por que a família não usa tags hoje não é um problema de interface:** a família é "operacional" (só monta lista e compra, não cria/organiza nada) — quem cria tags é o próprio Arthur. Isso não muda nada no design: o campo de categoria na criação de tag só afeta quem cria tags (o Arthur), nunca a família.

### Layout do bloco do item — decidido via mockup visual (opção C, ver `.superpowers/brainstorm/` da sessão)
- **Linha de cima:** checkbox (alvo de toque maior que o desenho visual — resolve o problema de caixinha pequena em alguns celulares), nome, quantidade, selo de preço.
- **Linha de baixo**, separada por uma linha pontilhada: chips de tag + botões Editar/Remover.
- Resolve de uma vez: espaço morto (preenchido pelas tags), tags invisíveis, checkbox difícil de tocar. Nunca quebra feio independente de quantas tags o item tiver.

### Adicionar item ("registrar")
Sem gargalo identificado por Arthur — nada a mudar aqui.

## Nota Fiscal (item ⑤ do roadmap antigo, revivida com abordagem nova)

Pipeline decidido: **foto do cupom** (não câmera ao vivo — melhor qualidade de imagem, melhor leitura do QR) → decodifica o QR code localmente (sem IA) → **Netlify Function** contorna CORS e busca a página pública de consulta do portal fiscal → extrai itens/valores/loja → tela de conferência antes de salvar em `notasFiscais`. O nome do estabelecimento já vem de graça nos dados da nota — identificar "qual mercado" não exige trabalho extra.

**Pesquisa técnica feita nesta sessão (2026-11-30):**
- QR code da NFC-e é padronizado nacionalmente (ENCAT); domínio/formato da página de destino varia por estado.
- URL real do portal de consulta do DF: `ww1.receita.fazenda.df.gov.br/documentosfiscais/consultar` (chave de acesso 44 dígitos; DF = `53` nos 2 primeiros dígitos, NFC-e = `65` nas posições 21-22). As duas famílias compram no DF/entorno — provavelmente só esse portal (e talvez o de Goiás) precisa ser coberto, não o Brasil inteiro.
- **Risco não confirmado, precisa de teste real antes de codar:** indício (de busca automática, pouco confiável) de que o portal pode exigir login via Gov.br antes de mostrar os itens — se verdade, inviabiliza o scraping via function. **Teste de validação recomendado, grátis, ~2 min:** escanear o QR de um cupom real com o celular, navegador normal, ver se os itens aparecem sem pedir login.
- Bibliotecas de código aberto já existem fazendo esse padrão (QR → extração) pra Paraná e Rio Grande do Sul — nenhuma pra DF ainda, mas confirma que o caminho é viável.
- **Alternativas registradas pra quando for codar:**
  - **Rota A (recomendada, mais barata):** QR + Netlify Function fazendo scraping do portal do DF. Só funciona se o teste de validação confirmar que não há exigência de login.
  - **Rota B (fallback):** foto do cupom inteiro + leitura por IA (OCR/visão computacional). Não depende de portal nenhum, funciona mesmo se o QR falhar, mas tem custo por leitura e menos exatidão.
  - **Híbrido:** tenta Rota A, cai pra Rota B se falhar — mesmo princípio de "fonte de valor trocável" já usado no Dashboard (`valorGastoItem`).

(Pesquisa completa também registrada em `C:\Users\Arthur\.claude\plans\eu-prefiro-com-certeza-whimsical-deer.md`, escrita durante um Plan Mode acionado no meio desta sessão.)

## Distribuição pra 2ª família

Mesmo código-fonte, dois deploys Netlify separados, cada um com seu próprio projeto/banco Firebase — dados totalmente isolados entre as famílias. Nenhuma tela de configuração necessária pra reconciliar as prioridades diferentes (a original quer velocidade; a nova quer mais controle de gastos) — resolvido pelo princípio arquitetural acima (nota fiscal é opcional, por família, pelo próprio padrão de uso).

## PWA — decidido pras duas famílias

Ícone na tela de início + abertura em tela cheia (sem barra do navegador) — "parece um app instalado", sem passar pela loja de aplicativos. **Só a parte visual/instalável** — sem suporte offline (o app depende de sincronização em tempo real via Firebase, então uma cópia offline ficaria desatualizada e poderia confundir; não compensa o trabalho extra).

## Decisão de segurança — acesso por bot (tema novo, levantado pelo Arthur durante a sessão)

**Gatilho:** preocupação por precaução, não um incidente — confirmado pelo Arthur que em 4 meses de uso ativo nada fora do normal foi notado. Isso permite resolver com calma, dentro do fluxo normal (sem backup de emergência).

**Achado de recon (reconfirma o que já estava registrado como "adiado, não descartado" em `docs/superpowers/specs/2026-07-30-lista-compras-deploy-netlify-design.md`):** o "segredo" de acesso ao app é o `listId` da URL (`?list=`). As regras do Firebase liberam leitura/escrita pra qualquer `listId` que exista, sem login. O problema concreto: o valor padrão embutido no código é a palavra `"compartilhada"` — quem abrir a URL do site **sem nenhum parâmetro** cai direto na lista real da família, sem precisar adivinhar nada.

**Abordagens apresentadas e escolha do Arthur: A + C** (B — Firebase App Check — descartado por agora, mais setup pra um ganho que A já cobre):
- **A) ID de lista forte:** trocar o `listId` de cada família por um código longo e aleatório, impossível de adivinhar por um bot. Família não sente diferença (é só o link que ela já clica). Exige migrar o dado da família original (já em produção) pro novo ID com cuidado (backup antes) e reenviar o link.
- **C) Backup automático do banco:** rede de segurança, independente do controle de acesso — não impede nada, garante que dá pra restaurar se algo acontecer.

**Achado de recon extra:** confirmado que o repositório `arthurvasques-maker/lista-compras` no GitHub é **privado** (API do GitHub retorna 404 pra visitante não autenticado) — então guardar backups via GitHub (Action agendada + commit) não expõe o dado da família publicamente.

**Decidido:** quando alguém abre a URL **sem** `?list=` nenhum, mostra uma tela simples avisando "essa lista não existe, peça o link certo pra quem te convidou" — nunca mostra dado real de ninguém, mesmo por engano (opção 1 das duas apresentadas).

**Minhas chamadas de processo (a confirmar com o Arthur ao formalizar o plano, não bloqueiam o brainstorming):** backups num repositório privado **separado**, dedicado só a backups (não dentro do repo do código-fonte, pra não misturar dado pessoal da família com histórico de código); frequência diária; reter as últimas ~30 cópias e descartar as mais antigas automaticamente.

## Status: brainstorming ENCERRADO em 2026-11-30 (confirmado pelo Arthur)

Nada mais a levantar. O que foi coberto nesta sessão não é uma mudança só — são **quatro frentes separadas**, do jeito que o projeto sempre trabalhou (cada uma vira sua própria spec + plano, executada uma de cada vez via `superpowers:subagent-driven-development`):

1. **Segurança de acesso** — ID forte, tela de "lista não existe", backup automático. Autocontida, resolve uma exposição que já existe hoje.
2. **UX core** — fim do balão de preço ao marcar como comprado, apagar com desfazer, tags visíveis + filtro por categoria, layout novo do item.
3. **Nota fiscal** — revivida, pipeline foto+QR+scraping. Ainda precisa do teste de validação (~2 min, escanear um cupom real, ver se o portal pede login) antes da abordagem poder ser escrita com confiança.
4. **Distribuição pra 2ª família + PWA** — dois deploys Netlify, bancos separados, instalação tipo app.

**Ordem decidida pelo Arthur em 2026-11-30:** Segurança → UX core → Nota fiscal → Distribuição+PWA.

## Próximo passo

**Atualização 2026-12-01:** a spec da primeira frente (Segurança de acesso) foi escrita, revisada (builder check + verificação empírica no emulador) e **aprovada pelo Arthur** — ver `docs/superpowers/specs/2026-11-30-lista-compras-seguranca-acesso-design.md`. Próximo passo: escrever o plano de implementação TDD dessa frente, depois executar via `superpowers:subagent-driven-development`. Nenhum código deve ser escrito antes do plano estar pronto.
