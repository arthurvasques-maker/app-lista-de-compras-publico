"use client";

import { formatMoney } from "../lib/itemHelpers";
import styles from "./MonthlyBarChart.module.css";

const ALTURA_BARRA_MAXIMA = 100;
const MESES_ABREVIADOS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

function rotuloAbreviado(mesKey) {
  const [ano, mes] = mesKey.split("-");
  return `${MESES_ABREVIADOS[Number(mes) - 1]}/${ano.slice(2)}`;
}

export function MonthlyBarChart({ meses, mesSelecionado, onSelecionarMes }) {
  const maior = Math.max(1, ...meses.map((mes) => mes.total));

  return (
    <div className={styles.wrap}>
      {meses.map((mes) => {
        const altura = Math.max(Math.round((mes.total / maior) * ALTURA_BARRA_MAXIMA), 2);
        const selecionada = mes.mesKey === mesSelecionado;

        return (
          <button
            key={mes.mesKey}
            type="button"
            className={styles.coluna}
            aria-pressed={selecionada}
            onClick={() => onSelecionarMes(mes.mesKey)}
          >
            <span className={styles.valor}>{formatMoney(mes.total)}</span>
            <svg
              className={styles.svgBarra}
              viewBox={`0 0 32 ${ALTURA_BARRA_MAXIMA}`}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <rect
                x="0"
                y={ALTURA_BARRA_MAXIMA - altura}
                width="32"
                height={altura}
                rx="4"
                className={selecionada ? styles.retanguloSelecionado : styles.retangulo}
              />
            </svg>
            <span className={styles.rotulo}>{rotuloAbreviado(mes.mesKey)}</span>
          </button>
        );
      })}
    </div>
  );
}
