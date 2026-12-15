import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { ICONE_SVG } from "./iconeSvg.mjs";

const OUT_DIR = "public/icons";
const TAMANHOS = [
  { nome: "icon-192.png", tamanho: 192 },
  { nome: "icon-512.png", tamanho: 512 },
  { nome: "icon-180.png", tamanho: 180 },
  { nome: "favicon-32.png", tamanho: 32 }
];

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const buffer = Buffer.from(ICONE_SVG);
  for (const { nome, tamanho } of TAMANHOS) {
    await sharp(buffer).resize(tamanho, tamanho).png().toFile(`${OUT_DIR}/${nome}`);
    console.log(`Gerado ${OUT_DIR}/${nome} (${tamanho}x${tamanho})`);
  }
}

main().catch((err) => {
  console.error("Geracao de icones falhou:", err);
  process.exit(1);
});
