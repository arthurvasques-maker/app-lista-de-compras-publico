export function normalizeText(value) {
  return String(value ?? "").trim().replace(/\s+/g, " ");
}

export function normalizeQuantity(value) {
  const quantity = Number.parseInt(value, 10);
  if (!Number.isFinite(quantity) || quantity < 1) return 1;
  if (quantity > 999) return 999;
  return quantity;
}

export function normalizeValor(value) {
  if (value === null || value === undefined || value === "") return null;
  // Aceita vírgula decimal brasileira ("39,90") além do ponto. Números passam direto.
  const texto = typeof value === "string" ? value.replace(",", ".") : value;
  const valor = Number.parseFloat(texto);
  return Number.isFinite(valor) ? valor : null;
}

export function normalizeCategoria(value) {
  const categoria = normalizeText(value);
  return categoria || "mercado";
}

// Categoria-sentinela reservada pra despesas avulsas da Nota Fiscal (item sem match na lista).
export const NAO_ESPECIFICADO = "nao_especificado";

export function normalizeTags(value) {
  const tags = value && typeof value === "object" ? value : {};
  return Object.fromEntries(Object.entries(tags).filter(([, marcado]) => marcado === true));
}

export function normalizeItem(id, value) {
  return {
    id,
    name: normalizeText(value.name),
    quantity: normalizeQuantity(value.quantity ?? 1),
    categoria: normalizeCategoria(value.categoria),
    valorEstimado: normalizeValor(value.valorEstimado),
    valorReal: normalizeValor(value.valorReal),
    tags: normalizeTags(value.tags),
    checked: Boolean(value.checked),
    createdAt: Number.isFinite(Number(value.createdAt)) ? Number(value.createdAt) : Date.now(),
    updatedAt: Number.isFinite(Number(value.updatedAt)) ? Number(value.updatedAt) : Date.now(),
    completedAt: Number.isFinite(Number(value.completedAt)) ? Number(value.completedAt) : null,
    ordem: Number.isFinite(Number(value.ordem)) ? Number(value.ordem) : null
  };
}

export function monthKeyFromTime(value) {
  const date = new Date(Number(value) || Date.now());
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function capitalize(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

export function formatMonthLabel(key) {
  const [year, month] = key.split("-");
  const date = new Date(Number(year), Number(month) - 1, 1);
  return capitalize(date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }));
}

export function slugifyListId(value) {
  const normalizado = String(value || "")
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalizado || null;
}

export function formatMoney(value) {
  if (value === null || value === undefined) return null;
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function weekKeyFromTime(value) {
  const date = new Date(Number(value) || Date.now());
  // getDay() returns 0 for Sunday, 1 for Monday, etc.
  // Para obter o domingo da semana, subtraímos o número de dias desde o domingo
  const dayOfWeek = date.getDay();
  const sundayDate = new Date(date);
  sundayDate.setDate(date.getDate() - dayOfWeek);

  const year = sundayDate.getFullYear();
  const month = String(sundayDate.getMonth() + 1).padStart(2, "0");
  const day = String(sundayDate.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function formatWeekLabel(key) {
  const [year, month, day] = key.split("-");
  const sundayDate = new Date(Number(year), Number(month) - 1, Number(day));
  const saturdayDate = new Date(sundayDate);
  saturdayDate.setDate(sundayDate.getDate() + 6);

  const sundayFormatted = `${String(sundayDate.getDate()).padStart(2, "0")}/${String(sundayDate.getMonth() + 1).padStart(2, "0")}`;
  const saturdayFormatted = `${String(saturdayDate.getDate()).padStart(2, "0")}/${String(saturdayDate.getMonth() + 1).padStart(2, "0")}`;

  return `Semana de ${sundayFormatted} a ${saturdayFormatted}`;
}

export function semesterKeyFromTime(value) {
  const date = new Date(Number(value) || Date.now());
  const month = date.getMonth(); // 0-11
  const year = date.getFullYear();
  // Months 0-5 are S1 (Jan-Jun), months 6-11 are S2 (Jul-Dec)
  const semester = month < 6 ? "S1" : "S2";
  return `${year}-${semester}`;
}

export function formatSemesterLabel(key) {
  const [year, semester] = key.split("-");
  const semesterNumber = semester === "S1" ? "1º" : "2º";
  return `${semesterNumber} semestre de ${year}`;
}

export function yearKeyFromTime(value) {
  const date = new Date(Number(value) || Date.now());
  return String(date.getFullYear());
}

export function formatYearLabel(key) {
  return key;
}
