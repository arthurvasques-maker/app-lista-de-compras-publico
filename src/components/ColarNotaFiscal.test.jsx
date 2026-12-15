import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ColarNotaFiscal } from "./ColarNotaFiscal";

// Mesmo texto real colado do portal da SEFAZ-DF (NFC-e) usado em
// src/lib/notaFiscalParser.test.js (Task 1 deste plano). CPF do consumidor já
// vem redigido ("000.000.000-00") na fonte -- o parser nunca lê esse campo.
const TEXTO_NOTA_VALIDA = `Visualizar NFC-e Detalhada Imprimir Danfe
DOCUMENTO AUXILIAR DA NOTA FISCAL DE CONSUMIDOR ELETRÔNICA
S.A. ATACADISTA DE ALIMENTOS LTDA 02- TAG SUL
CNPJ: 07.738.069/0002-47
Q CSG 20, LOTE 2, LOJA 01, TAGUATINGA SUL, BRASILIA, DF

SALG RUFFLES 68G CEBOLA E SALSA (Cód: 377201)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 6,99
6,99

SALG DORITOS 60G DINAM PIMENTA MEX (Cód: 377219)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 5,29
5,29

SALG DORITOS 60G DINAM PIMENTA MEX (Cód: 377219)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 5,29
5,29

EQLIBRI PANETINI 40G PRESUNTO DEFUMADO (Cód: 337324)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 2,99
2,99

SALG RUFFLES 68G SAL (Cód: 377199)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 6,99
6,99

SALG RUFFLES 68G CEBOLA E SALSA (Cód: 377201)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 6,99
6,99

BATATA PALHA KARI KARI 100G EXTRA FINA (Cód: 372345)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 5,99
5,99

BATATA SENSACOES 70G PEITO DE PERU (Cód: 377546)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 6,99
6,99

BATATA SENSACOES 70G FRANGO GRELHADO (Cód: 377196)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 6,99
6,99

SALG RUFFLES 68G SAL (Cód: 377199)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 6,99
6,99

EQLIBRI PANETINI 40G PRESUNTO DEFUMADO (Cód: 337324)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 2,99
2,99

BATATA PALHA KARI KARI 100G EXTRA FINA (Cód: 372345)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 5,99
5,99

SALG RUFFLES 68G CEBOLA E SALSA (Cód: 377201)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 6,99
6,99

BATATA LAYS 62G SALT VINEGAR (Cód: 386594)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 6,99
6,99

SALG CHEETOS 35G LUA (Cód: 377185)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 2,99
2,99

SALG RUFFLES 68G CEBOLA E SALSA (Cód: 377201)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 6,99
6,99

GUARDANAPO COQUETEL 22X23CM (Cód: 319277)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 2,69
2,69

GUARDANAPO COQUETEL 22X23CM (Cód: 319277)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 2,69
2,69

GUARDANAPO COQUETEL 22X23CM (Cód: 319277)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 2,69
2,69

GUARDANAPO COQUETEL 22X23CM (Cód: 319277)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 2,69
2,69

GUARDANAPO COQUETEL 22X23CM (Cód: 319277)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 2,69
2,69

GUARDANAPO COQUETEL 22X23CM (Cód: 319277)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 2,69
2,69

GUARDANAPO COQUETEL 22X23CM (Cód: 319277)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 2,69
2,69

GUARDANAPO COQUETEL 22X23CM (Cód: 319277)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 2,69
2,69

BATATA SENSACOES 70G FRANGO GRELHADO (Cód: 377196)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 6,99
6,99

BATATA SENSACOES 70G PEITO DE PERU (Cód: 377546)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 6,99
6,99

ALGODAO APOLO 35G DISCOS (Cód: 327919)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 3,99
3,99

ALGODAO APOLO 35G DISCOS (Cód: 327919)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 3,99
3,99

BASTONETE TOPZ 150UN (Cód: 302572)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 5,49
5,49

LIMPA VIDROS TUDO 500ML (Cód: 338190)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 4,49
4,49

BOMBOM LACTA OURO BRANCO 1KG (Cód: 1726)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 39,90
39,90

BOMBOM LACTA SONHO DE VALSA 1KG (Cód: 570)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 39,90
39,90

OLEO DE GERGELIM 100ML NATURAL KARUI (Cód: 355206)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 21,90
21,90

SALG DORITOS 60G DINAM PIMENTA MEX (Cód: 377219)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 5,29
5,29

MOLHO INGLES PONZAN 150ML (Cód: 364348)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 4,69
4,69

CROCANTISSIMO 40G QUEIJO E CEBOLA (Cód: 332000)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 3,48
3,48

ESPONJA SCOTCHBRITE DE INOX LIMP PESADA (Cód: 302285)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 8,99
8,99

MOSTARDA HEINZ 255G (Cód: 303992)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 16,99
16,99

BALA FLORES 500G BRAZILIAN COFFEE (Cód: 338130)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 14,79
14,79

BALA FLORESTAL MOLE SORT 500G (Cód: 373184)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 7,49
7,49

PIMENTAO VERMELHO KG (Cód: 297113)

Vl. Total

Qtde.: 0.4260 UN: KG Vl. Unit.: 34,90
14,87

CROCANTISSIMO 40G QUEIJO E CEBOLA (Cód: 332000)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 3,48
3,48

MIXED NUTS AGTAL ORIGINAL 50G (Cód: 377927)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 4,99
4,99

MIXED NUTS AGTAL ORIGINAL 50G (Cód: 377927)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 4,99
4,99

MIXED NUTS AGTAL ORIGINAL 50G (Cód: 377927)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 4,99
4,99

MIXED NUTS AGTAL ORIGINAL 50G (Cód: 377927)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 4,99
4,99

MIXED NUTS AGTAL ORIGINAL 50G (Cód: 377927)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 4,99
4,99

CROCANTISSIMO 40G QUEIJO E CEBOLA (Cód: 332000)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 3,48
3,48

TOALHA DE PAPEL KITCHEN 120 FLS (Cód: 378699)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 5,99
5,99

GENGIBRE KG (Cód: 338587)

Vl. Total

Qtde.: 0.0520 UN: KG Vl. Unit.: 6,99
0,36

ESPONJA M USO COZ 3M SCOTCHBRITE 4UN (Cód: 359731)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 8,49
8,49

MORANGO 250G (Cód: 354040)

Vl. Total

Qtde.: 1.0000 UN: BJ Vl. Unit.: 6,99
6,99

EQLIBRI PANETINI 40G PRESUNTO DEFUMADO (Cód: 337324)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 2,99
2,99

FEIJAO CARIOCA DONA DE 1KG (Cód: 360491)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 7,79
7,79

CASTANHA DE CAJU DUNORTE TOR SAL 1,005KG (Cód: 333831)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 119,90
119,90

PRESUNTO FAT SEARA 180G (Cód: 370700)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 8,99
8,99

MANTEIGA ITAMBE TABLETE CSAL 200GR (Cód: 303394)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 9,49
9,49

MANTEIGA ITAMBE TABLETE CSAL 200GR (Cód: 303394)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 9,49
9,49

MANTEIGA ITAMBE TABLETE CSAL 200GR (Cód: 303394)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 9,49
9,49

LIMP VEJA COZINHA 400ML RF LIMAO (Cód: 350232)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 10,49
10,49

CREME DE LEITE PIRACANJUBA 200GR (Cód: 314269)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 2,99
2,99

CREME DE LEITE PIRACANJUBA 200GR (Cód: 314269)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 2,99
2,99

CREME DE LEITE PIRACANJUBA 200GR (Cód: 314269)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 2,99
2,99

CREME DE LEITE PIRACANJUBA 200GR (Cód: 314269)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 2,99
2,99

QUEIJO MINAS PADRAO HEBROM FRAC KG (Cód: 376038)

Vl. Total

Qtde.: 0.4800 UN: KG Vl. Unit.: 69,99
33,60

QUEIJO MINAS PADRAO HEBROM FRAC KG (Cód: 376038)

Vl. Total

Qtde.: 0.5100 UN: KG Vl. Unit.: 69,99
35,69

FILE DE PEITO SEARA IQF 1KG (Cód: 362144)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 16,99
16,99

FILE DE PEITO SEARA IQF 1KG (Cód: 362144)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 16,99
16,99

FILE DE PEITO SEARA IQF 1KG (Cód: 362144)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 16,99
16,99

SAL REFINADO CISNE EXTRA 01KG (Cód: 5012)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 4,99
4,99

MAC UDON 500GR KARUI (Cód: 355179)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 12,99
12,99

MAC UDON 500GR KARUI (Cód: 355179)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 12,99
12,99

OLEO DE SOJA SOYA PET 900ML (Cód: 5090)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 7,39
7,39

MOLHO TOM FUGINI SACHE 300G TRAD (Cód: 306269)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 1,69
1,69

MOLHO TOM FUGINI SACHE 300G TRAD (Cód: 306269)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 1,69
1,69

MOLHO TOM FUGINI SACHE 300G TRAD (Cód: 306269)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 1,69
1,69

MAC BARILLA GR DURO FARFALLE 500G (Cód: 301666)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 9,90
9,90

MAC BARILLA GR DURO FARFALLE 500G (Cód: 301666)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 9,90
9,90

MAC BARILLA GR DURO LINGUINE 500G (Cód: 301662)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 9,90
9,90

REFR SCHWEPPES 310ML CITRUS LVACUCAR LT (Cód: 368212)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 19,14
19,14

REFR COCA COLA 310ML SEM ACUCAR LT (Cód: 337552)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 19,14
19,14

CERV HOL AMSTEL ULTRA 330ML LONG NECK (Cód: 389031)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 5,49
5,49

CERV HOL AMSTEL ULTRA 330ML LONG NECK (Cód: 389031)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 5,49
5,49

CERV HOL AMSTEL ULTRA 330ML LONG NECK (Cód: 389031)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 5,49
5,49

CERV HOL AMSTEL ULTRA 330ML LONG NECK (Cód: 389031)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 5,49
5,49

CERV HOL AMSTEL ULTRA 330ML LONG NECK (Cód: 389031)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 5,49
5,49

CERV HOL AMSTEL ULTRA 330ML LONG NECK (Cód: 389031)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 5,49
5,49

REFR SCHWEPPES 310ML CITRUS LVACUCAR LT (Cód: 368212)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 19,14
19,14

ESPUM CASA PERINI BRUT 750ML (Cód: 321609)

Vl. Total

Qtde.: 1.0000 UN: GF Vl. Unit.: 39,90
39,90

ESPUM AURORA BRANCO BRUT 750ML (Cód: 330947)

Vl. Total

Qtde.: 1.0000 UN: GF Vl. Unit.: 26,90
26,90

GIN ING TANQUERAY IMPORTED 750ML (Cód: 298830)

Vl. Total

Qtde.: 1.0000 UN: GF Vl. Unit.: 74,90
74,90

VIN CHIL GATO NEGRO CAB SAUV 750ML (Cód: 91398)

Vl. Total

Qtde.: 1.0000 UN: GF Vl. Unit.: 24,99
24,99

LIMP VEJA M USO 500ML PROMO ORIGINAL (Cód: 330139)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 4,99
4,99

VODKA SMIRNOFF RED 998ML (Cód: 93922)

Vl. Total

Qtde.: 1.0000 UN: GF Vl. Unit.: 27,90
27,90

OVOS BRANCO EXTRA PVC MANTIQUEIRA C20UN (Cód: 369568)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 12,99
12,99

OVOS BRANCO EXTRA PVC MANTIQUEIRA C20UN (Cód: 369568)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 12,99
12,99

OVOS BRANCO EXTRA PVC MANTIQUEIRA C20UN (Cód: 369568)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 12,99
12,99

CERV HEINEKEN ULTIMATE 350ML LATA (Cód: 389029)

Vl. Total

Qtde.: 1.0000 UN: UN Vl. Unit.: 69,48
69,48

PAPEL HIG NEVE COMPACTO 30M LV32 PG28 FD (Cód: 332604)

Vl. Total

Qtde.: 1.0000 UN: PT Vl. Unit.: 39,99
39,99

Qtd. total de itens:

99

Valor total R$:

1.202,29

Descontos R$:

11,10

Valor a pagar R$:

1.191,19

Forma de pagamento:

Valor pago R$:

Cartão de Crédito

1.191,19

Informação dos Tributos Totais Incidentes (Lei Federal 12.741/2012) R$:

412,54

Consumidor

CPF:

000.000.000-00

Chave de acesso

Consulte pela Chave de Acesso em: http://www.fazenda.df.gov.br/nfce/consulta

Chave de acesso:

5326 1107 7380 6900 0247 6521 1000 0254 3713 1104 2173

Informações de interesse do contribuinte

5.111.113354.13865.5

Informações gerais da Nota

EMISSÃO NORMAL

Número: 25437 Série: 211 Emissão: 28/11/2026 17:11:30 - Via Consumidor

Protocolo de Autorização: 253260686033930 28/11/2026 17:11:26

Ambiente de Produção - Versão XML: 4.00 - Versão XSLT: 2.03

Data/Hora da Consulta: 4/12/2026 16:06:59
Voltar principal
`;

// Mesmo texto, com o bloco do último item (PAPEL HIG NEVE...) apagado --
// a soma dos itens deixa de bater com "Valor total R$: 1.202,29" declarado
// na própria nota (que não muda), disparando o aviso de integridade.
const ULTIMO_ITEM_BLOCO = `PAPEL HIG NEVE COMPACTO 30M LV32 PG28 FD (Cód: 332604)

Vl. Total

Qtde.: 1.0000 UN: PT Vl. Unit.: 39,99
39,99

`;

const TEXTO_NOTA_TRUNCADA = TEXTO_NOTA_VALIDA.replace(ULTIMO_ITEM_BLOCO, "");

describe("ColarNotaFiscal", () => {
  it("chama onNotaParseada quando o texto colado bate com o total declarado", () => {
    const onNotaParseada = vi.fn();
    render(<ColarNotaFiscal onNotaParseada={onNotaParseada} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: TEXTO_NOTA_VALIDA } });
    fireEvent.click(screen.getByRole("button", { name: /processar/i }));
    expect(onNotaParseada).toHaveBeenCalledWith(
      expect.objectContaining({ valorTotalDeclarado: expect.any(Number) })
    );
  });

  it("mostra um aviso e não chama onNotaParseada quando a soma dos itens não bate com o total declarado", () => {
    const onNotaParseada = vi.fn();
    render(<ColarNotaFiscal onNotaParseada={onNotaParseada} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: TEXTO_NOTA_TRUNCADA } });
    fireEvent.click(screen.getByRole("button", { name: /processar/i }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(onNotaParseada).not.toHaveBeenCalled();
  });

  it("mostra um aviso e não chama onNotaParseada quando o texto colado não tem nenhum item reconhecível", () => {
    const onNotaParseada = vi.fn();
    render(<ColarNotaFiscal onNotaParseada={onNotaParseada} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "texto qualquer sem nota nenhuma" } });
    fireEvent.click(screen.getByRole("button", { name: /processar/i }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(onNotaParseada).not.toHaveBeenCalled();
  });
});
