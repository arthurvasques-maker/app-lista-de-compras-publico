# Dashboard de Gastos Mensais — Design

Data: 2026-07-26

Item ④ do roadmap da versão família (`docs/superpowers/specs/2026-07-23-lista-compras-roadmap-design.md`).

## Contexto

Depende do registro de valor real da compra (pré-requisito de dado concluído em 2026-07-26, ver `2026-07-26-lista-compras-valor-real-compra-design.md`): cada item comprado grava `valorReal` (confirmado no balão na hora da compra) e `valorEstimado` (preenchido ao adicionar o item), além de `completedAt` (quando foi marcado como comprado). O histórico (`HistoryList.jsx`) já agrupa itens comprados por mês usando `monthKeyFromTime`/`formatMonthLabel` (`itemHelpers.js`) — o Dashboard reaproveita a mesma regra de agrupamento.

**Decisão travada no roadmap em 2026-07-26** (via `anthropic-skills:decision-council`, ao decidir manter a ordem ④ antes de ⑤ Nota Fiscal): a fonte do valor usado nos gráficos precisa ser modelada como algo **substituível/extensível**, não hard-coded no campo de valor do item — preparando o terreno pra nota fiscal alimentar o mesmo Dashboard no futuro sem redesenho. Ver seção "Fonte de valor" abaixo.

Este documento cobre só o item ④. Nota fiscal (item ⑤) e revisão de arquitetura (item ③) ficam fora de escopo aqui.

## Princípio geral (herdado do roadmap)

Aditivo — não altera nem remove nada do que já existe (categorias, tags, navegação Listas/Mais, sistema de botões, animações), só constrói em cima. A navegação inferior (`BottomNav.jsx`) ganha um terceiro item, "Dashboard", conforme já decidido transversalmente na seção "Navegação mobile" do roadmap.

## Escopo da v1

- **Dois gráficos na mesma tela:** evolução do total gasto mês a mês, e quebra do gasto por categoria dentro de um mês selecionado.
- **Sem quebra por tag de setor** — decisão explícita desta spec, pra não abrir a questão de "a que fatia esse valor pertence" quando um item tem várias tags marcadas ao mesmo tempo. Fica pra uma versão futura do Dashboard, sem compromisso de quando.
- **Só itens comprados contam** (`checked === true`), mesmo filtro que `HistoryList.jsx` já aplica. Itens ainda abertos (pendentes de compra) não entram em nenhuma soma.
- **Escopo pela lista atual** (`listId` já carregado em `page.jsx` via query param `?list=`) — não introduz conceito de "lista" novo nem comparação entre listas diferentes.

## Fonte de valor — abstração exigida pelo roadmap

Nova função central em `src/lib/dashboardHelpers.js`:

```js
export function valorGastoItem(item) {
  return item.valorReal ?? item.valorEstimado ?? 0;
}
```

Todas as funções de agregação do Dashboard chamam `valorGastoItem(item)` — nenhuma soma lê `item.valorReal` ou `item.valorEstimado` diretamente. Essa função é o único ponto de extensão: quando o item ⑤ (Nota Fiscal) existir, ela (ou a fonte de dado que ela consulta) passa a preferir o valor vindo da nota fiscal, sem tocar nas funções de agregação nem nos componentes de gráfico.

**Regra de fallback, decidida nesta spec:** soma `valorReal` quando existir; cai pro `valorEstimado` quando o item ainda não teve o valor real confirmado. Mantém o total do mês sempre completo (nenhum item "some" da conta por estar pendente), ao custo de misturar valor confirmado com estimado no mesmo número — aceitável porque a maioria dos itens já é confirmada na hora da compra (comportamento real da família, confirmado durante o plano de valor real).

## Funções de agregação — novo `src/lib/dashboardHelpers.js`

```js
export function totalsPorMes(items, { mesReferencia = monthKeyFromTime(Date.now()), quantidadeMeses = 6 } = {})
// → [{ mesKey, label, total }], um item por mês, cobrindo os `quantidadeMeses`
// terminando em `mesReferencia`. Meses sem nenhum item comprado entram com
// total 0 (não somem do eixo do gráfico).

export function totalPorCategoria(items, mesKey, categorias)
// → [{ slug, nome, cor, total }], só categorias com total > 0 naquele mês,
// ordenado do maior pro menor. Resolve nome/cor via `categorias` (mesmo
// padrão que `corDaCategoria` já usa pra cor).
```

Ambas filtram por `item.checked === true` e agrupam usando `monthKeyFromTime(item.completedAt || item.updatedAt || item.createdAt)` — mesma regra de agrupamento que `HistoryList.jsx` já usa.

**`mesReferencia` e `mesKey` são sempre uma string no formato `"AAAA-MM"`** — o mesmo formato que `monthKeyFromTime` já produz (é a "moeda" comum que atravessa `Dashboard.jsx`, `totalsPorMes` e `totalPorCategoria`; nunca um `Date`/timestamp direto). Calcular "os `quantidadeMeses` terminando em `mesReferencia`" decrementa ano/mês numericamente a partir da string (`ano`/`mês - 1`, com virada de ano quando `mês` chega a 0) — **não** subtrai dias de um timestamp, o que quebraria em meses com tamanhos diferentes.

**`label` (retornado por `totalsPorMes`) é o rótulo por extenso**, via `formatMonthLabel(mesKey)` já existente (ex.: "Julho de 2026") — usado no seletor de mês e no card de total. O eixo do `MonthlyBarChart`, com só 6 barras, usa um rótulo abreviado próprio (ex.: "Jul/26") calculado a partir do `mesKey` dentro do próprio componente — não reaproveita `label` nem cria um helper novo de formatação só pra isso, já que é puramente cosmético.

## Componentes

**Novos:**
- `Dashboard.jsx` — seção renderizada quando `secaoAtiva === "dashboard"`. Guarda o mês selecionado (`mesReferencia`, um `mesKey`) como estado local, padrão o mês atual. **Duas formas de trocar o mês selecionado, ambas atualizando o mesmo estado:** as setas `‹`/`›` do seletor, e clicar numa barra do `MonthlyBarChart`. Trocar o mês **desliza a janela dos 6 meses** de `totalsPorMes` junto (a janela sempre termina no mês selecionado — não fica presa aos 6 meses reais mais recentes). A seta `›` fica desabilitada quando o mês selecionado já é o mês atual (não navega pro futuro); não há limite mínimo pra `‹` (meses antigos sem item comprado só aparecem com total 0, caso já coberto em "Casos de borda"). O card de total do mês **reaproveita o `total` do mês selecionado já calculado por `totalsPorMes`** (não recalcula separado), garantindo que o número do card sempre bate com a altura da barra correspondente.
- `MonthlyBarChart.jsx` — SVG puro (sem biblioteca de gráfico nova), barras verticais para os 6 meses de `totalsPorMes`. Clicar numa barra troca o mês selecionado no `Dashboard`.
- `CategoryBreakdown.jsx` — lista ranqueada (não pizza) com barra horizontal por categoria, largura proporcional ao total, cor via `var(--accent-<cor>)` (tokens que já existem em `globals.css`, os mesmos que a aba de categoria usa) — mais legível em celular e mais fácil de testar do que fatias de pizza.

**Alterados:**
- `BottomNav.jsx` — terceiro item `{ chave: "dashboard", rotulo: "Dashboard", icone: "📊" }`.
- `page.jsx` — troca o ternário de `secaoAtiva` (`"listas"` / outro) por 3 ramos (`"listas"` / `"dashboard"` / `"mais"`); passa `items` e `categorias` (já carregados) pro `Dashboard`.

### Decisão explícita: SVG customizado em vez de biblioteca de gráfico

Considerado usar uma biblioteca pronta (ex.: Recharts). Decidido por SVG customizado: os gráficos daqui são simples (poucas barras/linhas), o projeto já evita dependências desnecessárias, uma lib nova adicionaria ~100kb+ e uma curva de aprendizado pra customizar cor/tema, e SVG puro mantém o controle total sobre os temas claro/escuro e as cores de categoria já estabelecidos — além de ser mais simples de testar com Vitest (sem mockar uma lib de gráfico).

## Casos de borda

- Nenhum item comprado ainda (banco vazio ou lista nova) → estado vazio amigável, mesmo tom do `HistoryList.jsx` ("Nenhum gasto registrado ainda").
- Mês selecionado sem nenhum item comprado → `MonthlyBarChart` mostra a barra daquele mês em zero (não some do eixo); `CategoryBreakdown` mostra estado vazio próprio só pra aquele card ("Nenhum gasto neste mês").
- **Categoria excluída não é um caso de borda aqui:** `deleteCategoryWithItems` (`categoriesRepository.js`) já apaga a categoria **e** todo item que a referenciava — comprado ou não — atomicamente. Um item não sobrevive à exclusão da própria categoria, então `totalPorCategoria` nunca encontra um `slug` sem categoria correspondente; não precisa de fallback de nome/cor pra esse cenário.
- `valorReal` e `valorEstimado` ambos nulos (não deveria acontecer no fluxo normal de uso, mas a função é defensiva) → conta como 0 na soma.

## Testes

- `valorGastoItem`: retorna `valorReal` quando existe; cai pro `valorEstimado` quando `valorReal` é nulo; retorna 0 quando os dois são nulos.
- `totalsPorMes`: soma correta por mês; meses sem item comprado entram com total 0; janela de 6 meses termina no mês de referência informado; itens não comprados (`checked: false`) não entram na soma.
- `totalPorCategoria`: soma correta por categoria dentro de um mês; categoria sem gasto naquele mês não aparece na lista; ordenação do maior pro menor.
- `MonthlyBarChart`: renderiza uma barra por mês recebido; clicar numa barra dispara a troca de mês selecionado.
- `CategoryBreakdown`: renderiza uma linha por categoria com gasto > 0; larguras proporcionais ao maior total; estado vazio quando a lista está vazia.
- `Dashboard`: trocar o mês selecionado (via seta ou via clique na barra) atualiza `CategoryBreakdown` e o total do card, e **desliza a janela de 6 meses** de `MonthlyBarChart` (não fica presa aos 6 meses reais mais recentes); a seta `›` fica desabilitada quando o mês selecionado é o mês atual.
- `BottomNav`/navegação em `page.jsx`: clicar em "Dashboard" mostra a seção nova; clicar em "Listas" volta pra tela de itens sem perder o estado do formulário/filtro.

## Fora de escopo (fica pro roadmap, itens seguintes)

- Nota fiscal (item ⑤) — quando existir, passa a alimentar `valorGastoItem` (ou a fonte de dado que ela consulta), sem mudar as funções de agregação nem os componentes de gráfico.
- Quebra de gasto por tag de setor — decisão explícita desta spec de ficar só em categoria na v1; revisitar se a família sentir falta.
- Metas/orçamento mensal (comparar gasto real com um limite definido) — não levantado nesta sessão de brainstorming, não faz parte do escopo atual.
- Comparação entre listas diferentes (`listId`) — o app hoje é usado como uma lista compartilhada única por link; sem caso de uso real pra comparar listas distintas.
