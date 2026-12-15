"use client";

import { useState } from "react";
import { parseNotaFiscal, somaItens } from "../lib/notaFiscalParser";
import styles from "./ColarNotaFiscal.module.css";

// Pequena tolerância de arredondamento (ex.: centavos perdidos em divisões
// de quantidade fracionária) entre a soma dos itens e o total declarado.
const TOLERANCIA_VALOR = 0.01;

export function ColarNotaFiscal({ onNotaParseada }) {
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState("");

  function handleProcessar() {
    const nota = parseNotaFiscal(texto);

    if (nota.itens.length === 0) {
      setErro("Não consegui encontrar nenhum item nesse texto — confira se colou a nota certa.");
      return;
    }

    const soma = somaItens(nota.itens);
    const diferenca = Math.abs(soma - nota.valorTotalDeclarado);

    if (diferenca > TOLERANCIA_VALOR) {
      setErro(
        `A soma dos itens (R$ ${soma.toFixed(2)}) não bate com o total declarado na nota (R$ ${nota.valorTotalDeclarado.toFixed(
          2
        )}). Confira se o texto colado está completo e tente de novo.`
      );
      return;
    }

    setErro("");
    onNotaParseada(nota);
  }

  return (
    <section className={styles.wrap}>
      <h2>Colar nota fiscal</h2>
      <p className={styles.instrucao}>
        Copie o texto da nota no portal da nota fiscal (Ctrl+V no computador, ou toque e segure
        → Colar no celular) e cole aqui.
      </p>

      <label className={styles.visuallyHidden} htmlFor="textoNotaFiscalInput">
        Texto da nota fiscal
      </label>
      <textarea
        id="textoNotaFiscalInput"
        className={`field ${styles.textarea}`}
        value={texto}
        onChange={(event) => setTexto(event.target.value)}
      />

      {erro && (
        <p role="alert" className={styles.erro}>
          {erro}
        </p>
      )}

      <button type="button" className="btn btnPrimary" onClick={handleProcessar}>
        Processar
      </button>
    </section>
  );
}
