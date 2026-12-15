/**
 * Extrai as palavras de um nome, normalizando para uppercase e removendo diacríticos.
 * @param {string} nome
 * @returns {string[]} Array de palavras em uppercase, sem diacríticos
 */
function normalizarNome(nome) {
  const normalizado = nome.normalize("NFKD").replace(/[̀-ͯ]/g, "").toUpperCase();
  return normalizado.split(/\W+/).filter(Boolean);
}

/**
 * Conta quantas palavras são compartilhadas entre dois arrays de palavras.
 * @param {string[]} palavrasA
 * @param {string[]} palavrasB
 * @returns {number} Número de palavras em comum
 */
function contarPalavrasComuns(palavrasA, palavrasB) {
  const setB = new Set(palavrasB);
  return palavrasA.filter((palavra) => setB.has(palavra)).length;
}

/**
 * Obtém a data do calendário (dia, mês, ano) de um timestamp.
 * @param {number} timestamp
 * @returns {string} String no formato "YYYY-MM-DD"
 */
function getCalendarDate(timestamp) {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Calcula a diferença em dias entre duas datas (apenas calendário).
 * @param {number} timestamp1
 * @param {number} timestamp2
 * @returns {number} Diferença em dias
 */
function getDaysDifference(timestamp1, timestamp2) {
  const date1 = new Date(timestamp1);
  const date2 = new Date(timestamp2);
  date1.setHours(0, 0, 0, 0);
  date2.setHours(0, 0, 0, 0);
  const diffMs = date1 - date2;
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Filtra histórico por data: primeiro tenta o mesmo dia da emissão,
 * se vazio, expande pra ±1 dia.
 * @param {Array} historico
 * @param {number} emissao Timestamp da emissão
 * @returns {Array} Histórico filtrado
 */
function filtrarPorData(historico, emissao) {
  const mesmodia = historico.filter((entry) => getDaysDifference(entry.completedAt, emissao) === 0);
  if (mesmodia.length > 0) {
    return mesmodia;
  }
  // Expande pra ±1 dia
  return historico.filter((entry) => {
    const diff = Math.abs(getDaysDifference(entry.completedAt, emissao));
    return diff <= 1;
  });
}

/**
 * Encontra a melhor sugestão de histórico pra um item da nota,
 * baseado em correspondência de nome dentro de uma janela de data.
 * @param {Object} itemNota
 * @param {Array} historico
 * @param {number} emissao
 * @returns {Object|null} Entrada do histórico com melhor score, ou null
 */
function encontrarMelhorSugestao(itemNota, historico, emissao) {
  const candidatos = filtrarPorData(historico, emissao);
  if (candidatos.length === 0) {
    return null;
  }

  const palavrasNota = normalizarNome(itemNota.nome);
  let melhorCandidato = null;
  let melhorScore = 0;

  for (const candidato of candidatos) {
    const palavrasCandidato = normalizarNome(candidato.name);
    const score = contarPalavrasComuns(palavrasNota, palavrasCandidato);
    if (score > melhorScore) {
      melhorScore = score;
      melhorCandidato = candidato;
    }
  }

  return melhorCandidato;
}

/**
 * Faz correspondência de itens da nota fiscal com histórico de compras.
 * Para cada item da nota, tenta encontrar uma sugestão de histórico
 * baseado em data e nome.
 * @param {Array} itensDaNota Array de itens da nota
 * @param {Array} historico Array de entradas do histórico
 * @param {number} emissao Timestamp da emissão da nota
 * @returns {Array} Array de { itemNota, sugestao: historicoEntry | null }
 */
export function casarItensDaNota(itensDaNota, historico, emissao) {
  return itensDaNota.map((itemNota) => ({
    itemNota,
    sugestao: encontrarMelhorSugestao(itemNota, historico, emissao),
  }));
}
