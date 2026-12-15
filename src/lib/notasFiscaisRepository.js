import { ref, push, set, get } from "firebase/database";
import { notasFiscaisPath } from "./dbPaths";
import { setItemValorReal } from "./itemsRepository";
import { setCompraValorReal, archiveCompraAvulsa } from "./comprasRepository";

export async function existeNotaDuplicada(database, listId, { cnpj, emissao, valorTotalDeclarado }) {
  const notasRef = ref(database, notasFiscaisPath(listId));
  const snapshot = await get(notasRef);
  if (!snapshot.exists()) return false;

  let encontrada = false;
  snapshot.forEach((child) => {
    const nota = child.val() || {};
    if (nota.cnpj === cnpj && nota.emissao === emissao && nota.valorTotalDeclarado === valorTotalDeclarado) {
      encontrada = true;
    }
  });
  return encontrada;
}

export async function salvarNotaFiscal(database, listId, {
  estabelecimento,
  emissao,
  itens,
  valorTotalDeclarado,
  valorPago = valorTotalDeclarado,
  categoriaDaNota,
  decisoesPorItem
}) {
  const notasRef = ref(database, notasFiscaisPath(listId));
  const newNotaRef = push(notasRef);
  const notaFiscalId = newNotaRef.key;

  await set(newNotaRef, {
    estabelecimento: estabelecimento || null,
    cnpj: estabelecimento ? estabelecimento.cnpj : null,
    emissao,
    itens: itens || [],
    valorTotalDeclarado,
    valorPago,
    categoriaDaNota: categoriaDaNota || null,
    decisoes: (decisoesPorItem || []).map(({ itemNota, matchId, matchArquivado }) => ({
      itemNota,
      matchId: matchId || null,
      matchArquivado: Boolean(matchArquivado)
    })),
    criadaEm: Date.now()
  });

  // O Dashboard precisa refletir o que a família de fato pagou, não a soma
  // bruta das linhas — quando a nota tem desconto no nível do pedido (não
  // por item), distribuímos esse desconto proporcionalmente entre os itens.
  // Sem desconto, valorPago === valorTotalDeclarado e fatorPago é 1 (sem
  // efeito nenhum).
  const fatorPago = valorTotalDeclarado > 0 ? valorPago / valorTotalDeclarado : 1;

  for (const { itemNota, matchId, matchArquivado } of decisoesPorItem || []) {
    const valorRealAjustado = Math.round(itemNota.valorTotal * fatorPago * 100) / 100;

    if (matchId) {
      if (matchArquivado) {
        await setCompraValorReal(database, listId, matchId, valorRealAjustado);
      } else {
        await setItemValorReal(database, listId, matchId, valorRealAjustado);
      }
    } else {
      await archiveCompraAvulsa(database, listId, {
        name: itemNota.nome,
        quantity: itemNota.quantidade,
        categoria: categoriaDaNota,
        valorReal: valorRealAjustado,
        completedAt: emissao,
        notaFiscalId
      });
    }
  }

  return notaFiscalId;
}
