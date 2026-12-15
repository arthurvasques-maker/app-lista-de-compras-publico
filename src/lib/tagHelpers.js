import { slugify as slugifyGenerico, uniqueSlug as uniqueSlugGenerico, nomeDuplicado } from "./slugHelpers";

export function slugify(value) {
  return slugifyGenerico(value, "tag");
}

export function uniqueSlug(nome, tagsExistentes) {
  return uniqueSlugGenerico(nome, tagsExistentes, "tag");
}

export { nomeDuplicado };
