# Tags de Setor — Design

Data: 2026-07-25

Item ② do roadmap da versão família (`docs/superpowers/specs/2026-07-23-lista-compras-roadmap-design.md`).

## Contexto

Categorias (item ①, `2026-07-24-lista-compras-categorias-customizaveis-design.md`) decidem a aba onde um item aparece — escolha única, estrutura macro (Mercado, Farmácia, Pet...). Tags de setor são uma camada separada: múltipla escolha, inspirada nas `#tags` do Obsidian (`#hortifruti`, `#limpeza`, `#promoção`), pra filtrar rapidamente dentro de uma aba já ativa — útil na hora da compra, pra passar por um corredor/setor do mercado de uma vez.

Este documento cobre só o item ②. Dashboard (item ④) e revisão de arquitetura (item ③) ficam fora de escopo aqui.

## Princípio geral (herdado do roadmap)

Aditivo — não altera nem remove nada do que já existe (categorias, navegação Listas/Mais, sistema de botões, animações), só constrói em cima.

## Modelo de dados

Nova coleção no Realtime Database: `shopping-lists/{listId}/tags/{slug}`.

```
{
  nome: string   // texto exibido, editável (ex: "Hortifruti")
}
```

**O `slug` é a chave do documento**, gerado a partir do nome no momento da criação (ex: "Hortifruti" → `hortifruti`), mesmo padrão de categoria: nomes iguais (ignorando maiúscula/minúscula) são bloqueados na criação, nomes diferentes que colidem no slug (acentuação removida) ganham sufixo numérico automático (`cafe`, `cafe-2`), sem bloquear a criação.

**Sem `cor` nem `ordem` no dado.** A cor do chip é fixa e única pra todas as tags (token CSS, não campo de banco — ver "Cor e estilo do chip" abaixo). A ordem de exibição é sempre alfabética, calculada na hora de renderizar, não gravada.

**Sem semeadura automática.** Diferente de Mercado/Farmácia, não existe um conjunto "padrão" de tags que faça sentido pré-criar — o pool nasce vazio e cresce só com o que o usuário criar em Mais → Tags.

No item, campo novo `tags`, como **mapa de flags** (não array):

```
tags: { hortifruti: true, promocao: true }
```

Mapa em vez de array porque é o padrão idiomático do Realtime Database pra "conjunto de valores": marcar/desmarcar uma tag em um item vira `update()` de um único path (`items/{id}/tags/{slug}`) em vez de reescrever o array inteiro, evitando duas edições simultâneas colidindo. `normalizeItem` (`itemHelpers.js`) ganha um `normalizeTags` que filtra o mapa pra só chaves com valor `true` (protege contra `tags: null` ou chave com `false`) e **retorna mapa vazio `{}` quando `value.tags` for `undefined`/ausente** — cobre todo item criado antes dessa feature existir, sem precisar de migração.

### Escopo do pool de tags — decisão explícita

**Pool único pra lista inteira, não por categoria.** Uma tag como `#promoção` pode ser usada tanto num item de Mercado quanto de Farmácia. Evita duplicação (não precisa recriar a mesma tag em cada categoria) e mantém a tela de gerência (Mais → Tags) num lugar só. A categoria continua decidindo a aba; a tag só filtra dentro da aba que já está ativa.

### Criação de tags — decisão explícita

**Tags só são criadas na tela Mais → Tags**, nunca digitando na hora dentro do formulário de item. No formulário de adicionar/editar item, o usuário só marca (chip) entre as tags que já existem. Evita tags duplicadas ou mal digitadas criadas sem querer no meio de um fluxo rápido de compra, e mantém a validação de nome duplicado concentrada num único lugar.

## Cor e estilo do chip

Decidido via mockups no companheiro visual (três tratamentos comparados lado a lado com as abas de categoria, claro e escuro): **estilo "neutro com pontinho"** — fundo do chip reaproveita os tokens que a aba inativa já usa, e uma bolinha de 7px numa cor fixa nova indica visualmente "isso é uma tag".

```css
--tag-dot: #8a6d3f;   /* claro, candidata — conferir de verdade no navegador antes de fechar */
--tag-dot: #c9a877;   /* escuro, dentro do media query, candidata */
```

- Fundo/texto do chip: reaproveita `--tab-inactive-bg` / `--tab-inactive-text` (já existem em `globals.css`, não cria token novo pra isso).
- Cor do pontinho: nova, única e fixa pra todas as tags (não é uma paleta escolhível por tag, ao contrário de categoria). Os hex acima são ponto de partida, não travados nesta spec — conferidos de verdade no navegador, claro e escuro, antes de considerar a tarefa pronta (mesmo critério já usado pras 6 cores novas de categoria).
- Motivo de não dar cor própria por tag: categorias já usam cor pra diferenciar abas; dar cor também às tags criaria duas escalas de cor competindo na mesma tela. Um chip visualmente "quieto" (mais leve que preenchido ou contornado, ver opções descartadas abaixo) deixa a cor de categoria como o único sinal de cor forte da tela.

**Opções descartadas:** contorno (borda + texto na cor fixa, fundo transparente — ficou entre neutro e preenchido, mas o neutro-com-pontinho leu melhor ao lado da aba colorida nos mockups).

### Estado selecionado do chip — decisão explícita

Os mockups compararam só o estado "normal" do chip; o estado marcado/selecionado ficou em aberto e precisa de uma regra própria, porque o chip de tag serve pra duas coisas diferentes que passam por essa marcação:

- **Filtro (`ItemList.jsx`):** marcar um chip ativa aquele filtro.
- **Atribuição (`ItemForm.jsx`, `ItemRow.jsx` em edição):** marcar um chip associa aquela tag ao item.

Nos dois casos, **chip marcado usa o tratamento "preenchido" que foi descartado pro estado normal** (fundo sólido em `--tag-dot`, texto claro por cima) — o mesmo padrão que a aba de categoria já usa pra diferenciar ativa de inativa (fundo neutro → fundo sólido colorido). Reaproveita a opção que os mockups descartaram, só que como estado de interação em vez de estado padrão, e mantém consistência com a única outra "coisa que se marca" que já existe na tela.

## Navegação e telas

Todos os componentes abaixo passam a receber uma nova prop `tags` (a lista completa do pool, `{slug, nome}[]`, vinda de `subscribeToTags` em `page.jsx`) — mesmo padrão que já recebem `categorias` hoje, necessário porque o item só guarda o slug (`tags: {hortifruti: true}`), não o nome exibido; cada componente resolve slug → nome usando essa lista, igual `corDaCategoria` já faz pra categoria.

- **Formulário de adicionar item (`ItemForm.jsx`):** linha de chips (multi-seleção, estilo acima) abaixo do campo de valor estimado, com todas as tags do pool. Nenhuma marcada por padrão — tags são opcionais. **Se o pool estiver vazio (nenhuma tag criada ainda), a linha inteira não aparece** — mesmo tratamento do filtro (ver abaixo), não mostra uma seção vazia sem função.
- **Editar item (`ItemRow.jsx`, modo edição):** mesma linha de chips (mesma regra de esconder se o pool estiver vazio), junto dos campos que já existem (nome, quantidade, valor estimado), inicializada a partir de `item.tags`.
- **`HistoryList.jsx`:** já reusa `ItemRow` pra exibir itens comprados (inclusive o modo de edição) — só precisa passar a nova prop `tags` adiante, igual já faz hoje com `categorias`. Sem isso, editar tags de um item que já foi comprado ficaria quebrado.
- **Filtro na aba de categoria (`ItemList.jsx`):** fileira de chips abaixo das abas de categoria, com **só as tags em uso pelos itens *abertos* daquela aba** — calculado a partir do mesmo conjunto que `itensDaAba` já filtra (`!item.checked && item.categoria === categoriaAtiva`), não dos itens já comprados/histórico. Se nenhum item aberto de Mercado tem uma tag, o chip dela nem aparece ali (mesmo que itens já comprados de Mercado a usem). Clicar marca/desmarca. Filtragem final: item aparece se está na categoria ativa **e** tem todas as tags marcadas (lógica **AND**).
- **Troca de aba reseta o filtro de tags** — cada aba de categoria começa sem nenhuma tag marcada, mesmo padrão que "Minha ordem" já segue hoje por aba.
- **Tela "Mais → Tags" (novo `TagManager.jsx`):** segunda entrada no `MoreMenu.jsx`, ao lado de "Categorias". Lista as tags em ordem alfabética — sem drag/reorder manual, sem swatch de cor. Cada linha: nome, botão editar (nome), botão excluir. Form "+ Nova tag": só campo de nome. Estrutura calcada em `CategoryManager.jsx`, mais enxuta (sem `Reorder.Group`, sem paleta).

## Excluir tag — decisão explícita

**Diferente de categoria: excluir uma tag só remove ela do pool e desmarca ela de todo item que a tinha — não apaga os itens.** Categoria é estrutural (decide a aba onde o item vive, por isso sua exclusão cascade-apaga os itens); tag é uma camada de filtro opcional por cima de um item que continua existindo de qualquer forma. Implementado como `deleteTagEverywhere`: `update()` atômico multi-path que remove `tags/{slug}` do nó da tag e de `items/{id}/tags/{slug}` de cada item que a referenciava — mesmo princípio de atomicidade do `deleteCategoryWithItems`, só que sem apagar o item.

Sem confirmação de contagem de itens afetados (diferente de categoria) — como nenhum item é apagado, o "custo" de excluir uma tag é bem menor; um `window.confirm` simples ("Excluir a tag 'Hortifruti'? Essa ação não pode ser desfeita.") basta.

## Sincronização em tempo real

- **Pool de tags e `tags` do item sincronizam ao vivo** pelo mesmo mecanismo que já existe hoje (`onValue` do Firebase, mesmo padrão de `subscribeToCategories`/`subscribeToItems`) — nenhuma infraestrutura nova é necessária. Criar/renomear/excluir tag, ou marcar/desmarcar tag num item, aparece nos outros dispositivos conectados sem recarregar a página.
- **Seleção do filtro de tags é estado local do navegador, não sincronizado — de propósito.** Dois usuários podem estar com filtros de tag diferentes na mesma lista ao mesmo tempo, cada um com sua própria visão; isso é o comportamento correto (mesmo espírito da ordenação "Minha ordem", que também é local).
- **Poda automática da seleção do filtro:** se uma tag selecionada no filtro deixa de estar disponível (porque foi excluída por outro usuário, ou porque o último item que a usava, na aba atual, deixou de tê-la), ela é removida da seleção automaticamente — sem isso, o chip desaparece da tela mas o filtro continua "preso" nele internamente, deixando a lista vazia sem nenhum chip marcado visível pra explicar por quê. Mesmo princípio já usado hoje pra `categoriaAtiva` se recuperar quando a categoria ativa é excluída (`page.jsx`).
- **Corrida aceita, não resolvida nesta spec:** se um usuário exclui uma tag exatamente enquanto outro está com **qualquer formulário aberto** com aquela tag marcada — adicionando um item novo (`ItemForm`) ou editando um existente (`ItemRow`) — sem ainda ter salvo, existe uma janela pequena onde salvar recria uma referência órfã (`item/tags/{slug}` apontando pra uma tag que não existe mais no pool). Baixíssima probabilidade num app de uso familiar com poucos usuários simultâneos; mesma classe de trade-off já aceita nas demais operações atômicas do projeto (sem transação otimista). Registrado como limitação conhecida, não bloqueante — mesmo padrão de risco documentado que a Task 13 de categorias já deixou registrado.

## Componentes afetados

**Novos:**
- `slugHelpers.js` — extrai `slugify`, `uniqueSlug`, `nomeDuplicado` de `categoryHelpers.js` pra versões genéricas (sem menção a "categoria"), reaproveitadas tanto por categoria quanto por tag.
- `tagHelpers.js` — usa `slugHelpers.js` pros slugs de tag; sem paleta de cor (a cor é fixa em CSS, não em dado).
- `tagsRepository.js` — `subscribeToTags`, `addTag`, `renameTag`, `deleteTagEverywhere` (atômica, ver "Excluir tag" acima).
- `TagManager.jsx` + `TagManager.module.css` — tela de gerência em Mais → Tags.

**Alterados:**
- `categoryHelpers.js` — passa a importar `slugify`/`uniqueSlug`/`nomeDuplicado` de `slugHelpers.js` em vez de defini-los localmente; mantém só o que é específico de categoria (`CORES_PALETA`, `corDaCategoria`).
- `itemHelpers.js` — `normalizeItem` ganha `tags: normalizeTags(value.tags)`.
- `itemsRepository.js` — `addItem`/`updateItemDetails` passam a aceitar e gravar `tags`.
- `ItemForm.jsx`, `ItemRow.jsx`, `ItemList.jsx` — nova prop `tags`; chips de tag (seleção no form/edição, estado selecionado preenchido; filtro AND com poda automática na listagem).
- `HistoryList.jsx` — nova prop `tags`, só repassada pro `ItemRow` (mesmo padrão de `categorias`), pra edição de tags funcionar também no histórico de compras.
- `ItemForm.module.css`, `ItemRow.module.css`, `ItemList.module.css` — classes novas de chip (`.chip`, `.chipSelected`, `.tagDot` ou equivalente).
- `MoreMenu.jsx` — segunda entrada "Tags".
- `globals.css` — `--tag-dot` (claro/escuro); chip reaproveita `--tab-inactive-bg`/`--tab-inactive-text` já existentes.
- `page.jsx` — `subscribeToTags`, handlers `onAddTag`/`onRenameTag`/`onDeleteTag`, passa `tags` pra `ItemForm`, `ItemList`, `HistoryList` e `MoreMenu`.

## Tratamento de erros

- Nome de tag vazio ou só espaços → bloqueado no formulário, mesma validação que já existe pro nome do item/categoria.
- Nome duplicado (ignorando maiúscula/minúscula) → mensagem clara, não deixa salvar.
- Exclusão falha (ex: perda de conexão no meio do `update()` atômico) → nem a tag nem os itens que a referenciavam mudam (atomicidade do Firebase garante), usuário vê erro e pode tentar de novo.
- Pool de tags vazio (nunca criou nenhuma) → tela "Mais → Tags" mostra estado vazio simples ("Nenhuma tag ainda"), sem semeadura automática.
- Nenhuma tag em uso na aba ativa → a fileira de chips de filtro simplesmente não aparece (estado normal, não erro).

## Testes

- Criar/renomear tag com nome duplicado é bloqueado.
- Renomear tag não muda o slug nem quebra itens que a usam.
- Excluir tag remove ela do pool e desmarca de todo item que a tinha, **sem apagar os itens** (contraste direto com o teste de `deleteCategoryWithItems`).
- Filtro combinando 2+ tags só mostra item que tem todas marcadas ao mesmo tempo (AND).
- Chips de filtro mostram só tags em uso na categoria ativa (uma tag sem nenhum item na aba não aparece).
- Trocar de aba de categoria reseta a seleção de tags do filtro.
- Selecionar uma tag no filtro e depois ela deixar de estar disponível (excluída, ou nenhum item da aba mais a usa) remove ela da seleção automaticamente.
- `ItemForm` e edição em `ItemRow` gravam o mapa de tags corretamente no item.
- `normalizeTags`/`normalizeItem` limpam mapa com chaves `false`/valores inválidos, e retornam `{}` quando `tags` está ausente (item criado antes da feature).
- `slugHelpers.js` extraído: `categoryHelpers.js` e `tagHelpers.js` continuam funcionando com os mesmos casos de teste que já cobriam slug/duplicado de categoria.
- Pool de tags vazio → linha de chips não aparece nem no formulário de adicionar nem no de editar item.
- Chip de tag marcado usa a classe CSS de estado "selecionado", diferente da classe padrão — verificado por regex no nome da classe (classe de CSS Module vira hash no DOM, não dá pra usar `toHaveClass` direto).
- `HistoryList` repassa `tags` corretamente pro `ItemRow` — editar tags de um item já comprado funciona igual a editar um item aberto.

## Fora de escopo (fica pro roadmap, itens seguintes)

- Dashboard (item ④) — usa dados que a lista já grava, independente de tags.
- Cor por tag (uma paleta escolhível, como categoria tem) — decisão explícita nesta spec de ficar com cor única fixa; pode ser revisitado depois se o pool de tags crescer muito e a diferenciação por cor única deixar de ser suficiente.
- Criação de tag inline no formulário do item (estilo autocomplete do Obsidian) — decisão explícita nesta spec de manter criação só em Mais → Tags.
- **Exibir as tags como selo de leitura na linha do item fora do modo de edição** — hoje `ItemRow` já mostra bastante coisa numa linha só (checkbox, nome, selo de quantidade, selo de preço, ações); por enquanto as tags de um item só ficam visíveis abrindo o modo de edição, não como badge permanente na linha. Decisão explícita de manter a linha limpa; pode ser revisitado se, no uso real, for difícil lembrar quais tags um item tem sem abrir editar.
