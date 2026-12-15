"use client";

import { useEffect, useState } from "react";
import { Reorder } from "framer-motion";
import { capitalize } from "../lib/itemHelpers";
import { CORES_PALETA, nomeDuplicado } from "../lib/categoryHelpers";
import styles from "./CategoryManager.module.css";

export function CategoryManager({
  categorias,
  onAdd,
  onRename,
  onRecolor,
  onReorder,
  onDelete,
  itemCountPorCategoria
}) {
  const [ordem, setOrdem] = useState(categorias);
  const [novoNome, setNovoNome] = useState("");
  const [novaCor, setNovaCor] = useState(CORES_PALETA[0]);
  const [erro, setErro] = useState("");
  const [editandoSlug, setEditandoSlug] = useState(null);
  const [nomeEditado, setNomeEditado] = useState("");
  const [paletaAbertaPara, setPaletaAbertaPara] = useState(null);

  useEffect(() => {
    setOrdem(categorias);
  }, [categorias]);

  function handleAdd(event) {
    event.preventDefault();
    if (!novoNome.trim()) return;
    if (nomeDuplicado(novoNome, categorias)) {
      setErro("Já existe uma categoria com esse nome.");
      return;
    }
    onAdd({ nome: novoNome, cor: novaCor });
    setNovoNome("");
    setNovaCor(CORES_PALETA[0]);
    setErro("");
  }

  function handleRename(slug) {
    if (!nomeEditado.trim()) return;
    if (nomeDuplicado(nomeEditado, categorias, slug)) {
      setErro("Já existe uma categoria com esse nome.");
      return;
    }
    onRename(slug, nomeEditado);
    setEditandoSlug(null);
    setErro("");
  }

  function handleDelete(categoria) {
    const quantidade = itemCountPorCategoria[categoria.slug] || 0;
    const mensagem =
      quantidade > 0
        ? `Excluir "${categoria.nome}"? ${quantidade} ${
            quantidade === 1 ? "item será apagado" : "itens serão apagados"
          } junto. Essa ação não pode ser desfeita.`
        : `Excluir "${categoria.nome}"? Essa ação não pode ser desfeita.`;

    if (window.confirm(mensagem)) {
      onDelete(categoria.slug);
    }
  }

  return (
    <section className={styles.wrap}>
      <h2>Categorias</h2>
      {erro && (
        <p role="alert" className={styles.erro}>
          {erro}
        </p>
      )}

      <Reorder.Group as="ul" axis="y" values={ordem} onReorder={setOrdem} className={styles.lista}>
        {ordem.map((categoria) => (
          <Reorder.Item
            key={categoria.slug}
            value={categoria}
            as="li"
            className={styles.linha}
            onDragEnd={() => onReorder(ordem.map((entry) => entry.slug))}
          >
            <span className={styles.dragHandle} aria-hidden="true">
              ⠿
            </span>

            <button
              type="button"
              aria-label={`Cor de ${categoria.nome}: ${categoria.cor}`}
              className={`${styles.swatch} ${styles["swatch" + capitalize(categoria.cor)]}`}
              onClick={() =>
                setPaletaAbertaPara(paletaAbertaPara === categoria.slug ? null : categoria.slug)
              }
            />
            {paletaAbertaPara === categoria.slug && (
              <div className={styles.paleta}>
                {CORES_PALETA.map((cor) => (
                  <button
                    key={cor}
                    type="button"
                    aria-label={`Cor ${cor}`}
                    className={`${styles.swatchOpcao} ${styles["swatch" + capitalize(cor)]}`}
                    onClick={() => {
                      onRecolor(categoria.slug, cor);
                      setPaletaAbertaPara(null);
                    }}
                  />
                ))}
              </div>
            )}

            {editandoSlug === categoria.slug ? (
              <input
                className="field"
                value={nomeEditado}
                onChange={(event) => setNomeEditado(event.target.value)}
                aria-label={`Editar nome de ${categoria.nome}`}
              />
            ) : (
              <span className={styles.nome}>{categoria.nome}</span>
            )}

            {editandoSlug === categoria.slug ? (
              <button type="button" className="btn btnPrimary" onClick={() => handleRename(categoria.slug)}>
                Salvar
              </button>
            ) : (
              <button
                type="button"
                className="btn btnSecondary"
                aria-label={`Editar ${categoria.nome}`}
                onClick={() => {
                  setEditandoSlug(categoria.slug);
                  setNomeEditado(categoria.nome);
                }}
              >
                Editar
              </button>
            )}
            <button
              type="button"
              className="btn btnDanger"
              aria-label={`Excluir ${categoria.nome}`}
              onClick={() => handleDelete(categoria)}
            >
              Excluir
            </button>
          </Reorder.Item>
        ))}
      </Reorder.Group>

      <form className={styles.novaForm} onSubmit={handleAdd}>
        <input
          className="field"
          value={novoNome}
          onChange={(event) => setNovoNome(event.target.value)}
          placeholder="Nova categoria"
          aria-label="Nome da nova categoria"
        />
        <div className={styles.novaFormPaleta}>
          {CORES_PALETA.map((cor) => (
            <button
              key={cor}
              type="button"
              aria-label={`Escolher cor ${cor}`}
              aria-pressed={novaCor === cor}
              className={`${styles.swatchOpcao} ${styles["swatch" + capitalize(cor)]}`}
              onClick={() => setNovaCor(cor)}
            />
          ))}
        </div>
        <button type="submit" className="btn btnPrimary">
          + Nova categoria
        </button>
      </form>
    </section>
  );
}
