// scripts/backupHelpers.mjs
//
// Nomes de arquivo no formato YYYY-MM-DD.json ordenam cronologicamente
// como string, então um sort() simples já coloca os mais antigos primeiro.
export function arquivosParaRemover(nomesArquivos, manter = 30) {
  const ordenados = [...nomesArquivos].sort();
  if (ordenados.length <= manter) return [];
  return ordenados.slice(0, ordenados.length - manter);
}

export function caminhoBackup(pastaFamilia, data = new Date()) {
  const iso = data.toISOString().slice(0, 10);
  return `${pastaFamilia}/${iso}.json`;
}
