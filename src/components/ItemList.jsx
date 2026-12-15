"use client";

import { useState, useEffect } from "react";
import { AnimatePresence, motion, MotionConfig, Reorder } from "framer-motion";
import { capitalize } from "../lib/itemHelpers";
import { ItemRow } from "./ItemRow";
import { TagChip } from "./TagChip";
import styles from "./ItemList.module.css";

export function mesclarOrdemCompleta(itensCompletos, novaOrdemVisivel) {
  const idsVisiveis = new Set(novaOrdemVisivel.map((item) => item.id));
  const fila = [...novaOrdemVisivel];
  return itensCompletos.map((item) => (idsVisiveis.has(item.id) ? fila.shift() : item));
}

export const SEM_CATEGORIA_TAB = "__sem-categoria__";

export function ItemList({
  items,
  categorias = [],
  categoriaAtiva,
  onCategoriaChange,
  tags = [],
  tagsFiltro = new Set(),
  onTagsFiltroChange = () => {},
  onToggle,
  onEdit,
  onRemove,
  onReorder
}) {
  const [ordenacao, setOrdenacao] = useState("recent");
  const [customOrder, setCustomOrder] = useState([]);

  const itensAbertos = items.filter((item) => !item.checked);
  const itensSemCategoria = itensAbertos.filter(
    (item) => !categorias.some((categoria) => categoria.slug === item.categoria)
  );
  const itensDaAba =
    categoriaAtiva === SEM_CATEGORIA_TAB
      ? itensSemCategoria
      : itensAbertos.filter((item) => item.categoria === categoriaAtiva);

  const tagsEmUso = tags.filter((tag) => itensDaAba.some((item) => item.tags && item.tags[tag.slug]));
  const tagsEmUsoChave = tagsEmUso
    .map((tag) => tag.slug)
    .sort()
    .join(",");

  const itensFiltrados = itensDaAba.filter((item) =>
    [...tagsFiltro].every((slug) => item.tags && item.tags[slug])
  );

  const itensOrdenados = [...itensFiltrados].sort((a, b) => {
    if (ordenacao === "alpha") {
      return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
    }
    if (ordenacao === "custom") {
      const ordemA = a.ordem ?? Number.MAX_SAFE_INTEGER;
      const ordemB = b.ordem ?? Number.MAX_SAFE_INTEGER;
      if (ordemA !== ordemB) return ordemA - ordemB;
      return b.createdAt - a.createdAt;
    }
    return b.createdAt - a.createdAt;
  });

  const itensDaAbaOrdenadosCompletos = [...itensDaAba].sort((a, b) => {
    const ordemA = a.ordem ?? Number.MAX_SAFE_INTEGER;
    const ordemB = b.ordem ?? Number.MAX_SAFE_INTEGER;
    if (ordemA !== ordemB) return ordemA - ordemB;
    return b.createdAt - a.createdAt;
  });

  useEffect(() => {
    if (ordenacao === "custom") {
      setCustomOrder(itensOrdenados);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, categoriaAtiva, ordenacao, tagsFiltro]);

  useEffect(() => {
    onTagsFiltroChange(new Set());
  }, [categoriaAtiva, onTagsFiltroChange]);

  useEffect(() => {
    onTagsFiltroChange((atual) => {
      const slugsEmUso = new Set(tagsEmUsoChave ? tagsEmUsoChave.split(",") : []);
      const podada = new Set([...atual].filter((slug) => slugsEmUso.has(slug)));
      return podada.size === atual.size ? atual : podada;
    });
  }, [tagsEmUsoChave, onTagsFiltroChange]);

  function toggleTagFiltro(slug) {
    onTagsFiltroChange((atual) => {
      const novo = new Set(atual);
      if (novo.has(slug)) novo.delete(slug);
      else novo.add(slug);
      return novo;
    });
  }

  return (
    <MotionConfig reducedMotion="user">
    <section>
      <div role="tablist" className={styles.tabs}>
        {categorias.map((categoria) => (
          <button
            key={categoria.slug}
            role="tab"
            aria-selected={categoriaAtiva === categoria.slug}
            className={
              categoriaAtiva === categoria.slug ? styles["tabActive" + capitalize(categoria.cor)] : styles.tab
            }
            onClick={() => onCategoriaChange(categoria.slug)}
          >
            {categoria.nome}
          </button>
        ))}
        {itensSemCategoria.length > 0 && (
          <button
            key={SEM_CATEGORIA_TAB}
            role="tab"
            aria-selected={categoriaAtiva === SEM_CATEGORIA_TAB}
            className={categoriaAtiva === SEM_CATEGORIA_TAB ? styles.tabAtivaSemCategoria : styles.tabSemCategoria}
            onClick={() => onCategoriaChange(SEM_CATEGORIA_TAB)}
          >
            Sem categoria
          </button>
        )}
      </div>

      {tagsEmUso.length > 0 && (
        <div className={styles.tagsFiltro}>
          {tagsEmUso.map((tag) => (
            <TagChip key={tag.slug} tag={tag} selected={tagsFiltro.has(tag.slug)} onToggle={toggleTagFiltro} />
          ))}
        </div>
      )}

      <label>
        Ordenar
        <select className="field" value={ordenacao} onChange={(event) => setOrdenacao(event.target.value)}>
          <option value="recent">Recentemente adicionados</option>
          <option value="alpha">Ordem alfabética</option>
          <option value="custom">Minha ordem</option>
        </select>
      </label>

      <motion.div
        key={categoriaAtiva}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.15 }}
      >
      {itensOrdenados.length === 0 ? (
        <div className={styles.emptyState}>
          <strong>Nenhum item aberto nessa aba</strong>
        </div>
      ) : ordenacao === "custom" ? (
        <Reorder.Group
          as="ul"
          axis="y"
          values={customOrder}
          onReorder={setCustomOrder}
          className={styles.itemList}
        >
          {customOrder.map((item) => (
            <Reorder.Item
              key={item.id}
              value={item}
              as="li"
              onDragEnd={() => {
                const ordemCompleta = mesclarOrdemCompleta(itensDaAbaOrdenadosCompletos, customOrder);
                onReorder(ordemCompleta.map((entry) => entry.id));
              }}
            >
              <ItemRow
                item={item}
                categorias={categorias}
                tags={tags}
                draggable
                onToggle={onToggle}
                onEdit={onEdit}
                onRemove={onRemove}
              />
            </Reorder.Item>
          ))}
        </Reorder.Group>
      ) : (
        <ul className={styles.itemList}>
          <AnimatePresence initial={false}>
            {itensOrdenados.map((item) => (
              <motion.li
                key={item.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.18 }}
              >
                <ItemRow
                  item={item}
                  categorias={categorias}
                  tags={tags}
                  draggable={false}
                  onToggle={onToggle}
                  onEdit={onEdit}
                  onRemove={onRemove}
                />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      </motion.div>
    </section>
    </MotionConfig>
  );
}
