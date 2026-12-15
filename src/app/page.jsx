"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getFirebaseDatabase } from "../lib/firebaseConfig";
import { checkListExists } from "../lib/listRepository";
import { slugifyListId, monthKeyFromTime, formatMonthLabel } from "../lib/itemHelpers";
import {
  subscribeToItems,
  addItem,
  updateItemDetails,
  setItemPurchased,
  removeItem,
  reorderItems
} from "../lib/itemsRepository";
import {
  subscribeToCategories,
  ensureDefaultCategories,
  addCategory,
  renameCategory,
  recolorCategory,
  reorderCategories,
  deleteCategoryWithItems
} from "../lib/categoriesRepository";
import { subscribeToTags, addTag, renameTag, deleteTagEverywhere, setTagCategorias } from "../lib/tagsRepository";
import { subscribeToCompras, archiveCompra, updateCompraDetails, removeCompra } from "../lib/comprasRepository";
import { casarItensDaNota } from "../lib/notaFiscalMatching";
import { existeNotaDuplicada, salvarNotaFiscal } from "../lib/notasFiscaisRepository";
import { ItemForm } from "../components/ItemForm";
import { ItemList, SEM_CATEGORIA_TAB } from "../components/ItemList";
import { HistoryList } from "../components/HistoryList";
import { ConnectionStatus } from "../components/ConnectionStatus";
import { ShareLink } from "../components/ShareLink";
import { BottomNav } from "../components/BottomNav";
import { Dashboard } from "../components/Dashboard";
import { MoreMenu } from "../components/MoreMenu";
import { ListaNaoEncontrada } from "../components/ListaNaoEncontrada";
import { RemocoesPendentes } from "../components/RemocoesPendentes";

function ListaDeComprasContent() {
  const searchParams = useSearchParams();
  const rawListId = searchParams.get("list");
  const listId = rawListId ? slugifyListId(rawListId) : null;

  const [items, setItems] = useState([]);
  const [compras, setCompras] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [tags, setTags] = useState([]);
  const [connected, setConnected] = useState(null);
  const [categoriaAtiva, setCategoriaAtiva] = useState("mercado");
  const [tagsFiltro, setTagsFiltro] = useState(new Set());
  const [secaoAtiva, setSecaoAtiva] = useState("listas");
  const [avisoReciclagem, setAvisoReciclagem] = useState(null);
  const [avisoNotaFiscal, setAvisoNotaFiscal] = useState(null);
  const [remocoesPendentes, setRemocoesPendentes] = useState([]);
  const [notaFiscalParaConferencia, setNotaFiscalParaConferencia] = useState(null);
  const idsEmRemocaoRef = useRef(new Set());
  const [status, setStatus] = useState("verificando"); // "verificando" | "encontrada" | "nao-encontrada" | "erro"

  useEffect(() => {
    if (!listId) {
      setStatus("nao-encontrada");
      return;
    }

    let cancelado = false;
    setStatus("verificando");
    const database = getFirebaseDatabase();

    checkListExists(database, listId)
      .then((existe) => {
        if (!cancelado) setStatus(existe ? "encontrada" : "nao-encontrada");
      })
      .catch(() => {
        if (!cancelado) setStatus("erro");
      });

    return () => {
      cancelado = true;
    };
  }, [listId]);

  useEffect(() => {
    if (status !== "encontrada") return;
    const database = getFirebaseDatabase();
    ensureDefaultCategories(database, listId);
  }, [listId, status]);

  useEffect(() => {
    if (status !== "encontrada") return;
    const database = getFirebaseDatabase();

    const unsubscribeItems = subscribeToItems(
      database,
      listId,
      (novosItems) => {
        setItems(novosItems);
        setConnected(true);
      },
      () => setConnected(false)
    );

    const unsubscribeCategories = subscribeToCategories(database, listId, setCategorias);
    const unsubscribeTags = subscribeToTags(database, listId, setTags);
    const unsubscribeCompras = subscribeToCompras(database, listId, setCompras);

    return () => {
      unsubscribeItems();
      unsubscribeCategories();
      unsubscribeTags();
      unsubscribeCompras();
    };
  }, [listId, status]);

  useEffect(() => {
    if (!avisoReciclagem) return;
    const timeout = setTimeout(() => setAvisoReciclagem(null), 4000);
    return () => clearTimeout(timeout);
  }, [avisoReciclagem]);

  useEffect(() => {
    if (!avisoNotaFiscal) return;
    const timeout = setTimeout(() => setAvisoNotaFiscal(null), 4000);
    return () => clearTimeout(timeout);
  }, [avisoNotaFiscal]);

  useEffect(() => {
    if (
      categorias.length > 0 &&
      categoriaAtiva !== SEM_CATEGORIA_TAB &&
      !categorias.some((categoria) => categoria.slug === categoriaAtiva)
    ) {
      setCategoriaAtiva(categorias[0].slug);
    }
  }, [categorias, categoriaAtiva]);

  const database = getFirebaseDatabase();

  const itemCountPorCategoria = items.reduce((contagem, item) => {
    contagem[item.categoria] = (contagem[item.categoria] || 0) + 1;
    return contagem;
  }, {});

  function handleRemoverComDesfazer(itemId) {
    // Clicar duas vezes rápido no mesmo item (antes do Firebase ecoar a
    // remoção de volta e o item sair da tela) chamava isto duas vezes pro
    // mesmo id, criando dois avisos com a mesma key em RemocoesPendentes —
    // o React trava a reconciliação nesse caso (ver "two children with the
    // same key"), o que travava o aviso na tela e fazia Desfazer clonar o
    // item. Este guard por ref é síncrono (não depende de re-render) e
    // garante que o segundo clique, enquanto o primeiro ainda está pendente,
    // não faz nada.
    if (idsEmRemocaoRef.current.has(itemId)) return;
    idsEmRemocaoRef.current.add(itemId);

    const item = items.find((i) => i.id === itemId);
    removeItem(database, listId, itemId);
    if (!item) {
      idsEmRemocaoRef.current.delete(itemId);
      return;
    }
    setRemocoesPendentes((atual) => [...atual, { id: item.id, item, nomeItem: item.name }]);
    setTimeout(() => {
      idsEmRemocaoRef.current.delete(item.id);
      setRemocoesPendentes((atual) => atual.filter((r) => r.id !== item.id));
    }, 4000);
  }

  function handleDesfazer(id) {
    idsEmRemocaoRef.current.delete(id);
    const pendente = remocoesPendentes.find((r) => r.id === id);
    setRemocoesPendentes((atual) => atual.filter((r) => r.id !== id));
    if (!pendente) return;
    const { item } = pendente;
    addItem(database, listId, {
      name: item.name,
      quantity: item.quantity,
      categoria: item.categoria,
      valorEstimado: item.valorEstimado,
      tags: item.tags ?? {}
    }).then((novoId) => {
      if (item.valorReal !== null && item.valorReal !== undefined) {
        updateItemDetails(database, listId, novoId, {
          name: item.name,
          quantity: item.quantity,
          categoria: item.categoria,
          valorEstimado: item.valorEstimado,
          valorReal: item.valorReal,
          tags: item.tags ?? {}
        });
      }
    });
  }

  function handleReciclar(item) {
    // `item` pode chegar com `arquivado` (flag só de renderização, adicionada
    // pelo HistoryList pra decidir qual callback ligar) — não faz sentido
    // gravar isso no registro arquivado, então não repassamos pro repositório.
    const { arquivado, ...itemParaArquivar } = item;
    return archiveCompra(database, listId, itemParaArquivar)
      .then(() => {
        // Só resetamos o item DEPOIS que o arquivamento deu certo — se a linha
        // acima falhar, o item continua marcado e o gasto do mês fica intacto.
        setItemPurchased(database, listId, item.id, { checked: false, valorReal: null });
        setAvisoReciclagem(
          `${item.name} voltou pra lista — compra de ${formatMonthLabel(monthKeyFromTime(item.completedAt))} salva no histórico`
        );
      })
      .catch(() => {
        setAvisoReciclagem("Não consegui salvar no histórico — tente de novo");
      });
  }

  function handleNotaParseada(nota) {
    // `historico` pro casamento da nota mistura itens comprados ainda abertos
    // na lista ativa (checked: true, `arquivado: false`) com compras já
    // arquivadas (`arquivado: true`) — a flag é o que ConferenciaNotaFiscal
    // usa pra saber, ao trocar a correspondência escolhida, se o match é um
    // item (itemsRepository) ou uma compra arquivada (comprasRepository).
    const historico = [
      ...items.filter((item) => item.checked).map((item) => ({ ...item, arquivado: false })),
      ...compras.map((compra) => ({ ...compra, arquivado: true }))
    ];
    const correspondencias = casarItensDaNota(nota.itens, historico, nota.emissao);
    setNotaFiscalParaConferencia({ nota, correspondencias, historico });
  }

  async function handleConfirmarNotaFiscal(nota, { categoriaDaNota, decisoesPorItem }) {
    try {
      const duplicada = await existeNotaDuplicada(database, listId, {
        cnpj: nota.estabelecimento ? nota.estabelecimento.cnpj : null,
        emissao: nota.emissao,
        valorTotalDeclarado: nota.valorTotalDeclarado
      });

      // `window.confirm` bloqueia (é síncrono) até a família responder — não dá
      // pra confirmar de novo, por engano, sem decidir isso primeiro.
      if (duplicada && !window.confirm("Essa nota já foi registrada antes. Salvar mesmo assim?")) {
        return;
      }

      await salvarNotaFiscal(database, listId, {
        estabelecimento: nota.estabelecimento,
        emissao: nota.emissao,
        itens: nota.itens,
        valorTotalDeclarado: nota.valorTotalDeclarado,
        valorPago: nota.valorPago,
        categoriaDaNota,
        decisoesPorItem
      });

      setNotaFiscalParaConferencia(null);
    } catch {
      // Não limpamos `notaFiscalParaConferencia` aqui -- a família continua
      // na tela de conferência e pode tentar de novo, em vez de perder a
      // nota já conferida e ter que colar tudo outra vez.
      setAvisoNotaFiscal("Não consegui salvar a nota — tente de novo.");
    }
  }

  if (status === "verificando") {
    return <p>Carregando...</p>;
  }

  if (status === "nao-encontrada") {
    return <ListaNaoEncontrada />;
  }

  if (status === "erro") {
    return <p role="alert">Não consegui verificar essa lista agora. Confira sua conexão e recarregue a página.</p>;
  }

  return (
    <main className="app">
      <header>
        <h1>Lista compartilhada</h1>
        <p>Todo mundo com o mesmo link vê e edita os itens em tempo real.</p>
        <ConnectionStatus connected={connected} />
      </header>

      {secaoAtiva === "listas" && (
        <>
          <ItemForm
            categoriaAtiva={categoriaAtiva}
            categorias={categorias}
            tags={tags}
            onSubmit={(details) => addItem(database, listId, { ...details, categoria: categoriaAtiva })}
          />

          <ShareLink url={typeof window !== "undefined" ? window.location.href : ""} />

          <ItemList
            items={items}
            categorias={categorias}
            categoriaAtiva={categoriaAtiva}
            onCategoriaChange={setCategoriaAtiva}
            tags={tags}
            tagsFiltro={tagsFiltro}
            onTagsFiltroChange={setTagsFiltro}
            onToggle={(itemId, patch) => setItemPurchased(database, listId, itemId, patch)}
            onEdit={(itemId, details) => updateItemDetails(database, listId, itemId, details)}
            onRemove={handleRemoverComDesfazer}
            onReorder={(itemIds) => reorderItems(database, listId, itemIds)}
          />

          <HistoryList
            items={items}
            compras={compras}
            categorias={categorias}
            categoriaAtiva={categoriaAtiva}
            tagsFiltro={tagsFiltro}
            tags={tags}
            onToggle={(itemId, patch) => setItemPurchased(database, listId, itemId, patch)}
            onEdit={(itemId, details) => updateItemDetails(database, listId, itemId, details)}
            onRemove={(itemId) => removeItem(database, listId, itemId)}
            onEditCompra={(compraId, details) => updateCompraDetails(database, listId, compraId, details)}
            onRemoveCompra={(compraId) => removeCompra(database, listId, compraId)}
            onReciclar={handleReciclar}
          />
        </>
      )}

      {secaoAtiva === "dashboard" && <Dashboard items={items} compras={compras} categorias={categorias} />}

      {secaoAtiva === "mais" && (
        <MoreMenu
          categorias={categorias}
          itemCountPorCategoria={itemCountPorCategoria}
          onAddCategory={({ nome, cor }) =>
            addCategory(database, listId, { nome, cor, categoriasExistentes: categorias })
          }
          onRenameCategory={(slug, nome) => renameCategory(database, listId, slug, nome)}
          onRecolorCategory={(slug, cor) => recolorCategory(database, listId, slug, cor)}
          onReorderCategories={(slugs) => reorderCategories(database, listId, slugs)}
          onDeleteCategory={(slug) => deleteCategoryWithItems(database, listId, slug)}
          tags={tags}
          onAddTag={({ nome, categorias }) => addTag(database, listId, { nome, categorias, tagsExistentes: tags })}
          onRenameTag={(slug, nome) => renameTag(database, listId, slug, nome)}
          onDeleteTag={(slug) => deleteTagEverywhere(database, listId, slug)}
          onSetTagCategorias={(slug, categorias) => setTagCategorias(database, listId, slug, categorias)}
          notaFiscalParaConferencia={notaFiscalParaConferencia}
          onNotaParseada={handleNotaParseada}
          onConfirmarNotaFiscal={(payload) => handleConfirmarNotaFiscal(notaFiscalParaConferencia.nota, payload)}
          onCancelarNotaFiscal={() => setNotaFiscalParaConferencia(null)}
        />
      )}

      <div className="avisosFixos">
        <RemocoesPendentes remocoes={remocoesPendentes} onDesfazer={handleDesfazer} />

        {avisoReciclagem && (
          <div
            role="status"
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              background: "var(--surface)",
              color: "var(--text)",
              fontFamily: "var(--font-display)",
              fontSize: 13
            }}
          >
            {avisoReciclagem}
          </div>
        )}

        {avisoNotaFiscal && (
          <div
            role="status"
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              background: "var(--surface)",
              color: "var(--text)",
              fontFamily: "var(--font-display)",
              fontSize: 13
            }}
          >
            {avisoNotaFiscal}
          </div>
        )}
      </div>

      <BottomNav secaoAtiva={secaoAtiva} onSecaoChange={setSecaoAtiva} />
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p>Carregando...</p>}>
      <ListaDeComprasContent />
    </Suspense>
  );
}
