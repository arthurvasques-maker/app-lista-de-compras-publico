# Categorias Customizáveis — Design

Data: 2026-07-24

Item ① do roadmap da versão família (`docs/superpowers/specs/2026-07-23-lista-compras-roadmap-design.md`).

## Contexto

Hoje `categoria` é um texto fixo (`"mercado"` | `"farmacia"`) direto no item, sem nenhuma "lista de categorias" em lugar nenhum — abas e cores são escritas à mão no código, em três pontos:

- [`ItemList.jsx:49`](../../../src/components/ItemList.jsx) — aba ativa (`categoriaAtiva === "mercado"` decide a classe CSS).
- [`ItemForm.jsx:66-68`](../../../src/components/ItemForm.jsx) — cor do botão "Adicionar" (`categoriaAtiva === "farmacia" ? styles.btnPrimaryFarmacia : styles.btnPrimaryMercado`).
- [`ItemRow.jsx:102-106`](../../../src/components/ItemRow.jsx) — cor do selo de quantidade (mesmo padrão de ternário).
- [`itemHelpers.js:18-20`](../../../src/lib/itemHelpers.js) — `normalizeCategoria` força qualquer valor pra `"mercado"` a menos que seja exatamente `"farmacia"`.

Esse padrão (uma classe CSS codificada por *nome* de categoria) não escala pra categorias criadas pelo usuário — nomes são infinitos, classes CSS não. Esse é o problema central que este design resolve.

Este documento cobre só o item ①. Tags de setor (item ②) e Dashboard (item ③) do roadmap ficam fora de escopo aqui — a navegação abaixo já é desenhada pra não precisar ser refeita quando eles chegarem.

## Princípio geral (herdado do roadmap)

Aditivo — não altera nem remove nada do que já existe (sistema de botões, animações, abas mercado/farmácia continuam funcionando), só constrói em cima.

## Modelo de dados

Nova coleção no Realtime Database: `shopping-lists/{listId}/categories/{slug}`.

```
{
  nome: string,       // texto exibido, editável
  cor: string,         // chave da paleta fixa (ex: "verde", "vermelho", "azul")
  ordem: number        // posição na fileira de abas
}
```

**O `slug` é a chave do documento e também o valor exato gravado no campo `categoria` de cada item** — não é um campo dentro do objeto, é a própria chave (`categories/pet`, não `categories/xyz123/slug: "pet"`). Gerado a partir do nome no momento da criação (ex: "Pet" → `pet`). Nomes iguais (ignorando maiúscula/minúscula) são bloqueados na criação (ver "Tela Mais → Categorias" abaixo) — mas nomes *diferentes* que normalizam pro mesmo slug (ex: "Café" e "Cafe", acentuação removida na conversão) ainda podem colidir; nesse caso um sufixo numérico é acrescentado automaticamente (`cafe`, `cafe-2`), sem bloquear a criação.

**Semeadura automática:** **toda vez** que a lista é aberta e a coleção `categories` está vazia — não só a primeira vez de sempre — o app cria `mercado` (`nome: "Mercado"`, `cor: "verde"`, `ordem: 0`) e `farmacia` (`nome: "Farmácia"`, `cor: "vermelho"`, `ordem: 1`) automaticamente. Como os itens já existentes gravam `categoria: "mercado"` ou `"farmacia"` como texto literal, **nenhum item precisa ser migrado** — eles passam a apontar pra uma categoria real sem que nada mude no dado deles.

Ser re-executável (não só "a primeira vez") é proposital: como nenhuma categoria tem proteção contra exclusão (ver "Excluir categoria" abaixo), é possível excluir todas — a semeadura recria Mercado/Farmácia no próximo carregamento, então o app nunca fica numa tela "Listas" sem nenhuma aba pra mostrar.

### Renomear categoria — decisão explícita

**O `slug` nunca muda depois de criado. Renomear só atualiza o campo `nome`.** Ex: renomear "Pet" pra "Animais domésticos" grava só `categories/pet/nome = "Animais domésticos"` — a chave continua `pet`, e todo item que aponta pra `pet` continua funcionando sem nenhum ajuste, porque o item nunca guardou o nome, só a chave interna.

Alternativa descartada: fazer o slug acompanhar o nome exigiria recriar a categoria com chave nova, apagar a antiga, e reescrever o campo `categoria` de todo item que usava aquela categoria numa operação atômica — muito mais escrita, muito mais risco em cima de dado real de produção, por um ganho puramente cosmético (a chave crua do Firebase não aparece em nenhuma tela do app).

## Paleta de cores

8 cores predefinidas — verde e vermelho já existem como cor de mercado/farmácia; mais 6 novas: azul, laranja, roxo, amarelo, rosa, ciano. Cada cor segue o mesmo padrão de tokens claro/escuro + contraste já estabelecido pra farmácia (`2026-07-22-lista-compras-polimento-visual-design.md`):

| Token | Uso |
|---|---|
| `--accent-{cor}` | fundo da aba ativa, botão "Adicionar" |
| `--accent-{cor}-on` | texto/ícone sobre o fundo acima |
| `--quantity-accent-{cor}` | cor do selo de quantidade no item |

**Isso exige renomear os tokens existentes em `globals.css`**, que hoje são nomeados por *categoria* (`--accent-mercado`, `--accent-mercado-on`, `--quantity-accent`, `--accent-farmacia`, `--accent-farmacia-on`, `--quantity-accent-farmacia`), pra serem nomeados por *cor* (`--accent-verde`, `--accent-verde-on`, `--quantity-accent-verde`, `--accent-vermelho`, `--accent-vermelho-on`, `--quantity-accent-vermelho`), mantendo os mesmos valores hex de hoje — só o nome muda. As 6 cores novas ganham o mesmo trio de tokens (claro + escuro) do zero. Os hex exatos das 6 cores novas ficam pra hora de implementar — conferidos de verdade no navegador, claro e escuro, antes de considerar a tarefa pronta (não travados nesta spec).

Categoria além da 8ª repete uma cor da paleta (sem bloqueio de criação) — o nome da aba já diferencia visualmente.

Ao criar/editar categoria, o usuário escolhe a cor entre as 8 (swatches), não digita/escolhe livremente — é isso que permite trocar os três ternários hardcoded (`ItemList`, `ItemForm`, `ItemRow`) por uma classe CSS por *cor da paleta* (8 classes fixas, conhecidas em tempo de build) em vez de por *nome de categoria* (infinito, impossível de prever).

## Navegação

Barra fixa embaixo, com 2 itens por enquanto (o 3º, Dashboard, chega no item ③ do roadmap):

- **🛒 Listas** — tela de hoje, sem mudança de conteúdo (formulário, abas, compartilhar link, histórico).
- **⋯ Mais** — tela de menu; por enquanto só uma entrada, "Categorias" (pronta pra ganhar "Tags" no item ② sem reestruturar de novo).

Dentro de "Listas", as abas de categoria continuam roláveis no topo — passam a ser geradas a partir da coleção `categories` (ordenadas por `ordem`) em vez de JSX fixo com duas abas.

`page.jsx` ganha um estado de seção ativa (`"listas"` | `"mais"`) pra alternar entre as duas telas.

## Tela "Mais → Categorias"

- Lista as categorias existentes como linhas arrastáveis — reaproveita `Reorder.Group`/`Reorder.Item` (mesmo padrão do modo "Minha ordem" dos itens, `ItemList.jsx`): grava o novo `ordem` de todas ao **soltar**, nunca durante o arrasto, numa única chamada `update()` multi-path (mesmo princípio do `reorderItems` em `itemsRepository.js`).
- Cada linha: nome, swatch de cor (toca pra trocar entre as 8), botão editar (nome), botão excluir.
- "+ Nova categoria": formulário com nome + escolha de cor entre as 8 swatches.
- **Nome duplicado** (mesmo texto, sem diferenciar maiúscula/minúscula) é bloqueado com mensagem de validação simples — não permite criar/renomear pra um nome já usado por outra categoria da mesma lista.

## Excluir categoria

Ao tocar excluir, mostra confirmação com a contagem de itens que serão apagados junto (ex: "Excluir 'Farmácia'? 5 itens serão apagados. Essa ação não pode ser desfeita."). Ao confirmar, remove a categoria **e** todos os itens com aquela `categoria` numa única operação atômica (`update()` multi-path, mesmo padrão do `reorderItems`) — evita estado parcial (categoria apagada mas itens órfãos) se a conexão cair no meio.

Mercado e Farmácia não têm proteção especial — podem ser excluídas como qualquer categoria criada pelo usuário. Não existe uma trava de "precisa sobrar pelo menos 1 categoria": se o usuário excluir a última, a coleção `categories` fica vazia e a semeadura automática (ver "Modelo de dados" acima) recria Mercado/Farmácia no próximo carregamento da lista — o app nunca fica numa tela sem nenhuma aba.

**Categoria ativa excluída, mas outras restam:** `categoriaAtiva` troca automaticamente pra primeira categoria disponível (`categorias[0]`, pela ordem já definida) — sem isso, o app ficaria filtrando por um slug que não existe mais, mostrando uma lista vazia sem explicação.

## Componentes afetados

- **`globals.css`** — renomeia os 6 tokens existentes de nome-de-categoria pra nome-de-cor (`--accent-mercado` → `--accent-verde`, etc., ver "Paleta de cores" acima) e adiciona os tokens claro/escuro das 6 cores novas.
- **`ItemList.module.css`, `ItemForm.module.css`, `ItemRow.module.css`** — cada um troca as 2 classes hardcoded atuais (`...Mercado`/`...Farmacia`) por 8 classes, uma por cor da paleta, apontando pros tokens renomeados/novos de `globals.css`.
- **`ItemList.jsx`** — abas deixam de ser JSX fixo (`Mercado`/`Farmácia` hardcoded); passam a ser um `.map()` sobre a coleção `categories` ordenada por `ordem`, resolvendo a classe de cor via `categoria.cor` em vez do ternário por nome.
- **`ItemForm.jsx`** — cor do botão "Adicionar" resolvida via `categoria.cor` da categoria ativa, não mais `categoriaAtiva === "farmacia"`.
- **`ItemRow.jsx`** — cor do selo de quantidade resolvida via `categoria.cor` do item, mesma lógica.
- **`itemHelpers.js`** — `normalizeCategoria` deixa de forçar só `"mercado"`/`"farmacia"`; passa a aceitar qualquer slug (a validação de "é uma categoria que existe de verdade" acontece na prática porque o formulário só oferece categorias existentes pra escolher, não por uma trava na função pura).
- **`itemsRepository.js`** — ganha funções novas: `subscribeToCategories`, `addCategory`, `renameCategory`/`recolorCategory`, `reorderCategories`, `deleteCategoryWithItems` (a exclusão atômica descrita acima).
- **`page.jsx`** — ganha o estado de seção ativa (`listas`/`mais`) e a semeadura automática de mercado/farmácia sempre que `categories` estiver vazia.

## Tratamento de erros

- Nome de categoria vazio ou só espaços → bloqueado no formulário, mesma validação que já existe pro nome do item.
- Nome duplicado → mensagem clara, não deixa salvar.
- Exclusão falha (ex: perda de conexão no meio do `update()` atômico) → nem a categoria nem os itens são removidos (atomicidade do Firebase garante isso), usuário vê erro e pode tentar de novo.
- Lista sem nenhuma categoria (primeira vez de sempre, ou porque o usuário excluiu todas) → semeadura automática de mercado/farmácia acontece antes de qualquer tela vazia aparecer, nos dois casos.

## Testes

- Semeadura automática de mercado/farmácia quando `categories` está vazia (não duplica se rodar de novo com categorias já existentes) — incluindo o caso de excluir todas as categorias e a lista se recuperar sozinha no próximo carregamento.
- Cor resolvida corretamente para as 8 chaves de paleta nos três componentes, usando os tokens renomeados de `globals.css` (não só as duas cores antigas).
- Renomear categoria não altera a chave/slug nem quebra itens que apontam pra ela.
- Criar categoria com nome duplicado é bloqueado.
- Drag-reorder de categoria grava `ordem` sequencial correto (mesmo teste que já existe pra `reorderItems`, adaptado).
- Excluir categoria remove ela e todos os itens dela numa operação atômica; itens de outras categorias não são afetados.
- Cor resolvida corretamente nos três componentes (`ItemList`, `ItemForm`, `ItemRow`) pra uma categoria nova, não só mercado/farmácia.
- Navegação entre "Listas" e "Mais" troca o conteúdo renderizado sem perder estado da lista.

## Fora de escopo (fica pro roadmap, itens seguintes)

- Tags de setor (item ② do roadmap) — a tela "Mais" já nasce como menu pronta pra receber essa entrada depois.
- Dashboard (item ③) — o 3º item da barra fixa só é adicionado quando essa feature existir.
- Ícone por categoria (só nome + cor por enquanto, igual ao padrão atual).
