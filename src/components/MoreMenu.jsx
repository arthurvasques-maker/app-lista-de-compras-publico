"use client";

import { useState } from "react";
import { CategoryManager } from "./CategoryManager";
import { TagManager } from "./TagManager";
import { ColarNotaFiscal } from "./ColarNotaFiscal";
import { ConferenciaNotaFiscal } from "./ConferenciaNotaFiscal";
import styles from "./MoreMenu.module.css";

export function MoreMenu({
  categorias,
  itemCountPorCategoria,
  onAddCategory,
  onRenameCategory,
  onRecolorCategory,
  onReorderCategories,
  onDeleteCategory,
  tags,
  onAddTag,
  onRenameTag,
  onDeleteTag,
  onSetTagCategorias,
  notaFiscalParaConferencia = null,
  onNotaParseada = () => {},
  onConfirmarNotaFiscal = () => {},
  onCancelarNotaFiscal = () => {}
}) {
  const [secao, setSecao] = useState(null);

  if (secao === "categorias") {
    return (
      <div>
        <button type="button" className="btn btnSecondary" onClick={() => setSecao(null)}>
          ← Voltar
        </button>
        <CategoryManager
          categorias={categorias}
          itemCountPorCategoria={itemCountPorCategoria}
          onAdd={onAddCategory}
          onRename={onRenameCategory}
          onRecolor={onRecolorCategory}
          onReorder={onReorderCategories}
          onDelete={onDeleteCategory}
        />
      </div>
    );
  }

  if (secao === "tags") {
    return (
      <div>
        <button type="button" className="btn btnSecondary" onClick={() => setSecao(null)}>
          ← Voltar
        </button>
        <TagManager tags={tags} onAdd={onAddTag} onRename={onRenameTag} onDelete={onDeleteTag} categorias={categorias} onSetCategorias={onSetTagCategorias} />
      </div>
    );
  }

  if (secao === "notaFiscal") {
    const handleVoltar = () => {
      onCancelarNotaFiscal();
      setSecao(null);
    };

    return (
      <div>
        <button type="button" className="btn btnSecondary" onClick={handleVoltar}>
          ← Voltar
        </button>
        {notaFiscalParaConferencia ? (
          <ConferenciaNotaFiscal
            nota={notaFiscalParaConferencia.nota}
            correspondencias={notaFiscalParaConferencia.correspondencias}
            historico={notaFiscalParaConferencia.historico}
            categorias={categorias}
            onConfirmar={onConfirmarNotaFiscal}
            onCancelar={handleVoltar}
          />
        ) : (
          <ColarNotaFiscal onNotaParseada={onNotaParseada} />
        )}
      </div>
    );
  }

  return (
    <ul className={styles.menu}>
      <li>
        <button type="button" className={styles.entrada} onClick={() => setSecao("categorias")}>
          Categorias
        </button>
      </li>
      <li>
        <button type="button" className={styles.entrada} onClick={() => setSecao("tags")}>
          Tags
        </button>
      </li>
      <li>
        <button type="button" className={styles.entrada} onClick={() => setSecao("notaFiscal")}>
          Nota fiscal
        </button>
      </li>
    </ul>
  );
}
