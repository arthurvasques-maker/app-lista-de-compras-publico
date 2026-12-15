"use client";

import { useState } from "react";
import styles from "./ShareLink.module.css";

export function ShareLink({ url }) {
  const [mensagem, setMensagem] = useState("");

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url);
      setMensagem("Link copiado");
    } catch {
      setMensagem("Selecione o link pra copiar");
    }
  }

  return (
    <div className={styles.wrap}>
      <input className="field" type="text" readOnly value={url} aria-label="Link da lista" />
      <button type="button" className="btn btnSecondary" onClick={handleCopy}>
        Copiar link
      </button>
      {mensagem && (
        <span role="status" className={styles.status}>
          {mensagem}
        </span>
      )}
    </div>
  );
}
