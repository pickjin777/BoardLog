import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../supabase/migrations', import.meta.url));
const dir = existsSync(root) ? root : null;
const files = dir ? readdirSync(dir).filter((name) => name.endsWith('.sql')) : [];

const forbidden = [
  { name: 'DROP', re: /\bDROP\b/i },
  { name: 'RENAME', re: /\bRENAME\b/i },
  { name: 'ALTER TYPE', re: /\bALTER\b[^;]*\bTYPE\b/i }
];

if (!dir || files.length === 0) {
  console.log('check-migrations: no files');
  process.exit(0);
}

const hits = [];
for (const name of files) {
  const text = readFileSync(join(dir, name), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/--.*$/gm, '');
  for (const rule of forbidden) {
    if (rule.re.test(text)) hits.push(`${name}: ${rule.name}`);
  }
}

if (hits.length > 0) {
  console.error(hits.join('\n'));
  process.exit(1);
}

console.log(`check-migrations: ${files.length} file(s) ok`);
