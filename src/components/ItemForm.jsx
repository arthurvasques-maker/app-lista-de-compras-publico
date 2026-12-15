"use client";

import { useState } from "react";
import { capitalize } from "../lib/itemHelpers";
import { corDaCategoria } from "../lib/categoryHelpers";
import { TagChip } from "./TagChip";
import styles from "./ItemForm.module.css";

export function ItemForm({ onSubmit, categoriaAtiva, categorias = [], tags = [] }) {
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [valorEstimado, setValorEstimado] = useState("");
  const [tagsMarcadas, setTagsMarcadas] = useState(new Set());

  const cor = corDaCategoria(categorias, categoriaAtiva);

  function toggleTag(slug) {
    setTagsMarcadas((atual) => {
      const novo = new Set(atual);
      if (novo.has(slug)) novo.delete(slug);
      else novo.add(slug);
      return novo;
    });
  }

  function handleSubmit(event) {
    event.preventDefault();

    if (!name.trim()) return;

    onSubmit({
      name,
      quantity,
      valorEstimado,
      tags: Object.fromEntries([...tagsMarcadas].map((slug) => [slug, true]))
    });

    setName("");
    setQuantity("1");
    setValorEstimado("");
    setTagsMarcadas(new Set());
  }

  return (
    <form className={styles.addForm} onSubmit={handleSubmit}>
      <label className={styles.visuallyHidden} htmlFor="nameInput">
        Nome do item
      </label>
      <input
        id="nameInput"
        className={`${styles.field} ${styles.fieldName}`}
        type="text"
        maxLength={80}
        placeholder="Nome do item"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />

      <label className={styles.visuallyHidden} htmlFor="quantityInput">
        Quantidade
      </label>
      <input
        id="quantityInput"
        className={styles.fieldQuantity}
        type="number"
        min={1}
        max={999}
        value={quantity}
        onChange={(event) => setQuantity(event.target.value)}
      />

      <label className={styles.visuallyHidden} htmlFor="valorEstimadoInput">
        Valor estimado
      </label>
      <input
        id="valorEstimadoInput"
        className={styles.field}
        type="number"
        step="0.01"
        min="0"
        placeholder="Valor estimado (opcional)"
        value={valorEstimado}
        onChange={(event) => setValorEstimado(event.target.value)}
      />

      <button className={`btn ${styles.primaryBtn} ${styles["btnPrimary" + capitalize(cor)]}`} type="submit">
        Adicionar
      </button>

      {tags.length > 0 && (
        <div className={styles.tagsRow}>
          {tags.map((tag) => (
            <TagChip key={tag.slug} tag={tag} selected={tagsMarcadas.has(tag.slug)} onToggle={toggleTag} />
          ))}
        </div>
      )}
    </form>
  );
}
