import { ref, get, update } from "firebase/database";

// Regrava o campo `ordem` (inteiro sequencial) só das entradas cuja posição
// final de fato mudou nesta chamada, comparando a ordem atual lida do banco
// com a ordem desejada (`ids`). Assim, se outro dispositivo alterou o `ordem`
// de uma entrada que NÃO se moveu aqui, esse valor não é sobrescrito por
// last-writer-wins. `path` chega já montado (ex.: shopping-lists/<id>/items),
// então o helper não depende de nenhum módulo de path.
export async function reorderByPath(database, path, ids) {
  const snapshot = await get(ref(database, path));
  const ordemAtual = new Map();
  snapshot.forEach((child) => {
    ordemAtual.set(child.key, Number((child.val() || {}).ordem ?? 0));
  });

  const ordemAntiga = [...ordemAtual.entries()]
    .filter(([id]) => ids.includes(id))
    .sort((a, b) => a[1] - b[1])
    .map(([id]) => id);

  const updates = {};
  ids.forEach((id, index) => {
    if (ordemAntiga[index] !== id) {
      updates[`${path}/${id}/ordem`] = index;
    }
  });

  if (Object.keys(updates).length > 0) {
    await update(ref(database), updates);
  }
}
