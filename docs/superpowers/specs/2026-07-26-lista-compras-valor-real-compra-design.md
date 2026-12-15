# Registro de Valor Real da Compra — Design

Data: 2026-07-26

Não é um item numerado do roadmap por si só — surgiu de uma sessão de esclarecimento (`superpowers:brainstorming`, focada em tirar a confusão do Arthur sobre como o registro de valor funciona hoje) enquanto o item ③ do roadmap estava sendo reavaliado. Vira um pré-requisito de dado antes do brainstorming do item ④ (Dashboard de gastos mensais, `2026-07-23-lista-compras-roadmap-design.md`), que precisa de uma fonte de valor confiável pra funcionar.

## Contexto e achado que motivou esta spec

O app já grava dois campos de valor por item: `valorEstimado` (digitado no formulário de adicionar/editar item, sempre opcional) e `valorReal` (existe no modelo de dados e na função `setItemPurchased`, pensado pra guardar o preço confirmado na hora da compra).

**Investigação no código revelou que `valorReal` nunca é preenchido por nenhuma tela hoje.** `ItemRow.jsx` sempre chama `onToggle` com `valorReal: null` ao marcar/desmarcar "comprado" — não existe, hoje, nenhum campo na interface que escreva um valor real. O único jeito de "corrigir" um preço depois de cadastrado é reabrir "Editar" e sobrescrever o `valorEstimado`, o que mistura "chute inicial" e "preço confirmado" no mesmo campo. Esta spec resolve esse gap.

## Princípio geral (herdado do roadmap)

Aditivo — não altera nem remove nada do que já existe (fluxo de marcar como comprado, edição de nome/quantidade/valor estimado/tags), só constrói em cima.

## Semântica dos dois campos de valor

- **`valorEstimado`** — inalterado. Preço **por unidade**, digitado ao criar/editar o item, multiplicado pela quantidade na exibição (regra já existente, ver `ItemRow.jsx:48-49`).
- **`valorReal`** — novo em uso prático. Preço **total pago naquela linha** (ex: "paguei R$39 pelos 3 arrozes"), **não** por unidade — decisão deliberada porque é assim que a pessoa lê o valor numa nota fiscal, sem precisar dividir de cabeça. Consequência direta: a exibição do preço não pode aplicar a mesma fórmula pros dois campos (ver "Exibição do preço" abaixo).

## Fluxo de interação

### 1. Ao marcar "comprado"

Um balão de confirmação aparece **centralizado na tela, com o fundo escurecido atrás** (decidido via mockup no companheiro visual, comparando balão no rodapé vs. centralizado — centralizado ficou mais fácil de visualizar de primeira): "Quanto pagou por [nome do item]?", com campo numérico e dois botões, **Confirmar** e **pular**. É opcional — pular marca o item como comprado normalmente, sem gravar `valorReal`.

**Só aparece se o item ainda não tiver um `valorReal` válido no momento de marcar como comprado** (ver regra de reconfirmação abaixo pra quando isso muda depois de desmarcar/marcar de novo).

### 2. Preenchimento tardio (depois de pular, ou depois de já ter marcado)

O valor real é sempre editável através do botão **"Editar"** que já existe em `ItemRow.jsx` — tanto na lista principal quanto no Histórico, comprado ou não. Cobre o caso descrito pelo Arthur: a pessoa pula a confirmação no mercado, pega a nota fiscal na fila ou depois em casa, e volta no Histórico pra completar o valor.

### 3. Desmarcar preserva o valor

Hoje, `setItemPurchased` sempre grava `valorReal: null` ao desmarcar (`checked: false`). Essa spec muda esse comportamento: **desmarcar não apaga mais o valor real já preenchido** — só tira o item da aba de comprados/Histórico. Motivo: desmarcar por engano (ou pra corrigir outra coisa) não deveria custar o trabalho de digitar o valor de novo.

### 4. Reconfirmação ao marcar de novo (janela de 5 minutos)

Consequência direta do ponto 3: se o item já tem `valorReal` guardado e a pessoa marca como comprado de novo, dá pra usar `updatedAt` (já gravado em toda alteração do item, sem precisar de campo novo) pra distinguir dois casos:

- **Menos de 5 minutos desde a última alteração:** trata como "foi só um toque errado, corrigido na hora" — mantém o `valorReal` existente, **não** reabre o balão de confirmação.
- **5 minutos ou mais:** trata como "é uma compra nova" — **apaga o `valorReal` antigo** antes de marcar como comprado, o que naturalmente faz o balão de confirmação reaparecer (mesma condição do ponto 1: só aparece quando não há `valorReal` válido).

5 minutos é um valor de partida, não travado por medição real de uso — pode ser ajustado depois se, na prática, se mostrar curto ou longo demais.

## Indicador visual de valor não confirmado

No Histórico (e na lista principal, pra itens já comprados que reaparecerem por algum motivo), quando o preço exibido vem só do `valorEstimado` (ou seja, `valorReal` ainda não foi preenchido pra aquele item comprado), aparece um **pontinho cinza discreto ao lado do selo de preço** — decidido via mockup comparando opacidade reduzida, um "~" antes do valor, e o pontinho (o pontinho ganhou por ser visível sem poluir).

- Some assim que `valorReal` for preenchido (via balão ou via "Editar").
- **Não tem jeito de dispensar** — fica indefinidamente se ninguém preencher, por decisão explícita (é só informativo, não deveria virar alerta que exige ação).
- Não aparece em itens ainda não comprados (o conceito de "confirmado" só existe depois da compra).

## Exibição do preço

Regra atual em `ItemRow.jsx:48-49` (`valorUnitario = item.valorReal ?? item.valorEstimado`, depois multiplicado pela quantidade) muda porque os dois campos deixam de ter a mesma unidade:

- Se `valorReal` existe → exibe ele diretamente, **sem multiplicar pela quantidade** (já é o total da linha).
- Senão, se `valorEstimado` existe → exibe `valorEstimado * quantity`, como hoje.
- Senão → nenhum selo de preço aparece, como hoje.

## Componentes afetados

**Alterados:**
- `itemsRepository.js` — `setItemPurchased` para de zerar `valorReal` ao desmarcar; ganha a lógica de comparar `updatedAt` contra a janela de 5 minutos pra decidir se apaga o `valorReal` antigo antes de marcar como comprado de novo.
- `ItemRow.jsx` — `handleToggle` não manda mais `valorReal: null` fixo; abre o balão de confirmação (novo componente) quando aplicável; fórmula de exibição do preço muda pra não multiplicar `valorReal` pela quantidade; modo de edição ganha campo de valor real (sempre visível, preenchido ou não); pontinho de "não confirmado" ao lado do selo de preço quando aplicável.
- `ItemList.jsx`, `HistoryList.jsx` — sem mudança estrutural, só propagam o novo comportamento de `ItemRow` (mesmo padrão de props já usado hoje).

**Novo:**
- Componente de balão de confirmação (nome a definir na fase de plano, ex. `ConfirmarValorRealModal.jsx`) — modal centralizado com fundo escurecido, campo numérico, "Confirmar"/"pular".

## Tratamento de erros e casos de borda

- Campo de valor real vazio ao confirmar → equivalente a "pular" (não grava nada, não bloqueia).
- Valor real digitado inválido (texto não numérico) → mesma validação que `normalizeValor` já aplica pro valor estimado (`itemHelpers.js:12-16`), retorna `null` em vez de travar o salvamento.
- Marcar vários itens em sequência rápida → cada marcação abre seu próprio balão, um de cada vez (sem fluxo de "marcar em lote" no app hoje, não é um caso real a cobrir).
- Item sem `valorEstimado` nem `valorReal` → nenhum selo de preço, nenhum pontinho (não há "estimativa" pra sinalizar como não confirmada).

## Testes

- `setItemPurchased` não zera `valorReal` ao desmarcar (`checked: false`).
- Marcar como comprado de novo dentro de 5 minutos da última alteração mantém `valorReal` existente e não sinaliza necessidade de reconfirmação.
- Marcar como comprado de novo após 5+ minutos apaga o `valorReal` antigo.
- Exibição do preço: `valorReal` presente não multiplica pela quantidade; só `valorEstimado` presente continua multiplicando.
- Pontinho de "não confirmado" aparece quando `checked: true` e `valorReal` ausente; não aparece quando `valorReal` presente; não aparece em item não comprado.
- Edição de `valorReal` via "Editar" funciona tanto na lista principal quanto no Histórico (mesmo padrão de teste já usado pra `valorEstimado`/tags em `HistoryList.test.jsx`).
- Valor real inválido (não numérico) normalizado para `null`, mesma cobertura que `normalizeValor` já tem pro valor estimado.

## Fora de escopo

- **Dashboard (item ④)** — esta spec só prepara a fonte de dado; o desenho do próprio dashboard (gráficos, período, comparações) fica pro brainstorming daquele item.
- **Nota fiscal (item ⑤)** — continua sendo a fonte automática de valor real no futuro; esta spec resolve o preenchimento manual enquanto ela não existe, sem tentar antecipar integração nenhuma com scraping de nota.
- **Ajuste fino do limite de 5 minutos** com base em uso real — fica como ponto de atenção pra revisão de arquitetura (item ③, pré-deploy) ou pra ajuste direto se a família notar que o número está errado na prática.
