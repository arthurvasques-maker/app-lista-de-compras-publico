# Lista de Compras — Design Visual (Fase Família)

Data: 2026-07-19. Decidido via skill `frontend-design`, com mockups comparativos (3 direções: recibo térmico, feira & farmácia, mesma linha do Finanças) — escolhida e refinada: **feira & farmácia**.

## Conceito

O visual puxa da sinalização real de mercado (placas de categoria coloridas) e do mostrador de preço de balança/registradora (não etiqueta escrita à mão — isso foi testado e removido a pedido). Preço é sempre o elemento de maior destaque visual da linha do item.

## Paleta

**Modo claro:**
| Token | Valor | Uso |
|---|---|---|
| `--bg` | `#FBF4E4` | Fundo da página |
| `--surface` | `#ffffff` | Cards/linhas de item |
| `--text` | `#2A2A2A` | Texto principal |
| `--text-muted` | `#8a8472` | Texto secundário |
| `--accent-mercado` | `#2F8F3B` | Aba ativa (qualquer categoria selecionada) |
| `--accent-mercado-on` | `#ffffff` | Texto sobre a aba ativa |
| `--tab-inactive-bg` | `#EADFC4` | Aba não selecionada |
| `--tab-inactive-text` | `#6b6350` | Texto da aba não selecionada |
| `--price-bg` | `#F2B705` | Fundo do selo de preço |
| `--price-text` | `#221700` | Texto do selo de preço (quase preto, máximo contraste) |
| `--quantity-accent` | `#1f6b28` | Texto da quantidade, em negrito |

**Modo escuro** (mesmos papéis, `@media (prefers-color-scheme: dark)`):
| Token | Valor |
|---|---|
| `--bg` | `#121110` |
| `--surface` | `#1C1B18` |
| `--text` | `#EDEAE0` |
| `--text-muted` | `#8f8b85` |
| `--accent-mercado` | `#3FA34C` |
| `--accent-mercado-on` | `#0a1a0c` |
| `--tab-inactive-bg` | `#242322` |
| `--tab-inactive-text` | `#8f8b85` |
| `--price-bg` | `#F2B705` (igual ao claro — funciona como "placa acesa à noite") |
| `--price-text` | `#221700` (igual ao claro) |
| `--quantity-accent` | `#5FCB6E` |

Troca automática entre os dois modos via `prefers-color-scheme` do sistema operacional — sem botão manual de alternância nesta fase (YAGNI).

## Tipografia

- **Poppins** (peso 600/700) — nomes de item, rótulos, abas. Carregada via `next/font/google`.
- **Space Mono** (peso 700) — exclusiva do selo de preço, em qualquer lugar que mostre valor em R$. Dá o efeito "mostrador de balança/registradora", intencionalmente diferente da fonte dos nomes.

## Padrões de componente

- **Selo de preço:** `background: var(--price-bg)`, `color: var(--price-text)`, `font-family: var(--font-price)`, `border-radius: 10px`, `padding: 7px 12px`, `font-size: 15px`, `font-weight: 700`. Sempre mostra `valorReal` se o item já foi comprado, senão `valorEstimado`.
- **Quantidade:** negrito, cor `var(--quantity-accent)`, ao lado do nome do item — não é mais texto secundário apagado, é informação de destaque.
- **Abas de categoria (mercado/farmácia):** pílula arredondada; a categoria selecionada usa `var(--accent-mercado)` com texto `var(--accent-mercado-on)`; a não selecionada usa `var(--tab-inactive-bg)`/`var(--tab-inactive-text)`. ~~A cor de "ativa" é a mesma não importa qual aba está selecionada (não há uma cor fixa por categoria).~~ **Substituído em `2026-07-22-lista-compras-polimento-visual-design.md`:** Farmácia passou a ter sua própria cor de destaque (`--accent-farmacia`, vermelho), diferente do verde do Mercado — pra dar sinal visual de em qual lista você está.

## Onde isso foi aplicado

Atualizado diretamente no plano de implementação: `E:\Projeto\docs\superpowers\plans\2026-07-19-familia-porte-app-antigo.md` (Tasks 2, 5, 6, 7, 8) — CSS e JSX já refletem esses tokens, prontos pra codar sem precisar reexplicar o design.
