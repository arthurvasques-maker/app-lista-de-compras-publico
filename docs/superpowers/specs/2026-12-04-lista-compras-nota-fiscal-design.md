# Lista de Compras — Nota Fiscal via Copiar/Colar — Design

**Status: aprovada pelo Arthur em 2026-12-05, com adendos incorporados em 2026-12-05 (categoria por nota + Dashboard com múltiplas granularidades de período).** Resultado de uma sessão de brainstorming longa (2026-12-04/05) que testou várias abordagens reais antes de chegar na decidida aqui — ver "Alternativas consideradas" pra não perder esse histórico.

## Contexto e por que

O campo `valorReal` (pensado pra alimentar o Dashboard com dado preciso) raramente é preenchido na prática — no mercado, com pressa, ninguém digita o valor na hora de marcar um item como comprado. A sessão de brainstorming de 2026-11-30 já tinha decidido o princípio arquitetural: **separar o momento da compra (rápido, sem fricção) do momento de registro financeiro (depois, com calma, via leitura da nota fiscal)**. Esta spec cobre como esse registro financeiro de fato acontece.

O pipeline originalmente desenhado (QR code → Netlify Function faz scraping do portal da SEFAZ) foi **testado de verdade nesta sessão e provou-se inviável**: o portal do DF (`ww1.receita.fazenda.df.gov.br`) tem uma proteção Cloudflare que bloqueia qualquer pedido HTTP sem um navegador real por trás — confirmado com um script de teste (`scripts/spike-teste-cloudflare-nfce.mjs`, mantido no repositório) que recebeu a página de desafio do Cloudflare em vez dos itens da nota.

A partir daí, a sessão investigou extensivamente alternativas (ver seção própria abaixo) até convergir na abordagem desta spec: **copiar e colar o texto da nota**, testada e validada com dado 100% exato.

## Objetivo

Permitir que a família registre o valor real de uma compra **de forma exata, sem digitar item por item**, colando o texto da nota fiscal (obtido escaneando o QR code do cupom e usando "Selecionar tudo + Copiar" na página do governo) dentro do app. O app faz o parse, tenta casar cada item da nota com um item já comprado no histórico da família, e deixa a família conferir e confirmar antes de salvar.

## Não-objetivos

- Automação sem nenhum toque da família — confirmado impossível: todo navegador exige um gesto do usuário pra ler a área de transferência, por desenho de segurança (impede sites de lerem silenciosamente o que está copiado no celular). O fluxo sempre terá pelo menos o toque de "Colar".
- Scraping automático do portal via servidor — abandonado, Cloudflare bloqueia (testado e confirmado).
- Suporte a portais de outros estados além do formato testado (DF) — o parser é construído em cima do texto real da nota testada nesta sessão. Outros estados podem formatar o texto de forma diferente; não foi verificado.
- Qualquer dependência de API de terceiro (gratuita ou paga) que processe o dado da compra fora do nosso Firebase.

## Anti-objetivos

- Nenhuma automação que dependa de contornar proteção anti-bot (Cloudflare) ou que exija conta paga de desenvolvedor Apple — ver "Alternativas consideradas" pra entender por que essas ficaram de fora, inclusive por que são uma linha que não se cruza, não só uma questão de esforço.
- Nunca capturar, exibir ou salvar o **CPF do consumidor**, mesmo que apareça no texto colado (algumas notas incluem esse campo quando alguém responde "CPF na nota?" no caixa). O parser deve ignorar esse campo por completo.
- Nunca mandar dado de compra da família pra servidor de terceiro.

## Alternativas consideradas (resumo da investigação)

| Abordagem | Por que ficou de fora |
|---|---|
| **Netlify Function faz scraping direto** (plano original, spec de 2026-07-19) | Testado nesta sessão: Cloudflare bloqueia pedido sem navegador real (`scripts/spike-teste-cloudflare-nfce.mjs`). |
| **Atalho iOS (Share Sheet) / bookmarklet Android lendo o DOM da página** | Tecnicamente validado (o Arthur testou o bookmarklet no próprio Android com sucesso, dado exato). Descartado como abordagem **principal** por exigir configuração técnica prévia (editar um favorito com código, ou configurar toggles no Atalho) — atrito real pra quem não é técnico. Fica registrado como possível "modo avançado" futuro, não obrigatório. |
| **API de terceiro (Fysko, DotCompany, NFParse etc.)** | Tecnicamente mais simples, mas expõe o **CPF do consumidor** (quando presente na nota) e o detalhe completo da compra a um servidor de terceiro — rejeitado por privacidade. |
| **TV box como servidor de scraping automatizado (navegador real, IP próprio)** | Rejeitado por princípio: automatizar requisições repetidas, sem humano por trás, pra passar por uma proteção anti-bot é exatamente o tipo de contorno que não se implementa, independente de de quem é o servidor. |
| **App nativo Android dedicado ("Leitor de Nota"), com App Links + WebView** | Tecnicamente validado (Android permite interceptar links do domínio do governo e extrair sozinho, sem gesto por uso). Significaria um segundo projeto (app nativo, não só PWA), com instalação fora da loja ou taxa única de $25. Ficou de fora por escopo, não por impossibilidade — pode voltar como ideia futura. |
| **Equivalente no iPhone (Safari Web Extension)** | Tecnicamente existe, mas exige conta paga de desenvolvedor Apple (US$99/ano, recorrente) só pra instalar no próprio aparelho — sem alternativa gratuita de sideload permanente no iOS. Rejeitado pelo custo recorrente. |
| **Universal Links no iPhone (interceptar o link do governo automaticamente)** | Impossível sem a cooperação do dono do domínio (o governo do DF hospedar um arquivo de autorização) — não é questão de esforço, é uma trava da Apple que não temos como contornar. |
| **Leitura automática da área de transferência (sem toque)** | Confirmado impossível em todo navegador, por desenho de segurança — não há como evitar o toque de "Colar". |

## Fluxo decidido

1. Família escaneia o QR code do cupom com a câmera do celular (como já faziam).
2. Na página do portal (depois do Cloudflare passar sozinho, confirmado nesta sessão), toca e segura numa palavra qualquer → "Selecionar tudo" → "Copiar".
3. Abre o app, vai em "Mais → Nota fiscal" (ou local equivalente a decidir na implementação) → toca em "Colar nota".
4. App lê a área de transferência (o único toque exigido pelo navegador), faz o parse do texto.
5. **Validação de integridade:** soma dos valores dos itens extraídos é comparada com o "Valor total R$" declarado na própria nota. Se não bater (com uma pequena tolerância de arredondamento), a família é avisada antes de prosseguir — nunca salva silenciosamente um dado incompleto ou mal interpretado.
6. **Categoria da nota (pergunta única, uma vez por nota):** antes ou junto da tela de conferência, o app pergunta "Qual categoria é essa nota?" — mostra as categorias já cadastradas (Mercado, Farmácia etc.) mais uma opção **"Não especificado"**, pra quando a compra não se encaixa em nenhuma categoria existente (ex.: padaria). Essa escolha é **independente** da lógica de correspondência — nunca influencia se um item casa ou não com o histórico, só decide a categoria de quem não casar (ver próximo passo).
7. **Tela de conferência:** mostra, para cada item extraído da nota, uma sugestão de item correspondente no histórico da família (ver "Lógica de correspondência" abaixo), com os campos: nome da nota, nome sugerido do histórico, valor. A família pode:
   - Aceitar a sugestão.
   - Trocar manualmente por outro item do histórico.
   - Marcar como "não corresponde a nenhum item da lista" (vira uma **despesa avulsa**, que herda a categoria escolhida no passo 6 — ver "Categoria da nota e despesas avulsas" abaixo).
9. **Antes de salvar, verificação de duplicidade:** o app confere se já existe, em `notasFiscais`, um registro com o mesmo CNPJ + data/hora de "Emissão" + valor total (essa combinação identifica a nota de forma única — duas notas diferentes nunca compartilham os três valores). Se encontrar, avisa a família ("Essa nota já foi registrada em [data]") e deixa cancelar, em vez de salvar duplicado silenciosamente.
10. Ao confirmar: para cada item casado, atualiza `valorReal`. **Correção de um achado da revisão (minha chamada):** `updateItemDetails` e `updateCompraDetails` fazem sobrescrita completa do registro, não atualização parcial — chamá-las passando só `valorReal` apagaria `name`, resetaria `quantity` pra 1 e limparia `tags`. Em vez de reaproveitar essas funções, o builder deve criar duas funções novas e dedicadas (ex.: `setItemValorReal`/`setCompraValorReal`) que atualizam **só** o campo `valorReal`, sem tocar no resto do registro.
11. Grava um registro completo em `notasFiscais` (novo, `shopping-lists/{listId}/notasFiscais`, seguindo o padrão de `comprasPath`/`itemsPath` em `dbPaths.js`): loja, CNPJ, data/hora de emissão, lista de itens da nota (nome, código, quantidade, valor), valor total, **categoria escolhida no passo 6**, e quais itens do histórico foram casados com quais linhas da nota. **Nunca inclui o CPF.**

## Categoria da nota e despesas avulsas

**Decisão (2026-12-05, substitui uma versão anterior desta spec que auto-atribuía "Outros/Avulso" sem perguntar):** a família escolhe a categoria da nota **uma vez, por nota** (passo 6 do fluxo), não item por item. Essa categoria:
- Vira a `categoria` de cada **despesa avulsa** (item que não casou com nada do histórico) daquela nota.
- **Nunca** afeta itens que casaram — esses mantêm a categoria que já tinham no histórico, intacta.
- Pode ser **"Não especificado"**, uma opção reservada que **não é uma categoria de verdade** — existe pra compras que não se encaixam em nenhuma categoria cadastrada (ex.: padaria, se a família só tiver Mercado/Farmácia). "Não especificado" **conta no Dashboard** (nunca fica de fora da soma total), mas aparece como sua própria linha na quebra por categoria, não escondido dentro de uma categoria qualquer — ver "Dashboard — granularidade de período" abaixo.

**Por que contar despesa avulsa no Dashboard, para início de conversa:** a nota de teste real usada nesta sessão tinha vários itens com cara de compra por impulso (bombom, espumante, bebida) que provavelmente nunca estariam na lista planejada da família — se ficassem de fora do Dashboard mesmo com a nota em mãos, o Dashboard voltaria a mostrar menos do que o gasto real, o mesmo problema que esta feature existe pra resolver.

**Como construir isso sem duplicar a lógica de agregação existente (minha chamada, revisável):** cada despesa avulsa é gravada como um registro normal em `compras` (a mesma coleção que a reciclagem de item já usa), com `categoria` = a escolha do passo 6 (ou o sentinel reservado de "não especificado" — ver abaixo), `checked: true`, `completedAt` = data/hora de "Emissão" da nota, e `valorReal`/`valorEstimado` = valor da linha. Assim, a agregação do Dashboard (ver próxima seção) soma a despesa avulsa automaticamente junto com `items` + `compras`, sem duplicar a lógica de leitura. Vale guardar também uma referência ao `notasFiscais` de origem nesse registro (campo extra, ex. `origemNotaFiscalId`), pra rastreabilidade — `normalizeCompra` (`comprasRepository.js`) hoje ignora campos que não conhece, então isso não quebra nada, só não é lido de volta sem extensão própria.

**"Não especificado" precisa de um sentinel reservado, não de uma categoria de verdade cadastrada** — mesmo padrão já usado no projeto pro caso de item órfão (`SEM_CATEGORIA_TAB` em `ItemList.jsx`/`HistoryList.jsx`/`page.jsx`). Minha sugestão: constante `NAO_ESPECIFICADO = "nao_especificado"` em `itemHelpers.js` (perto de `normalizeCategoria`), usada tanto na tela de categoria da nota quanto na agregação do Dashboard pra decidir o rótulo "Não especificado" (em vez de confiar no retrocesso genérico de mostrar o slug cru, que é pra categoria excluída por engano, não pra este caso intencional).

**Despesa avulsa aparece no Histórico, misturada com compras normais — decisão confirmada (2026-12-05), por fidelidade.** Como despesa avulsa é gravada em `compras` (a mesma coleção que `HistoryList.jsx` já exibe, sem filtro algum), o bombom/espumante de uma nota vai aparecer junto com os itens que a família realmente planejou e marcou como comprados — **de propósito**: o Arthur confirmou que quer fidelidade ao gasto real, não esconder a despesa avulsa do Histórico. Nenhum filtro adicional é necessário aqui.

**"Não especificado" cai na mesma aba "Sem categoria" que hoje existe pra item órfão (categoria excluída por acidente) — reaproveitamento deliberado, minha chamada.** Como `NAO_ESPECIFICADO` nunca bate com nenhuma categoria cadastrada, a lógica que já existe em `ItemList.jsx`/`HistoryList.jsx` (`pertenceAaba`) vai colocar essas despesas na mesma aba que hoje serve pra item órfão — e isso é bom, não um acidente: essa aba já tem a tela certa pra "escolher uma categoria de verdade depois", exatamente o que uma despesa "Não especificado" pode precisar algum dia. Não precisa de nenhuma aba nova nem lógica nova — só reaproveitar o que já existe.

## Lógica de correspondência (nome + data)

Critério em duas etapas, nessa ordem:

1. **Filtro por data:** candidatos são os itens do histórico da família (tanto os ainda na lista ativa marcados `checked: true`, quanto os já arquivados em `compras`) cujo `completedAt` caiu no **mesmo dia calendário** da "Emissão" da nota (campo presente no texto da nota, ex.: "Emissão: 28/11/2026 17:11:30"). Isso faz sentido porque o item é marcado como comprado durante a própria ida ao mercado que gera a nota — as duas datas deveriam coincidir no mesmo dia, mesmo que a família só cole o texto da nota dias depois.
   - **Minha chamada, revisável:** se não houver nenhum candidato no mesmo dia (ex.: a família esqueceu de marcar o item como comprado no dia certo), relaxa pra uma janela de ±1 dia antes de desistir e marcar como "sem sugestão".
2. **Comparação por nome**, só dentro do conjunto já filtrado por data: compara o nome do item da nota (formal, ex. "SALG RUFFLES 68G CEBOLA E SALSA") com o nome que a família usa no app (informal, ex. "Ruffles"), usando correspondência por substring/palavras em comum (não exige nome idêntico). Isso **nunca será perfeito** — nomes de nota fiscal e nomes informais divergem bastante — por isso a tela de conferência sempre mostra a sugestão como algo a confirmar, nunca aplica automaticamente sem revisão da família.

## Dashboard — granularidade de período

**Decisão (2026-12-05):** o Dashboard (item ④ do roadmap, já construído) ganha quatro granularidades de período — **Semana, Mês, Semestre, Ano** — além da janela fixa de 6 meses que existe hoje. A **semana começa no domingo** (decisão do Arthur).

Para cada período, a família alterna explicitamente entre dois modos de visualização (**um alternador de verdade, não as duas coisas juntas numa tela só** — pedido explícito do Arthur):
- **Modo "por categoria":** lista cada categoria com o total gasto nela naquele período, incluindo uma linha própria **"Não especificado"** (nunca escondida, nunca somada silenciosamente dentro de outra categoria).
- **Modo "total":** uma única linha com a soma de tudo gasto naquele período — itens da lista, despesas avulsas e notas "Não especificado" inclusos. Nada fica de fora da conta.

**Como construir sem duplicar a agregação quatro vezes (minha chamada, revisável):** generalizar o par `totalsPorMes`/`totalPorCategoria` (`dashboardHelpers.js`) para aceitar uma função de chave de período intercambiável, em vez de copiar a mesma lógica de filtro+soma uma vez por granularidade:
- `monthKeyFromTime` já existe (`itemHelpers.js`).
- Novas funções de chave a criar: `weekKeyFromTime` (semana começando domingo — sugestão de formato `"AAAA-Www"`, ex. `"2026-W48"`), `semesterKeyFromTime` (ex. `"2026-S1"`/`"2026-S2"`, Jan-Jun / Jul-Dez), `yearKeyFromTime` (ex. `"2026"`).
- Uma dupla de funções genéricas (ex. `totalPorPeriodo`/`totalPorCategoriaNoPeriodo`) parametrizada pela função de chave escolhida, reaproveitada pelas quatro granularidades — evita quadruplicar a lógica existente.
- `totalsPorMes` (o gráfico de evolução de 6 meses já existente) pode continuar como está ou ser reimplementado em cima da versão genérica — decisão de implementação, sem efeito no comportamento visível.

**UI (confirmado com o Arthur 2026-12-05):** o seletor de granularidade (abas ou botões: Semana | Mês | Semestre | Ano) **substitui** a visão atual de "mês selecionado" (hoje mostra total + quebra por categoria sempre juntos, sem alternador) — "Mês" vira só mais uma das quatro abas desse sistema novo, agora com o alternador "Por categoria" / "Total". **O gráfico de evolução dos últimos 6 meses (`MonthlyBarChart`) continua existindo do lado, sem mudança nenhuma** — é uma visão diferente (tendência ao longo do tempo), não "o gasto de um período só". Dentro de cada granularidade, navegação entre períodos (equivalente ao seletor ‹/› de mês já existente, generalizado pras outras três).

## O que fica a cargo de quem for construir

- Regex/parser exato do texto colado (já validado nesta sessão — ver teste no console, reaproveitar o padrão: nome + `(Cód: N)` + `Qtde.: N UN: X Vl. Unit.: N` + valor da linha; mais `Qtd. total de itens:`, `Valor total R$:`, nome/CNPJ do estabelecimento, `Emissão: DD/MM/AAAA HH:MM:SS`).
- Função explícita que **ignora** qualquer trecho `CPF:` do texto, mesmo que capturável.
- Constante sentinel `NAO_ESPECIFICADO` (ver "Categoria da nota e despesas avulsas" acima) e a UI da pergunta de categoria da nota (categorias cadastradas + essa opção).
- Algoritmo exato de comparação por nome (substring simples vs. algo mais tolerante a erro de digitação) — minha sugestão inicial é começar simples (normalizar maiúsculas/acentos, checar palavras em comum) e refinar depois se a família achar as sugestões ruins na prática.
- UI da tela de "Colar nota" e da tela de conferência (mockup textual acima, layout visual fica a critério de quem implementar, seguindo o sistema visual já estabelecido do app).
- Onde exatamente essa funcionalidade fica no menu "Mais" (nome do item de menu, ícone).
- `weekKeyFromTime`/`semesterKeyFromTime`/`yearKeyFromTime`, a generalização da agregação do Dashboard, e a UI do seletor de granularidade + alternador por categoria/total (ver "Dashboard — granularidade de período" acima).
- Testes TDD cobrindo: parser com o texto real desta sessão (fixture), validação de integridade (soma bate/não bate), lógica de correspondência por data+nome, exclusão do CPF, verificação de duplicidade (CNPJ+Emissão+valor total), gravação de despesa avulsa como `compra` com a categoria escolhida (ou `NAO_ESPECIFICADO`), e as quatro granularidades do Dashboard (incluindo a linha "Não especificado" aparecendo e somando certo no modo "total").

## Dados de teste disponíveis

O texto completo de uma nota real (anonimizado, sem o CPF) e o resultado do parser validado nesta sessão estão registrados na conversa de brainstorming — recomendo usar como fixture de teste a estrutura confirmada: 99 itens, valor total R$ 1.202,29, batendo exatamente com a soma dos itens extraídos.
