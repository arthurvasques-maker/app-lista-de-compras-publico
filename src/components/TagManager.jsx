"use client";

import { useState } from "react";
import { nomeDuplicado } from "../lib/tagHelpers";
import styles from "./TagManager.module.css";

export function TagManager({ tags, categorias = [], onAdd, onRename, onDelete, onSetCategorias }) {
  const [novoNome, setNovoNome] = useState("");
  const [erro, setErro] = useState("");
  const [editandoSlug, setEditandoSlug] = useState(null);
  const [nomeEditado, setNomeEditado] = useState("");
  const [categoriasMarcadas, setCategoriasMarcadas] = useState(new Set());
  const [editandoCategoriasSlug, setEditandoCategoriasSlug] = useState(null);
  const [categoriasEditadas, setCategoriasEditadas] = useState(new Set());

  function handleAdd(event) {
    event.preventDefault();
    if (!novoNome.trim()) return;
    if (nomeDuplicado(novoNome, tags)) {
      setErro("Já existe uma tag com esse nome.");
      return;
    }
    onAdd({
      nome: novoNome,
      categorias: Object.fromEntries([...categoriasMarcadas].map((slug) => [slug, true]))
    });
    setNovoNome("");
    setCategoriasMarcadas(new Set());
    setErro("");
  }

  function toggleCategoriaMarcada(slug) {
    setCategoriasMarcadas((atual) => {
      const novo = new Set(atual);
      if (novo.has(slug)) {
        novo.delete(slug);
      } else {
        novo.add(slug);
      }
      return novo;
    });
  }

  function abrirEdicaoCategorias(tag) {
    setEditandoCategoriasSlug(tag.slug);
    setCategoriasEditadas(
      new Set(Object.keys(tag.categorias || {}).filter((slug) => tag.categorias[slug]))
    );
  }

  function toggleCategoriaEditada(slug) {
    setCategoriasEditadas((atual) => {
      const novo = new Set(atual);
      if (novo.has(slug)) {
        novo.delete(slug);
      } else {
        novo.add(slug);
      }
      return novo;
    });
  }

  function handleSalvarCategorias(slug) {
    onSetCategorias(slug, Object.fromEntries([...categoriasEditadas].map((slugMarcado) => [slugMarcado, true])));
    setEditandoCategoriasSlug(null);
  }

  function handleRename(slug) {
    if (!nomeEditado.trim()) return;
    if (nomeDuplicado(nomeEditado, tags, slug)) {
      setErro("Já existe uma tag com esse nome.");
      return;
    }
    onRename(slug, nomeEditado);
    setEditandoSlug(null);
    setErro("");
  }

  function handleDelete(tag) {
    if (window.confirm(`Excluir a tag "${tag.nome}"? Essa ação não pode ser desfeita.`)) {
      onDelete(tag.slug);
    }
  }

  return (
    <section className={styles.wrap}>
      <h2>Tags</h2>
      {erro && (
        <p role="alert" className={styles.erro}>
          {erro}
        </p>
      )}

      {tags.length === 0 ? (
        <p className={styles.vazio}>Nenhuma tag ainda.</p>
      ) : (
        <ul className={styles.lista}>
          {tags.map((tag) => (
            <li key={tag.slug} className={styles.linha}>
              {editandoSlug === tag.slug ? (
                <input
                  className="field"
                  value={nomeEditado}
                  onChange={(event) => setNomeEditado(event.target.value)}
                  aria-label={`Editar nome de ${tag.nome}`}
                />
              ) : (
                <span className={styles.nome}>{tag.nome}</span>
              )}

              {editandoSlug === tag.slug ? (
                <button type="button" className="btn btnPrimary" onClick={() => handleRename(tag.slug)}>
                  Salvar
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btnSecondary"
                  aria-label={`Editar ${tag.nome}`}
                  onClick={() => {
                    setEditandoSlug(tag.slug);
                    setNomeEditado(tag.nome);
                  }}
                >
                  Editar
                </button>
              )}

              {editandoCategoriasSlug === tag.slug ? (
                <>
                  {categorias.map((categoria) => (
                    <label key={categoria.slug}>
                      {categoria.nome}
                      <input
                        type="checkbox"
                        aria-label={categoria.nome}
                        checked={categoriasEditadas.has(categoria.slug)}
                        onChange={() => toggleCategoriaEditada(categoria.slug)}
                      />
                    </label>
                  ))}
                  <button type="button" className="btn btnPrimary" onClick={() => handleSalvarCategorias(tag.slug)}>
                    Salvar categorias
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btnSecondary"
                  aria-label={`Categorias de ${tag.nome}`}
                  onClick={() => abrirEdicaoCategorias(tag)}
                >
                  Categorias
                </button>
              )}

              <button
                type="button"
                className="btn btnDanger"
                aria-label={`Excluir ${tag.nome}`}
                onClick={() => handleDelete(tag)}
              >
                Excluir
              </button>
            </li>
          ))}
        </ul>
      )}

      <form className={styles.novaForm} onSubmit={handleAdd}>
        <input
          className="field"
          value={novoNome}
          onChange={(event) => setNovoNome(event.target.value)}
          placeholder="Nova tag"
          aria-label="Nome da nova tag"
        />
        {editandoCategoriasSlug === null && categorias.length > 0 && (
          <fieldset>
            <legend>Categorias (opcional)</legend>
            {categorias.map((categoria) => (
              <label key={categoria.slug}>
                {categoria.nome}
                <input
                  type="checkbox"
                  aria-label={categoria.nome}
                  checked={categoriasMarcadas.has(categoria.slug)}
                  onChange={() => toggleCategoriaMarcada(categoria.slug)}
                />
              </label>
            ))}
          </fieldset>
        )}
        <button type="submit" className="btn btnPrimary">
          + Nova tag
        </button>
      </form>
    </section>
  );
}
