# Reformulação da Lista de Compras — Design

Data: 2026-07-19

## Contexto

Projeto antigo: site de lista de compras compartilhada em tempo real (Firebase Realtime Database + deploy no Netlify), feito a pedido da família — quem marca um item como comprado, os outros veem na hora e não duplicam a compra. Sem login, acesso por link (`?list=...`).

URL do app antigo, ainda em uso pela família: https://glittering-biscuit-4b3571.netlify.app/?list=compartilhada

**Código-fonte encontrado:** `C:\Users\Arthur\Desktop\ESTUDO PROGRAMNG\lista-compras.html` — um único arquivo HTML/CSS/JS vanilla (sem framework, sem build), usando o SDK do Firebase via CDN. Revisado e com qualidade real: escaping contra XSS, tratamento de erro por chamada ao Firebase, indicador de conexão, edição inline, acessibilidade (aria-label/aria-live). Decidido via Decision Council: **reaproveitar esse código como base da versão família** (não reconstruir do zero) — ver [[Ordem sugerida de implementação]].

**Achado de segurança (RESOLVIDO em 2026-07-24):** as regras do Firebase Realtime Database desse projeto antigo (`projeto-firebase-familia-a`) estavam como `{"read": true, "write": true}` na raiz — qualquer pessoa na internet, sem login, podia ler ou apagar/alterar os dados reais da família, bastando ter (ou adivinhar) a URL do banco. Confirmado corrigido: o Arthur verificou direto no Firebase Console (regras atuais coladas na conversa) e batem com `database.rules.json` do repositório — raiz fechada (`.read`/`.write: false`), só `shopping-lists/{listId}` aberto (esperado, é o modelo "sem login, por link" do app). O arquivo já vinha assim desde o commit de scaffold do projeto novo (`8a13f2f`); não ficou claro em que momento a regra em produção foi corrigida, só que hoje está correta.

Objetivo do projeto novo: reformular do zero em `E:\Projeto`, mantendo o modelo atual pra família, e criando uma versão pública pensada como possível SaaS no futuro — com features novas e mais escalabilidade. Visão de longuíssimo prazo (fora de escopo agora): evoluir pra uma camada de análise de consumo e redução de custos, não um app de finanças pessoais genérico (esse já existe, é outro projeto do Arthur).

**Emendado em 2026-11-30: a visão de SaaS/público (contas, Firestore, Auth, Play Store) foi abandonada** — decisão do Arthur, não é mais "visão de longo prazo", não deve ser retomada. A arquitetura de "dois deploys" descrita abaixo passou a significar algo diferente: mesmo código, bancos Firebase separados por família (sem login em nenhum dos dois), não mais "família vs. público". Ver `docs/superpowers/2026-11-30-lista-compras-redesenho-ux-brainstorming.md` pro contexto completo da mudança de rumo.

## Arquitetura geral

Um repositório Next.js, dois deploys no Netlify:

**`lista-família`**
- Sem login, acesso por link (mantém o modelo de hoje).
- Firebase Realtime Database, com listener — sincronização em tempo real de verdade.
- Uma lista só, identificada pela chave do link.

**`lista-pública`**
- Com login (Firebase Auth — Google sign-in e/ou link mágico por e-mail; sem senha, pra evitar repetir o bug de recuperação de senha que já inviabilizou login no projeto de Finanças).
- Uma conta pode ter várias listas.
- Firestore (não Realtime Database) — lida melhor com regra de acesso por lista/membro e com consultas do tipo "todas as listas que eu participo".
- Sincronização por atualização periódica (polling / "puxar pra atualizar"), sem listener persistente — decisão tomada pra evitar o custo de conexão em tempo real com usuários públicos desconhecidos em escala.

Os dois deploys compartilham o mesmo código de interface (tela da lista, abas mercado/farmácia, campo de valor, escaneamento de nota fiscal). O que muda é só a camada de dados: de onde vem a lista e como ela sincroniza.

## Modelo de colaboração da versão pública

Decisão tomada via Decision Council (comparando link de colaboração vs. conta única compartilhada vs. conta individual + convite): **conta individual por pessoa + convite por conta específica**, escopo reduzido no v1.

Motivo: uma conta "família compartilhada" (uma senha, várias pessoas) pareceria mais segura por ter login, mas não muda o risco de verdade — vaza como um link vaza. Só o modelo de conta individual permite revogar uma pessoa específica sem afetar as outras, e é a única base que não precisa ser refeita quando a ambição de SaaS (cobrança, análise por pessoa) virar realidade.

**Convite (v1, escopo mínimo):**
- Dono da lista gera um link de convite (documento de uso único, com validade/expiração).
- Botão "compartilhar no WhatsApp" abre o WhatsApp já com a mensagem/link preenchidos, pra enviar no chat que a pessoa já usa — sem integração com a API oficial da Meta (que exigiria conta comercial aprovada e cobrança por mensagem, inviável pra construir sozinho agora).
- Quem abre o link loga (ou cria conta) e entra automaticamente como membro daquela lista.
- Um papel só por enquanto (dono convida/remove; sem "editor vs. visualizador" — não construir permissão refinada antes de precisar).
- Cada link de convite é **por pessoa**: convidar 3 pessoas pra mesma lista significa gerar 3 links (um de cada vez, cada um de uso único), não um link único reaproveitado por todo mundo.

## Escopo das features novas (valor, categorias, nota fiscal)

Valor do item, abas mercado/farmácia e escaneamento de nota fiscal **valem pras duas versões**, família e pública — não são exclusivas do SaaS. A única diferença real entre as duas versões é sincronização em tempo real vs. periódica, e link vs. login/convite. Isso significa que os itens do Realtime Database (família) também ganham os campos `categoria`, `valorEstimado`, `valorReal`, e a família também tem sua própria coleção de notas fiscais — só que dentro da estrutura de dados por link que já existe, sem conta.

## Modelo de dados (versão pública)

**Contas (Firebase Auth):** uid, nome, e-mail (Google) ou e-mail de link mágico.

**Firestore:**
- `listas/{listaId}` — nome da lista, donoId, criadaEm.
- `listas/{listaId}/membros/{uid}` — papel (dono/membro), adicionadoEm. Permite remover uma pessoa específica sem afetar as outras.
- `listas/{listaId}/itens/{itemId}` — nome, quantidade, categoria (`mercado` | `farmacia`), valorEstimado (preenchido ao criar o item), valorReal (preenchido ao marcar como comprado), compradoPor, compradoEm.
- `convites/{conviteId}` — listaId, criadoPor, expiraEm, usado (bool). Não navegável/listável — só acessível por quem tem o id exato do link.
- `listas/{listaId}/notasFiscais/{notaId}` — dados extraídos do QR code da nota fiscal (loja, data, itens, valores), vinculados à lista, pra comparar preços entre compras diferentes ao longo do tempo.

Mercado e farmácia são abas/categoria dentro da mesma lista (mesmo link, mesmo histórico) — não são listas separadas.

A versão família continua exatamente como hoje (Realtime Database, sem essas coleções de conta/convite).

## Segurança (prioridade explícita do projeto)

Usuários não podem ver dados de listas ou de outros usuários sem ter recebido o convite — isso é garantido nas **regras de segurança do Firestore**, não só no código do app:
- Leitura/escrita de uma lista, seus itens e notas fiscais exige um documento correspondente em `listas/{listaId}/membros/{uid}` pro uid autenticado da requisição. Sem ser membro, a consulta falha mesmo que alguém tente direto contra o banco, não só pela tela.
- Documentos de convite não são listáveis/enumeráveis por ninguém, são de uso único e expiram — evita adivinhação de convite de outra lista.

## Escaneamento da nota fiscal (MVP, só portal do DF)

1. Leitura do QR code pela câmera do celular, direto no navegador (biblioteca de leitura de QR, sem app nativo).
2. O QR aponta pra uma URL do portal fiscal do DF. Como o navegador não acessa esse domínio diretamente (CORS), uma Netlify Function busca a página por trás e extrai itens/valores.
3. Itens extraídos aparecem numa tela de conferência (usuário confirma/ajusta) antes de salvar em `notasFiscais`.

**Risco registrado, não resolvido agora:** o portal fiscal do DF pode mudar de layout sem aviso, quebrando a extração — é dependência externa frágil por natureza, tratar como algo a monitorar.

## Tratamento de erros

- Convite expirado/já usado → mensagem clara pedindo novo link ao dono, não erro genérico.
- QR ilegível, portal do DF fora do ar ou com layout mudado → nunca trava o fluxo; sempre existe opção de digitar o valor manualmente.
- Chamada de rede externa falhando por certificado interceptado → mesmo ajuste já usado no projeto de Finanças (`--use-system-ca`) se aplica aqui.
- **Risco análogo ao bug que matou o login no projeto de Finanças:** login por link mágico do Firebase, por padrão, espera ser concluído no mesmo aparelho/navegador que pediu o link — se a pessoa abre o link de outro dispositivo (ex.: pede o link no notebook, abre no celular), o Firebase pede pra confirmar o e-mail de novo em vez de falhar silenciosamente, mas isso precisa ser testado de propósito antes de lançar, já que a última vez que um fluxo desse formato (link + estado do navegador) não foi testado em dispositivo diferente, ele quebrou o login do outro projeto inteiro.
- Acesso negado pela regra de segurança do Firestore → tratado como "sem permissão pra essa lista", não erro genérico de sistema.
- Público sem tempo real → mostrar "sincronizado há X min" na tela, pra não passar falsa sensação de instantaneidade.

## Testes

- Regra de segurança do Firestore: teste automatizado simulando acesso sem ser membro, confirmando que falha.
- Fluxo de convite ponta a ponta: gerar link, mandar por WhatsApp, abrir em outra conta, virar membro — testado manualmente de verdade.
- Escaneamento de nota fiscal: testado com QR real do portal do DF antes de considerar pronto.
- Verificação manual em navegador real + revisão olhando a mudança inteira de uma vez, antes de considerar qualquer etapa concluída (prática já estabelecida nos projetos anteriores do Arthur).

## Distribuição na Play Store (só Android, versão pública)

Empacotamento via **TWA (Trusted Web Activity)** — ferramenta padrão do Google (Bubblewrap/PWABuilder) que empacota o próprio site Next.js já planejado como um app Android fino, sem código nativo separado. Toda atualização do site aparece automaticamente no app, sem reenviar nada pra loja. Decisão tomada explicitamente em vez de app nativo (Kotlin) pra não duplicar manutenção de dois códigos diferentes fazendo a mesma coisa.

**Pré-requisitos práticos a lembrar (fora do código):** conta de desenvolvedor Google Play tem taxa única de US$25 (o Arthur precisa pagar isso ele mesmo); Play Store exige política de privacidade publicada e questionário de classificação indicativa antes de aprovar o app.

## Fora de escopo (registrado, não descartado)

- Sistema de planos/cobrança (billing) — este design cobre a base de contas/convite que sustenta isso depois, não a cobrança em si.
- Permissões refinadas (editor vs. visualizador) — v1 tem um papel só.
- Camada de análise de consumo/redução de custo — visão de longo prazo, não escopo deste design.
- Integração oficial com a API do WhatsApp da Meta — v1 usa só o botão de compartilhar.

## Prioridade atual do projeto (decidido em 2026-07-19)

Trabalho ativo agora é **só a versão família** — atualizar o app existente, não construir a versão pública em paralelo. A versão pública fica pra uma fase futura, sem prazo definido ainda. Isso não muda a arquitetura já decidida (dois deploys, Firestore/Auth pro público) — só a ordem em que o trabalho é feito: a família deve ser estruturada de um jeito que não trave a extensão futura pro público (ex.: nomes de campos e formato de dados dos itens compatíveis com o que o Firestore vai usar depois, mesmo rodando hoje só no Realtime Database), mas o público em si não entra em desenvolvimento agora.

## Ordem sugerida de implementação

Escopo ativo agora é só a fase 1 (família completa, incluindo nota fiscal). Fases 2-4 (público) ficam registradas pra quando a prioridade mudar, não em paralelo:

1. **Fase ativa agora — família completa:** portar a lógica de `lista-compras.html` (código antigo encontrado, ver Contexto) pro repositório novo como fundação — não reescrever do zero — adicionando por cima categoria (mercado/farmácia), valorEstimado, valorReal, **e também** o escaneamento de nota fiscal (QR + Netlify Function do portal do DF), já que essas features valem pras duas versões e não dependem de conta/Firestore. Antes de mexer, fazer backup dos dados reais do Firebase `projeto-firebase-familia-a` e corrigir as regras de segurança abertas (ver Contexto), já que é o banco em uso diário pela família.
2. *(futuro, fora do escopo ativo)* **App público, sem convite ainda:** Firebase Auth (Google/link mágico) + Firestore + regras de segurança por membro, uma lista por conta pra começar.
3. *(futuro)* **Convite:** geração de link de convite + botão de compartilhar no WhatsApp + múltiplas listas por conta.
4. *(futuro)* **Distribuição Android/Play Store:** empacotamento TWA do app público.
