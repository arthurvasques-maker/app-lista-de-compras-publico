# Simplificação do fluxo de compra e histórico — Design

**Contexto:** Depois de implementar as Tasks 1-9 do plano original (porte do app antigo + categoria/valor), o Arthur testou manualmente e pediu três ajustes de comportamento em cima do que já foi construído. O app antigo era "simples mas prático"; o modelo atual, com pop-up de valor real e categoria manual, ficou menos prático que o antigo. Este documento registra a mudança de comportamento decidida por ele, para servir de base ao plano de implementação.

## Mudança 1 — Remover a pergunta de valor real ao marcar como comprado

Hoje, `ItemRow` chama `window.prompt("Quanto custou esse item?")` toda vez que o item é marcado como comprado. Isso vira só um clique: marcar/desmarcar não pergunta mais nada, chama `onToggle(item.id, { checked, valorReal: null })` direto.

`valorReal` continua existindo no modelo de dados (não é removido) — ele será preenchido automaticamente no futuro por uma feature de nota fiscal/QR code (fora de escopo agora). Até lá, o selo de preço no histórico mostra `valorEstimado` no lugar de `valorReal` (a lógica de fallback `item.valorReal ?? item.valorEstimado`, já implementada na Task 6/8, cobre isso sem mudança adicional).

## Mudança 2 — Editar, remover e desmarcar itens já comprados

Hoje `HistoryList` só exibe itens comprados, sem nenhuma ação disponível. Ela passa a reaproveitar o próprio componente `ItemRow` (o mesmo usado pelos itens em aberto) para renderizar cada item dentro de cada grupo de mês, recebendo `onToggle`/`onEdit`/`onRemove` como props e repassando pra cada `ItemRow`. Isso dá de graça: editar nome/quantidade/valor estimado, remover em definitivo, e desmarcar (o item volta pra lista em aberto, exatamente como se ainda não tivesse sido comprado).

O agrupamento por mês e o cabeçalho de cada grupo continuam como estão — só a renderização de cada item individual passa a ser o `ItemRow` compartilhado, em vez de uma marcação própria duplicada.

## Mudança 3 — Categoria automática pela aba ativa (sem campo manual)

Hoje `ItemForm` tem um `<select>` de categoria (Mercado/Farmácia), e `ItemList` guarda a aba ativa (`categoriaAtiva`) no seu próprio estado interno, sem relação com o formulário.

Passa a funcionar assim: a aba ativa (Mercado ou Farmácia) sobe para ser estado da página principal (`page.jsx`), compartilhado entre o formulário e a lista. `ItemForm` perde o campo de categoria — ele só pede nome, quantidade e valor estimado. Quando o item é adicionado, `page.jsx` já sabe qual aba está aberta e grava o item automaticamente nessa categoria, sem perguntar nada pra quem está usando.

As abas continuam existindo e continuam controlando o que aparece na lista — a única mudança é que elas também decidem a categoria do próximo item adicionado, e o dono desse estado muda de `ItemList` para `page.jsx` (passado como prop pra `ItemList`, que deixa de ter `useState` próprio pra isso).

## Arquivos afetados

- `src/components/ItemRow.jsx` — remove a chamada a `window.prompt`; simplifica `handleToggle`.
- `src/components/ItemRow.test.jsx` — atualiza os testes que hoje mockam `window.prompt`.
- `src/components/HistoryList.jsx` — passa a receber `onToggle`/`onEdit`/`onRemove` e renderizar `<ItemRow>` por item.
- `src/components/HistoryList.module.css` — remove regras de linha de item que ficam órfãs (o `ItemRow.module.css` assume essa responsabilidade); mantém o CSS de agrupamento por mês.
- `src/components/HistoryList.test.jsx` — atualiza para passar os novos callbacks e refletir a renderização via `ItemRow`.
- `src/components/ItemForm.jsx` — remove o campo/select de categoria e o estado `categoria`; `onSubmit` passa a devolver só `{name, quantity, valorEstimado}`.
- `src/components/ItemForm.module.css` — ajusta `grid-template-columns` de 5 para 4 colunas.
- `src/components/ItemForm.test.jsx` — remove a interação com o select de categoria; ajusta a expectativa do `onSubmit`.
- `src/components/ItemList.jsx` — deixa de ter `useState` para `categoriaAtiva`; passa a recebê-la como prop, junto de um callback pra trocar de aba.
- `src/components/ItemList.test.jsx` — ajusta pra passar `categoriaAtiva`/callback como props em vez de depender do estado interno.
- `src/app/page.jsx` — passa a possuir o estado `categoriaAtiva`; injeta `categoria: categoriaAtiva` ao chamar `addItem`; repassa `categoriaAtiva` e o callback de troca de aba pra `ItemList`; passa `onToggle`/`onEdit`/`onRemove` pra `HistoryList`.

## Fora de escopo

- Preenchimento automático de `valorReal` via nota fiscal/QR code — feature futura à parte, só garantindo que o campo continua existindo no banco pra ela usar depois.
- Qualquer mudança na versão pública (contas, Firestore, convite) — continua fora do escopo ativo, como já registrado no CLAUDE.md do projeto.
