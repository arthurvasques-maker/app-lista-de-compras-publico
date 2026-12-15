# Lista de Compras — Segurança de acesso (ID forte + tela de fallback + backup) — Design

**Status: Aprovada pelo Arthur em 2026-12-01.** (Revisada antes via builder check + verificação empírica no emulador.)

## Intenção e porquê

Durante a sessão de brainstorming de 2026-11-30 (`docs/superpowers/2026-11-30-lista-compras-redesenho-ux-brainstorming.md`), o Arthur levantou uma preocupação de segurança: por precaução, não por incidente (confirmado — 4 meses de uso ativo, nada fora do normal notado), ele quer reduzir a exposição do app a um bot ou visitante aleatório que "chuta a URL", sem introduzir login.

Investigando o código, confirmamos que a preocupação é concreta, não hipotética, e já estava registrada como pendência adiada desde o deploy original:

- `src/app/page.jsx:38`: `const listId = slugifyListId(searchParams.get("list") || "compartilhada");` — quando a URL não tem `?list=`, o código usa o literal `"compartilhada"` como padrão.
- O link real enviado à família é `https://<nome>.netlify.app/?list=compartilhada` (`docs/superpowers/plans/2026-07-30-lista-compras-deploy-netlify.md:730`) — ou seja, **o listId real da família é exatamente a mesma palavra que é o padrão do código**. Visitar a URL base do site, sem nada depois, já mostra os dados reais da família. Não é preciso adivinhar nada.
- `database.rules.json`: a raiz do banco é negada (`.read`/`.write: false`), mas `shopping-lists/$listId` é totalmente aberto (`.read`/`.write: true`) pra **qualquer** `$listId` — real ou inventado. As regras não distinguem "minha lista" de "qualquer string".
- Não existe hoje nenhum backup do banco, automático ou manual, nem workflow de CI/CD no repositório (`.github/workflows` está vazio).
- O repositório GitHub (`arthurvasques-maker/lista-compras`) foi confirmado **privado** (a API do GitHub retorna 404 pra um visitante não autenticado) — relevante pra decisão de onde guardar backups.
- Cada família tem seu **próprio projeto Firebase**, não uma árvore compartilhada (decisão já fechada no brainstorming, seção "Distribuição pra 2ª família": "cada um com seu próprio projeto/banco Firebase — dados totalmente isolados"). Isso importa aqui porque significa que o trabalho deste documento (token forte, tela de fallback, backup) é, por natureza, **por projeto Firebase** — não existe um único lugar onde "ambas as famílias" convivem. O escopo prático deste documento é só a família original (já em produção, já exposta); a 2ª família ainda não tem projeto Firebase nenhum, então não há nada pra proteger dela ainda — quando o documento de Distribuição criar o projeto novo, ele nasce direto com token forte, reaproveitando o mesmo código (tela de fallback) e o mesmo roteiro de backup descritos aqui, sem herdar nenhum passo de migração.
- **Verificado empiricamente no emulador** (não só lido na documentação do Firebase) que uma leitura rasa em `shopping-lists.json` — sem nenhum `$listId` — **não** devolve os dados de todas as listas misturados. Testei: subi o emulador local, gravei dados em dois listIds fictícios, e tanto `GET /shopping-lists.json` quanto `GET /shopping-lists.json?shallow=true` voltaram `401 Permission denied`. Só uma leitura apontando pro `$listId` exato funciona. Isso confirma (de novo — já tinha sido verificado em 2026-07-29/30, ver `docs/superpowers/specs/2026-07-30-lista-compras-deploy-netlify-design.md:202`) que a premissa da Abordagem A é válida: o único jeito de ler uma lista é sabendo o `listId` certo, não existe atalho por listagem.

Este é o primeiro de quatro documentos de design decorrentes daquela sessão (ver "Próximo passo" no documento de brainstorming). Foi escolhido pra ir primeiro porque é autocontido — não depende de nenhuma das outras três frentes (UX core, Nota fiscal, Distribuição+PWA) — e fecha uma exposição que já está ativa em produção hoje.

## Goals

- Trocar o "segredo" de acesso ao app por algo impossível de adivinhar, sem introduzir login.
- Garantir que abrir o site sem parâmetro (ou com um parâmetro errado/inventado) nunca mostra dado real de ninguém.
- Garantir que existe uma cópia recuperável do banco, independente de qualquer controle de acesso ter funcionado ou não.
- Migrar a família atual (já em produção) sem perder dado e sem ela perceber qualquer instrução nova no dia a dia além de "usa este link novo".
- Deixar a 2ª família (ainda não deployada, ver frente "Distribuição+PWA") pronta pra nascer já com ID forte desde o primeiro dia, sem herdar nenhum passo de migração.

## Non-goals

- **Login/autenticação de usuário.** Decisão antiga do projeto, reconfirmada nesta sessão — fora de escopo.
- **Proteção contra uso indevido por alguém que já tem o link.** Se o link vazar (print, compartilhamento indevido), quem o tiver continua com acesso total — isso é uma propriedade aceita do modelo "link = acesso" desde o deploy original, não algo que este documento tenta resolver.
- **Firebase App Check.** Considerado nesta sessão e descartado pelo Arthur — ver "Approaches" abaixo.
- **UX do item, Nota fiscal, Distribuição pra 2ª família.** São as outras três frentes decididas na mesma sessão, cada uma com seu próprio documento de design.

## Anti-goals (seria fracasso mesmo funcionando)

- Perder dado real da família durante a migração do listId.
- A família perceber qualquer atrito novo no dia a dia além de passar a usar um link diferente uma única vez.
- Backups ficarem expostos publicamente (ex.: commitados num repositório público, ou num lugar que qualquer pessoa da internet possa ler).

## Constraints

- Sem login — constraint de produto permanente.
- Stack atual: Next.js (App Router, export estático) + Firebase Realtime Database + Netlify. Não há servidor próprio nem Cloud Functions no projeto hoje.
- Qualquer ação que toque o banco de produção real da família (migração, exclusão do nó antigo) exige confirmação explícita do Arthur antes de executar — regra geral do projeto (`CLAUDE.md`), reforçada aqui porque este documento descreve exatamente esse tipo de ação.
- Arthur é o único operador dessas tarefas (gerar token, rodar script de migração, criar repositório de backup) — a família é só usuária final do link.

## Approaches consideradas

### A) ID de lista forte — escolhida

Troca o `listId` de cada família por um token longo e aleatório (≥ 16 caracteres, gerado uma vez, estável pra sempre). O link que a família usa passa a carregar esse token em vez de uma palavra adivinhável. Pra um bot ter sucesso "chutando" URLs, precisaria acertar uma string de altíssima entropia — praticamente impossível.

- **A favor:** não depende de nenhuma peça nova de infraestrutura — nenhum produto novo do Firebase, nenhum serviço novo. É só trocar um valor de configuração e migrar o dado existente.
- **Contra:** continua sendo o mesmo modelo "link = acesso" — não protege contra o link vazar, só contra adivinhação. Pra família original (já em produção), exige um processo de migração cuidadoso (ver "Migração" abaixo).

### B) Firebase App Check — descartada

Bloqueia tráfego automatizado (scripts/bots) mesmo que descubram o listId certo, confirmando que quem pede o dado é o site real, carregado num navegador de verdade. Gratuito, invisível pra família.

- **A favor:** camada extra contra abuso automatizado, mesmo se o listId vazar.
- **Contra:** exige peças novas (chave do reCAPTCHA, ativar o recurso no Firebase Console, código de inicialização no app) pra um ganho que a opção A já cobre na prática — um bot nunca vai ter o token certo de qualquer forma. Arthur descartou por agora. Fica registrado aqui como opção futura, caso o modelo de acesso mude algum dia (ex.: se o link precisar circular mais abertamente).

### C) Backup automático do banco — escolhida, complementar

Cópia periódica do conteúdo de `shopping-lists/` pra um lugar fora do Firebase, recuperável se algo der errado — bot, bug, erro humano — independente de A estar funcionando. Não é controle de acesso; é rede de segurança.

- **Mecanismo escolhido:** GitHub Action agendada (cron) — o arquivo `.yml` fica no repositório principal do código (não precisa de Action em outro lugar), mas o snapshot é commitado num **repositório GitHub privado dedicado só a backups** — não o repositório do código-fonte, pra não misturar dado pessoal da família com histórico de código de programação. A Action lê os dados via REST no caminho **exato** `GET shopping-lists/<listId-forte>.json` (o `listId` configurado como segredo da Action) — **correção importante, achada ao escrever o plano:** uma leitura rasa em `shopping-lists.json` (sem `listId`) é negada (ver verificação empírica acima), então o backup só funciona lendo o caminho completo do `listId` conhecido, nunca o nó pai.
- **Alternativa descartada:** Cloud Function agendada do próprio Firebase — exigiria o plano pago (Blaze) só pra poder agendar execuções; o GitHub Action é gratuito dentro do limite de uso de uma conta pessoal, e o projeto já usa GitHub.
- **Minhas chamadas de processo** (detalhes menores, não mudam o resultado, registradas aqui pra não ficar implícito): frequência diária; reter as últimas ~30 cópias, descartando as mais antigas automaticamente, pra não crescer pra sempre.

## Decisões de interação (fechadas no brainstorming)

### Tela de fallback

Quando a URL não tem `?list=` nenhum, ou tem um valor que não corresponde a nenhuma lista real, o app mostra uma tela simples — "Essa lista não existe. Peça o link certo pra quem te convidou." — e nunca abre, cria ou mostra qualquer dado. Isso substitui o comportamento de hoje (cair direto em `shopping-lists/compartilhada`).

**Como o app decide se um listId é "real" — revisado após o builder check encontrar um furo na primeira versão desta ideia:** a primeira versão desta seção propunha "nó vazio = lista não existe". Isso tem um bug: hoje, se a família apagar todas as categorias dela na mesma sessão, `ensureDefaultCategories` (chamado sem condição em todo carregamento de página, `src/app/page.jsx:53`) recria as categorias padrão automaticamente — é esse mesmo mecanismo que mantém a lista "parecendo normal" de novo no próximo F5. Se eu tratasse "nó vazio" como "lista não existe", uma família real que esvaziou a lista dela cairia na tela de erro por engano.

**Abordagem corrigida:** em vez de inferir "existe" pelo conteúdo, a lista ganha um **marcador de criação** explícito — um campo tipo `shopping-lists/<listId>/meta/criadoEm`, escrito **uma única vez**, no momento em que a lista é provisionada (pela migração, pra família original; por um script de criação equivalente, pra qualquer família futura) — nunca pelo uso normal do dia a dia. A regra passa a ser: existe o marcador → é uma lista real (mesmo que esteja temporariamente sem itens/categorias — nesse caso, `ensureDefaultCategories` continua rodando normalmente, preservando o comportamento de hoje); não existe o marcador → nunca foi provisionada, mostra a tela de erro, e **`ensureDefaultCategories` não roda** (passa a exigir o marcador antes de criar qualquer coisa). Isso fecha a brecha que o builder check achou: hoje, visitar qualquer `listId` inventado na URL *cria* estrutura ali (porque `ensureDefaultCategories` roda sem condição) — um bot "explorando" URLs ao acaso deixaria rastro de categorias criadas em dezenas de listIds aleatórios. Com o marcador, nenhum `listId` sem provisionamento explícito ganha estrutura nova nunca.

### Migração da família original (já em produção)

1. Gerar o token novo.
2. Copiar `shopping-lists/compartilhada` → `shopping-lists/<token-novo>` (script único, rodado pelo Arthur), **incluindo escrever o marcador `meta/criadoEm`** nessa cópia (ver seção "Tela de fallback" acima) — sem ele, a lista migrada cairia na tela de erro.
3. **Confirmar manualmente** que os dados no token novo são idênticos (contagem de itens, categorias, tags, histórico, e a presença do marcador) antes de qualquer próximo passo.
4. Trocar o link enviado à família pelo novo (`<url>/?list=<token-novo>`); confirmar que cada pessoa da família consegue abrir e ver os itens dela — mesmo processo de confirmação usado no deploy original.
5. **Só depois** de confirmado que todos estão usando o link novo, remover o nó antigo `shopping-lists/compartilhada`. Até esse ponto, ele funciona como uma cópia de segurança natural da migração.
6. Atualizar o código: remover o literal `"compartilhada"` como valor padrão. Sem `?list=`, o app vai direto pra tela de erro — não cria mais nada automaticamente.

### 2ª família (ainda não deployada)

Terá seu próprio projeto Firebase, criado do zero pelo documento de Distribuição+PWA — não existe hoje, então não passa por nenhum dos passos de migração acima. A única coisa que herda deste documento é o **princípio**: o script de criação daquele projeto novo escreve o marcador `meta/criadoEm` junto com o token forte desde o primeiro dia, e usa o mesmo código compartilhado (tela de fallback, `ensureDefaultCategories` condicionado ao marcador) — não há fallback antigo pra remover, porque o app nunca existiu pra ela com o modelo velho.

## O que fica pro builder decidir

- Formato exato do token (UUID v4 padrão, ou alfanumérico customizado) — qualquer opção de alta entropia (≥ 16 caracteres aleatórios) atende ao objetivo.
- Ferramenta/linguagem do script de migração — decidido ao escrever o plano: um script Node usando `fetch` direto contra a REST do Realtime Database (GET no `listId` antigo, PUT no novo) é suficiente e mais simples que o Admin SDK, porque as regras de hoje já permitem ler/escrever qualquer `$listId` sem autenticação — é o mesmo canal público que o app usa.
- Layout visual exato da tela de "lista não existe" — deve seguir o sistema visual já estabelecido (`docs/superpowers/specs/2026-07-19-lista-compras-design-visual.md` e a emenda de 2026-07-22).
- Sintaxe exata do cron do GitHub Action e nome do repositório novo de backup a ser criado (ação do Arthur — criar um repositório GitHub é algo que ele faz, não eu, por ser uma mudança visível fora deste projeto).
