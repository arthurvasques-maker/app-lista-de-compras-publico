# Lista de Compras

Aplicativo de lista de compras compartilhada em tempo real, construído para uso real por duas famílias diferentes (cada uma com seus próprios dados, isolados). Começou como a reformulação de um site antigo em HTML/JS puro e evoluiu, feature por feature, até um PWA instalável.

## O que o app faz

- **Lista compartilhada em tempo real** — qualquer pessoa da família vê a lista atualizar na hora, em qualquer dispositivo.
- **Categorias e tags customizáveis** — a família organiza a lista do seu próprio jeito (categorias próprias, tags de setor do mercado).
- **Histórico de compras com valor real** — separa o "momento da compra" (rápido, sem fricção) do registro financeiro (assíncrono), resolvendo a tensão entre marcar um item rápido no mercado e registrar o preço com calma depois.
- **Captura de nota fiscal por texto colado** — reconhece o texto de um cupom fiscal colado manualmente, casa os itens com o histórico por data+nome, detecta duplicidade e distribui desconto proporcionalmente — sem nunca armazenar CPF.
- **Dashboard de gastos** — agregação por categoria e por período (semana/mês/semestre/ano), com gráfico de evolução.
- **Reordenação manual por arrastar**, reciclagem de item comprado (volta pra lista sem perder o histórico do mês anterior), tema claro/escuro.
- **PWA instalável** — ícone na tela de início, abre em tela cheia, sem Service Worker (não é mais exigido pelo Chrome para instalação).
- **Multiusuário por projeto isolado** — cada família tem seu próprio projeto Firebase e site, com um token de acesso forte na URL em vez de login — simples o bastante pro uso real da família, sem abrir mão de isolamento de dados.

## Stack

Next.js (App Router) + React, JavaScript puro, Firebase Realtime Database, Vitest + React Testing Library + Firebase Local Emulator Suite para testes, deploy na Netlify (um site por família), backup diário automatizado via GitHub Actions.

## Como foi construído

Todo o processo de engenharia está documentado em [`docs/superpowers/`](docs/superpowers/): specs escritas antes de cada feature, planos de implementação quebrados em tasks pequenas, TDD (teste primeiro, depois a implementação), e revisão de código ao final de cada etapa. Decisões técnicas com mais de uma alternativa — como separar os projetos Firebase por família em vez de usar um banco só multi-tenant — foram registradas com o raciocínio e os trade-offs considerados, não só a escolha final.

> Nota: este repositório é uma cópia do projeto real, com tokens de acesso, IDs de projeto e identificação das famílias substituídos por valores de exemplo antes da publicação.

## Rodando localmente

```bash
npm install
npm run emulators   # Firebase Local Emulator Suite, outro terminal
npm run dev
npm test             # suíte de testes (Vitest)
```

Precisa de um arquivo `.env.local` com as variáveis `NEXT_PUBLIC_FIREBASE_*` (veja `.env.local.example`) apontando pra um projeto Firebase próprio.
