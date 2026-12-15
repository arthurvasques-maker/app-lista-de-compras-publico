import {
  monthKeyFromTime,
  formatMonthLabel,
  weekKeyFromTime,
  formatWeekLabel,
  semesterKeyFromTime,
  formatSemesterLabel,
  yearKeyFromTime,
  formatYearLabel,
  NAO_ESPECIFICADO
} from "./itemHelpers";

function valorGastoItem(item) {
  if (item.valorReal !== null && item.valorReal !== undefined) return item.valorReal;
  if (item.valorEstimado !== null && item.valorEstimado !== undefined) {
    return item.valorEstimado * (item.quantity ?? 1);
  }
  return 0;
}

export function deslocarMes(mesKey, delta) {
  const [ano, mes] = mesKey.split("-").map(Number);
  const data = new Date(ano, mes - 1 + delta, 1);
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}`;
}

function mesDoItem(item) {
  return monthKeyFromTime(item.completedAt || item.updatedAt || item.createdAt);
}

function periodoDoItem(item, chaveDoPeriodo) {
  return chaveDoPeriodo(item.completedAt || item.updatedAt || item.createdAt);
}

export function totalsPorMes(items, compras = [], { mesReferencia = monthKeyFromTime(Date.now()), quantidadeMeses = 6 } = {}) {
  const comprados = [...items, ...compras].filter((item) => item.checked);
  const meses = [];

  for (let i = quantidadeMeses - 1; i >= 0; i -= 1) {
    const mesKey = deslocarMes(mesReferencia, -i);
    const total = comprados
      .filter((item) => mesDoItem(item) === mesKey)
      .reduce((soma, item) => soma + valorGastoItem(item), 0);

    meses.push({ mesKey, label: formatMonthLabel(mesKey), total });
  }

  return meses;
}

export function totalPorCategoriaNoPeriodo(items, compras = [], periodoChave, categorias, chaveDoPeriodo) {
  const comprados = [...items, ...compras].filter(
    (item) => item.checked && periodoDoItem(item, chaveDoPeriodo) === periodoChave
  );

  const totaisPorSlug = new Map();
  comprados.forEach((item) => {
    const totalAtual = totaisPorSlug.get(item.categoria) || 0;
    totaisPorSlug.set(item.categoria, totalAtual + valorGastoItem(item));
  });

  return [...totaisPorSlug.entries()]
    .filter(([, total]) => total > 0)
    .map(([slug, total]) => {
      if (slug === NAO_ESPECIFICADO) {
        return { slug, nome: "Não especificado", cor: "verde", total };
      }
      const categoria = categorias.find((candidata) => candidata.slug === slug);
      return {
        slug,
        nome: categoria ? categoria.nome : slug,
        cor: categoria ? categoria.cor : "verde",
        total
      };
    })
    .sort((a, b) => b.total - a.total);
}

export function deslocarSemana(semanaKey, delta) {
  const [ano, mes, dia] = semanaKey.split("-").map(Number);
  const data = new Date(ano, mes - 1, dia + delta * 7);
  const year = data.getFullYear();
  const month = String(data.getMonth() + 1).padStart(2, "0");
  const day = String(data.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function deslocarSemestre(semestreKey, delta) {
  const [anoTexto, semestre] = semestreKey.split("-");
  const ano = Number(anoTexto);
  const indiceAtual = ano * 2 + (semestre === "S2" ? 1 : 0);
  const indiceNovo = indiceAtual + delta;
  const anoNovo = Math.floor(indiceNovo / 2);
  const semestreNovo = indiceNovo % 2 === 0 ? "S1" : "S2";
  return `${anoNovo}-${semestreNovo}`;
}

export function deslocarAno(anoKey, delta) {
  return String(Number(anoKey) + delta);
}

export const GRANULARIDADES = {
  semana: { chave: weekKeyFromTime, label: formatWeekLabel, deslocar: deslocarSemana },
  mes: { chave: monthKeyFromTime, label: formatMonthLabel, deslocar: deslocarMes },
  semestre: { chave: semesterKeyFromTime, label: formatSemesterLabel, deslocar: deslocarSemestre },
  ano: { chave: yearKeyFromTime, label: formatYearLabel, deslocar: deslocarAno }
};
