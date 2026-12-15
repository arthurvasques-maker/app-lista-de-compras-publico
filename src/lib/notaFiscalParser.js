/**
 * Parse NFC-e (Nota Fiscal de Consumidor Eletrônica) text into structured data.
 * Does not extract or store CPF even if present in the text.
 */

/**
 * Convert Brazilian-formatted money string to number
 * "1.202,29" -> 1202.29
 * "12,50" -> 12.50
 */
function parseBrazilianMoney(str) {
  if (!str) return 0;
  // Strip thousand separators (.), then replace decimal comma with dot
  const normalized = str.replace(/\./g, "").replace(",", ".");
  return parseFloat(normalized);
}

/**
 * Parse pasted NFC-e text into structured nota fiscal object
 * @param {string} texto - Full pasted text from SEFAZ portal
 * @returns {object} Structured nota with estabelecimento, emissao, itens, etc.
 */
export function parseNotaFiscal(texto) {
  // Extract estabelecimento nome and CNPJ
  const estabelecimentoMatch = texto.match(
    /DOCUMENTO AUXILIAR DA NOTA FISCAL DE CONSUMIDOR ELETRÔNICA\n([^\n]+)\nCNPJ:\s*([\d./-]+)/
  );
  const estabelecimento = {
    nome: estabelecimentoMatch ? estabelecimentoMatch[1].trim() : "",
    cnpj: estabelecimentoMatch ? estabelecimentoMatch[2].trim() : "",
  };

  // Extract emissão (date and time)
  let emissao = 0;
  const emissaoMatch = texto.match(
    /Emissão:\s*(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/
  );
  if (emissaoMatch) {
    const [, dia, mes, ano, hora, min, seg] = emissaoMatch;
    emissao = new Date(
      parseInt(ano, 10),
      parseInt(mes, 10) - 1, // JavaScript months are 0-indexed
      parseInt(dia, 10),
      parseInt(hora, 10),
      parseInt(min, 10),
      parseInt(seg, 10)
    ).getTime();
  }

  // Extract qtdTotalItensDeclarado
  const qtdMatch = texto.match(/Qtd\.\s*total de itens:\s*\n*(\d+)/);
  const qtdTotalItensDeclarado = qtdMatch ? parseInt(qtdMatch[1], 10) : 0;

  // Extract valorTotalDeclarado
  const valorMatch = texto.match(/Valor total R\$:\s*\n*([\d.,]+)/);
  const valorTotalDeclarado = valorMatch ? parseBrazilianMoney(valorMatch[1]) : 0;

  // Extract valorPago (valor efetivamente pago, já descontado de qualquer
  // desconto no nível do pedido). Quando a nota não tem essa seção (ou o
  // formato varia), cai de volta pro valor total — sem desconto, os dois
  // são iguais, então o Dashboard nunca fica subitamente zerado por engano.
  const valorPagoMatch = texto.match(/Valor a pagar R\$:\s*\n*([\d.,]+)/);
  const valorPago = valorPagoMatch ? parseBrazilianMoney(valorPagoMatch[1]) : valorTotalDeclarado;

  // Extract all items using the validated regex
  const itemRegex =
    /([^\n]+?)\s*\(Cód: (\d+)\)[\s\S]*?Qtde\.:\s*([\d.]+)\s*UN:\s*(\S+)\s*Vl\. Unit\.:\s*([\d.,]+)\n([\d.,]+)/g;

  const itens = [];
  let match;
  while ((match = itemRegex.exec(texto)) !== null) {
    const [, nome, codigo, quantidade, unidade, valorUnitario, valorTotal] = match;

    itens.push({
      nome: nome.trim(),
      codigo: codigo.trim(),
      quantidade: parseFloat(quantidade),
      unidade: unidade.trim(),
      valorUnitario: parseBrazilianMoney(valorUnitario),
      valorTotal: parseBrazilianMoney(valorTotal),
    });
  }

  return {
    estabelecimento,
    emissao,
    itens,
    qtdTotalItensDeclarado,
    valorTotalDeclarado,
    valorPago,
  };
}

/**
 * Calculate sum of all item values in a nota
 * @param {Array} itens - Array of item objects with valorTotal
 * @returns {number} Sum of all valorTotal values
 */
export function somaItens(itens) {
  return itens.reduce((sum, item) => sum + (item.valorTotal || 0), 0);
}
