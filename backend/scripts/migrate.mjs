import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { neon } from '@neondatabase/serverless';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbUrl = (process.env.DATABASE_URL || '').trim();

if (!dbUrl) {
  console.error('Erro: defina DATABASE_URL no arquivo backend/.env antes de rodar a migração no Neon.');
  process.exit(1);
}

const sql = neon(dbUrl);
const schemaPath = path.join(__dirname, '..', 'db', 'schema.sql');
const rawSql = fs.readFileSync(schemaPath, 'utf8');

// Splits top-level SQL statements safely (schema has no dollar-quoted functions).
const statements = rawSql
  .split(/;\s*(?:\r?\n|$)/)
  .map((s) => s.replace(/^\s*--.*$/gm, '').trim())
  .filter(Boolean);

console.log(`Aplicando ${statements.length} comandos SQL no Neon...`);
for (const stmt of statements) {
  await sql.query(stmt);
}
console.log('Migração concluída com sucesso!');
