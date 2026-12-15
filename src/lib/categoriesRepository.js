import { ref, set, update, get, onValue } from "firebase/database";
import { normalizeText } from "./itemHelpers";
import { CORES_PALETA, uniqueSlug } from "./categoryHelpers";
import { reorderByPath } from "./reorderHelpers";
import { itemsPath } from "./dbPaths";
import { tagsPath } from "./tagsRepository";

function categoriesPath(listId) {
  return `shopping-lists/${listId}/categories`;
}

function normalizeCategory(slug, value) {
  return {
    slug,
    nome: normalizeText(value.nome) || slug,
    cor: CORES_PALETA.includes(value.cor) ? value.cor : CORES_PALETA[0],
    ordem: Number.isFinite(Number(value.ordem)) ? Number(value.ordem) : 0
  };
}

export function subscribeToCategories(database, listId, onCategories, onError) {
  const categoriesRef = ref(database, categoriesPath(listId));

  return onValue(
    categoriesRef,
    (snapshot) => {
      const categorias = [];
      snapshot.forEach((child) => {
        categorias.push(normalizeCategory(child.key, child.val() || {}));
      });
      categorias.sort((a, b) => a.ordem - b.ordem);
      onCategories(categorias);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function ensureDefaultCategories(database, listId) {
  const snapshot = await get(ref(database, categoriesPath(listId)));
  if (snapshot.exists()) return;

  await set(ref(database, categoriesPath(listId)), {
    mercado: { nome: "Mercado", cor: "verde", ordem: 0 },
    farmacia: { nome: "Farmácia", cor: "vermelho", ordem: 1 }
  });
}

export async function addCategory(database, listId, { nome, cor, categoriasExistentes }) {
  const slug = uniqueSlug(nome, categoriasExistentes);
  const maiorOrdem = categoriasExistentes.reduce((max, categoria) => Math.max(max, categoria.ordem), -1);

  await set(ref(database, `${categoriesPath(listId)}/${slug}`), {
    nome: normalizeText(nome),
    cor: CORES_PALETA.includes(cor) ? cor : CORES_PALETA[0],
    ordem: maiorOrdem + 1
  });

  return slug;
}

export async function renameCategory(database, listId, slug, nome) {
  await update(ref(database, `${categoriesPath(listId)}/${slug}`), {
    nome: normalizeText(nome)
  });
}

export async function recolorCategory(database, listId, slug, cor) {
  await update(ref(database, `${categoriesPath(listId)}/${slug}`), {
    cor: CORES_PALETA.includes(cor) ? cor : CORES_PALETA[0]
  });
}

export async function reorderCategories(database, listId, slugs) {
  await reorderByPath(database, categoriesPath(listId), slugs);
}

export async function deleteCategoryWithItems(database, listId, slug) {
  const itemsSnapshot = await get(ref(database, itemsPath(listId)));
  const updates = { [`${categoriesPath(listId)}/${slug}`]: null };

  itemsSnapshot.forEach((child) => {
    if ((child.val() || {}).categoria === slug) {
      updates[`${itemsPath(listId)}/${child.key}`] = null;
    }
  });

  const tagsSnapshot = await get(ref(database, tagsPath(listId)));
  tagsSnapshot.forEach((child) => {
    const tag = child.val() || {};
    if (tag.categorias && tag.categorias[slug] === true) {
      updates[`${tagsPath(listId)}/${child.key}/categorias/${slug}`] = null;
    }
  });

  await update(ref(database), updates);
}
