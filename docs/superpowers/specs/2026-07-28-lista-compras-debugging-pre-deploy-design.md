# Debugging Pré-Deploy — Design

Data: 2026-07-28

## Contexto

O diagnóstico pré-deploy (`docs/superpowers/specs/2026-07-27-lista-compras-diagnostico-achados.md`) fechou em 2026-07-27 com **0 Critical, 3 Important, 6 Minor**, zero achado de segurança. Ele não corrigiu nada — só listou achados. Esta é a sessão seguinte, prevista desde a divisão original (`2026-07-27-lista-compras-diagnostico-pre-deploy-design.md`): corrige o que o diagnóstico encontrou.

Este documento define **o que entra, a abordagem técnica de cada correção, e por que** — a implementação em si (TDD, tarefas, ordem de execução) é o próximo passo, um plano próprio via `superpowers:writing-plans`.

## Escopo

**Entram os 9 achados do diagnóstico** (decisão do Arthur: resolver a lista inteira agora, não só os Important, para reduzir a maior quantidade possível de dívida antes do deploy):

- 3 Important (dimensões 1 e 2 do diagnóstico)
- 6 Minor (dimensões 1 e 4 do diagnóstico)

**Não entram:**
- Nota fiscal (⑤) — pós-deploy, fora do roadmap ativo.
- Versão pública/SaaS — fase futura.
- Qualquer achado novo que apareça durante a implementação e não estava no documento de achados — se surgir, vira uma decisão à parte (registrar e decidir se entra nesta sessão ou fica pra depois), não corrigido silenciosamente sem registro.

**Ordem de execução:** os 3 Important primeiro (mudam comportamento visível pra família), depois os 6 Minor. Dentro de cada grupo, sem dependência forte entre os itens — a ordem exata fica a critério do plano de implementação.

As três abordagens técnicas dos achados Important abaixo foram avaliadas via `anthropic-skills:decision-council` (2026-07-28, 4 perspectivas: Líder Técnico, Cético, Líder de Produto, Operador) antes de serem fechadas aqui — o resultado do conselho já está incorporado nas descrições abaixo.

## Achados Important

### 1. Dashboard subestima gasto de item só-estimado com `quantity > 1`

- **Onde:** `src/lib/dashboardHelpers.js` (`valorGastoItem`) vs. `src/components/ItemRow.jsx` (`valorExibido`).
- **Causa:** `valorGastoItem` usa `item.valorReal ?? item.valorEstimado ?? 0`, sem multiplicar `valorEstimado` pela quantidade. A lista (`ItemRow.jsx`) já multiplica (`valorEstimado * item.quantity`) porque `valorEstimado` é por-unidade. `valorReal`, quando presente (mesmo `0`), já é gravado como total e nunca é multiplicado — essa parte já está certa nos dois lugares.
- **Correção:** alinhar `valorGastoItem`: `valorReal` presente (inclusive `0`) → usa direto; senão → `valorEstimado * quantity`; sem nenhum dos dois → `0`.
- **Teste (reforço decidido no conselho):** além do teste unitário direto de `valorGastoItem`, um **teste de paridade** que compara a saída de `valorGastoItem` com o valor que `ItemRow` exibiria pro mesmo item, pra travar contra o mesmo tipo de desalinhamento silencioso se um dos dois lados mudar no futuro sem o outro acompanhar. Não é unificação das duas funções (propósitos diferentes — uma soma total pro Dashboard, a outra decide o que exibir + o pontinho de pendente) — é só um teste cruzado.

### 2. Item pode ficar órfão e invisível se a categoria for excluída em outro dispositivo

- **Onde:** `src/lib/itemsRepository.js` (`addItem`/`updateItemDetails`) + `src/lib/categoriesRepository.js` (`deleteCategoryWithItems`) + `src/components/ItemList.jsx` (filtro por `categoriaAtiva`).
- **Causa:** corrida real entre dois clientes — um tem formulário aberto numa categoria X no momento em que outro exclui X. O item enviado depois grava `categoria: "x"` inexistente e some da tela "Listas" (só aparece indiretamente no Dashboard).
- **Correção (rede de segurança, não fechamento da corrida):** fechar a corrida exigiria transação distribuída, desproporcional pro volume de colisão de uma lista familiar. Em vez disso, `ItemList.jsx` ganha uma aba/vista fallback "Sem categoria", que reúne qualquer item cujo `categoria` não corresponda a nenhuma categoria existente.
- **Requisito adicional (decidido no conselho):** essa aba fallback precisa ser **editável**, não só exibir o item — permitindo reatribuir o item a uma categoria válida existente. Sem isso, o achado fica meio-resolvido: o item vira visível mas continua preso, exigindo mexer direto no Firebase pra corrigir de vez.
- **Detalhe importante, verificado no código (não é reuso, é trabalho novo):** o formulário de edição do `ItemRow` (`src/components/ItemRow.jsx:63-74`) **não tem nenhum campo pra trocar a categoria hoje** — `handleSaveEdit` grava `categoria: item.categoria` fixo, sem seletor nenhum na UI. A spec original assumia que essa edição já existia; não existe. Esta correção precisa **adicionar um campo de seleção de categoria** no formulário de edição do `ItemRow` (um `<select>` populado a partir da prop `categorias` já recebida, com o valor atual como padrão), e só então a aba fallback tem como reatribuir o item de fato. Esse `<select>` fica disponível na edição de qualquer item (não só nos órfãos) — não faz sentido restringir a capacidade de trocar categoria só pra aba fallback.
- **Teste:** (a) item com `categoria` que não bate com nenhuma categoria existente aparece na aba fallback; (b) o novo seletor de categoria no formulário de edição do `ItemRow` salva a categoria escolhida; (c) reatribuir um item da aba fallback pra uma categoria válida faz ele sair do fallback e aparecer na aba certa.

### 3. Reordenação manual concorrente sobrescreve silenciosamente

- **Onde:** `src/lib/categoriesRepository.js` (`reorderCategories`) e `src/lib/itemsRepository.js` (`reorderItems`).
- **Causa:** cada drag recalcula e regrava o campo `ordem` de **todos** os itens/categorias da lista via `update()` multi-path. Dois dispositivos arrastando itens **diferentes** ao mesmo tempo se sobrescrevem mutuamente mesmo sem mexer no mesmo item, porque cada um regrava o array inteiro a partir da própria cópia local (possivelmente desatualizada).
- **Correção (mitigação leve, decisão revisada pelo conselho):** a proposta original considerava ordem fracionária (lexicográfica). O conselho recomendou trocar por algo mais simples e igualmente eficaz pro porte do app: ao mover um item, recalcular e regravar `ordem` **só dos itens que ficaram entre a posição antiga e a nova** do item movido — os valores continuam inteiros (0, 1, 2, 3...), só a extensão do que é reescrito muda (de "lista inteira" pra "intervalo afetado").
- **Detalhe de implementação (não estava explícito):** hoje `reorderItems(database, listId, itemIds)` e `reorderCategories(database, listId, slugs)` só recebem a ordem **nova** completa — nenhum dos dois sabe qual era a ordem antiga, e os chamadores (`ItemList.jsx:153`, `CategoryManager.jsx:84`, via `page.jsx:116,142`) só passam o array final, sem índice antigo/novo do item movido. Pra calcular o intervalo afetado sem mudar a assinatura das funções (evita mexer em `ItemList.jsx`/`CategoryManager.jsx`/`page.jsx`), a correção faz `reorderItems`/`reorderCategories` **lerem a ordem atual no Firebase primeiro** (`get()`), comparar com o array novo recebido, achar o menor intervalo de posições que mudou, e escrever `ordem` só pra esses. `ordem` já é escopado por categoria (o array que chega representa só os itens de uma aba/categoria, não a lista inteira), então o intervalo nunca passa do tamanho de uma categoria.
- **Limite conhecido, pra não prometer mais do que entrega:** isso reduz a colisão no caso comum (mover um item uma posição pra cima/baixo, ou trocar dois itens de lugar), mas **não** ajuda no caso extremo de mover um item do topo pro fim de uma categoria com muitos itens — nesse caso o intervalo afetado ainda é quase a lista inteira, similar ao comportamento de hoje. Aceito como está: é uma mitigação pro caso comum, não uma solução robusta de conflito (não tenta resolver dois clientes movendo o mesmo item simultaneamente).
- **Teste:** duas reordenações simuladas em itens diferentes, sem sobreposição de intervalo, não apagam uma à outra.
- **Emenda 2026-07-28 (decisão do Arthur na sessão de execução):** como `reorderItems` e `reorderCategories` iam receber a mesma lógica de "ler ordem atual → diffar → gravar só o que moveu", ela é extraída pra um módulo compartilhado novo `src/lib/reorderHelpers.js` (`reorderByPath(database, path, ids)`) em vez de duplicada nos dois repositórios; ambos passam a delegar pra ele. O helper recebe o `path` já montado como argumento (não acopla a módulo de path). Cobertura fica pelos dois testes de concorrência de repositório (Tasks 5 e 6), que exercitam o helper end-to-end contra o emulador.

## Achados Minor

Todos os 6 entram nesta sessão.

1. **Histórico não filtrado pela aba de categoria/tags** (`src/app/page.jsx`, `HistoryList` não recebe `categoriaAtiva` nem o filtro de tags) — **decisão do Arthur: fazer o filtro valer também no histórico.** `categoriaAtiva` já mora em `page.jsx` (fácil de passar pra `HistoryList`), mas **o filtro de tags (`tagsFiltro`) hoje é estado local e privado dentro de `ItemList.jsx`** (`useState` própria, junto com `toggleTagFiltro` e a poda automática por tags em uso) — não existe em `page.jsx` nem em lugar nenhum acessível por `HistoryList`. Essa correção precisa **subir esse estado de `ItemList.jsx` pra `page.jsx`** primeiro (mesmo padrão já registrado no projeto: estado que precisa ser compartilhado entre componentes irmãos mora no pai comum, não dentro de um dos filhos), pra só então `HistoryList` receber o filtro ativo e passar a filtrar os itens comprados da mesma forma que `ItemList` filtra os abertos.
2. **`BottomNav` usa `position: sticky`, não `fixed`** (`src/components/BottomNav.module.css`) — trocar por `position: fixed`. Como `<BottomNav>` é renderizado como último filho do `<main>` em `src/app/page.jsx:162`, tirar a barra do fluxo normal (`fixed` não reserva espaço) exige adicionar `padding-bottom` nesse `<main>` (ou numa classe aplicada a ele), no tamanho suficiente pra cobrir a altura da barra e não deixar conteúdo escondido atrás dela. Alinha com a decisão documentada no roadmap ("barra fixa").
3. **`itemsPath(listId)` duplicado byte-a-byte em três repositórios** (`categoriesRepository.js`, `tagsRepository.js`, `itemsRepository.js`) — extrair um módulo compartilhado (`src/lib/dbPaths.js`) só com `itemsPath`, importado pelos três. **Escopo restrito a isso:** `categoriesPath` (só existe em `categoriesRepository.js`) e `tagsPath` (só existe em `tagsRepository.js`) não estão duplicados — não fazem parte deste achado e não precisam mudar de lugar.
4. **`valorGastoItem` exportado sem uso fora do próprio módulo** (`dashboardHelpers.js`) — deixar de exportar (função interna do módulo). Os testes que hoje chamam `valorGastoItem` diretamente passam a validar o mesmo comportamento indiretamente via `totalsPorMes`/`totalPorCategoria` (as funções públicas que o usam).
5. **Falta teste de `valorGastoItem` para `valorReal === 0`** (`dashboardHelpers.test.js`) — adicionar teste direto cobrindo esse caso (zero é "valor confirmado", não deve cair pro estimado). Continua valendo mesmo após o item 4 acima mover o teste pra trás de `totalsPorMes`/`totalPorCategoria`.
6. **Falta teste de `normalizeQuantity` para quantidade com vírgula** (`itemHelpers.test.js`) — adicionar teste documentando o comportamento atual (`"3,5"` → `3`, trunca no primeiro caractere não numérico) como aceito e intencional.

## Metodologia

TDD (`superpowers:test-driven-development`), mesmo padrão dos planos anteriores do roadmap — teste que reproduz o achado antes da correção, para cada um dos 9 itens. Execução via `superpowers:subagent-driven-development`, mesmo padrão usado nos planos de ①, ②, valor real e Dashboard.

## Testes e verificação

- Suite completa (`vitest run`) precisa continuar 100% passando ao final, sem regressão em nenhum teste existente.
- Os itens Important 2 e 3 (aba fallback, reordenação parcial) mudam comportamento visível/interativo — entram na verificação manual no navegador ao final do plano, seguindo o mesmo padrão das sessões anteriores (emulador, nunca produção — confirmar `.env.local` com a flag do emulador antes de testar).
- Revisão final de branch (`superpowers:finishing-a-development-branch` / revisão de código), mesmo padrão dos planos concluídos anteriores.

## Fora de escopo

- Qualquer achado não listado no documento de achados do diagnóstico.
- Fechar 100% a corrida de concorrência dos achados Important 2 e 3 com transação distribuída/CRDT completo — decisão explícita (conselho + Arthur) de que isso é desproporcional pro porte do app.
- Nota fiscal e versão pública — ver seção "Escopo".
- Remoção do script de seed sintético do diagnóstico — já é uma pendência registrada separadamente (`2026-07-27-lista-compras-diagnostico-pre-deploy-design.md`, "Próximos passos"), antes do deploy, não parte desta sessão.

## Próximos passos

1. `superpowers:writing-plans` — escrever o plano de implementação (tarefas TDD, uma por achado ou agrupadas onde fizer sentido).
2. Executar via `superpowers:subagent-driven-development`.
3. Verificação manual no navegador dos itens Important 2 e 3 (e do item Minor 1, já que muda comportamento do histórico).
4. Revisão final de branch.
5. Só depois: decidir plataforma de deploy (Vercel ou Netlify) e publicar.
