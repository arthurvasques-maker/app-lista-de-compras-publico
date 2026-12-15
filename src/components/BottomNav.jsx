"use client";

import styles from "./BottomNav.module.css";

const ITENS = [
  { chave: "listas", rotulo: "Listas", icone: "🛒" },
  { chave: "dashboard", rotulo: "Dashboard", icone: "📊" },
  { chave: "mais", rotulo: "Mais", icone: "⋯" }
];

export function BottomNav({ secaoAtiva, onSecaoChange }) {
  return (
    <nav className={styles.wrap} aria-label="Navegação principal">
      {ITENS.map((item) => (
        <button
          key={item.chave}
          type="button"
          aria-current={secaoAtiva === item.chave ? "page" : undefined}
          className={secaoAtiva === item.chave ? styles.itemAtivo : styles.item}
          onClick={() => onSecaoChange(item.chave)}
        >
          <span aria-hidden="true">{item.icone}</span>
          {item.rotulo}
        </button>
      ))}
    </nav>
  );
}
