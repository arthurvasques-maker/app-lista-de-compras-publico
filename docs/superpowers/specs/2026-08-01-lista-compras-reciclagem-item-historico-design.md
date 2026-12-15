# Reciclagem de Item com Histórico Seguro — Design

Data: 2026-08-01

Não é um item numerado do roadmap — surgiu de uma sessão de `superpowers:brainstorming` sobre experiência do usuário, pedida pelo Arthur em nome da família. **Despausada em 2026-08-01** (decisão do Arthur): vira trabalho ativo agora, antes do plano de implementação, com prioridade sobre o resto do backlog pós-deploy (nota fiscal).

**Emendado em 2026-08-01 (autorrevisão pedida pelo Arthur antes do plano):** corrigida uma contradição real sobre onde mora a decisão de arquivar (estava descrita em dois lugares diferentes, `ItemRow.jsx` e `itemsRepository.js`) e fechadas 4 lacunas — ver "Registro da autorrevisão" no fim do documento.

## Contexto e problema que motivou

No app antigo da família (`lista-compras.html`), o fluxo pra recomprar um item já usado era simples: desmarcar o item já comprado fazia ele voltar direto pra lista, pronto pra ser comprado de novo — sem reescrever nome, categoria etc.

O app novo também deixa desmarcar um item comprado (`itemsRepository.js:66-80`, `setItemPurchased`), mas com uma consequência que não existia no app antigo: **o Dashboard e o Histórico calculam tudo em tempo real a partir do estado atual de cada item** (`dashboardHelpers.js` filtra por `item.checked`, agrupa por `item.completedAt`). Como `setItemPurchased` zera `completedAt` ao desmarcar, o item desaparece **na hora** da conta do mês em que foi comprado — e se for marcado de novo depois, "rouba" o gasto pro mês novo, com um valor que pode já estar desatualizado. Reaproveitar o mesmo registro pra cada ciclo de compra é exatamente o que causa a perda: não existe hoje nenhum lugar que guarde o fato "isso foi comprado em julho" de forma permanente, independente do estado atual do item.

Esta spec resolve a tensão entre as duas coisas que o Arthur pediu: trazer de volta a praticidade de "só desmarcar" do app antigo, sem abrir mão da precisão do Dashboard/Histórico que o app novo já tem.

## Princípio geral (herdado do roadmap)

Aditivo — não altera o fluxo de marcar/desmarcar pra quem nunca reaproveita um item (continua idêntico a hoje), só acrescenta uma camada nova pra quem reaproveita.

## Modelo de dados

Nova coleção, irmã de `items`: `shopping-lists/{listId}/compras/{compraId}` (função nova `comprasPath(listId)` em `dbPaths.js`, mesmo padrão de `itemsPath`).

Cada registro em `compras` é uma **foto imutável na origem** de uma compra já reciclada: `name`, `quantity`, `categoria`, `valorEstimado`, `valorReal`, `tags`, `completedAt` (a data em que o item **foi marcado como comprado**, não a data em que foi desmarcado/arquivado), `archivedAt` (quando a foto foi criada, só informativo). Depois de criado, um registro de `compras` só é tocado por edição manual (corrigir valor/categoria/tags, mesma lógica de "Editar" que já existe) ou remoção manual — nunca por causa do ciclo de vida de um item na lista.

Não há migração de dados existentes: itens já comprados hoje continuam funcionando exatamente como já funcionam (contam no Dashboard como já contam) até o dia em que alguém decidir reciclá-los pela primeira vez — só a partir desse desmarcar é que a regra nova passa a valer para aquele item.

## Fluxo de interação

### Desmarcar um item comprado

Uma janela de tempo decide entre correção rápida e reciclagem de verdade — mesmo princípio já usado pra decidir reconfirmação de valor real (`JANELA_RECONFIRMACAO_MS`, 5 minutos, `ItemRow.jsx:9`), mas **não é o mesmo campo, nem a mesma constante**: a reconfirmação de valor real compara contra `item.updatedAt` (qualquer edição conta); esta decisão compara contra `item.completedAt` (só a data em que foi marcado como comprado). São perguntas diferentes — "o valor ainda é recente?" vs. "faz quanto tempo que isso foi comprado?" — e usar `updatedAt` aqui erraria: um item comprado há 20 minutos, com o nome corrigido por engano há 1 minuto, teria `updatedAt` recente e pareceria "toque errado" mesmo sendo uma reciclagem de verdade 20 minutos depois da compra. Por isso esta feature usa uma constante própria (ex. `JANELA_RECICLAGEM_MS`), com o mesmo valor de 5 minutos, mas comparada contra `completedAt`.

**A decisão mora inteira em `ItemRow.jsx` (client component), nunca em `itemsRepository.js`** — mesmo princípio já registrado no plano de Valor Real da Compra ("o repositório fica como uma camada burra de tradução, sem lógica de negócio"; toda decisão de UI mora no único lugar que já tem `item.completedAt`/`item.updatedAt` em mãos). `itemsRepository.setItemPurchased` e `comprasRepository.archiveCompra` não sabem nada sobre a janela de 5 minutos — só executam a escrita que mandarem.

Fluxo, dentro de `handleToggle` (branch `!checked`):

- **Menos de 5 minutos desde `completedAt`:** comportamento idêntico ao de hoje — chama `onToggle(item.id, { checked: false })`. Trata como toque errado, não arquiva nada.
- **5 minutos ou mais:** chama um callback novo (ex. `onReciclar(item)`) em vez de `onToggle` — este item precisa de duas escritas em sequência, não uma. `page.jsx` (que já orquestra chamadas de repositório, nunca `ItemRow`) recebe esse callback e, em ordem: (1) `comprasRepository.archiveCompra(database, listId, item)` — grava a foto (`name`, `quantity`, `categoria`, `valorEstimado`, `valorReal`, `tags`, `completedAt` original); só **depois** de confirmado o sucesso, (2) `itemsRepository.setItemPurchased(database, listId, item.id, { checked: false, valorReal: null })`, que também zera `completedAt` (já é o comportamento atual de `checked: false`) — o item volta pro estado aberto, pronto pra ser comprado de novo do zero. Se o passo 1 falhar, o passo 2 não roda — o item continua comprado, sem perder nada; a família tenta desmarcar de novo.
- **Aviso visual no sucesso do arquivamento** (ex.: toast "Arroz voltou pra lista — compra de julho salva no histórico"): mora em **`page.jsx`, não em `ItemRow.jsx`**. Motivo, já registrado no CLAUDE.md como lição de uma sessão anterior: desmarcar um item reciclado o move de `HistoryList` de volta pra `ItemList` — a mesma realocação na árvore de componentes que já causou o bug do balão de confirmação de valor real sumir (`ItemRow` sendo desmontado no meio do gesto). Um estado de UI que precisa sobreviver a essa realocação não pode morar no próprio item.

O item reciclado continua sendo o **mesmo registro** (mesmo id) em `items` — não é criado um item novo. Isso evita duplicar itens na lista aberta cada vez que algo é reciclado.

### Histórico (leitura combinada)

O Histórico passa a mostrar duas origens juntas, agrupadas por mês como hoje:

- **Itens comprados ainda não reciclados** (`items` com `checked: true`) — linha igual à de hoje, com checkbox funcional (desmarcar segue a regra da seção anterior).
- **Registros arquivados** (`compras`) — mesma linha visual (reaproveita `ItemRow`, mesmo padrão já usado desde a Simplificação do Fluxo de Compra), mas **sem interação no checkbox**: não existe "desmarcar" uma foto de uma compra já reciclada — se a família quiser comprar aquilo de novo, o item já está aberto na lista, não precisa de outra ação. O checkbox continua **visualmente presente, marcado e desabilitado** (não desaparece) — remover o elemento mudaria a contagem de colunas do grid de `ItemRow` e deslocaria nome/preço/ações; desabilitado preserva o layout de hoje sem esforço extra. Linhas arquivadas continuam editáveis (corrigir nome/quantidade/valor/categoria/tags, reaproveitando o mesmo formulário de edição que um item comprado já usa) e removíveis (apagar um registro por engano).
- **Estado vazio ("Nenhum item comprado ainda"):** só aparece quando não há itens comprados **nem** registros em `compras` — hoje a checagem olha só pra `items`; precisa passar a considerar as duas fontes, senão um histórico só de itens reciclados (todos já arquivados, `items` sem nenhum `checked: true`) mostraria a mensagem de vazio por engano.
- **Filtro por categoria/tag já existente (Minor 1 do debugging pré-deploy):** `HistoryList` já filtra por `categoriaAtiva` e `tagsFiltro`. O merge de `compras` entra nesse mesmo filtro, usando os campos `categoria`/`tags` do registro arquivado (mesmo formato dos itens) — nenhuma lógica de filtro nova, só mais uma fonte passando pelo filtro que já existe.

### Dashboard (soma combinada)

`totalsPorMes` e `totalPorCategoria` passam a somar `items` comprados (não reciclados) **e** `compras` (reciclados) juntos, usando a mesma fórmula de valor (`valorGastoItem`) e a mesma chave de mês (`completedAt`) pras duas origens. `Dashboard.jsx` ganha uma prop nova, `compras` (array, default `[]`), repassada pra essas duas funções junto com `items`. O estado vazio do Dashboard ("Nenhum gasto registrado ainda") tem o mesmo ajuste do Histórico: precisa checar `items` comprados **e** `compras`, não só `items`. Visualmente nada muda no gráfico — a diferença é que o número de um mês fechado nunca mais volta a mudar depois que um item daquele mês é reciclado.

## Componentes afetados

**Novo:**
- `dbPaths.js` — `comprasPath(listId)`.
- `comprasRepository.js` (+ testes) — mesmo padrão de `categoriesRepository.js`/`tagsRepository.js`: `subscribeToCompras`, `archiveCompra` (grava a foto), `updateCompraDetails`, `removeCompra`.

**Alterados:**
- `itemsRepository.js` — nenhuma lógica de janela nova. `setItemPurchased` continua exatamente como hoje (só passa a ser chamado com `{ checked: false, valorReal: null }` explícito no caminho de reciclagem, em vez de `{ checked: false }`).
- `ItemRow.jsx` — `handleToggle`, no branch `!checked`, ganha a comparação contra `completedAt` (constante própria, ex. `JANELA_RECICLAGEM_MS`, 5 min) pra decidir entre `onToggle(item.id, { checked: false })` (correção) e um callback novo, ex. `onReciclar(item)` (reciclagem). Ganha também uma prop pra linhas arquivadas (ex. `arquivado`, default `false`) que torna o checkbox `disabled` (mantém `checked` e o espaço no grid, sem alterar `styles.itemRow`), mantendo edição/remoção normalmente.
- `comprasRepository.js` é consumido só por `page.jsx` — `itemsRepository.js` não importa nada dele (evita a duplicação repo-a-repo; qualquer necessidade futura de lógica compartilhada vira um módulo à parte, mesmo padrão de `reorderHelpers.js`).
- `HistoryList.jsx` — passa a receber também a lista de `compras`; mescla com os itens comprados antes de agrupar por mês (`dataDoItem`/`monthKeyFromTime` já cobrem os dois formatos, mesmos campos); estado vazio passa a checar as duas fontes; filtro por categoria/tag já existente (Minor 1) se aplica a `compras` do mesmo jeito.
- `dashboardHelpers.js` — `totalsPorMes`/`totalPorCategoria` passam a aceitar `compras` como segundo array de entrada, somado junto aos itens comprados.
- `Dashboard.jsx` — ganha a prop `compras` (default `[]`), repassada pras duas funções acima; estado vazio passa a checar as duas fontes.
- `page.jsx` — assina `subscribeToCompras` junto com `subscribeToItems`; passa `compras` pra `HistoryList` e `Dashboard`; recebe o callback `onReciclar` de `ItemRow` (via `ItemList`/`HistoryList`) e orquestra `archiveCompra` → `setItemPurchased` em sequência; guarda o estado do aviso/toast (mesmo padrão já usado pra `itemConfirmando`, que também precisou subir pra sobreviver à realocação do item entre listas).

## Tratamento de erros e casos de borda

- **Remover (excluir) um item comprado** continua sendo exclusão definitiva, sem arquivar nada — é o caminho de "isso não devia ter existido", diferente de "vou comprar de novo depois". Mesmo vale pra remover um registro de `compras`: apaga o registro histórico, sem efeito no item aberto (que já existe independentemente).
- **Item sem `completedAt` válido no momento de desmarcar** (não deveria acontecer, mas por segurança): trata como dentro da janela — não arquiva, só desfaz a marcação, igual ao comportamento de hoje.
- **`archiveCompra` falha** (ex.: perda de conexão): `setItemPurchased` não roda — o item continua comprado, marcado, sem nenhuma escrita parcial. A família vê um erro e pode tentar desmarcar de novo.
- **Editar um registro arquivado depois de criado** (corrigir valor/categoria/tags) não afeta o item reciclado que já está na lista aberta, e vice-versa — a partir do arquivamento, os dois são independentes.
- **Item reciclado é excluído da lista aberta antes de ser comprado de novo:** o registro em `compras` permanece intacto — é só um fato histórico, não depende do item ainda existir.
- **Categoria excluída depois que já existem `compras` arquivadas com ela:** `deleteCategoryWithItems` cascade-apaga só itens vivos em `items`, nunca toca `compras` (decisão deliberada — o arquivo é permanente por definição, mesmo que a estrutura de categorias mude depois). Essas `compras` continuam existindo com um `categoria` que não bate com nenhuma categoria atual; no Histórico, agrupam na aba "Sem categoria" junto com itens órfãos vivos (mesma lógica já usada por `ItemList`); no Dashboard, `totalPorCategoria` já tem fallback pro slug não encontrado (mostra o slug cru, cor verde) — nenhum código novo, só o mesmo fallback já existente recebendo `compras` como entrada.

## Testes

- `ItemRow`: dentro de 5 min de `completedAt`, desmarcar chama só `onToggle(id, {checked:false})`, nunca `onReciclar`; 5+ min de `completedAt` chama `onReciclar(item)`, nunca `onToggle`. Caso específico pra travar a diferença de campo: item com `completedAt` há 11 minutos mas `updatedAt` há 1 minuto (edição recente de um campo qualquer) ainda assim dispara `onReciclar` — prova que a decisão usa `completedAt`, não `updatedAt`.
- `page.jsx`: `onReciclar` chama `archiveCompra` e só então `setItemPurchased`, nessa ordem; se `archiveCompra` rejeitar, `setItemPurchased` não é chamado.
- `comprasRepository`: `archiveCompra` grava os campos esperados; `updateCompraDetails`/`removeCompra` funcionam isoladamente, sem tocar em `items`.
- `HistoryList`: mescla itens comprados e registros arquivados no mesmo agrupamento por mês, ordenação preservada; linha arquivada renderiza o checkbox desabilitado (não ausente); linha de item comprado não reciclado continua com checkbox funcional; estado vazio não aparece quando só existem registros em `compras` (sem nenhum item `checked` em aberto); filtro por categoria/tag já existente continua funcionando com a fonte combinada.
- `dashboardHelpers`: `totalsPorMes`/`totalPorCategoria` somam `items` e `compras` juntos sem duplicar nem perder valor; um item reciclado várias vezes soma corretamente uma entrada por mês em que foi de fato comprado.
- `Dashboard`: estado vazio não aparece quando só existem registros em `compras`.
- Regressão: fluxo de desmarcar dentro da janela de 5 min continua idêntico ao existente (nenhum teste atual deve quebrar).

Fora de teste automatizado (verificação manual, mesmo critério já usado pra animações/drag no projeto): o aviso/toast em si (texto exibido, tempo de desaparecimento) — o comportamento de dado por trás dele (arquivar antes de resetar) é o que os testes acima cobrem.

## Fora de escopo

- Qualquer ajuste na duração da janela de 5 minutos com base em uso real — mesma nota já registrada na spec de Valor Real da Compra, vale igual aqui (é um mecanismo análogo, não o mesmo campo — ver "Desmarcar um item comprado").
- Migração/backfill de itens já comprados hoje — não é necessário, a regra só passa a valer a partir do primeiro desmarcar de cada item depois desta feature existir.
- Repetir/duplicar um item **sem** que ele já tenha sido comprado antes (ex.: criar um atalho de "itens frequentes" pra digitação mais rápida) — ideia explorada durante o brainstorming, mas descartada em favor desta abordagem mais simples (o Arthur preferiu reaproveitar o gesto de desmarcar em vez de um botão/atalho novo).
- Sincronizar o texto/tempo exato do aviso (toast) entre dispositivos — é feedback local de quem desmarcou, não precisa aparecer pros outros.

## Registro da autorrevisão (2026-08-01)

Antes de seguir pro plano de implementação, reli a spec com olhar crítico e encontrei uma contradição real: a primeira versão descrevia a decisão da janela de 5 minutos como pertencente tanto a `ItemRow.jsx` quanto a `itemsRepository.js` ao mesmo tempo — os dois não podiam estar certos, e a versão em `itemsRepository.js` contrariava o princípio já registrado no plano de Valor Real da Compra (repositório sem lógica de negócio). Corrigido: a decisão mora só em `ItemRow.jsx`.

Quatro lacunas fechadas na mesma revisão: (1) a janela desta feature usa `completedAt`, não `updatedAt` como a reconfirmação de valor real — comparar o campo errado esconderia reciclagens de verdade atrás de uma edição incidental recente; (2) o checkbox de uma linha arquivada fica desabilitado, não ausente, pra não quebrar o grid de `ItemRow`; (3) o aviso/toast e a orquestração de duas escritas em sequência (`archiveCompra` → `setItemPurchased`) moram em `page.jsx`, pelo mesmo motivo já documentado no CLAUDE.md sobre o balão de valor real (item realocado entre `HistoryList` e `ItemList` desmontaria um estado que morasse no próprio `ItemRow`); (4) o estado vazio do Histórico e do Dashboard precisa checar `compras` além de `items`, senão um histórico só de itens reciclados apareceria como vazio por engano. Um quinto ponto foi documentado como decisão deliberada, não lacuna: categoria excluída depois de já existir `compras` arquivada com ela não apaga o arquivo — ele aparece em "Sem categoria" com o mesmo fallback que `ItemList`/`totalPorCategoria` já usam pra órfãos vivos.
