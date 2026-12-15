import { slugify as slugifyGenerico, uniqueSlug as uniqueSlugGenerico, nomeDuplicado } from "./slugHelpers";

export const CORES_PALETA = ["verde", "vermelho", "azul", "laranja", "roxo", "amarelo", "rosa", "ciano"];

export function slugify(value) {
  return slugifyGenerico(value, "categoria");
}

export function uniqueSlug(nome, categoriasExistentes) {
  return uniqueSlugGenerico(nome, categoriasExistentes, "categoria");
}

export { nomeDuplicado };

export function corDaCategoria(categorias, slug) {
  const categoria = categorias.find((item) => item.slug === slug);
  return categoria ? categoria.cor : CORES_PALETA[0];
}
