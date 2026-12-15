# Lista de Compras — Distribuição pra 2ª família + PWA (design)

4ª e última das frentes decididas em `2026-11-30-lista-compras-redesenho-ux-brainstorming.md`. Vem depois de Segurança de Acesso, UX Core e Nota Fiscal (todas fechadas). Junta dois pedidos do Arthur: (1) distribuir o mesmo app pra uma segunda família (apelido **Família B**), com dados completamente separados da família original (apelido **Família A**), e (2) configurar PWA (instalação tipo app na tela de início) pras duas, em Android e iPhone.

## Intenção e o porquê

A Família A já usa o app há meses, com histórico de compras real. A Família B (DF/entorno, só iPhone/iOS) vai começar a usar o **mesmo código-fonte**, mas precisa de um banco de dados próprio — misturar os dois nunca foi cogitado, nem tecnicamente nem por privacidade (são famílias diferentes). O PWA resolve um atrito separado: hoje abrir o app é abrir um link no navegador; instalado, vira um ícone na tela de início, abre em tela cheia (sem barra de endereço), e **chega direto na lista certa** sem precisar re-digitar ou re-abrir o link salvo.

## Goals

- Família B usando o app com dados 100% separados da Família A (projeto Firebase próprio, site Netlify próprio, token de acesso próprio).
- Ícone instalável na tela de início, Android e iPhone, **idêntico** pras duas famílias (mesmo nome — "Lista de Compras" — e mesmo ícone).
- Abrir o ícone instalado leva direto pra lista da própria família, sem passo extra.
- Backup diário continua rodando pras duas famílias, em pastas separadas no repositório de backup (decisão já tomada em 2026-12-02, só não implementada ainda).

## Non-goals

- Suporte offline (decidido em 30/11: "só visual, sem offline"). Sem Service Worker, sem cache de nenhum dado.
- Notificação push, sincronização em segundo plano, ou qualquer outro recurso avançado de PWA.
- Qualquer mudança no modelo de segurança/acesso já existente (token forte na URL, tela de fallback) — o PWA só reaproveita o link que já existe, não cria um mecanismo novo de autenticação.
- Um app só que troque entre as duas famílias (um seletor de lista dentro do app). Cada deploy continua servindo uma família só, como hoje.

## Anti-goals (seria falha mesmo "funcionando")

- O ícone instalado de uma família conseguir, por engano de configuração, abrir o banco da outra.
- Os backups das duas famílias se misturando ou um sobrescrevendo o espaço de retenção do outro.
- Qualquer necessidade de o Arthur sustentar duas versões de código (o pedido original foi sempre "mesmo código, dados separados").

## Constraints

- O app é 100% estático (`next.config.mjs`: `output: "export"`) — nenhuma função de servidor, nenhuma lógica que rode "no backend". Tudo que diferencia as duas famílias já vem de variável de ambiente lida em tempo de build (`src/lib/firebaseConfig.js`).
- O token de acesso (`listId`) não é um segredo guardado em lugar nenhum do banco — ele só existe no link que a família usa (`?list=<token>`). A tela de fallback (`ListaNaoEncontrada`) e o `checkListExists`/`markListAsCreated` já tratam qualquer `listId` desconhecido como "não encontrado" — mecanismo pronto desde a frente de Segurança, feito **de propósito** pra ser reaproveitado aqui.
- Instalar como PWA no Chrome/Android não exige mais Service Worker desde 2026 (confirmado por pesquisa, ver conversa) — só `manifest.json` válido (nome, ícones de 192px e 512px, `display: standalone`) + HTTPS (a Netlify já serve HTTPS). No iPhone/Safari, "Adicionar à Tela de Início" é mais antigo que o padrão de manifest e usa suas próprias tags de meta (`apple-touch-icon`, `apple-mobile-web-app-capable` etc.) — tratado à parte, não é a mesma coisa que instalar PWA no Android.

## Abordagens consideradas

### Distribuição pra Família B

- **Descartada: um app só, multi-tenant** (um projeto Firebase único com várias listas, diferenciadas só pelo token). Era exatamente a visão de SaaS público que o Arthur abandonou em 30/11 — reabrir essa porta não é o que ele quer.
- **Escolhida: projeto Firebase novo + site Netlify novo pra Família B**, mesmo repositório de código. Zero mudança de código pra isso funcionar — é só configuração (as 7 variáveis `NEXT_PUBLIC_FIREBASE_*` de um projeto diferente, cadastradas no painel do novo site Netlify). Replica exatamente o que a Família A já tem hoje.

### PWA

- **Descartada: Service Worker com cache real (offline completo)**, usando algo como `next-pwa`/Workbox. Decidido fora de escopo em 30/11.
- **Escolhida: manifest + ícones + tags de meta, sem nenhum código de cache.** Simples, sem dependência nova, e tecnicamente suficiente pra instalar nos dois sistemas — confirmado que o Chrome não cobra Service Worker pra instalabilidade desde 2026.

## O que foi decidido na conversa

- **Ícone:** opção C dos mockups mostrados — uma prancheta/lista com itens marcados (2 com "✓", 1 pendente), traço verde (`--accent-mercado`, `#2F8F3B`) sobre fundo creme (`--bg`, `#FBF4E4`). Vai ser gerado em código (SVG escrito à mão, rasterizado pra PNG nos tamanhos exigidos), não desenhado numa ferramenta visual.
- **Nome na tela de início:** "Lista de Compras", igual pras duas famílias (decisão explícita do Arthur: mesmo nome, mesmo ícone pra ambas).
- **Pastas de backup:** `backups/familia-a/` e `backups/familia-b/` dentro do repositório privado de backup (nomes escolhidos pelo Arthur — apelido de cada família).

## Um ponto técnico que o Arthur ainda não tinha pensado, registrado aqui por transparência

O `manifest.json` tem um campo `start_url` — é o endereço que abre quando alguém toca no ícone instalado. Se esse campo fosse só `"/"` (a raiz do site), abrir o ícone cairia na tela de fallback "lista não encontrada", porque a página precisa do `?list=<token>` pra saber qual família é. **Decisão (chamada minha, documentando o raciocínio pra você conferir):** o `start_url` de cada deploy vai incluir o próprio token (ex. `/?list=9863ad53-...` pra Família A), igual ao link que a família já salva/usa hoje — não é um segredo novo sendo exposto, é o mesmo link de sempre, só que o app vai "lembrar" dele sozinho pra montar o manifest, numa variável de ambiente nova (ex. `NEXT_PUBLIC_LIST_TOKEN`) cadastrada no painel da Netlify de cada família, do mesmo jeito que as variáveis do Firebase já são. Nenhuma mudança na lógica de segurança que já existe (`page.jsx` continua lendo o `?list=` da URL exatamente como hoje) — isso é só preencher automaticamente um campo que, de outro jeito, teria que ser digitado pela família a cada vez que abrisse o ícone pela primeira vez.

**Achado pelo builder check, resolvido aqui (decisão minha, sem precisar da sua palavra):** o site da Netlify da Família A já está em produção e rebuilda automaticamente a cada push nesta branch (`main`). Se o código novo do `app/manifest.js` ler `NEXT_PUBLIC_LIST_TOKEN` sem essa variável existir ainda no painel da Família A no momento do merge, dois jeitos de dar errado: o build quebra inteiro (site da família sai do ar até alguém notar e corrigir) ou, pior, passa quieto e gera `start_url: "/?list=undefined"` (ninguém percebe até tentar instalar o ícone). Nenhum dos dois é aceitável — viola a regra do projeto de nunca regredir o que já está em produção. Duas salvaguardas, as duas obrigatórias: (1) o código do `app/manifest.js` nunca pode lançar erro por variável ausente — se `NEXT_PUBLIC_LIST_TOKEN` não existir, o `start_url` cai pra `"/"` (comportamento de hoje, sem token nenhum, mas nunca quebra o build); (2) a variável é cadastrada no painel da Netlify da Família A **antes** do merge desse código pra `main`, nunca depois — ordem de execução que vai virar uma task explícita no plano, não uma suposição.

## O que fica a cargo de quem for implementar

- Gerar os arquivos de ícone (PNG) nos tamanhos exigidos a partir do SVG do ícone C: pelo menos 192×192 e 512×512 (Android, com variante "maskable" — ícone com margem de segurança pra não cortar estranho quando o sistema aplica uma máscara redonda/arredondada), 180×180 (`apple-touch-icon`, iPhone), e um favicon pequeno (32×32 ou `.ico`) pra aba do navegador.
- Escrever o `manifest.json` (ou o arquivo equivalente do Next.js App Router, `app/manifest.js`, que gera o manifest em tempo de build — compatível com `output: "export"`) com nome, ícones, `display: "standalone"`, cor de tema e cor de fundo (usar as cores já definidas no app: tema = verde do Mercado `#2F8F3B`, fundo = creme `#FBF4E4`).
- Adicionar as tags de meta do iPhone no `layout.jsx` (`apple-touch-icon`, `apple-mobile-web-app-capable`, título da web app) e a tag de cor do navegador (`theme-color`), incluindo uma variante pra tema escuro já que o app já suporta os dois.
- Criar o projeto Firebase novo da Família B (ação manual do Arthur, com confirmação em cada etapa — mesmo processo da migração da Família A na frente de Segurança).
- Criar o site Netlify novo da Família B, cadastrar as variáveis de ambiente (Firebase + o token novo de PWA), confirmar o deploy.
- Gerar o token forte da Família B e provisionar a lista (reaproveitando `markListAsCreated`, hoje código morto de propósito).
- Alterar `backup-lista-compras.mjs`/`backupHelpers.mjs` (TDD) pra escrever em `backups/<pasta-da-família>/` em vez da raiz; migrar os backups já existentes da Família A pra `backups/familia-a/`; ajustar o workflow do GitHub Action pra rodar o backup das duas famílias (segredos duplicados com sufixo por família, já que segredos do GitHub Actions são por repositório, não por job) escrevendo cada um na sua pasta.
- Teste manual do fluxo de instalação (ícone + nome + abrir direto na lista certa) em pelo menos um Android de verdade.
- **Teste no iPhone: obrigatório, não "idealmente".** O Arthur não tem acesso a nenhum iPhone real pra testar, e a Família B é 100% iOS — é justamente a plataforma que mais importa nessa frente, e "Adicionar à Tela de Início" no Safari tem comportamento próprio que simulador não reproduz. Decisão do Arthur: esse teste fica pendente até a hora de entregar o app pra Família B — alguém da própria Família B testa o fluxo de instalação no iPhone dela antes de considerar essa frente de fato fechada. Registrar esse teste como uma task explícita e tardia do plano (não dá pra fechar a frente sem ele), não assumir que passar no Android basta.
