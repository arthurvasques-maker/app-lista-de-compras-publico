import { ref, set, update, get, onValue } from "firebase/database";
import { normalizeText } from "./itemHelpers";
import { uniqueSlug } from "./tagHelpers";
import { itemsPath } from "./dbPaths";

export function tagsPath(listId) {
  return `shopping-lists/${listId}/tags`;
}

function normalizeTag(slug, value) {
  return {
    slug,
    nome: normalizeText(value.nome) || slug,
    categorias:
      value.categorias && typeof value.categorias === "object"
        ? Object.fromEntries(Object.entries(value.categorias).filter(([, marcado]) => marcado === true))
        : {}
  };
}

export function subscribeToTags(database, listId, onTags, onError) {
  const tagsRef = ref(database, tagsPath(listId));

  return onValue(
    tagsRef,
    (snapshot) => {
      const tags = [];
      snapshot.forEach((child) => {
        tags.push(normalizeTag(child.key, child.val() || {}));
      });
      tags.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }));
      onTags(tags);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function addTag(database, listId, { nome, tagsExistentes, categorias = {} }) {
  const slug = uniqueSlug(nome, tagsExistentes);

  await set(ref(database, `${tagsPath(listId)}/${slug}`), {
    nome: normalizeText(nome),
    categorias
  });

  return slug;
}

export async function renameTag(database, listId, slug, nome) {
  await update(ref(database, `${tagsPath(listId)}/${slug}`), {
    nome: normalizeText(nome)
  });
}

export async function setTagCategorias(database, listId, slug, categorias) {
  await update(ref(database, `${tagsPath(listId)}/${slug}`), { categorias });
}

export async function deleteTagEverywhere(database, listId, slug) {
  const itemsSnapshot = await get(ref(database, itemsPath(listId)));
  const updates = { [`${tagsPath(listId)}/${slug}`]: null };

  itemsSnapshot.forEach((child) => {
    const item = child.val() || {};
    if (item.tags && item.tags[slug]) {
      updates[`${itemsPath(listId)}/${child.key}/tags/${slug}`] = null;
    }
  });

  await update(ref(database), updates);
}
