"use client";

import { formatMoney } from "../lib/itemHelpers";
import styles from "./CategoryBreakdown.module.css";

export function CategoryBreakdown({ categorias }) {
  if (categorias.length === 0) {
    return <p className={styles.vazio}>Nenhum gasto neste mês</p>;
  }

  const maior = Math.max(...categorias.map((categoria) => categoria.total));

  return (
    <ul className={styles.lista} aria-label="Quebra por categoria">
      {categorias.map((categoria) => (
        <li key={categoria.slug}>
          <div className={styles.cabecalho}>
            <span className={styles.nome}>{categoria.nome}</span>
            <span className={styles.valor}>{formatMoney(categoria.total)}</span>
          </div>
          <div className={styles.trilha}>
            <div
              className={styles.barra}
              style={{
                width: `${Math.round((categoria.total / maior) * 100)}%`,
                background: `var(--accent-${categoria.cor})`
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
