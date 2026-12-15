"use client";

import { useState } from "react";
import { NAO_ESPECIFICADO, formatMoney } from "../lib/itemHelpers";
import styles from "./ConferenciaNotaFiscal.module.css";

const SEM_MATCH = "";

function decisaoInicial(correspondencia) {
  const sugestao = correspondencia.sugestao;
  return {
    itemNota: correspondencia.itemNota,
    matchId: sugestao ? sugestao.id : null,
    matchArquivado: sugestao ? Boolean(sugestao.arquivado) : false
  };
}

export function ConferenciaNotaFiscal({
  nota,
  correspondencias,
  historico = [],
  categorias = [],
  onConfirmar,
  onCancelar = () => {}
}) {
  const [categoriaDaNota, setCategoriaDaNota] = useState("");
  const [decisoes, setDecisoes] = useState(() => correspondencias.map(decisaoInicial));

  function handleSelecionarMatch(index, matchId) {
    setDecisoes((atual) =>
      atual.map((decisao, i) => {
        if (i !== index) return decisao;
        if (!matchId) {
          return { ...decisao, matchId: null, matchArquivado: false };
        }
        const entry = historico.find((candidato) => candidato.id === matchId);
        return { ...decisao, matchId, matchArquivado: Boolean(entry && entry.arquivado) };
      })
    );
  }

  function handleNaoCorresponde(index) {
    setDecisoes((atual) =>
      atual.map((decisao, i) => (i === index ? { ...decisao, matchId: null, matchArquivado: false } : decisao))
    );
  }

  function handleConfirmar() {
    if (!categoriaDaNota) return;
    onConfirmar({ categoriaDaNota, decisoesPorItem: decisoes });
  }

  // Quando a nota tem linhas repetidas do mesmo produto (comum: comprou o
  // mesmo item 4 vezes), o casamento automático pode sugerir o mesmo item do
  // histórico pra todas elas. Se a família não notar, só a última escrita
  // "vale" (as outras seriam sobrescritas) — avisamos visualmente, sem
  // bloquear nem remover a sugestão, pra decisão continuar sendo da família.
  const contagemPorMatch = decisoes.reduce((mapa, decisao) => {
    if (decisao.matchId) {
      mapa.set(decisao.matchId, (mapa.get(decisao.matchId) || 0) + 1);
    }
    return mapa;
  }, new Map());

  return (
    <section className={styles.wrap}>
      <h2>Conferir nota fiscal</h2>

      {nota?.estabelecimento?.nome && <p className={styles.estabelecimento}>{nota.estabelecimento.nome}</p>}

      <label className={styles.label} htmlFor="categoriaDaNotaSelect">
        Categoria da nota
      </label>
      <select
        id="categoriaDaNotaSelect"
        className="field"
        value={categoriaDaNota}
        onChange={(event) => setCategoriaDaNota(event.target.value)}
      >
        <option value="" disabled>
          Selecione uma categoria
        </option>
        {categorias.map((categoria) => (
          <option key={categoria.slug} value={categoria.slug}>
            {categoria.nome}
          </option>
        ))}
        <option value={NAO_ESPECIFICADO}>Não especificado</option>
      </select>

      <ul className={styles.listaItens}>
        {correspondencias.map((correspondencia, index) => {
          const decisao = decisoes[index];
          const duplicado = Boolean(decisao.matchId) && contagemPorMatch.get(decisao.matchId) > 1;
          return (
            <li key={index} className={styles.itemRow}>
              <div className={styles.itemInfo}>
                <span className={styles.itemNome}>{correspondencia.itemNota.nome}</span>
                <span className={styles.itemValor}>{formatMoney(correspondencia.itemNota.valorTotal)}</span>
              </div>

              {duplicado && <span className={styles.aviso}>⚠ Mesmo item selecionado em outra linha</span>}

              <label className={styles.visuallyHidden} htmlFor={`matchSelect-${index}`}>
                {`Correspondência para ${correspondencia.itemNota.nome}`}
              </label>
              <select
                id={`matchSelect-${index}`}
                className="field"
                value={decisao.matchId || SEM_MATCH}
                onChange={(event) => handleSelecionarMatch(index, event.target.value)}
              >
                <option value={SEM_MATCH}>Selecione um item do histórico</option>
                {historico.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="btn btnSecondary"
                onClick={() => handleNaoCorresponde(index)}
              >
                Não corresponde a nenhum item
              </button>
            </li>
          );
        })}
      </ul>

      <div className={styles.acoes}>
        <button type="button" className="btn btnSecondary" onClick={onCancelar}>
          Cancelar
        </button>
        <button
          type="button"
          className="btn btnPrimary"
          disabled={!categoriaDaNota}
          onClick={handleConfirmar}
        >
          Confirmar e salvar
        </button>
      </div>
    </section>
  );
}
