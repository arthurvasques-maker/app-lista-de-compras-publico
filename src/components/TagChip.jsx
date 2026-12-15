"use client";

import styles from "./TagChip.module.css";

export function TagChip({ tag, selected, onToggle, somenteExibicao = false }) {
  if (somenteExibicao) {
    return <span className={`${styles.chipSelected} ${styles.chipSomenteExibicao}`}>{tag.nome}</span>;
  }

  return (
    <button
      type="button"
      className={selected ? styles.chipSelected : styles.chip}
      aria-pressed={selected}
      onClick={() => onToggle(tag.slug)}
    >
      {!selected && <span className={styles.dot} aria-hidden="true" />}
      {tag.nome}
    </button>
  );
}
