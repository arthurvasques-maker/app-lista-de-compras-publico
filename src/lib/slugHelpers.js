import { normalizeText } from "./itemHelpers";

export function slugify(value, fallback) {
  const normalizado = String(value || "")
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalizado || fallback;
}

export function uniqueSlug(nome, entidadesExistentes, fallback) {
  const base = slugify(nome, fallback);
  const slugsExistentes = new Set(entidadesExistentes.map((entidade) => entidade.slug));

  if (!slugsExistentes.has(base)) return base;

  let contador = 2;
  while (slugsExistentes.has(`${base}-${contador}`)) {
    contador += 1;
  }
  return `${base}-${contador}`;
}

export function nomeDuplicado(nome, entidadesExistentes, ignorarSlug = null) {
  const alvo = normalizeText(nome).toLowerCase();
  return entidadesExistentes.some(
    (entidade) => entidade.slug !== ignorarSlug && entidade.nome.trim().toLowerCase() === alvo
  );
}
