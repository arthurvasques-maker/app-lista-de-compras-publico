import { ItemRow } from "./ItemRow";
import { monthKeyFromTime, formatMonthLabel } from "../lib/itemHelpers";
import { SEM_CATEGORIA_TAB } from "./ItemList";
import styles from "./HistoryList.module.css";

function dataDoItem(item) {
  return item.completedAt || item.updatedAt || item.createdAt;
}

export function HistoryList({
  items,
  compras = [],
  categorias = [],
  categoriaAtiva,
  tagsFiltro = new Set(),
  tags = [],
  onToggle,
  onEdit,
  onRemove,
  onEditCompra,
  onRemoveCompra,
  onReciclar = () => {}
}) {
  const pertenceAaba = (registro) =>
    categoriaAtiva === SEM_CATEGORIA_TAB
      ? !categorias.some((categoria) => categoria.slug === registro.categoria)
      : registro.categoria === categoriaAtiva;

  const itensComprados = items.filter((item) => item.checked).map((item) => ({ ...item, arquivado: false }));
  const comprasArquivadas = compras.map((compra) => ({ ...compra, arquivado: true }));

  const registros = [...itensComprados, ...comprasArquivadas]
    .filter(pertenceAaba)
    .filter((registro) => [...tagsFiltro].every((slug) => registro.tags && registro.tags[slug]));

  if (registros.length === 0) {
    const existeHistoricoEmOutroFiltro = items.some((item) => item.checked) || compras.length > 0;
    return (
      <div className={styles.emptyState}>
        <strong>
          {existeHistoricoEmOutroFiltro ? "Nenhum item comprado nesse filtro" : "Nenhum item comprado ainda"}
        </strong>
        <p>
          {existeHistoricoEmOutroFiltro
            ? "Troque de aba ou tag pra ver outras compras."
            : "Quando um item for marcado, ele entra aqui organizado por mês."}
        </p>
      </div>
    );
  }

  const grupos = new Map();
  registros.forEach((registro) => {
    const chave = monthKeyFromTime(dataDoItem(registro));
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(registro);
  });

  // A ordem de entrada no Map segue a chave do Firebase (≈ ordem de criação),
  // não a data de compra — por isso reordenamos explicitamente: meses do mais
  // recente pro mais antigo, e dentro de cada mês os itens por data desc.
  const gruposOrdenados = [...grupos.entries()]
    .sort(([chaveA], [chaveB]) => chaveB.localeCompare(chaveA))
    .map(([chave, itensDoMes]) => [chave, [...itensDoMes].sort((a, b) => dataDoItem(b) - dataDoItem(a))]);

  return (
    <div className={styles.wrap}>
      {gruposOrdenados.map(([chave, itensDoMes]) => (
        <section key={chave} className={styles.monthGroup}>
          <h3 className={styles.monthTitle}>{formatMonthLabel(chave)}</h3>
          <ul className={styles.itemList}>
            {itensDoMes.map((registro) => (
              <li key={registro.id}>
                <ItemRow
                  item={registro}
                  categorias={categorias}
                  tags={tags}
                  arquivado={registro.arquivado}
                  onToggle={registro.arquivado ? () => {} : onToggle}
                  onEdit={registro.arquivado ? onEditCompra : onEdit}
                  onRemove={registro.arquivado ? onRemoveCompra : onRemove}
                  onReciclar={registro.arquivado ? () => {} : onReciclar}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
