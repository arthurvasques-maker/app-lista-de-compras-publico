import { ref, push, set, update, remove, onValue } from "firebase/database";
import {
  normalizeItem,
  normalizeCategoria,
  normalizeQuantity,
  normalizeText,
  normalizeValor,
  normalizeTags
} from "./itemHelpers";
import { reorderByPath } from "./reorderHelpers";
import { itemsPath } from "./dbPaths";

export function subscribeToItems(database, listId, onItems, onError) {
  const itemsRef = ref(database, itemsPath(listId));

  return onValue(
    itemsRef,
    (snapshot) => {
      const items = [];
      snapshot.forEach((child) => {
        items.push(normalizeItem(child.key, child.val() || {}));
      });
      onItems(items);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function addItem(database, listId, { name, quantity, categoria, valorEstimado, tags }) {
  const itemsRef = ref(database, itemsPath(listId));
  const newItemRef = push(itemsRef);
  const now = Date.now();

  await set(newItemRef, {
    name: normalizeText(name),
    quantity: normalizeQuantity(quantity),
    categoria: normalizeCategoria(categoria),
    valorEstimado: normalizeValor(valorEstimado),
    valorReal: null,
    tags: normalizeTags(tags),
    checked: false,
    createdAt: now,
    updatedAt: now,
    completedAt: null
  });

  return newItemRef.key;
}

export async function updateItemDetails(database, listId, itemId, { name, quantity, categoria, valorEstimado, valorReal, tags }) {
  const itemRef = ref(database, `${itemsPath(listId)}/${itemId}`);

  await update(itemRef, {
    name: normalizeText(name),
    quantity: normalizeQuantity(quantity),
    categoria: normalizeCategoria(categoria),
    valorEstimado: normalizeValor(valorEstimado),
    valorReal: normalizeValor(valorReal),
    tags: normalizeTags(tags),
    updatedAt: Date.now()
  });
}

export async function setItemPurchased(database, listId, itemId, { checked, valorReal }) {
  const itemRef = ref(database, `${itemsPath(listId)}/${itemId}`);

  const updates = {
    checked,
    updatedAt: Date.now(),
    completedAt: checked ? Date.now() : null
  };

  if (valorReal !== undefined) {
    updates.valorReal = normalizeValor(valorReal);
  }

  await update(itemRef, updates);
}

export async function setItemValorReal(database, listId, itemId, valorReal) {
  const itemRef = ref(database, `${itemsPath(listId)}/${itemId}`);
  await update(itemRef, { valorReal: normalizeValor(valorReal), updatedAt: Date.now() });
}

export async function removeItem(database, listId, itemId) {
  const itemRef = ref(database, `${itemsPath(listId)}/${itemId}`);
  await remove(itemRef);
}

export async function reorderItems(database, listId, itemIds) {
  await reorderByPath(database, itemsPath(listId), itemIds);
}
