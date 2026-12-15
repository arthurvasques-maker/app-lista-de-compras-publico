import { ref, push, set, update, remove, onValue } from "firebase/database";
import {
  normalizeText,
  normalizeQuantity,
  normalizeCategoria,
  normalizeValor,
  normalizeTags
} from "./itemHelpers";
import { comprasPath } from "./dbPaths";

function normalizeCompra(id, value) {
  return {
    id,
    name: normalizeText(value.name),
    quantity: normalizeQuantity(value.quantity ?? 1),
    categoria: normalizeCategoria(value.categoria),
    valorEstimado: normalizeValor(value.valorEstimado),
    valorReal: normalizeValor(value.valorReal),
    tags: normalizeTags(value.tags),
    completedAt: Number.isFinite(Number(value.completedAt)) ? Number(value.completedAt) : null,
    checked: true
  };
}

export function subscribeToCompras(database, listId, onCompras, onError) {
  const comprasRef = ref(database, comprasPath(listId));

  return onValue(
    comprasRef,
    (snapshot) => {
      const compras = [];
      snapshot.forEach((child) => {
        compras.push(normalizeCompra(child.key, child.val() || {}));
      });
      onCompras(compras);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function archiveCompra(database, listId, item) {
  const comprasRef = ref(database, comprasPath(listId));
  const newCompraRef = push(comprasRef);

  await set(newCompraRef, {
    name: item.name,
    quantity: item.quantity,
    categoria: item.categoria,
    valorEstimado: item.valorEstimado,
    valorReal: item.valorReal,
    tags: item.tags || {},
    completedAt: item.completedAt,
    archivedAt: Date.now()
  });

  return newCompraRef.key;
}

export async function updateCompraDetails(database, listId, compraId, { name, quantity, categoria, valorEstimado, valorReal, tags }) {
  const compraRef = ref(database, `${comprasPath(listId)}/${compraId}`);

  await update(compraRef, {
    name: normalizeText(name),
    quantity: normalizeQuantity(quantity),
    categoria: normalizeCategoria(categoria),
    valorEstimado: normalizeValor(valorEstimado),
    valorReal: normalizeValor(valorReal),
    tags: normalizeTags(tags)
  });
}

export async function setCompraValorReal(database, listId, compraId, valorReal) {
  const compraRef = ref(database, `${comprasPath(listId)}/${compraId}`);
  await update(compraRef, { valorReal: normalizeValor(valorReal), updatedAt: Date.now() });
}

export async function archiveCompraAvulsa(database, listId, { name, quantity, categoria, valorReal, completedAt, notaFiscalId }) {
  const comprasRef = ref(database, comprasPath(listId));
  const newCompraRef = push(comprasRef);

  await set(newCompraRef, {
    name: normalizeText(name),
    quantity: normalizeQuantity(quantity),
    categoria: normalizeCategoria(categoria),
    valorEstimado: null,
    valorReal: normalizeValor(valorReal),
    tags: {},
    checked: true,
    completedAt,
    archivedAt: Date.now(),
    origemNotaFiscalId: notaFiscalId
  });

  return newCompraRef.key;
}

export async function removeCompra(database, listId, compraId) {
  const compraRef = ref(database, `${comprasPath(listId)}/${compraId}`);
  await remove(compraRef);
}
