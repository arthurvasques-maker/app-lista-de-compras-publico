"use client";
import styles from "./RemocoesPendentes.module.css";

export function RemocoesPendentes({ remocoes, onDesfazer }) {
  return remocoes.map((remocao) => (
    <div key={remocao.id} role="status" className={styles.aviso}>
      <span>{remocao.nomeItem} removido</span>
      <button type="button" className="btn btnSecondary" onClick={() => onDesfazer(remocao.id)}>
        Desfazer
      </button>
    </div>
  ));
}
