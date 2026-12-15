# Lista de Compras

Esse é um app de lista de compras que eu fiz pra minha própria família usar de verdade no dia a dia — não é um projeto de mentirinha só pra mostrar no portfólio, é algo que a gente usa mesmo pra fazer compra no mercado. Depois acabei adaptando pra uma segunda família usar também, cada uma com seus próprios dados.

## Por que eu fiz isso

Lá em casa a gente usava um site bem simples (HTML/JS puro) feito tempo atrás, meio cru, sem login, só por link. Resolvi refazer do zero, mas melhor: mais organizado, mais bonito, e com mais coisa útil. Foi crescendo aos poucos, uma ideia puxando a outra.

## O que o app faz

- **Lista em tempo real** — todo mundo da família vê a lista atualizando na hora, em qualquer celular/computador, sem precisar atualizar a página.
- **Categorias e tags do seu jeito** — dá pra criar suas próprias categorias (tipo "Mercado", "Farmácia") e marcar de qual setor é cada item.
- **Histórico de compras e quanto foi gasto** — o problema era que, correndo no mercado, ninguém para pra digitar o preço certinho. Então separei: marcar o item como comprado é rápido, e o preço real você confirma depois, com calma, sem pressa nenhuma.
- **Ler nota fiscal colando o texto do cupom** — você cola o texto da nota fiscal e o app reconhece cada item sozinho, casa com o que já tava na lista, avisa se tem item repetido, e nunca guarda o CPF de ninguém (isso era importante pra mim, privacidade em primeiro lugar).
- **Gráfico de gastos** — quanto foi gasto por categoria, por semana, mês, semestre ou ano.
- **Arrastar pra reordenar**, "reciclar" um item que foi comprado de novo (ele volta pra lista sem perder o histórico do mês passado), e tema claro/escuro.
- **Dá pra instalar como app de verdade** — vira um ícone na tela inicial do celular, abre em tela cheia, parece um app nativo mesmo sendo um site.
- **Cada família tem seus dados separados** — em vez de todo mundo dividir o mesmo banco de dados (o que seria mais simples de configurar), preferi deixar cada família isolada de verdade, cada uma com seu próprio espaço — mais seguro e mais justo com a privacidade de cada uma.

## Com o que eu construí

Next.js e React (JavaScript, sem TypeScript ainda), Firebase pra guardar os dados em tempo real, testes automatizados (Vitest), e hospedado na Netlify.

## Como eu trabalhei nisso

Isso foi o que mais gostei de fazer: antes de sair escrevendo código, eu escrevia um documento explicando o que eu queria construir e por quê, depois um plano quebrando em passos pequenos, e só depois ia pro código — sempre escrevendo um teste primeiro pra saber se tava funcionando certo. Tudo isso tá guardado na pasta [`docs/superpowers/`](docs/superpowers/), incluindo as vezes que mudei de ideia no meio do caminho e o porquê.

Fiz isso tudo usando IA como parceira de programação — não pra fazer por mim, mas pra me ensinar enquanto eu construía. Toda decisão técnica (tipo separar os dados por família em vez de misturar tudo) eu discuti antes de decidir, entendendo o porquê de cada escolha.

> Esse repositório é uma cópia do projeto de verdade, só que com as senhas de acesso, nomes das famílias e outros dados sensíveis trocados por exemplos, pra poder mostrar sem expor a privacidade de ninguém.

## Pra rodar na sua máquina

```bash
npm install
npm run dev
npm test
```

Precisa criar um arquivo `.env.local` com as chaves do seu próprio projeto Firebase (o `.env.local.example` mostra quais variáveis precisa preencher).
