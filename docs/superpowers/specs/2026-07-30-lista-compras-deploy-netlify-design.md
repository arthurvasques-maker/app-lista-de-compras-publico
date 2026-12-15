# Deploy na Netlify — Design

Data: 2026-07-30

## Contexto

O **Debugging Pré-Deploy fechou em 2026-07-30** (`docs/superpowers/specs/2026-07-28-lista-compras-debugging-pre-deploy-design.md` e o plano correspondente): os 9 achados do diagnóstico foram corrigidos, revisados e verificados no navegador, com os 5 checks da verificação manual passando sem nenhum bug. O código em `main` está pronto pra publicar.

A **plataforma já estava decidida: Netlify** (2026-07-29, via `anthropic-skills:decision-council` — ver a seção "Plataforma de deploy — decisão fechada em 2026-07-29" em `2026-07-23-lista-compras-roadmap-design.md`). Esta sessão de brainstorming resolveu **como** publicar.

O insumo desta sessão foi `docs/superpowers/2026-07-30-lista-compras-deploy-kickoff.md`, que listou 6 decisões em aberto. Todas as 6 estão fechadas neste documento.

Este documento define **o que é o deploy, como o app é construído e servido, a sequência do cutover e o rollback**. A execução em si (tarefas, ordem, verificações) é o próximo passo, um plano próprio via `superpowers:writing-plans`.

> **Nota de revisão (mesma sessão):** a estratégia de cutover foi **trocada durante o brainstorming**. A primeira versão desta spec previa reaproveitar o site Netlify existente (o link da família passaria a servir o app novo). O Arthur decidiu publicar num **site novo, com link novo**, mantendo a **mesma lista de dados** — a família já confirmou que trocar de link não é problema. A decisão 4 abaixo reflete a versão final; a versão descartada está registrada lá como alternativa, com o motivo.

## O que este deploy é

Uma **troca de front-end sobre o mesmo banco**, não a estreia de um app novo.

Verificado no código durante o brainstorming (2026-07-30), comparando `C:\Users\Arthur\Desktop\ESTUDO PROGRAMNG\lista-compras.html` com o app novo:

| | App antigo (HTML) | App novo (Next) |
|---|---|---|
| Projeto Firebase | `projeto-firebase-familia-a` | o mesmo |
| Caminho no banco | `shopping-lists/<listId>/items` | `shopping-lists/<listId>/items` — idêntico |
| Como deriva a lista da URL | `?list=` → `slugifyListId` → padrão `compartilhada` | idêntico |
| Campos do item | `name, quantity, checked, createdAt, updatedAt, completedAt` | os mesmos **+** `categoria, tags, ordem, valorEstimado, valorReal` |

Consequências disso, e por que elas moldam todo o resto do desenho:

- Não há migração, conversão ou script de dados. **Nenhum passo do deploy toca os dados existentes da família.** Duas escritas em produção acontecem, ambas isoladas e previstas: o smoke test grava numa lista descartável (`?list=teste-deploy`), que é apagada em seguida; e a semeadura de categorias padrão ocorre quando a família abrir o app novo (ver "Comunicação com a família").
- Como o `?list=` do link novo é o mesmo de hoje, **os itens reais da família aparecem no app novo desde o primeiro acesso** — não existe app vazio nem período de "encher de novo".
- Voltar atrás é voltar a usar o link antigo — o dado não é afetado pela troca nem pelo rollback.

### Como os itens legados aparecem: já como Mercado, sem ação nenhuma

Itens criados pelo app antigo **não têm o campo `categoria`** no banco. Isso **não** os torna órfãos, porque os itens são normalizados na leitura:

- `subscribeToItems` passa todo item por `normalizeItem` (`src/lib/itemsRepository.js:21`).
- `normalizeCategoria` devolve `"mercado"` quando o valor está ausente ou vazio (`src/lib/itemHelpers.js:20`).
- `ensureDefaultCategories` semeia exatamente `mercado` e `farmacia` (`src/lib/categoriesRepository.js:44`).
- `categoriaAtiva` começa em `"mercado"` (`src/app/page.jsx:43`).

Resultado: os itens legados se comportam como itens de Mercado. Os abertos aparecem na aba Mercado; os comprados aparecem no histórico sob a aba Mercado, agrupados por mês. Como Mercado é a aba ativa por padrão, **a família vê tudo na primeira abertura, sem clicar em nada e sem precisar categorizar item nenhum**. A aba "Sem categoria" nem chega a ser renderizada.

Isso também confirma que **nenhuma migração de dados é necessária**. Foi cogitado gravar `categoria: "mercado"` nos 87 itens legados; descartado por ser uma escrita em produção para chegar onde o app já chega sozinho.

> **Registro de erro de análise, mantido de propósito.** Durante o brainstorming eu afirmei que os itens legados cairiam na aba "Sem categoria" e que o histórico poderia ficar inacessível. **Estava errado** — li a regra de órfão em `ItemList.jsx:37` raciocinando sobre `item.categoria` como se viesse cru do Firebase, sem verificar a normalização a montante. A conclusão correta é a acima. Fica registrado porque duas decisões desta sessão (o aviso à família sobre "Sem categoria" e uma proposta de migração de dados) nasceram desse erro e foram revertidas.

**Residual conhecido, não bloqueante:** `deleteCategoryWithItems` compara o valor **cru** do Firebase (`child.val().categoria === slug`, `src/lib/categoriesRepository.js:83`), enquanto a exibição usa o valor normalizado. Se alguém excluir a categoria Mercado, os itens legados **não são apagados** (não têm o campo) e passam a ser órfãos de verdade, aparecendo na aba "Sem categoria". A inconsistência erra pro lado seguro — preserva dado em vez de apagar. Não entra no escopo do deploy.

## Inventário da lista de produção (leitura de 2026-07-30)

Leitura autorizada pelo Arthur, **somente leitura**, via REST na lista `compartilhada`. Os números importam porque o desenho do cutover depende deles, e porque encerram a dúvida do CLAUDE.md sobre a lista estar vazia — **não está**:

| | |
|---|---|
| Itens totais | 87 |
| Abertos | 3 (nenhum com campo `categoria`) |
| Comprados (histórico) | 84 (nenhum com campo `categoria`) |
| Comprados com `valorReal > 0` | 0 |
| Meses no histórico | maio, junho e julho de 2026 |
| Nós presentes | apenas `items` — `categories` e `tags` ainda não existem |

Consequências já incorporadas neste documento: a semeadura de categorias na primeira abertura é certa (não hipótese); os 84 comprados exibirão o pontinho de pendente e somarão R$ 0 no Dashboard nos três meses; e todos os 87 aparecem sob Mercado sem nenhuma ação da família.

## Convivência dos dois apps sobre a mesma lista

Como o link novo aponta pra mesma lista e o site antigo só é desativado ao final, existe uma **janela em que os dois front-ends estão vivos sobre o mesmo dado**. Isso é seguro, mas tem quatro consequências que precisam estar registradas. Todas foram verificadas no código, não presumidas:

1. **O app antigo não apaga os campos novos.** Era o risco mais grave a descartar. O HTML antigo usa apenas `update()` (que mescla, não substitui) para editar e marcar itens, `remove()` para excluir, e `set()` somente em chave recém-criada por `push()`. Portanto editar um item pelo app antigo **preserva** `categoria`, `tags`, `valorEstimado`, `valorReal` e `ordem`. Se ele usasse `set()` numa edição, cada edição pelo app velho apagaria silenciosamente o trabalho feito no novo — não é o caso.
2. **Item criado no app antigo entra bem no app novo.** Aparece na aba **Mercado** (pela normalização descrita acima) e, no modo de ordenação "Minha ordem", vai para o **fim** da lista: `src/components/ItemList.jsx:59` trata `ordem` ausente como `Number.MAX_SAFE_INTEGER`. Não embaralha a ordenação manual existente.
3. **Perda real e silenciosa: item marcado como comprado pelo app antigo entra no Dashboard valendo R$ 0.** O app velho não tem o balão de valor real, então grava `checked` sem `valorReal` nem `valorEstimado`. O item aparece no histórico com o pontinho de pendente (correto), mas **os totais do mês ficam subestimados**. É corrigível depois — dá pra editar o valor pelo item no app novo — mas ninguém percebe olhando só o gráfico. É o principal motivo pra janela de convivência ser curta.
4. **Item criado no app antigo durante a janela também entra sem preço.** É a consequência 3 aplicada a dado novo, não só ao legado: enquanto os dois links existirem, toda compra feita pelo app velho nasce sem `valorReal`. Por isso o pedido prático à família em "Comunicação com a família" — comprar sempre pelo app novo. Diferente do histórico legado (que fica como está por decisão), esse é dado novo que dá pra evitar simplesmente usando o link certo.

*(Uma quarta consequência aparecia aqui em versão anterior — "excluir categoria no app novo apaga os itens dela" — e foi removida: não é consequência da convivência, é propriedade do app novo sozinho, e o caso específico dos itens legados já está descrito no "Residual conhecido" acima.)*

## Decisões

### 1. Modo de build: static export

`next.config.mjs` (hoje vazio) passa a declarar `output: "export"`. O `next build` gera a pasta `out/` com HTML/CSS/JS estáticos, e a Netlify só serve arquivos — sem nenhuma função serverless.

**Alternativa descartada:** o runtime oficial do Next na Netlify (`@netlify/plugin-nextjs`), que serve as páginas por funções serverless. Ele existe pra apps que têm código rodando no servidor — SSR, Server Components buscando dados, rotas de API. Este app **não tem nada disso**: uma rota só (`/`), toda `"use client"`, com o Firebase falando direto do navegador.

**Viabilidade conferida no código (2026-07-30), não presumida:**

- `useSearchParams()` (que lê o `?list=`) **já está dentro de um `<Suspense>`** (`src/app/page.jsx:178`) — exatamente o requisito do Next pra pré-renderizar a página como arquivo estático.
- Nenhum uso de `next/image` (que exigiria `images.unoptimized`), `next/headers`, `route.js` ou `revalidate`.
- Uma única rota: `src/app/` só tem `layout.jsx` e `page.jsx`.
- `next/font/google` no `layout.jsx` é compatível: as fontes são baixadas no momento do build e servidas junto com o site.

**Trade-off aceito:** se um dia a nota fiscal (⑤) precisar de código de servidor — por exemplo chamar uma API de OCR escondendo uma chave que **não** pode ir pro navegador — o modo de build muda. É uma linha no `next.config.mjs` mais reconfigurar o build na Netlify, não uma reescrita. Assumir essa complexidade agora, numa etapa cujo objetivo é minimizar risco, seria pagar adiantado por uma feature que ainda não tem spec.

### 2. `netlify.toml` versionado

Entra um `netlify.toml` novo na raiz do repositório, fixando o build em git em vez de deixá-lo só no painel:

```toml
[build]
  command = "npm run build"
  publish = "out"
```

Motivo de versionar: a configuração fica revisável e reproduzível — se o site for recriado, ou se alguém mexer no painel, o repositório continua sendo a fonte da verdade.

**Nenhum valor de variável de ambiente entra neste arquivo.** Ele é versionado e legível por qualquer um.

**Verificação obrigatória no primeiro deploy:** a Netlify detecta projetos Next e injeta o `@netlify/plugin-nextjs` automaticamente. Com `output: "export"` ele deve se comportar como passa-a-diante, apenas publicando o `out/`. Isso é **conferido no log do deploy**, não presumido — se o log mostrar o plugin tentando criar funções serverless, é sinal de que a configuração precisa de ajuste antes de seguir.

### 3. Variáveis de ambiente: no painel da Netlify

As 7 chaves `NEXT_PUBLIC_FIREBASE_*` (`API_KEY`, `AUTH_DOMAIN`, `DATABASE_URL`, `PROJECT_ID`, `STORAGE_BUCKET`, `MESSAGING_SENDER_ID`, `APP_ID`) são cadastradas **no painel do site na Netlify**, copiadas do `.env.local` local (que não está no git, corretamente).

Ponto que o Arthur precisa entender, porque muda o que é e o que não é proteção: o prefixo `NEXT_PUBLIC_` significa que **esses valores são embutidos no JavaScript que o navegador baixa**. Eles não são segredo — qualquer pessoa que abrir o app consegue lê-los. Cadastrá-los no painel em vez de no `netlify.toml` é higiene (evita o hábito de commitar credenciais), **não** confidencialidade. Quem protege o banco são as regras de segurança do Firebase, não a `apiKey`.

**`NEXT_PUBLIC_USE_FIREBASE_EMULATOR` não é cadastrada na Netlify.** O código só liga o emulador quando o valor é exatamente a string `"true"` (`src/lib/firebaseConfig.js`); ausente significa produção. Cadastrá-la com qualquer outro valor também funcionaria, mas não cadastrar é menos coisa pra dar errado.

### 4. Cutover: site Netlify novo, link novo, mesma lista

Um **site Netlify novo** é criado a partir do repositório, com subdomínio próprio. O link enviado à família usa o **mesmo `?list=` de hoje**, então os itens reais já estão lá desde o primeiro acesso. O **site antigo permanece no ar durante toda a migração** e só é desativado depois que todos estiverem usando o link novo.

Premissa declarada pelo Arthur: **a família já confirmou que trocar de link não é problema.** É o que torna esta opção viável — sem isso, o custo de reeducar o atalho no celular de cada pessoa seria o argumento decisivo contra.

**Alternativa descartada (era a versão anterior desta spec):** ligar o site Netlify **existente** ao repositório, fazendo o link atual da família passar a servir o app novo. Vantagem que ela tinha: ninguém precisaria trocar de link. Motivos da troca:

- O site antigo continuar intocado transforma o rollback em **não-ação** ("continue usando o link velho") em vez de uma operação no painel sob pressão.
- Erros de configuração acontecem num site que ninguém usa, não naquele de que a família depende.
- A premissa que sustentava a alternativa (trocar de link custa caro) foi negada pela própria família.

**Fim do site antigo:** depois da migração confirmada, o site antigo é **despublicado, não excluído**. A distinção importa e por isso está fixada aqui em vez de ficar "uma coisa ou outra": despublicar tira o site do ar mantendo o histórico de deploys, então republicar continua sendo um clique; excluir descarta tudo e o rollback passa a exigir recriar o site do zero. Como não há custo em manter um site despublicado, não há motivo pra abrir mão da opção barata. **Excluir de vez é uma decisão separada, para semanas depois**, quando ninguém mais tiver dúvida — e fica fora do escopo desta sessão.

Foi considerada e descartada a opção de deixá-lo no ar publicando um `_redirects` apontando pro link novo — ela evitaria link morto pra quem esquecesse o atalho velho, mas o Arthur preferiu o encerramento simples. Consequência aceita: **quem abrir o atalho antigo depois da despublicação vê erro de site inexistente e precisa pedir o link novo.**

**Ordem importa:** a desativação é o **último** passo, depois de a família confirmar que o app novo está funcionando. Desativar antes remove o rollback.

### 4b. Hospedagem do repositório: GitHub privado (decidido em 2026-07-31)

**Furo descoberto durante a execução**, não previsto na versão original desta spec: o projeto **não tinha repositório remoto**. `git remote -v` não devolvia nada — `E:\Projeto` era um repositório Git puramente local. A decisão 2 ("o repositório é a fonte da verdade") e a Task 7 do plano ("conectar o provedor de git e escolher este repositório") presumiam um GitHub que não existia. Provavelmente é por isso que o app antigo foi publicado por arrasta-e-solta.

**Decisão: criar um repositório PRIVADO no GitHub e conectar a Netlify a ele.**

Alternativas descartadas:

- **Arrastar a pasta `out/` no painel** (o modelo do app antigo). Funcionaria hoje mesmo, sem conta nova, mas a Netlify não buildaria nada — o `netlify.toml` viraria decorativo — e **toda** atualização futura exigiria refazer o build e arrastar de novo na mão. O modo de falha é silencioso: esquecer de republicar deixa a família numa versão velha sem ninguém perceber.
- **Netlify CLI sem provedor de git.** Evita arrastar pasta, mas continua sendo publicação manual disparada pelo Arthur, e não resolve o segundo problema abaixo.

Motivos que sustentam a escolha:

1. **Deploy contínuo:** cada commit em `main` vira deploy sozinho. É o que faz o `netlify.toml` cumprir o papel para o qual foi escrito.
2. **Backup do código fora da máquina** — que hoje **não existe**. O código do app mora só em `E:\Projeto`; uma falha de disco levaria tudo junto. O backup do passo 2 da sequência protege os *dados* da família, não o código.

**Verificação de segurança feita antes de decidir** (2026-07-31), porque publicar histórico é irreversível na prática — o que foi commitado uma vez continua no histórico mesmo se o arquivo for apagado depois:

- Varredura de todo o histórico (`git log --all --diff-filter=A`) por arquivos de backup, `.env`, credenciais ou service accounts: o único achado é `.env.local.example`, que contém apenas as chaves **vazias**, sem nenhum valor.
- `.env.local` e `backups/` estão no `.gitignore` e **nunca** foram commitados.
- Total a publicar: 107 arquivos, 353 KiB.

O repositório é **privado**. Mesmo que fosse público não haveria vazamento de credencial (as chaves `NEXT_PUBLIC_FIREBASE_*` já são embutidas no bundle que qualquer um baixa — ver decisão 3), mas privado é o padrão certo para um projeto familiar, e evita expor o histórico de decisões e a estrutura da lista.

### 5. Seed sintético: fica no repositório

`scripts/seed-emulador-diagnostico.mjs` **permanece** como ferramenta de dev, contrariando a pendência "remoção do seed sintético" listada na spec do diagnóstico.

Motivo: o script mira só o emulador (`localhost:9000`) e **não é importado por nenhum arquivo do app** — com static export ele nem chega perto do bundle publicado. Manter custa zero risco de produção e devolve valor quando a nota fiscal ou o Dashboard precisarem de dado sintético de novo.

Ação associada: documentar no cabeçalho do arquivo que ele é exclusivo de emulador.

### 6. Domínio

Subdomínio `*.netlify.app` do **site novo**, com nome escolhido pelo Arthur na criação do site. **Domínio próprio está fora de escopo** — não é necessário pra família e adicionaria configuração de DNS a uma sessão cujo objetivo é publicar rápido.

## Segurança

Antes de publicar, **reconferir as regras do banco no console do Firebase** contra `database.rules.json` do repositório. O arquivo versionado pode estar dessincronizado do que está de fato aplicado no banco real — só o console diz a verdade.

Estado esperado (o do repositório hoje):

```json
{
  "rules": {
    "shopping-lists": {
      "$listId": { ".read": true, ".write": true, ".indexOn": ["createdAt"] }
    },
    ".read": false, ".write": false
  }
}
```

Ou seja: raiz negada, leitura e escrita liberadas apenas dentro de `shopping-lists/$listId`. Isso confirma o que a memória `project_lista_compras_firebase_regras_seguras` registrou em 2026-07-24.

Dito com todas as letras, porque é uma propriedade do sistema e não um defeito descoberto agora: **quem tiver o link consegue ler e escrever na lista**. Foi a decisão original do projeto (sem login, acesso por link compartilhado), o "segredo" é o `listId`, e o deploy não muda isso. Contas e permissões só entram na versão pública futura.

### Verificação de perímetro feita após o app estar no ar (2026-08-01)

Já com o site publicado e a família prestes a receber o link, o Arthur perguntou diretamente se o app está seguro contra invasor. Em vez de responder de memória, quatro leituras HTTP (só leitura, sem escrever nada) contra o Firebase real:

| Testado | Resultado |
|---|---|
| Ler a raiz do banco (`/.json`) | `401` — negado |
| Listar todas as listas existentes (`/shopping-lists.json`, sem `$listId`) | `401` — negado |
| Ler a lista `compartilhada` | `200` — permitido |
| Ler um `$listId` **inventado na hora**, que nunca existiu | `200` — permitido |

Confirma o que a seção acima já dizia: não dá pra enumerar/descobrir listas (raiz e listagem fechadas), mas **qualquer `$listId` — real ou inventado — é livremente legível e gravável**, sem autenticação. A regra de segurança não distingue "meu listId" de "qualquer string"; ela só distingue "dentro de `shopping-lists/algumacoisa`" de "fora".

**Achado adicional, mais concreto que "adivinhável":** `"compartilhada"` não é só um exemplo de ID fraco — é o **valor padrão embutido no código** (`src/app/page.jsx:37`, `searchParams.get("list") || "compartilhada"`, idêntico no app antigo). Quem abrir a URL do site **sem nenhum parâmetro** (`https://app-familia-a.netlify.app/`) cai direto na lista real da família, sem adivinhar nada.

**Decisão do Arthur (2026-08-01): deixar como está.** Motivos que sustentam não ser urgente, registrados aqui para quem reler depois:
- É exatamente o modelo do app antigo — a migração não piorou nem melhorou nada nessa frente.
- Foi decisão deliberada e documentada desde a spec original do projeto ("sem login, acesso por link").
- Na prática, só quem já sabe que o app existe (a família) tem motivo pra visitar a URL.

**Alternativa considerada e adiada, não descartada:** trocar o valor padrão de `"compartilhada"` por um identificador não-óbvio (e migrar o nó do banco correspondente) fecharia a brecha do "URL sem parâmetro cai na lista real" — mas exige mexer em código, migrar dado e reenviar o link, então fica como item de backlog, não bloqueio deste deploy. A correção definitiva desse modelo inteiro (accounts, permissões por usuário) é a versão pública futura, já fora de escopo aqui.

## Sequência do cutover

1. **Suíte de testes verde.** Rodada em lotes de ≤6 arquivos, pela limitação de ambiente já registrada (`npx vitest run` na suíte inteira trava quando o comando é auto-mandado pro background — peculiaridade do harness, não teste quebrado).
2. **Backup do banco de produção.** Export JSON para `backups/` (pasta já gitignored), mesmo padrão das Tasks 1 e 10 do plano do porte. É operação de **leitura**; não altera nada no banco. Precisa de confirmação explícita do Arthur antes de rodar, como toda ação que toca o Firebase de produção.
3. **Commit de `output: "export"` + `netlify.toml`.**
4. **Portão de verdade: `npm run build` local, servir a pasta `out/` e testar contra o Firebase de produção** usando um `?list=` descartável (ex.: `?list=teste-deploy`). Como o artefato é o mesmo que a Netlify servirá, quase todo modo de falha aparece aqui.

   ⚠️ **Armadilha obrigatória de tratar, senão o passo não prova nada:** o `.env.local` tem hoje `NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true` (linha 9). Como a flag é `NEXT_PUBLIC_`, ela é **embutida no bundle no momento do build** — um `npm run build` feito com o `.env.local` atual gera um `out/` que fala com `localhost:9000`, não com produção. O teste passaria sem provar nada sobre o ambiente real. Portanto: **desligar a flag antes do build** (comentar a linha ou definir valor diferente de `"true"`), fazer o build, testar, e **restaurar `=true` ao final**, para que o desenvolvimento e as verificações manuais futuras continuem apontando para o emulador. É o mesmo risco registrado na memória `project_lista_compras_dev_aponta_producao`, invertido: lá o dev apontava para produção sem querer; aqui o build apontaria para o emulador sem querer.
5. **Limpar a lista descartável** do banco de produção e **restaurar `NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true`** no `.env.local`.
6. **Criar o site novo na Netlify** ligado ao repositório, escolher o subdomínio, cadastrar as 7 variáveis, disparar o deploy. *(Ação do Arthur, no painel.)*
7. **Conferir o log do deploy** (ver decisão 2) e rodar o smoke test na URL nova, contra um `?list=` descartável — nunca contra a lista real. Apagar a lista de teste ao final.
8. **Enviar o link novo à família**, com o `?list=` real e os dois avisos de "Comunicação com a família". *(Ação do Arthur.)*
9. **Confirmar com a família** que o app novo está funcionando no aparelho de cada uma.
10. **Só então: despublicar o site antigo** na Netlify — despublicar, **não** excluir (ver decisão 4). *(Ação do Arthur, no painel.)*

Os passos 6, 8 e 10 acontecem no painel da Netlify e no aplicativo de mensagens — são ações do Arthur, não automatizáveis a partir do repositório. O plano de implementação deve tratá-las como pontos de parada, não como tarefas de código.

## Smoke test na URL publicada

Rodado contra um `?list=` descartável, **nunca contra a lista real da família**, e a lista de teste é apagada ao final:

- A página carrega e o indicador de conexão fica verde.
- Adicionar item funciona.
- Marcar como comprado abre o balão de confirmação de valor real, e ele **persiste** (é a regressão do bug de arquitetura de 2026-07-26).
- O item aparece no histórico com o valor.
- O Dashboard abre e soma.
- Abrir em dois dispositivos e confirmar a sincronização em tempo real.

## Rollback

Enquanto o site antigo estiver no ar — isto é, até o passo 10 —, **o rollback é não-ação: basta continuar usando o link antigo.** Nenhuma operação no painel, nenhum rebuild.

Depois do passo 10, o rollback custa um pouco mais, mas continua barato justamente porque o site é **despublicado e não excluído** (decisão 4): republicar o último deploy do HTML antigo é uma operação de painel, sem rebuild. O que muda é que deixa de ser transparente para a família — o link antigo fica fora do ar até alguém republicar. É por isso que o passo 10 vem **depois** da confirmação do passo 9, e não antes.

Como nenhum passo do deploy altera os dados existentes da família, voltar o front-end não perde dado nenhum. As duas escritas previstas também não atrapalham um rollback: a lista de teste é descartável e vive fora da lista real, e a semeadura de categorias grava no nó `categories`, que o app antigo simplesmente ignora.

## Comunicação com a família

Dois avisos:

1. **O link mudou** — o antigo vai parar de funcionar depois que todos migrarem, então vale salvar o novo no lugar do velho.
2. **As compras antigas aparecem sem preço**, com o pontinho de pendente, e o Dashboard mostra R$ 0 em maio, junho e julho. Está correto: esses itens nunca tiveram preço confirmado. **Decisão do Arthur: fica assim, sem correção manual** — obrigar cada pessoa da família a preencher 84 preços retroativos não traz praticidade nenhuma. O que importa é o uso a partir do deploy.

Não é preciso avisar nada sobre categorias: os itens legados já aparecem na aba Mercado, que é a aba inicial (ver "Como os itens legados aparecem").

**Não é um aviso, mas acontece:** na primeira abertura, `ensureDefaultCategories` (chamado no `useEffect` de `src/app/page.jsx`) semeia as categorias padrão na lista real, porque o nó `categories` ainda não existe. É comportamento esperado e desejado — e é mais um motivo pro backup do passo 2 vir antes do cutover.

Vale acrescentar um pedido prático, por causa da consequência 3 da convivência: **enquanto os dois links existirem, comprar sempre pelo app novo**, pra o Dashboard não registrar compras valendo R$ 0.

## Fora de escopo

- ⑤ **Nota fiscal** — primeiro item do pós-deploy, conforme a reprioritização de 2026-07-27.
- **Versão pública / SaaS** — contas, Firestore, Auth, convite, Play Store. Fase futura, registrada na spec original.
- **Domínio próprio** (ver decisão 6).
- **Redirecionamento do site antigo pro novo** (considerado e descartado na decisão 4).
- **PWA / atalho de tela inicial** com manifest e ícone. Não foi levantado no kickoff; se a família pedir, vira item próprio.
- **Exclusão definitiva do site antigo na Netlify.** O passo 10 apenas despublica; excluir é decisão separada, para semanas depois (ver decisão 4).
- **Remoção do arquivo `lista-compras.html`.** Depois do passo 10 ele deixa de estar publicado, mas o arquivo continua no Desktop como referência.

## Rastro das decisões do kickoff

As 6 decisões em aberto de `docs/superpowers/2026-07-30-lista-compras-deploy-kickoff.md`, e onde cada uma foi fechada:

| # do kickoff | Decisão | Onde |
|---|---|---|
| 1 | Modo de build | Decisão 1 — static export |
| 2 | Variáveis de ambiente | Decisão 3 — painel da Netlify, flag do emulador ausente |
| 3 | Seed sintético | Decisão 5 — fica, com comentário de cabeçalho |
| 4 | Domínio / URL / site | Decisões 4 e 6 — site novo, subdomínio `*.netlify.app`, antigo desativado ao final |
| 5 | Cutover sobre o mesmo banco | Decisão 4 + "Convivência dos dois apps" + "Sequência do cutover" + "Rollback" |
| 6 | Checklist de go-live | "Sequência do cutover" + "Smoke test" |
