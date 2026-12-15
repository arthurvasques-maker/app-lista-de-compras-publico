# Lista de Compras — UX core (fim do balão de preço, desfazer, tags visíveis, layout do item) — Design

**Status: Aprovada pelo Arthur em 2026-12-03.** (Revisada antes via builder check — 3 achados incorporados.)

## Intenção e porquê

Esta é a 2ª das 4 frentes decididas na sessão de brainstorming de 2026-11-30 (`docs/superpowers/2026-11-30-lista-compras-redesenho-ux-brainstorming.md`), na ordem: Segurança → **UX core** → Nota fiscal → Distribuição+PWA. A 1ª (Segurança de Acesso) está concluída (`docs/superpowers/specs/2026-11-30-lista-compras-seguranca-acesso-design.md`).

O problema real por trás do pedido: o campo `valorReal`, pensado pra alimentar o Dashboard com dado preciso, na prática não é preenchido — no mercado, com pressa, ninguém digita um valor no meio da correria de marcar itens como comprados. O Dashboard mostra uma realidade que não bate com a de verdade.

**Princípio arquitetural já decidido no brainstorming:** separar o momento da compra (rápido, zero fricção) do momento de registro financeiro (calmo, assíncrono — via leitura de nota fiscal, frente futura "Nota fiscal"). Esta frente implementa o lado "momento da compra" dessa separação, mais três melhorias de interface levantadas na mesma sessão (tags invisíveis, apagar sem rede de segurança, layout do item). Não toca o Dashboard nem a Nota Fiscal — essas são frentes separadas.

Recontei o código atual antes de escrever este documento (`ItemRow.jsx`, `ItemList.jsx`, `TagManager.jsx`, `MoreMenu.jsx`, `page.jsx`) pra confirmar o que já existe e o que precisa ser construído. Achados relevantes:

- `ItemRow.jsx` já tem um formulário de edição com campos de valor estimado e valor real (`draftValorEstimado`, `draftValorReal`) — ou seja, "quem quiser digitar o valor na tela de Editar" já tem onde morar, sem trabalho extra de UI nova.
- `handleToggle` em `ItemRow.jsx` (linhas 46-72) é quem decide, ao marcar como comprado, se reabre o balão `ConfirmarValorRealModal` (via `onPedirConfirmacao`) com base numa janela de 5 minutos (`JANELA_RECONFIRMACAO_MS`). Essa lógica inteira fica sem nenhum chamador depois desta frente.
- `TagChip` só é renderizado dentro do bloco `isEditing` de `ItemRow.jsx` — na visualização normal do item, as tags nunca aparecem. Confirmado: é um gap, não uma escolha de design.
- O modelo de dados de tag (`tagHelpers.js`, estrutura em `TagManager.jsx`) não tem nenhum campo de categoria hoje — é um pool só, universal. `TagManager.handleRename` só altera o nome; não existe caminho de UI pra editar mais nada de uma tag já criada.
- `page.jsx` já tem um padrão de aviso temporário reaproveitável: `avisoReciclagem`, um `<div role="status">` que aparece por 4000ms (`setTimeout`) quando um item é reciclado. O aviso de "desfazer" desta frente segue o mesmo padrão visual e duração, mas precisa de um botão clicável dentro — o da reciclagem é só texto.
- `removeItem(database, listId, itemId)` hoje remove de verdade e na hora, sem nenhuma etapa intermediária.

## Goals

- Marcar um item como comprado nunca mais interrompe com um balão pedindo o valor — nenhuma família, mesmo a que usa nota fiscal depois, é incomodada nesse momento.
- Apagar um item da lista ativa por engano tem uma rede de segurança (desfazer), sem adicionar fricção pra quem apagou de propósito.
- As tags de um item ficam visíveis na visualização normal, não só durante a edição.
- Quem cria ou edita uma tag pode (opcionalmente) restringir em quais categorias ela aparece no seletor, reduzindo poluição visual conforme o pool de tags cresce — sem regressão pra quem não usar o campo.
- O bloco visual do item fica mais legível, com as tags ocupando o espaço que hoje fica vazio.

## Non-goals

- **Dashboard, Nota Fiscal, Distribuição pra 2ª família.** Frentes separadas, cada uma com seu próprio documento.
- **Mudar o fluxo de adicionar item.** Confirmado no brainstorming: "sem gargalo identificado" — nada a mudar aqui.
- **Mudar o comportamento de remoção no Histórico.** Continua exatamente como hoje — remoção direta, sem confirmação nem desfazer. O risco de toque errado ali é baixo (revisão calma, fora da correria do mercado).
- **"Desfazer" com sincronização perfeita entre dispositivos.** Ver Approaches abaixo — a opção escolhida prioriza consistência com o resto do app sobre um desfazer "invisível" pra quem está vendo a lista de outro celular.
- **Regra automática de categoria por histórico de uso nas tags.** Considerada e descartada no brainstorming (ver Approaches).

## Anti-goals (seria fracasso mesmo funcionando)

- Qualquer família notar fricção nova ao marcar um item como comprado.
- Uma tag existente (ex.: `#frutas`, já usada há meses) perder a visibilidade em categorias onde era usada, por causa do campo novo de categoria.
- O "desfazer" criar um estado inconsistente entre dois celulares vendo a lista ao mesmo tempo (ex.: um vê o item, o outro não, por tempo indefinido).

## Constraints

- Mesma stack: Next.js (App Router) + React + Firebase Realtime Database, sincronização em tempo real, sem backend próprio.
- Lista é compartilhada e usada por mais de uma pessoa ao mesmo tempo, em dispositivos diferentes — qualquer mecanismo de "desfazer" precisa levar isso em conta (ver Approaches).
- Seguir o sistema visual já estabelecido (`docs/superpowers/specs/2026-07-19-lista-compras-design-visual.md` e emendas).
- Aditivo — não pode regredir nenhuma feature já existente (regra geral do projeto).

## Approaches consideradas

### Desfazer ao apagar um item — mecânica de implementação

O brainstorming já decidiu o comportamento visível (item some na hora, aviso com botão "Desfazer" por alguns segundos). Faltava decidir como isso funciona de verdade numa lista sincronizada em tempo real entre dispositivos.

**A) Apaga de verdade na hora; "Desfazer" recria o item — escolhida.** `onRemove` continua chamando `removeItem` imediatamente, como hoje. Antes de chamar, a página guarda uma cópia dos dados do item (nome, quantidade, categoria, tags, valores). Se "Desfazer" for clicado dentro da janela do aviso, a página chama `addItem` com essa cópia, recriando o item.
- **A favor:** consistente com todo o resto do app, que já é 100% sincronizado em tempo real sem nenhum estado "pendente" local — não introduz um conceito novo de dado. Simples de implementar e de testar.
- **Contra:** o item recriado ganha um novo id, nova `createdAt` e perde a posição exata em "Minha ordem" (`ordem`) se existia uma. Na prática, aceito — a decisão original era uma rede de segurança contra toque errado, não um desfazer byte-a-byte.

**B) Segura a remoção de verdade por alguns segundos, escondendo só localmente — descartada.** O item ficaria escondido na tela de quem apagou, mas continuaria existindo no Firebase até o tempo passar — qualquer outro dispositivo olhando a lista nesse intervalo ainda veria o item lá, quebrando a sensação de "some pra todo mundo na hora" que o resto do app já garante pra toda ação. Pra evitar isso seria preciso um campo novo de "exclusão pendente" sincronizado, só pra cobrir uma janela de poucos segundos — complexidade desproporcional ao ganho.

**Escolhida: A.** Decisão confirmada com o Arthur durante o brainstorming desta frente.

### Campo de categoria nas tags — regra de atribuição

O brainstorming já decidiu adicionar um campo opcional de categorias ao criar/editar uma tag. A única approach alternativa considerada e descartada:

**Regra automática por histórico de uso — descartada.** Inferir a(s) categoria(s) de uma tag pelas categorias dos itens que já a usaram. Descartada por dois motivos concretos: uma tag nova, nunca usada, não teria histórico nenhum pra basear o filtro; e uma tag cruzada (ex.: `#promoção`), usada por acaso primeiro em Mercado, passaria a ser escondida de Farmácia por engano — quebrando justamente o caso (tag que deve aparecer em tudo) que precisa continuar fácil. O campo manual e opcional, sem default que cause regressão, resolve os dois problemas.

## Decisões de interação (fechadas)

### Marcar como comprado

`ItemRow.handleToggle`: ao marcar (`checked: true`), para de verificar `valorAindaValido`/`JANELA_RECONFIRMACAO_MS` e de chamar `onPedirConfirmacao`. Só chama `onToggle(item.id, { checked: true })`, sem tocar em `valorReal`. **Remove-se também:** o componente `ConfirmarValorRealModal` (e seu teste), a constante `JANELA_RECONFIRMACAO_MS`, a prop `onPedirConfirmacao` de `ItemRow`/`ItemList`, e o estado `itemConfirmando` + a renderização do modal em `page.jsx`. Código morto, sem chamador depois desta mudança — quem quiser registrar o valor na hora ainda pode, pelo formulário de Editar (campos já existentes).

A janela de 5 minutos da **reciclagem** (`JANELA_RECICLAGEM_MS`, desmarcar item comprado há mais de 5 min) é uma lógica separada e não é afetada.

### Apagar item da lista ativa

Botão "Remover" continua chamando a remoção imediatamente (approach A acima), sem `window.confirm` nenhum. Em paralelo, aparece um aviso — mesmo padrão visual e duração de `avisoReciclagem` (`role="status"`, 4000ms) — com um botão "Desfazer" dentro. Clicar recria o item com os mesmos dados (exceto id/createdAt/ordem, ver approach A). O histórico (`HistoryList`) não muda — continua removendo direto.

**Achado do builder check, resolvido aqui (chamada minha):** `avisoReciclagem` guarda só um aviso por vez (`useState(null)`) — se duas remoções acontecerem em sequência (plausível ao limpar a lista), a segunda apagaria o "desfazer" da primeira silenciosamente, perdendo aquele item sem nenhum aviso — pior que não ter desfazer, porque cria uma falsa sensação de segurança. **Correção:** o aviso de desfazer usa uma lista de remoções pendentes (cada uma com seu próprio item guardado e seu próprio temporizador de 4000ms), não uma vaga única — suporta múltiplos "Desfazer" simultâneos na tela, um por remoção recente.

### Tags visíveis na visualização normal do item

`ItemRow.jsx`, fora do bloco `isEditing`: renderiza os `TagChip` do item (os slugs presentes em `item.tags`) na linha de baixo do novo layout (ver abaixo). Chips não são clicáveis aqui — só exibição; a seleção de tags continua exclusiva do formulário de edição.

### Campo de categoria ao criar/editar uma tag

Em `TagManager.jsx`: o formulário de "+ Nova tag" ganha uma lista de checkboxes (uma por categoria existente), opcional — nenhuma marcada por padrão. Se nenhuma for marcada, a tag continua universal (aparece em todas as categorias no seletor de `ItemRow`), igual ao comportamento de hoje. Tags já existentes ganham uma ação nova (ao lado de "Editar"/"Excluir") pra abrir esse mesmo conjunto de checkboxes e alterá-lo — "Editar" continua só pra renomear, sem mudar o que já existe hoje. O filtro em si (esconder uma tag do seletor de `ItemRow` quando a categoria ativa do formulário não está entre as marcadas) é a parte nova de lógica — tags sem nenhuma categoria marcada nunca são filtradas.

**Achado do builder check, resolvido aqui (chamada minha):** o documento não dizia o que acontece se uma categoria marcada numa tag for depois excluída. Deixar isso sem regra violaria o anti-goal de cima (tag nunca perde visibilidade por causa do campo novo) — uma tag restrita só a "Farmácia" ficaria invisível em tudo se Farmácia fosse excluída. **Correção:** excluir uma categoria remove essa categoria da lista de qualquer tag que a tivesse marcada (mesmo fluxo que já exclui a categoria, tocando `tagHelpers.js`); se a lista de uma tag ficar vazia como resultado, ela volta a ser universal automaticamente — é a mesma regra de "sem marcação nenhuma = aparece em tudo" já descrita acima, não uma regra nova.

### Pontinho de "valor pendente" — removido nesta frente

**Achado do builder check, decidido pelo Arthur:** hoje `ItemRow.jsx` mostra um pontinho (`valorPendente`) em todo item comprado sem `valorReal` confirmado — um sinal pensado pra ser exceção. Com o balão de confirmação removido (ver "Marcar como comprado" acima), esse estado passa a ser a **regra**, não a exceção, pra qualquer família que não use a futura Nota Fiscal — o pontinho apareceria em praticamente todo item comprado, o tempo todo, virando ruído em vez de sinal.

**Decisão: remover o pontinho por completo nesta frente** (confirmado pelo Arthur entre as duas variantes apresentadas — a outra, mantê-lo só pro caso raro de item sem nenhum valor, foi descartada em favor da mais simples). `ItemRow.jsx` deixa de calcular/renderizar `valorPendente`; o selo de preço mostra `valorReal` (se houver) ou `valorEstimado × quantidade` (se houver), sem nenhum indicador extra — mesma regra de exibição de hoje, só sem o pontinho. A distinção visual "confirmado vs pendente" fica pausada até a frente de Nota Fiscal existir e der um jeito sem fricção de preencher `valorReal` — nesse momento, reavaliar se algum sinal equivalente faz sentido (fora de escopo aqui). Não afeta `HistoryList.jsx` nem o Dashboard — confirmei que `valorPendente` só existe em `ItemRow.jsx` (e seu teste/CSS); a abstração `valorGastoItem` do Dashboard já lida com real-vs-estimado por conta própria, sem depender desse pontinho.

### Layout do bloco do item

Duas linhas, sem linha divisória entre elas (correção do Arthur sobre o mockup original, que previa uma linha pontilhada — descartada, "fica feio"):
- **Linha de cima:** checkbox (alvo de toque maior que o desenho visual), nome, quantidade, selo de preço.
- **Linha de baixo:** chips de tag (se houver) + botões Editar/Remover.

Isso passa a valer em **todas as larguras de tela**, não só abaixo de 600px como o grid responsivo faz hoje — é uma mudança de estrutura, não só de breakpoint.

## O que fica pro builder decidir

- Estrutura exata do CSS Grid/Flexbox pras duas linhas do item (hoje é um grid de 3 colunas que só empilha em 2 linhas abaixo de 600px via media query — vira estrutura de 2 linhas sempre).
- Onde exatamente a cópia dos dados do item apagado fica guardada enquanto o aviso de desfazer está na tela (estado de componente em `page.jsx`, mesmo padrão de `avisoReciclagem`/`itemConfirmando`).
- Layout visual exato dos checkboxes de categoria no formulário de tag (grade, lista, chips clicáveis) — segue o sistema visual já estabelecido.
- Texto exato do aviso de desfazer (ex.: "Item removido" + botão "Desfazer") — tom consistente com os avisos já existentes no projeto.
- Nome da nova ação de tag que abre os checkboxes de categoria (ex.: "Categorias", separada de "Editar") — qualquer nome claro atende.
