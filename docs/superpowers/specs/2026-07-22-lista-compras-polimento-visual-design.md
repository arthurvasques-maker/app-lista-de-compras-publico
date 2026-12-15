# Lista de Compras — Polimento Visual e Reordenação (Fase Família)

Data: 2026-07-22. Decidido em brainstorming conversacional (sem mockup visual — mudanças pequenas o bastante pra decidir por descrição + valores de token).

## Contexto

Depois de portar a lógica do app antigo (spec `2026-07-19-lista-compras-reformulacao-design.md`, plano `2026-07-19-familia-porte-app-antigo.md`), sobraram três problemas de polimento identificados testando o app rodando:

1. Vários botões e campos (`Editar`, `Remover`, `Salvar`, `Cancelar` nas linhas de item; o dropdown `Ordenar`; o bloco `Copiar link`) nunca receberam estilo — são elementos padrão do navegador, destoando do resto da interface.
2. As abas Mercado e Farmácia usam a mesma cor de destaque quando ativas (decisão original do spec de design visual, `2026-07-19-lista-compras-design-visual.md`, linha 52) — não dá pra saber visualmente em qual lista você está sem ler o texto da aba.
3. Nenhuma ação tem animação — itens aparecem/somem instantaneamente, sem feedback de movimento.

Durante o brainstorming surgiu um pedido extra: reordenação manual dos itens (arrastar), que é uma funcionalidade nova (não só visual) e está incluída neste spec porque compartilha a mesma implementação de animação (`Framer Motion`) das outras mudanças de motion.

**Isto substitui a decisão de "cor única de ativo" do spec de 2026-07-19** — a partir de agora, Mercado e Farmácia têm cada uma sua própria cor de destaque.

## 1. Sistema de botões compartilhado

Classes novas em `src/app/globals.css`, usadas por qualquer componente (em vez de cada `*.module.css` reinventar estilo de botão):

- **`.btn`** — base: `border-radius: var(--radius-md)`, `font-family: var(--font-display)`, padding consistente, sem borda, `cursor: pointer`, transição de `transform` (ver seção 3).
- **`.btnPrimary`** — equivalente ao `.primaryBtn` que já existe em `ItemForm.module.css` (fundo de acento sólido, texto claro). Usado em "Adicionar" e "Salvar".
- **`.btnSecondary`** — fundo `var(--surface)`, borda sutil (`1px solid` numa variação de `--text-muted`), texto `var(--text)`. Usado em "Editar", "Cancelar", "Copiar link".
- **`.btnDanger`** — mesmo formato do `.btnSecondary`, mas texto/borda num vermelho discreto (não é um vermelho de alerta cheio — é sutil, só pra sinalizar "ação destrutiva"). Usado só em "Remover".

O `<select>` de `Ordenar` (`ItemList.jsx`) e o `<input readOnly>` de link (`ShareLink.jsx`) ganham uma classe `.field` (reaproveitando o padrão visual que já existe nos campos do formulário: fundo `var(--surface)`, `border-radius: var(--radius-md)`, sem borda visível).

**Arquivos afetados:** `globals.css` (classes novas), `ItemRow.jsx`/`ItemRow.module.css`, `ItemList.jsx`/`ItemList.module.css`, `ShareLink.jsx` (ganha um `ShareLink.module.css` novo, hoje não tem nenhum).

## 2. Cor de destaque por categoria

Tokens novos em `globals.css`, mesmo padrão claro/escuro que já existe para `--accent-mercado`:

| Token | Claro | Escuro |
|---|---|---|
| `--accent-farmacia` | `#C0392B` | `#E05A4A` |
| `--accent-farmacia-on` | `#ffffff` | `#0a0605` |

`--accent-mercado` continua igual (verde), sem mudança.

**Onde aplica**, só quando `categoriaAtiva === "farmacia"`:
- Aba "Farmácia" ativa (pílula vermelha em vez de verde).
- Botão "Adicionar" do formulário.
- Cor da quantidade dos itens daquela lista (nova variável `--quantity-accent-farmacia`, mesmo princípio de contraste do `--quantity-accent` verde atual).

Fundo da página, cabeçalho e demais elementos continuam iguais — só os elementos "de ação/destaque daquela lista" mudam de cor. Isso é suficiente pra bater o olho e saber em qual lista você está, sem repintar a tela inteira.

**Mudança de dados/props:** `ItemForm` hoje não recebe `categoriaAtiva` — `page.jsx` passa a repassar essa prop pra ele conseguir escolher a cor certa do botão "Adicionar". `ItemList` (que já recebe `categoriaAtiva`) repassa a cor certa pra cada `ItemRow` que renderiza.

**Arquivos afetados:** `globals.css` (tokens novos), `ItemForm.jsx` (prop nova), `app/page.jsx` (passa a prop), `ItemList.jsx`, `ItemRow.jsx`/`ItemRow.module.css`.

## 3. Motion

Dependência nova: **`framer-motion`** (única lib de UI adicionada ao projeto até agora — justificada pela seção 4, reordenação por arrastar, que precisa de verdade de uma lib pra isso funcionar bem com mouse e toque).

Como a lib já entra no projeto por causa da seção 4, ela assume **todo** o motion do app (em vez de misturar CSS manual com Framer Motion só numa parte):

- **Item novo aparece:** `AnimatePresence` + `motion.li` — fade + leve deslize de baixo pra cima ao montar.
- **Item some (removido, ou marcado como comprado e sai da lista da aba):** fade + leve encolhida ao desmontar, via `AnimatePresence` (a saída sincronizada é exatamente o problema que Framer Motion resolve de graça, que motion manual em CSS teria que simular com timeout).
- **Troca de aba (Mercado ↔ Farmácia):** crossfade rápido no conteúdo da lista (`AnimatePresence mode="wait"` ou `key={categoriaAtiva}` no container).
- **Clique em botão:** leve "afundada" (`scale(0.97)`) no `:active` — isso continua sendo CSS puro (`.btn:active { transform: scale(0.97); }`), não precisa de JS pra um efeito tão simples.
- **Reordenar (seção 4):** layout animation nativa do `Reorder.Group`/`Reorder.Item`.

Tudo respeita `prefers-reduced-motion: reduce` — Framer Motion tem suporte nativo (`useReducedMotion`) que a implementação vai usar pra desligar/encurtar as animações de quem tem essa preferência ligada no sistema.

**Arquivos afetados:** `package.json` (dependência nova), `ItemList.jsx`, `ItemRow.jsx`, `HistoryList.jsx` (mesmos itens renderizados lá também, mas sem drag — só fade padrão).

## 4. Reordenação manual (funcionalidade nova)

**Modelo de dados:** cada item ganha um campo `ordem` (número) no Firebase, dentro do mesmo objeto do item (`shopping-lists/{listId}/items/{itemId}/ordem`). Itens sem esse campo (todos os existentes, até a primeira vez que alguém arrastar naquela categoria) caem no fim da lista, ordenados por `createdAt` como fallback.

**Escrita:** a gravação no Firebase só acontece no **soltar** do item (`onDragEnd`/`onReorder` do `Reorder.Group`, uma vez por drag) — nunca a cada frame durante o arrasto, que seria caro e geraria tráfego desnecessário pros outros dispositivos conectados. Nesse momento, recalculo a `ordem` (inteiros sequenciais, `0, 1, 2...`) de **todos os itens visíveis daquela aba/categoria** e escrevo tudo numa única chamada `update()` do Firebase (multi-path update, atômica). Durante o arrasto em si, a reordenação visual é só estado local do React — o Firebase nem sabe que está rolando um drag até soltar. Não uso índice fracionário (lexo-rank) — a lista é pequena (compras de família, dezenas de itens no máximo), reescrever todo mundo a cada drag é simples, correto, e barato o suficiente.

**Interação:** o dropdown "Ordenar" (`ItemList.jsx`) ganha uma terceira opção, **"Minha ordem"**. Só nesse modo os itens mostram uma alça de arrastar e podem ser reordenados; nos outros dois modos (Recentes/Alfabética) a lista continua automática, sem arrastar — arrastar não faz sentido quando a lista já está ordenada por outro critério.

**Escopo:** reordenar só vale dentro da aba ativa (itens da mesma categoria, não comprados). Não existe reordenar entre categorias, nem no histórico de comprados (`HistoryList`).

**Limitação conhecida (registrada, não bloqueia esta fase):** arrastar só funciona com mouse ou toque. Não há alternativa por teclado/leitor de tela ainda — fica pendente para quando o app tiver mais usuários fora da família ou virar prioridade de acessibilidade.

**Arquivos afetados:** `itemsRepository.js` (função nova `reorderItems(database, listId, itemIds)` ou similar, escreve o multi-path update), `itemHelpers.js` (normalização do campo `ordem`, fallback pra `createdAt`), `ItemList.jsx` (opção nova no select, `Reorder.Group`, lógica de ordenação por `ordem` quando o modo é "custom"), `ItemRow.jsx` (`Reorder.Item`, alça de arrastar visível só nesse modo).

## Testes

Segue o padrão existente (Vitest + React Testing Library, sem mock do Firebase em `itemsRepository.test.js` — usa o emulador):

- `ItemForm.test.jsx`: botão "Adicionar" recebe a classe de cor certa conforme `categoriaAtiva`.
- `ItemList.test.jsx`: opção "Minha ordem" aparece no select; itens ordenam por `ordem` nesse modo; aba ativa da farmácia aplica o token vermelho.
- `itemsRepository.test.js`: `reorderItems` escreve `ordem` sequencial correto pros itens passados.
- `itemHelpers.test.js`: normalização do campo `ordem` (fallback quando ausente).
- Animação em si (Framer Motion) não é testada por unit test — é comportamento visual, verificado manualmente rodando o app (`npm run dev` + `npm run emulators`).

## Onde isso será aplicado

Plano de implementação a ser criado via `superpowers:writing-plans`, cobrindo os quatro itens acima como tarefas separadas (botões → cor por categoria → motion → reordenação), nessa ordem — cada uma depende visualmente da anterior mas é testável isoladamente.
