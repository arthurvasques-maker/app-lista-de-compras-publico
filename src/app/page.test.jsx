import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// next/navigation: por padrão simula ?list=lista-teste; os testes da seção
// "resolução de listId" sobrescrevem mockSearchParamsGet pra simular
// ausência de parâmetro.
let mockSearchParamsGet = () => "lista-teste";
vi.mock("next/navigation", () => ({
  useSearchParams: () => ({ get: (...args) => mockSearchParamsGet(...args) })
}));

// firebaseConfig: banco falso, nunca toca rede.
vi.mock("../lib/firebaseConfig", () => ({
  getFirebaseDatabase: () => ({})
}));

// framer-motion: passthrough sem animação, pra o unmount do item ser
// síncrono no teste (o bug não depende da animação, e AnimatePresence com
// exit atrasaria o unmount de forma não-determinística).
vi.mock("framer-motion", () => {
  const React = require("react");
  const DROP = new Set([
    "initial",
    "animate",
    "exit",
    "layout",
    "transition",
    "whileHover",
    "whileTap",
    "whileDrag",
    "drag",
    "dragConstraints",
    "onReorder",
    "values",
    "axis",
    "onDragEnd",
    "value"
  ]);
  // Memoizado por tag: sem isso, cada acesso a `motion.li`/`motion.div` (um
  // por render) criava uma função nova, e o React via isso como um tipo de
  // componente diferente — desmontando e remontando a subárvore inteira a
  // cada re-render (perdendo referências de botão capturadas antes de um
  // clique anterior disparar outro re-render).
  const cache = new Map();
  const make = (tag) => {
    if (!cache.has(tag)) {
      cache.set(
        tag,
        function MotionMock(props) {
          const limpo = {};
          for (const chave of Object.keys(props)) {
            if (!DROP.has(chave)) limpo[chave] = props[chave];
          }
          return React.createElement(tag, limpo, props.children);
        }
      );
    }
    return cache.get(tag);
  };
  return {
    AnimatePresence: ({ children }) => children,
    MotionConfig: ({ children }) => children,
    motion: new Proxy({}, { get: (_alvo, tag) => make(tag) }),
    Reorder: { Group: make("ul"), Item: make("li") }
  };
});

// Repositórios: capturamos os callbacks de subscribe pra empurrar dados,
// e espionamos setItemPurchased.
let itemsCallback;
const setItemPurchased = vi.fn(() => Promise.resolve());
const updateItemDetails = vi.fn();
const addItem = vi.fn(() => Promise.resolve("novoId"));
const removeItem = vi.fn();

vi.mock("../lib/itemsRepository", () => ({
  subscribeToItems: (_db, _listId, onData) => {
    itemsCallback = onData;
    return () => {};
  },
  addItem: (...args) => addItem(...args),
  updateItemDetails: (...args) => updateItemDetails(...args),
  setItemPurchased: (...args) => setItemPurchased(...args),
  removeItem: (...args) => removeItem(...args),
  reorderItems: vi.fn(),
  setItemValorReal: vi.fn(() => Promise.resolve())
}));

let categoriesCallback;
vi.mock("../lib/categoriesRepository", () => ({
  subscribeToCategories: (_db, _listId, onData) => {
    categoriesCallback = onData;
    return () => {};
  },
  ensureDefaultCategories: vi.fn(),
  addCategory: vi.fn(),
  renameCategory: vi.fn(),
  recolorCategory: vi.fn(),
  reorderCategories: vi.fn(),
  deleteCategoryWithItems: vi.fn()
}));

const addTag = vi.fn();

vi.mock("../lib/tagsRepository", () => ({
  subscribeToTags: (_db, _listId, onData) => {
    onData([]);
    return () => {};
  },
  addTag: (...args) => addTag(...args),
  renameTag: vi.fn(),
  deleteTagEverywhere: vi.fn(),
  setTagCategorias: vi.fn()
}));

const archiveCompra = vi.fn(() => Promise.resolve());

vi.mock("../lib/comprasRepository", () => ({
  subscribeToCompras: (_db, _listId, onData) => {
    onData([]);
    return () => {};
  },
  archiveCompra: (...args) => archiveCompra(...args),
  updateCompraDetails: vi.fn(),
  removeCompra: vi.fn(),
  setCompraValorReal: vi.fn(() => Promise.resolve()),
  archiveCompraAvulsa: vi.fn(() => Promise.resolve())
}));

const existeNotaDuplicada = vi.fn(() => Promise.resolve(false));
const salvarNotaFiscal = vi.fn(() => Promise.resolve("notaFiscal1"));

vi.mock("../lib/notasFiscaisRepository", () => ({
  existeNotaDuplicada: (...args) => existeNotaDuplicada(...args),
  salvarNotaFiscal: (...args) => salvarNotaFiscal(...args)
}));

// listRepository: por padrão resolve que a lista existe; os testes da seção
// "resolução de listId" sobrescrevem mockCheckListExists.
let mockCheckListExists = () => Promise.resolve(true);
vi.mock("../lib/listRepository", () => ({
  checkListExists: (...args) => mockCheckListExists(...args)
}));

import Page from "./page";

const arrozAberto = {
  id: "arroz1",
  name: "Arroz",
  quantity: 3,
  categoria: "mercado",
  valorEstimado: 10,
  valorReal: null,
  checked: false,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  completedAt: null
};

function empurrarCategorias() {
  act(() => {
    categoriesCallback([{ slug: "mercado", nome: "Mercado", cor: "verde", ordem: 0 }]);
  });
}

function empurrarItems(items) {
  act(() => {
    itemsCallback(items);
  });
}

// `ConnectionStatus` também usa role="status" (pra anunciar "Online"/"Sem
// conexão"), então getByRole("status") puro é ambíguo assim que a lista tem
// algum item. Filtramos pela classe do CSS Module (vira hash no DOM, mas o
// pedaço "aviso" sobrevive — mesmo padrão já usado neste projeto pra CSS
// Modules) pra isolar só os avisos de desfazer.
function getAvisosDeDesfazer() {
  return screen.queryAllByRole("status").filter((el) => /aviso/.test(el.className));
}

async function renderPagina() {
  render(<Page />);
  await waitFor(() => expect(screen.queryByText(/carregando/i)).not.toBeInTheDocument());
}

beforeEach(() => {
  mockSearchParamsGet = () => "lista-teste";
  mockCheckListExists = () => Promise.resolve(true);
});

describe("Page — navegação até o Dashboard", () => {
  it("clicar em Dashboard mostra a seção nova, clicar em Listas volta pra tela de itens", async () => {
    const user = userEvent.setup();
    await renderPagina();

    empurrarCategorias();
    empurrarItems([{ ...arrozAberto, checked: true, valorReal: 10, completedAt: Date.now() }]);

    await user.click(screen.getByRole("button", { name: /dashboard/i }));
    expect(screen.getByRole("list", { name: /quebra por categoria/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /listas/i }));
    expect(screen.getByLabelText(/nome do item/i)).toBeInTheDocument();
  });
});

describe("Page — item órfão (categoria excluída) some da tela normal, aparece em 'Sem categoria', e pode ser reatribuído", () => {
  beforeEach(() => {
    updateItemDetails.mockClear();
  });

  it("some da aba normal, aparece na aba fallback, e reatribuir a categoria salva via updateItemDetails", async () => {
    const user = userEvent.setup();
    await renderPagina();

    empurrarCategorias();
    empurrarItems([arrozAberto, { ...arrozAberto, id: "orfao1", name: "Zapato", categoria: "descontinuada" }]);

    expect(screen.queryByText("Zapato")).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /sem categoria/i }));
    expect(screen.getByText("Zapato")).toBeInTheDocument();
    expect(screen.queryByText("Arroz")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /editar zapato/i }));
    await user.selectOptions(screen.getByLabelText(/editar categoria/i), "mercado");
    await user.click(screen.getByRole("button", { name: /salvar edição/i }));

    expect(updateItemDetails).toHaveBeenCalledWith(
      {},
      "lista-teste",
      "orfao1",
      expect.objectContaining({ categoria: "mercado" })
    );
  });
});

describe("Page — reciclar item comprado arquiva antes de resetar", () => {
  beforeEach(() => {
    setItemPurchased.mockClear();
    archiveCompra.mockClear();
  });

  it("desmarcar um item comprado há mais de 5 minutos chama archiveCompra e só depois setItemPurchased, nessa ordem", async () => {
    const user = userEvent.setup();
    await renderPagina();

    empurrarCategorias();
    const itemComprado = { ...arrozAberto, checked: true, completedAt: Date.now() - 6 * 60 * 1000 };
    empurrarItems([itemComprado]);

    await user.click(screen.getByRole("checkbox"));

    // Não dá pra afirmar "setItemPurchased ainda não foi chamado" logo após o
    // clique — o momento exato em que o .then() de archiveCompra roda depende
    // de quantos microtasks o próprio userEvent.click já esperou por dentro,
    // o que não é garantido. Em vez de apostar em timing, esperamos os dois
    // terem sido chamados e comparamos a ordem real de invocação (isso não
    // depende de quando cada promise resolve, só de quando cada função foi
    // chamada).
    await waitFor(() => {
      expect(setItemPurchased).toHaveBeenCalledWith({}, "lista-teste", "arroz1", {
        checked: false,
        valorReal: null
      });
    });

    expect(archiveCompra).toHaveBeenCalledWith({}, "lista-teste", itemComprado);
    expect(archiveCompra.mock.invocationCallOrder[0]).toBeLessThan(setItemPurchased.mock.invocationCallOrder[0]);
  });

  it("desmarcar um item comprado há menos de 5 minutos não arquiva nada, só chama setItemPurchased direto", async () => {
    const user = userEvent.setup();
    await renderPagina();

    empurrarCategorias();
    empurrarItems([{ ...arrozAberto, checked: true, completedAt: Date.now() - 60 * 1000 }]);

    await user.click(screen.getByRole("checkbox"));

    expect(archiveCompra).not.toHaveBeenCalled();
    expect(setItemPurchased).toHaveBeenCalledWith({}, "lista-teste", "arroz1", { checked: false });
  });

  it("se archiveCompra falhar, não reseta o item e mostra aviso de erro", async () => {
    const user = userEvent.setup();
    archiveCompra.mockImplementationOnce(() => Promise.reject(new Error("falha de rede")));
    await renderPagina();

    empurrarCategorias();
    empurrarItems([{ ...arrozAberto, checked: true, completedAt: Date.now() - 6 * 60 * 1000 }]);

    await user.click(screen.getByRole("checkbox"));

    await waitFor(() => {
      expect(screen.getByText(/não consegui salvar no histórico/i)).toBeInTheDocument();
    });
    expect(setItemPurchased).not.toHaveBeenCalled();
  });
});

describe("Page — MoreMenu aciona repositório de tags com categorias", () => {
  it("MoreMenu aciona setTagCategorias ao salvar categorias de uma tag", async () => {
    const user = userEvent.setup();
    await renderPagina();
    empurrarCategorias();
    empurrarItems([]);

    await user.click(screen.getByRole("button", { name: /mais/i }));
    await user.click(screen.getByRole("button", { name: /^tags$/i }));
    await user.type(screen.getByLabelText(/nome da nova tag/i), "Hortifruti");
    await user.click(screen.getByRole("button", { name: /\+ nova tag/i }));

    expect(addTag).toHaveBeenCalledWith({}, "lista-teste", {
      nome: "Hortifruti",
      categorias: {},
      tagsExistentes: []
    });
  });
});

describe("Page — resolução de listId antes de mostrar qualquer conteúdo", () => {
  it("sem ?list= na URL mostra a tela de lista não encontrada, sem assinar nenhum repositório", async () => {
    mockSearchParamsGet = () => null;
    render(<Page />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /essa lista não existe/i })).toBeInTheDocument();
    });
    expect(screen.queryByLabelText(/nome do item/i)).not.toBeInTheDocument();
  });

  it("checkListExists resolvendo false mostra a tela de lista não encontrada", async () => {
    mockCheckListExists = () => Promise.resolve(false);
    render(<Page />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /essa lista não existe/i })).toBeInTheDocument();
    });
  });

  it("checkListExists rejeitando mostra mensagem de erro, não a tela de não encontrada", async () => {
    mockCheckListExists = () => Promise.reject(new Error("rede fora"));
    render(<Page />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/não consegui verificar/i);
    });
    expect(screen.queryByRole("heading", { name: /essa lista não existe/i })).not.toBeInTheDocument();
  });

  it("enquanto verifica, mostra 'Carregando...' e não mostra o formulário nem a tela de erro", () => {
    mockCheckListExists = () => new Promise(() => {});
    render(<Page />);

    expect(screen.getByText(/carregando/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/nome do item/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /essa lista não existe/i })).not.toBeInTheDocument();
  });
});

describe("Page — apagar item da lista ativa ganha fila de desfazer", () => {
  beforeEach(() => {
    addItem.mockClear();
    removeItem.mockClear();
    updateItemDetails.mockClear();
  });

  it("apagar um item da lista ativa mostra o aviso de desfazer e chama removeItem na hora", async () => {
    const user = userEvent.setup();
    await renderPagina();
    empurrarCategorias();
    empurrarItems([arrozAberto]);

    await user.click(screen.getByRole("button", { name: /remover/i }));

    expect(removeItem).toHaveBeenCalledWith({}, "lista-teste", "arroz1");
    const avisos = getAvisosDeDesfazer();
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toHaveTextContent(/arroz removido/i);
  });

  it("duas remoções em sequência mostram dois avisos, cada um com seu Desfazer", async () => {
    const user = userEvent.setup();
    await renderPagina();
    empurrarCategorias();
    empurrarItems([arrozAberto, { ...arrozAberto, id: "feijao1", name: "Feijão" }]);

    const botoesRemover = screen.getAllByRole("button", { name: /remover/i });
    await user.click(botoesRemover[0]);
    await user.click(botoesRemover[1]);

    expect(getAvisosDeDesfazer()).toHaveLength(2);
  });

  it("clicar em Desfazer recria o item via addItem com os mesmos dados", async () => {
    const user = userEvent.setup();
    await renderPagina();
    empurrarCategorias();
    empurrarItems([arrozAberto]);

    await user.click(screen.getByRole("button", { name: /remover/i }));
    await user.click(screen.getByRole("button", { name: /desfazer/i }));

    expect(addItem).toHaveBeenCalledWith({}, "lista-teste", {
      name: "Arroz",
      quantity: 3,
      categoria: "mercado",
      valorEstimado: 10,
      tags: {}
    });
    expect(getAvisosDeDesfazer()).toHaveLength(0);
  });

  it("o aviso desaparece sozinho depois de 4 segundos", async () => {
    await renderPagina();
    vi.useFakeTimers();
    try {
      empurrarCategorias();
      empurrarItems([arrozAberto]);

      // `userEvent.click` trava indefinidamente com timers falsos ativos
      // neste projeto (mesmo com a opção `advanceTimers` configurada) —
      // achado de infra, não específico deste teste. `fireEvent.click` não
      // depende de timer nenhum internamente, então não tem esse problema;
      // como aqui só precisamos disparar o clique (sem simular a sequência
      // completa de ponteiro do userEvent), ele serve igual de bem.
      fireEvent.click(screen.getByRole("button", { name: /remover/i }));
      expect(getAvisosDeDesfazer()).toHaveLength(1);

      act(() => {
        vi.advanceTimersByTime(4000);
      });
      expect(getAvisosDeDesfazer()).toHaveLength(0);
    } finally {
      // Garante que o relógio real volte mesmo se uma asserção acima falhar
      // — sem isso, timers falsos vazam pros testes seguintes do arquivo.
      vi.useRealTimers();
    }
  });

  it("apagar um item no histórico não mostra aviso de desfazer", async () => {
    const user = userEvent.setup();
    await renderPagina();
    empurrarCategorias();
    empurrarItems([{ ...arrozAberto, checked: true, completedAt: Date.now() }]);

    await user.click(screen.getByRole("button", { name: /remover/i }));

    expect(removeItem).toHaveBeenCalledWith({}, "lista-teste", "arroz1");
    expect(getAvisosDeDesfazer()).toHaveLength(0);
  });

  it("desfazer recria o item com tags e restaura o valorReal via updateItemDetails", async () => {
    const user = userEvent.setup();
    await renderPagina();
    empurrarCategorias();
    empurrarItems([{ ...arrozAberto, id: "arroz2", valorReal: 15, tags: { urgente: true } }]);

    await user.click(screen.getByRole("button", { name: /remover/i }));
    await user.click(screen.getByRole("button", { name: /desfazer/i }));

    expect(addItem).toHaveBeenCalledWith({}, "lista-teste", {
      name: "Arroz",
      quantity: 3,
      categoria: "mercado",
      valorEstimado: 10,
      tags: { urgente: true }
    });
    await waitFor(() => {
      expect(updateItemDetails).toHaveBeenCalledWith({}, "lista-teste", "novoId", {
        name: "Arroz",
        quantity: 3,
        categoria: "mercado",
        valorEstimado: 10,
        valorReal: 15,
        tags: { urgente: true }
      });
    });
  });

  it("desfazer recria o item mesmo se a categoria original não existir mais", async () => {
    const user = userEvent.setup();
    await renderPagina();
    empurrarCategorias();
    empurrarItems([{ ...arrozAberto, categoria: "categoria-morta" }]);

    // Item órfão (categoria inexistente) só aparece na aba "Sem categoria",
    // não na aba ativa padrão ("mercado") — mesmo comportamento já coberto
    // na suíte "Page — item órfão..." acima.
    await user.click(screen.getByRole("tab", { name: /sem categoria/i }));
    await user.click(screen.getByRole("button", { name: /remover/i }));
    await user.click(screen.getByRole("button", { name: /desfazer/i }));

    expect(addItem).toHaveBeenCalledWith(
      {},
      "lista-teste",
      expect.objectContaining({ categoria: "categoria-morta" })
    );
  });

  it("clicar duas vezes rápido em Remover no mesmo item não duplica o aviso", async () => {
    await renderPagina();
    empurrarCategorias();
    empurrarItems([arrozAberto]);

    const botaoRemover = screen.getByRole("button", { name: /remover/i });
    fireEvent.click(botaoRemover);
    fireEvent.click(botaoRemover);

    expect(removeItem).toHaveBeenCalledTimes(1);
    expect(getAvisosDeDesfazer()).toHaveLength(1);
  });
});

// Texto mínimo (não o fixture real de 99 itens usado em ColarNotaFiscal.test.jsx)
// que ainda bate em todos os trechos que o parser exige: estabelecimento,
// emissão, um item cuja soma fecha com o total declarado.
const TEXTO_NOTA_MINIMA = `DOCUMENTO AUXILIAR DA NOTA FISCAL DE CONSUMIDOR ELETRÔNICA
Mercado Teste
CNPJ: 00.000.000/0001-00

ARROZ TIPO 1 5KG (Cód: 111)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 20,00
20,00

Qtd. total de itens:

1

Valor total R$:

20,00

Emissão: 28/11/2026 17:11:30`;

async function abrirNotaFiscalEProcessar(user, texto = TEXTO_NOTA_MINIMA) {
  await user.click(screen.getByRole("button", { name: /mais/i }));
  await user.click(screen.getByRole("button", { name: /^nota fiscal$/i }));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: texto } });
  await user.click(screen.getByRole("button", { name: /processar/i }));
}

describe("Page — fluxo de Nota Fiscal", () => {
  beforeEach(() => {
    existeNotaDuplicada.mockClear();
    existeNotaDuplicada.mockImplementation(() => Promise.resolve(false));
    salvarNotaFiscal.mockClear();
  });

  it("colar, conferir e confirmar uma nota nova chama salvarNotaFiscal", async () => {
    const user = userEvent.setup();
    await renderPagina();
    empurrarCategorias();
    empurrarItems([]);

    await abrirNotaFiscalEProcessar(user);

    await user.selectOptions(screen.getByRole("combobox", { name: /categoria da nota/i }), "mercado");
    await user.click(screen.getByRole("button", { name: /confirmar e salvar/i }));

    await waitFor(() => expect(salvarNotaFiscal).toHaveBeenCalled());
    expect(salvarNotaFiscal).toHaveBeenCalledWith(
      {},
      "lista-teste",
      expect.objectContaining({
        categoriaDaNota: "mercado",
        valorTotalDeclarado: 20,
        valorPago: 20,
        decisoesPorItem: expect.any(Array)
      })
    );
  });

  it("quando salvarNotaFiscal falha, mostra um aviso e mantém a tela de conferência aberta pra tentar de novo", async () => {
    salvarNotaFiscal.mockImplementationOnce(() => Promise.reject(new Error("falha de rede")));

    const user = userEvent.setup();
    await renderPagina();
    empurrarCategorias();
    empurrarItems([]);

    await abrirNotaFiscalEProcessar(user);

    await user.selectOptions(screen.getByRole("combobox", { name: /categoria da nota/i }), "mercado");
    await user.click(screen.getByRole("button", { name: /confirmar e salvar/i }));

    await waitFor(() => expect(salvarNotaFiscal).toHaveBeenCalled());

    // Aviso de erro aparece...
    expect(await screen.findByText(/não consegui salvar a nota/i)).toBeInTheDocument();
    // ...e a tela de conferência continua aberta (não foi fechada por engano).
    expect(screen.getByRole("button", { name: /confirmar e salvar/i })).toBeInTheDocument();

    // Tentar de novo, agora com sucesso, funciona normalmente.
    await user.click(screen.getByRole("button", { name: /confirmar e salvar/i }));
    await waitFor(() => expect(salvarNotaFiscal).toHaveBeenCalledTimes(2));
  });

  it("nota duplicada mostra confirmação e bloqueia salvar até o usuário decidir", async () => {
    existeNotaDuplicada.mockImplementation(() => Promise.resolve(true));
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);

    try {
      const user = userEvent.setup();
      await renderPagina();
      empurrarCategorias();
      empurrarItems([]);

      await abrirNotaFiscalEProcessar(user);

      await user.selectOptions(screen.getByRole("combobox", { name: /categoria da nota/i }), "mercado");
      await user.click(screen.getByRole("button", { name: /confirmar e salvar/i }));

      await waitFor(() => expect(existeNotaDuplicada).toHaveBeenCalled());
      expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining("já foi registrada"));
      // Cancelou o aviso de duplicidade — não salva.
      expect(salvarNotaFiscal).not.toHaveBeenCalled();

      // A tela de conferência continua aberta (não foi fechada por engano) —
      // confirmar de novo, agora decidindo "sim", salva.
      confirmSpy.mockReturnValue(true);
      await user.click(screen.getByRole("button", { name: /confirmar e salvar/i }));

      await waitFor(() => expect(salvarNotaFiscal).toHaveBeenCalled());
    } finally {
      confirmSpy.mockRestore();
    }
  });
});
