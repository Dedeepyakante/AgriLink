import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const args = process.argv.slice(2);
if (args.length && (args[0] !== '--project' || args.length !== 2)) throw Error('Usage: node Install-AgriLink.mjs --project "PATH TO THE FOLDER CONTAINING package.json"');
const candidate = args[1] || (fs.existsSync(path.join(process.cwd(), 'package.json')) ? process.cwd() : path.join(os.homedir(), 'Downloads', 'AgriLink_VSCode', 'AgriLink'));
const root = path.resolve(candidate);
for (const name of ['package.json', 'app/auth-provider.ts', 'app/client.tsx', 'db/raw.ts', 'scripts/setup-local.mjs', 'wrangler.local.json', 'drizzle/0002_nice_true_believers.sql']) {
  if (!fs.existsSync(path.join(root, name))) throw Error('Missing ' + name + ' in ' + root + '. Choose the independent AgriLink project folder using --project. No files changed.');
}
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
if (pkg.name !== 'agrilink') throw Error('This is not the expected AgriLink project. No files changed.');
const manifest = JSON.parse(fs.readFileSync(path.join(here, 'manifest.json'), 'utf8'));
const digest = data => createHash('sha256').update(data).digest('hex');
const staged = [];
for (const item of manifest.files) {
  if (!/^(app|public|db|drizzle|scripts|ml)\//.test(item.path) || item.path.split('/').some(part => part === '..' || part === '.') || item.path.includes('\\')) throw Error('Invalid package path.');
  const source = path.join(here, 'payload', item.path), dest = path.join(root, item.path);
  const data = fs.readFileSync(source);
  if (digest(data) !== item.sha256) throw Error('Incomplete or changed update file: ' + item.path + '. Extract the complete ZIP again. No files changed.');
  if (item.preserve && fs.existsSync(dest)) continue;
  if (fs.existsSync(dest) && digest(fs.readFileSync(dest)) === item.sha256) continue;
  staged.push({ ...item, dest, data });
}
// Stage everything and create backups before changing any existing project source.
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backup = path.join(root, 'update-backups', 'ui-refresh-' + stamp);
if (staged.length) {
  fs.mkdirSync(backup, { recursive: true });
  const created = [];
  for (const file of staged) {
    if (fs.existsSync(file.dest)) {
      const dest = path.join(backup, file.path + '.backup'); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(file.dest, dest);
    } else created.push(file.path);
  }
  fs.writeFileSync(path.join(backup, 'new-files.json'), JSON.stringify(created, null, 2));
  for (const file of staged) { fs.mkdirSync(path.dirname(file.dest), { recursive: true }); fs.writeFileSync(file.dest, file.data); }
  console.log('Updated ' + staged.length + ' files. Previous source files are backed up at: ' + backup);
} else console.log('This UI release is already installed.');
const output = path.join(root, 'public', 'forecast', 'results.json');
if (!fs.existsSync(output)) fs.writeFileSync(output, JSON.stringify({schema_version:1,available:false,data_kind:'not_trained',message:'Historical data and training are required.'},null,2));
console.log('\nProject: ' + root);
console.log('Your credentials, database files, uploaded documents and existing trained results were not replaced.');
console.log('\nNext, run in PowerShell:');
console.log('cd "' + root + '"');
console.log('pnpm --dir . setup:local');
console.log('node scripts/check-translations.mjs');
console.log('# If the free OCR reader is not set up yet: node scripts/setup-free-ocr.mjs');
console.log('node scripts/start-free-agrilink.mjs');
console.log('\nOpen http://localhost:5173 and press Ctrl+F5. Read START_HERE.md from the update ZIP.');
