"use client";

import { useState } from "react";
import { capitalize, formatMoney } from "../lib/itemHelpers";
import { corDaCategoria } from "../lib/categoryHelpers";
import { TagChip } from "./TagChip";
import styles from "./ItemRow.module.css";

const JANELA_RECICLAGEM_MS = 5 * 60 * 1000;

export function ItemRow({
  item,
  onToggle,
  onEdit,
  onRemove,
  onReciclar = () => {},
  draggable = false,
  arquivado = false,
  categorias = [],
  tags = []
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState(item.name);
  const [draftQuantity, setDraftQuantity] = useState(String(item.quantity));
  const categoriaInicialValida = categorias.some((categoria) => categoria.slug === item.categoria);
  const [draftCategoria, setDraftCategoria] = useState(categoriaInicialValida ? item.categoria : "");
  const [draftValorEstimado, setDraftValorEstimado] = useState(
    item.valorEstimado === null || item.valorEstimado === undefined ? "" : String(item.valorEstimado)
  );
  const [draftValorReal, setDraftValorReal] = useState(
    item.valorReal === null || item.valorReal === undefined ? "" : String(item.valorReal)
  );
  const [draftTags, setDraftTags] = useState(new Set(Object.keys(item.tags || {})));

  function toggleDraftTag(slug) {
    setDraftTags((atual) => {
      const novo = new Set(atual);
      if (novo.has(slug)) novo.delete(slug);
      else novo.add(slug);
      return novo;
    });
  }

  function handleToggle(event) {
    const checked = event.target.checked;

    if (!checked) {
      const dentroDaJanela = !item.completedAt || Date.now() - item.completedAt < JANELA_RECICLAGEM_MS;

      if (dentroDaJanela) {
        onToggle(item.id, { checked: false });
      } else {
        onReciclar(item);
      }
      return;
    }

    onToggle(item.id, { checked: true });
  }

  const draftCategoriaValida = categorias.some((categoria) => categoria.slug === draftCategoria);

  function handleSaveEdit(event) {
    event.preventDefault();
    // Trava de segurança: não deixa salvar um órfão sem categoria de verdade
    // (o botão já vem desabilitado, isto cobre o submit via Enter).
    if (!draftCategoriaValida) return;
    onEdit(item.id, {
      name: draftName,
      quantity: draftQuantity,
      categoria: draftCategoria,
      valorEstimado: draftValorEstimado,
      valorReal: draftValorReal,
      tags: Object.fromEntries([...draftTags].map((slug) => [slug, true]))
    });
    setIsEditing(false);
  }

  const valorExibido = item.valorReal !== null && item.valorReal !== undefined
    ? item.valorReal
    : item.valorEstimado !== null && item.valorEstimado !== undefined
      ? item.valorEstimado * item.quantity
      : null;
  const valorLabel = formatMoney(valorExibido);
  const cor = corDaCategoria(categorias, item.categoria);

  if (isEditing) {
    const tagsVisiveis = tags.filter(
      (tag) => !tag.categorias || Object.keys(tag.categorias).length === 0 || tag.categorias[draftCategoria]
    );

    return (
      <div className={styles.itemRow}>
        <form onSubmit={handleSaveEdit} className={styles.editForm}>
          <input
            className={`${styles.field} ${styles.fieldName}`}
            value={draftName}
            onChange={(event) => setDraftName(event.target.value)}
            aria-label="Editar nome"
          />
          <input
            className={styles.fieldQuantity}
            type="number"
            min={1}
            max={999}
            value={draftQuantity}
            onChange={(event) => setDraftQuantity(event.target.value)}
            aria-label="Editar quantidade"
          />
          <input
            className={styles.field}
            type="number"
            step="0.01"
            min="0"
            placeholder="Valor estimado (opcional)"
            value={draftValorEstimado}
            onChange={(event) => setDraftValorEstimado(event.target.value)}
            aria-label="Editar valor estimado"
          />
          <div className={styles.editActions}>
            <button
              type="submit"
              className="btn btnPrimary"
              aria-label="Salvar edição"
              disabled={!draftCategoriaValida}
            >
              Salvar
            </button>
            <button
              type="button"
              className="btn btnSecondary"
              aria-label="Cancelar edição"
              onClick={() => setIsEditing(false)}
            >
              Cancelar
            </button>
          </div>

          <div className={styles.categoriaRow}>
            <select
              className={styles.field}
              value={draftCategoria}
              onChange={(event) => setDraftCategoria(event.target.value)}
              aria-label="Editar categoria"
            >
              {!draftCategoriaValida && (
                <option value="" disabled>
                  — escolha uma categoria —
                </option>
              )}
              {categorias.map((categoria) => (
                <option key={categoria.slug} value={categoria.slug}>
                  {categoria.nome}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.valorRealRow}>
            <input
              className={styles.field}
              type="number"
              step="0.01"
              min="0"
              placeholder="Valor real (opcional)"
              value={draftValorReal}
              onChange={(event) => setDraftValorReal(event.target.value)}
              aria-label="Editar valor real"
            />
          </div>

          {tagsVisiveis.length > 0 && (
            <div className={styles.tagsRow}>
              {tagsVisiveis.map((tag) => (
                <TagChip key={tag.slug} tag={tag} selected={draftTags.has(tag.slug)} onToggle={toggleDraftTag} />
              ))}
            </div>
          )}
        </form>
      </div>
    );
  }

  const tagsDoItem = Object.keys(item.tags || {})
    .map((slug) => tags.find((tag) => tag.slug === slug))
    .filter(Boolean);

  return (
    <div
      className={`${styles.itemRow} ${item.checked ? styles.checked : ""}`}
    >
      <div className={styles.rowTop}>
        {draggable && (
          <span className={styles.dragHandle} aria-hidden="true">
            ⠿
          </span>
        )}
        <input
          type="checkbox"
          checked={item.checked}
          onChange={handleToggle}
          disabled={arquivado}
          aria-label={item.checked ? `Desmarcar ${item.name} como comprado` : `Marcar ${item.name} como comprado`}
        />
        <div className={styles.itemCopy}>
          <div className={styles.itemTitle}>{item.name}</div>
          <span className={`${styles.quantity} ${styles["quantity" + capitalize(cor)]}`}>
            {item.quantity} {item.quantity === 1 ? "unidade" : "unidades"}
          </span>
        </div>
        {valorLabel && <span className={styles.priceBadge}>{valorLabel}</span>}
      </div>
      <div className={styles.rowBottom}>
        {tagsDoItem.length > 0 && (
          <div className={styles.tagsDisplay}>
            {tagsDoItem.map((tag) => (
              <TagChip key={tag.slug} tag={tag} somenteExibicao />
            ))}
          </div>
        )}
        <div className={styles.rowActions}>
          <button
            type="button"
            className="btn btnSecondary"
            aria-label={`Editar ${item.name}`}
            onClick={() => setIsEditing(true)}
          >
            Editar
          </button>
          <button
            type="button"
            className="btn btnDanger"
            aria-label={`Remover ${item.name}`}
            onClick={() => onRemove(item.id)}
          >
            Remover
          </button>
        </div>
      </div>
    </div>
  );
}
