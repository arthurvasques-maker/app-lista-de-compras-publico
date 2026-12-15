# Diagnóstico Pré-Deploy — Design

Data: 2026-07-27

## Contexto

Com ①, ② e ④ concluídos, e ⑤ (Nota fiscal) reposicionada pro pós-deploy na reprioritização de 2026-07-27 (ver `docs/superpowers/specs/2026-07-23-lista-compras-roadmap-design.md`, seção "Reprioritização decidida em 2026-07-27"), o próximo passo do roadmap é uma revisão geral do app antes do deploy. Essa revisão foi dividida em duas sessões:

1. **Diagnóstico** (este documento) — só encontra e lista problemas, sem corrigir nada.
2. **Debugging pré-deploy** (sessão seguinte, spec própria quando chegar a vez) — corrige o que o diagnóstico encontrar.

Motivo da divisão: revisar e corrigir ao mesmo tempo tende a virar uma sessão longa e confusa, misturando "achar" com "consertar". Separando, o diagnóstico fica mais rápido de rodar e mais fácil de acompanhar (uma lista de achados é mais simples de revisar do que um histórico de mudanças de código intercaladas com investigação).

Este documento define o **escopo, as dimensões e o método** do diagnóstico. Não é ele quem corrige nada — o resultado dele é só a lista de achados que alimenta a sessão de debugging seguinte.

## Escopo

**Entra:** o app inteiro construído até aqui —
- Porte do app antigo (`docs/superpowers/plans/2026-07-19-familia-porte-app-antigo.md`)
- Simplificação do fluxo de compra e histórico
- Polimento visual (botões, cor por categoria, animações, drag)
- Categorias customizáveis (①)
- Tags de setor (②)
- Registro de valor real da compra (pré-requisito de dado do Dashboard)
- Dashboard de gastos mensais (④)

**Não entra:**
- **Nota fiscal (⑤)** — não existe código ainda, não há o que revisar.
- **Versão pública/SaaS** — fase futura, fora de escopo, não começou.

## Dimensões

O diagnóstico cobre quatro dimensões, cada uma com seu próprio foco:

1. **Bugs de lógica/comportamento** — edge cases, comportamento errado, inconsistências entre telas (ex: o tipo de bug que a verificação manual do Plano 6 achou — balão de confirmação que desmontava ao mover o item pro histórico).
2. **Consistência de dados/arquitetura** — se o modelo de dados dinâmico (coleção `categories`, tags) e a navegação (barra fixa Listas/Dashboard/Mais) se encaixam sem atrito com o resto do app, que foi construído em sessões separadas ao longo do roadmap.
3. **Segurança pré-deploy** — regras do Firebase Realtime Database, variáveis de ambiente (`.env`/`.env.local`), qualquer exposição de dado sensível. As regras já foram confirmadas seguras em 2026-07-24 (ver memória `project_lista_compras_firebase_regras_seguras`) — esta dimensão **reconfirma o estado atual antes de ir pra produção de verdade**, não parte do zero assumindo que está tudo errado.
4. **Qualidade de código/manutenibilidade** — código morto, duplicação, arquivos grandes demais, padrões inconsistentes entre planos implementados em sessões diferentes, e lacunas de cobertura de teste. O projeto não tem ferramenta de cobertura configurada (`vitest run`, sem `--coverage`) — a checagem de lacunas é por leitura manual (funções/arquivos sem teste correspondente), não por relatório automático; rodar `vitest run --coverage` pontualmente é opcional, não pré-requisito desta dimensão.

## Metodologia

Revisão sequencial, uma dimensão de cada vez, feita por uma única sessão (sem paralelizar em sub-agentes) — mesmo padrão já usado nas "revisões finais de branch" de cada plano concluído, só que aplicado ao projeto inteiro em vez de a um branch isolado. Motivo da escolha: mantém consistência com o que já foi feito no projeto, tem custo mais baixo, e é mais fácil de acompanhar o raciocínio por trás de cada achado (importante dado que o Arthur quer entender o "porquê", não só receber uma lista pronta).

Alternativas consideradas e descartadas por ora: agentes em paralelo por dimensão (mais rápido, mas achados podem se sobrepor e exigir filtragem) e workflow com verificação adversarial de cada achado (mais rigoroso, mas custo de tempo/tokens desproporcional pro tamanho atual do app).

## Teste manual

O diagnóstico inclui uma passada de **teste manual no navegador**, não só leitura de código — bugs de comportamento (dimensão 1) muitas vezes só aparecem usando o app de verdade, como já aconteceu no Plano 6 (Valor Real da Compra). Essa passada acontece **sempre contra o emulador do Firebase, nunca contra produção** — antes de testar, confirmar que o dev server está de fato usando o emulador (ver memória `project_lista_compras_dev_aponta_producao` pro comando rápido de checagem; já houve um incidente de dados de teste gravados na lista real por engano).

É uma passada **exploratória**, não um roteiro fixo de cliques: cobre os fluxos principais do app (adicionar/editar/excluir item, marcar como comprado, confirmar valor real, criar/editar/excluir categoria, criar/editar/excluir tag, filtrar por tag, navegar entre Listas/Dashboard/Mais) guiada pelas quatro dimensões, prestando atenção a onde o comportamento foge do esperado — não existe uma lista fechada de passos a marcar como "passou/falhou" (isso é próprio de verificação de um plano específico já implementado; aqui o objetivo é justamente procurar o que ainda não se sabe que está errado).

Segue o mesmo padrão já usado nas verificações manuais anteriores: conduzida via automação de navegador quando possível; gestos de arrastar (drag do Framer Motion) não são automatizáveis (ver memória `project_lista_compras_drag_nao_automatavel`) e ficam pro Arthur testar à parte, se essa área entrar na passada.

## Dados de seed

Pra testar o Dashboard de gastos (item ④) direito, é preciso de vários meses de histórico com categorias e valores variados — coisa lenta de criar item por item pela UI durante o teste manual. A decisão de como resolver isso passou por `anthropic-skills:decision-council` (2026-07-27, 4 perspectivas — Líder Técnico, Líder de Produto, Gestor de Risco, Cético):

- **O app ainda não foi lançado e não existe histórico real da família** nesta versão nova — não há padrão real pra imitar. Por isso, o seed é **sintético**, desenhado só pra cobrir os casos estruturais que a agregação do Dashboard precisa exercitar: vários meses (inclusive um mês sem nenhuma compra), várias categorias, itens com `valorReal` preenchido, com `valorReal = 0`, e sem valor nenhum. Nomes de item devem ser plausíveis pra facilitar a leitura visual do teste (ex: "Arroz", "Sabonete"), mas não precisam representar o comportamento real da família — isso só vai existir organicamente depois do lançamento.
- **Escopo do seed é só o Dashboard.** As outras três dimensões (arquitetura/dados, segurança, qualidade de código) são leitura de código e não dependem de volume de dado. Os fluxos de interação em si (adicionar item, marcar comprado, editar, filtrar por tag) continuam testados à mão pela UI na passada exploratória acima, não pelo seed — são justamente os fluxos onde um bug de UI só aparece usando a UI de verdade.
- **O script é descartável, não uma ferramenta permanente.** Roda direto contra o emulador (mesma checagem de "não é produção" da seção anterior), escreve no formato que `itemsRepository.js` já usa, e some do repositório **antes do deploy** — quando o Firebase de produção começar a acumular histórico real, esse seed sintético deixa de fazer sentido. Fica registrado como pendência explícita na seção "Próximos passos" abaixo, pra não ser esquecido no repo.
- Não é escopo deste documento decidir o conteúdo exato do script (quantos meses, quantos itens por mês) — isso é detalhe de execução, resolvido quando o diagnóstico rodar de fato.

## Formato de saída

Um documento único de achados (`docs/superpowers/specs/<data>-lista-compras-diagnostico-achados.md` ou nome equivalente, definido quando a sessão rodar), sem nenhuma mudança de código durante o diagnóstico. Cada achado é classificado por severidade, reaproveitando o mesmo padrão já usado nas revisões finais de branch anteriores:

- **Critical** — quebra funcionalidade ou corrompe dado.
- **Important** — comportamento errado ou risco real, mas não quebra o app.
- **Minor** — inconsistência cosmética, código morto, ou melhoria de manutenibilidade sem impacto funcional.

A correção de cada achado fica pra sessão de debugging seguinte — o diagnóstico não corrige nada, **nem achados Critical**. Se um bug Critical impedir de continuar testando uma parte do app (ex: uma tela trava e não dá pra seguir o roteiro exploratório), o achado é registrado com essa observação e o diagnóstico segue pras outras partes/dimensões que ainda dá pra revisar — não pausa a sessão inteira à espera de correção.

## Ponto de partida conhecido

Itens já registrados como não-bloqueantes em sessões anteriores entram no diagnóstico como itens a **reconferir o estado atual**, não como descobertas novas:

- Semeadura automática de categorias padrão (Mercado/Farmácia) só roda no carregamento da página — se todas forem excluídas na mesma sessão sem recarregar, não reaparecem sozinhas até um F5 (achado do item ①, não bloqueante).
- Inputs `type="number"` de valor estimado/real fora do balão de confirmação não aceitam vírgula decimal brasileira diretamente (só o balão de confirmação foi corrigido pra isso — commit `a7e2fae`).
- Itens comprados legados do histórico (com `valorEstimado` mas sem `valorReal`) vão exibir o pontinho de pendente em massa ao subir pra produção — já **aceito como está** pelo Arthur, não é um achado, é só contexto pra não ser redescoberto como problema.

O diagnóstico **não se limita a esses itens** — o objetivo principal é caçar bugs e inconsistências novas que ainda não foram vistas, cobrindo as quatro dimensões acima no app inteiro.

## Fora de escopo deste documento

- Corrigir qualquer achado — isso é a sessão de debugging pré-deploy, spec própria a ser escrita quando o diagnóstico terminar.
- Nota fiscal e versão pública — ver seção "Escopo" acima.
- Transformar o script de seed numa ferramenta permanente/reutilizável — é uso único, descartável, ver seção "Dados de seed".

## Próximos passos

1. Rodar o diagnóstico seguindo este documento (metodologia A, dimensão por dimensão, incluindo teste manual e o seed sintético do Dashboard).
2. Produzir o documento de achados.
3. A partir dele, brainstorming + spec + plano da sessão de "Debugging pré-deploy".
4. **Antes do deploy: remover o script/dado de seed do repositório e do emulador** (pendência criada pela seção "Dados de seed" — não pode ficar esquecida quando o Firebase de produção começar a ser usado de verdade).
5. Só depois disso, decidir a plataforma de deploy (Vercel ou Netlify) e publicar.
