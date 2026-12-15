// scripts/backup-lista-compras.mjs
//
// Rodado pela GitHub Action .github/workflows/backup-lista-compras.yml,
// uma vez por dia. Lê shopping-lists/<listId exato> (nunca o nó pai — uma
// leitura rasa em shopping-lists.json é negada pelas regras, ver
// docs/superpowers/specs/2026-11-30-lista-compras-seguranca-acesso-design.md,
// seção C) e commita num repositório GitHub privado SEPARADO do código,
// dedicado só a backups.
//
// Variáveis de ambiente obrigatórias (Secrets da Action):
//   BACKUP_DATABASE_URL  — databaseURL do Firebase (ex.: https://<projeto>-default-rtdb.firebaseio.com)
//   BACKUP_LIST_ID       — o listId (token forte) a ser copiado
//   BACKUP_REPO          — "owner/repo" do repositório privado de backups
//   BACKUP_REPO_TOKEN    — Personal Access Token com permissão de escrita nesse repositório
//
// Uso: node scripts/backup-lista-compras.mjs

import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { arquivosParaRemover, caminhoBackup } from "./backupHelpers.mjs";

const { BACKUP_DATABASE_URL, BACKUP_LIST_ID, BACKUP_FAMILY_FOLDER, BACKUP_REPO, BACKUP_REPO_TOKEN } = process.env;

for (const [nome, valor] of Object.entries({ BACKUP_DATABASE_URL, BACKUP_LIST_ID, BACKUP_FAMILY_FOLDER, BACKUP_REPO, BACKUP_REPO_TOKEN })) {
  if (!valor) throw new Error(`Variável de ambiente ${nome} não definida.`);
}

function run(comando, opcoes) {
  execSync(comando, { stdio: "inherit", ...opcoes });
}

async function main() {
  const resposta = await fetch(`${BACKUP_DATABASE_URL}/shopping-lists/${BACKUP_LIST_ID}.json`);
  if (!resposta.ok) throw new Error(`Leitura do Firebase falhou: HTTP ${resposta.status}`);
  const dados = await resposta.text();

  const pastaRepo = "backup-repo-clone";
  rmSync(pastaRepo, { recursive: true, force: true });
  run(`git clone https://x-access-token:${BACKUP_REPO_TOKEN}@github.com/${BACKUP_REPO}.git ${pastaRepo}`);

  const pastaFamilia = `${pastaRepo}/backups/${BACKUP_FAMILY_FOLDER}`;
  const caminho = caminhoBackup(BACKUP_FAMILY_FOLDER);
  mkdirSync(pastaFamilia, { recursive: true });
  writeFileSync(`${pastaRepo}/backups/${caminho}`, dados);

  const arquivos = readdirSync(pastaFamilia);
  for (const arquivo of arquivosParaRemover(arquivos, 30)) {
    rmSync(`${pastaFamilia}/${arquivo}`);
  }

  run("git add -A", { cwd: pastaRepo });
  const dataBackup = caminho.split('/')[1].split('.')[0];
  run(`git -c user.email="backup@lista-compras" -c user.name="Backup Lista de Compras" commit -m "backup ${dataBackup}" --allow-empty`, {
    cwd: pastaRepo
  });
  run("git push", { cwd: pastaRepo });

  console.log(`Backup salvo em ${BACKUP_REPO}/backups/${caminho}`);
}

main().catch((err) => {
  console.error("Backup falhou:", err);
  process.exit(1);
});
