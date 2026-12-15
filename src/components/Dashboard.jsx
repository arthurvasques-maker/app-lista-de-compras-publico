"use client";

import { useState } from "react";
import { monthKeyFromTime, formatMoney } from "../lib/itemHelpers";
import { totalsPorMes, totalPorCategoriaNoPeriodo, GRANULARIDADES } from "../lib/dashboardHelpers";
import { MonthlyBarChart } from "./MonthlyBarChart";
import { CategoryBreakdown } from "./CategoryBreakdown";
import styles from "./Dashboard.module.css";

const ROTULOS_GRANULARIDADE = {
  semana: "Semana",
  mes: "Mês",
  semestre: "Semestre",
  ano: "Ano"
};

const SUBSTANTIVO_PERIODO = {
  semana: "semana",
  mes: "mês",
  semestre: "semestre",
  ano: "ano"
};

function capitalizar(texto) {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function Dashboard({ items = [], compras = [], categorias = [] }) {
  const [granularidade, setGranularidade] = useState("mes");
  const [periodoSelecionado, setPeriodoSelecionado] = useState(() => GRANULARIDADES.mes.chave(Date.now()));
  const [modoVisualizacao, setModoVisualizacao] = useState("categoria");
  // Independente da granularidade/período acima: o gráfico de evolução de 6 meses sempre olha pra mês.
  const [mesGrafico, setMesGrafico] = useState(() => monthKeyFromTime(Date.now()));

  const comprados = items.filter((item) => item.checked);

  if (comprados.length === 0 && compras.length === 0) {
    return (
      <div className={styles.emptyState}>
        <strong>Nenhum gasto registrado ainda</strong>
        <p>Quando um item for comprado com valor confirmado, ele entra aqui organizado por mês.</p>
      </div>
    );
  }

  function selecionarGranularidade(novaGranularidade) {
    setGranularidade(novaGranularidade);
    // Reseta pro período atual na nova granularidade — não carrega uma chave do formato errado
    // (ex: "2026-07" de mês não faz sentido como período de semana ou ano).
    setPeriodoSelecionado(GRANULARIDADES[novaGranularidade].chave(Date.now()));
  }

  const { chave, label, deslocar } = GRANULARIDADES[granularidade];
  const periodoAtual = chave(Date.now());
  const substantivo = SUBSTANTIVO_PERIODO[granularidade];

  const meses = totalsPorMes(items, compras, { mesReferencia: mesGrafico });
  const categoriasDoPeriodo = totalPorCategoriaNoPeriodo(items, compras, periodoSelecionado, categorias, chave);
  const totalDoPeriodo = categoriasDoPeriodo.reduce((soma, categoria) => soma + categoria.total, 0);

  return (
    <div className={styles.wrap}>
      <div role="tablist" className={styles.abas} aria-label="Granularidade">
        {Object.keys(GRANULARIDADES).map((chaveGranularidade) => (
          <button
            key={chaveGranularidade}
            type="button"
            role="tab"
            aria-selected={granularidade === chaveGranularidade}
            className={granularidade === chaveGranularidade ? styles.abaAtiva : styles.aba}
            onClick={() => selecionarGranularidade(chaveGranularidade)}
          >
            {ROTULOS_GRANULARIDADE[chaveGranularidade]}
          </button>
        ))}
      </div>

      <div className={styles.seletor}>
        <button
          type="button"
          className="btn btnSecondary"
          onClick={() => setPeriodoSelecionado((periodo) => deslocar(periodo, -1))}
          aria-label={`${capitalizar(substantivo)} anterior`}
        >
          ‹
        </button>
        <span className={styles.mesLabel}>{label(periodoSelecionado)}</span>
        <button
          type="button"
          className="btn btnSecondary"
          onClick={() => setPeriodoSelecionado((periodo) => deslocar(periodo, 1))}
          disabled={periodoSelecionado === periodoAtual}
          aria-label={`Próximo ${substantivo}`}
        >
          ›
        </button>
      </div>

      <div className={styles.modoToggle} role="group" aria-label="Modo de visualização">
        <button
          type="button"
          className={modoVisualizacao === "categoria" ? styles.modoBotaoAtivo : styles.modoBotao}
          aria-pressed={modoVisualizacao === "categoria"}
          onClick={() => setModoVisualizacao("categoria")}
        >
          Por categoria
        </button>
        <button
          type="button"
          className={modoVisualizacao === "total" ? styles.modoBotaoAtivo : styles.modoBotao}
          aria-pressed={modoVisualizacao === "total"}
          onClick={() => setModoVisualizacao("total")}
        >
          Total
        </button>
      </div>

      {modoVisualizacao === "total" ? (
        <section className={styles.cardTotal} aria-label="Total do período selecionado">
          <span className={styles.cardTotalRotulo}>Total gasto em {label(periodoSelecionado)}</span>
          <strong className={styles.cardTotalValor}>{formatMoney(totalDoPeriodo)}</strong>
        </section>
      ) : (
        <CategoryBreakdown categorias={categoriasDoPeriodo} />
      )}

      <section aria-label="Evolução dos últimos 6 meses">
        <MonthlyBarChart meses={meses} mesSelecionado={mesGrafico} onSelecionarMes={setMesGrafico} />
      </section>
    </div>
  );
}
