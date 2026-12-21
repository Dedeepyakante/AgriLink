// Synthetic software checks only. No network requests, keys or real documents are used.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = name => fs.readFileSync(root + name, 'utf8');
let checks = 0;
function check(name, fn) { fn(); checks++; console.log('PASS: ' + name); }
function load(name, imports, extra = {}) {
  const exports = {};
  const code = ts.transpileModule(read(name), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, require: key => {
    if (!(key in imports)) throw Error('Unexpected import: ' + key);
    return imports[key];
  }, Error, SyntaxError, Response, Request, URL, crypto, Uint8Array, TextEncoder, Date, Intl, AbortSignal, btoa, ...extra }, { filename: name });
  return exports;
}
const rules = load('app/document-ai-rules.ts', {});
const claim = { kind: 'farmer', name: 'Test Farmer', plot: 'Plot 7', season: 'Kharif 2026', cultivationType: 'owner', crop: '' };
const extraction = { readability: 'readable', document_type: 'land_record', owner_names: ['Test Farmer'], tenant_names: [], cultivator_names: [], plot_references: ['Plot 7'], seasons: [], crops: [], lease_start: null, lease_end: null, notes: [] };
const evaluate = (changes = {}, submission = claim, duplicate = false) => rules.evaluateExtraction(rules.parseExtraction({ ...extraction, ...changes }), submission, duplicate, '2026-10-11');
check('Matching text never proves authority or cultivation', () => {
  const r = evaluate(); assert.equal(r.status, 'consistent'); assert.equal(r.authorityVerified, false); assert.equal(r.cultivationVerified, false);
});
check('A landowner name cannot serve as a tenant name', () => {
  assert.equal(evaluate({ document_type: 'lease', lease_start: '2026-01-01', lease_end: '2026-12-31' }, { ...claim, cultivationType: 'tenant' }).status, 'incomplete');
});
check('Current, expired and future leases are distinguished', () => {
  const lease = { document_type: 'lease', tenant_names: ['Test Farmer'], lease_start: '2026-01-01', lease_end: '2026-12-31' };
  const tenant = { ...claim, cultivationType: 'tenant' };
  assert.equal(evaluate(lease, tenant).status, 'consistent');
  assert.equal(evaluate({ ...lease, lease_end: '2026-09-30' }, tenant).status, 'mismatch');
  assert.equal(evaluate({ ...lease, lease_start: '2026-11-01' }, tenant).status, 'mismatch');
});
check('Unreadable, incomplete, identity-only and wrong-plot evidence do not pass', () => {
  assert.equal(evaluate({ readability: 'unreadable' }).status, 'unreadable');
  assert.equal(evaluate({ readability: 'partial' }).status, 'incomplete');
  assert.equal(evaluate({ document_type: 'identity_only' }).status, 'incomplete');
  assert.equal(evaluate({ plot_references: ['Plot 8'] }).status, 'mismatch');
});
check('Crop evidence needs an explicit cultivator, crop and season', () => {
  const crop = { ...claim, kind: 'crop', crop: 'Tomato' };
  const proof = { document_type: 'cultivation_report', cultivator_names: ['Test Farmer'], crops: ['Tomato'], seasons: ['Kharif 2026'] };
  assert.equal(evaluate(proof, crop).status, 'consistent');
  assert.equal(evaluate({ ...proof, crops: ['Onion'] }, crop).status, 'mismatch');
  assert.equal(evaluate({ ...proof, seasons: [] }, crop).status, 'incomplete');
  assert.equal(evaluate({ ...proof, cultivator_names: [] }, crop).status, 'incomplete');
});
check('Duplicate evidence requires independent confirmation', () => assert.equal(evaluate({}, claim, true).status, 'incomplete'));
check('Unexpected output, invalid dates and oversized values are rejected', () => {
  for (const changes of [{ authorityVerified: true }, { readability: ['readable'] }, { lease_end: '2026-02-30' }, { notes: ['x'.repeat(501)] }, { owner_names: [1] }]) {
    assert.throws(() => rules.parseExtraction({ ...extraction, ...changes }), /invalid_ai_output/);
  }
});

const db = new DatabaseSync(':memory:');
for (const name of fs.readdirSync(root + 'drizzle').filter(n => /^000[0-5]_.*\.sql$/.test(n)).sort()) db.exec(read('drizzle/' + name));
const d1 = { prepare(sql) {
  let args = [];
  return { bind(...values) { args = values; return this; },
    async first() { return db.prepare(sql).get(...args) || null; },
    async run() { return { meta: { changes: Number(db.prepare(sql).run(...args).changes) } }; }
  };
} };
const files = new Map();
function putFile(owner, key, type = 'application/pdf', bytes = new TextEncoder().encode('%PDF-1.4 Synthetic test ' + key)) {
  files.set(key, { customMetadata: { owner }, httpMetadata: { contentType: type }, size: bytes.length, arrayBuffer: async () => bytes.slice().buffer });
}
function seed(id, document = 'docs/' + id + '.pdf', route = 'document') {
  db.prepare('INSERT INTO profiles(user_id,role,name,phone,location,created_at) VALUES(?,?,?,?,?,?)').run(id, 'farmer', claim.name, '0000000000', 'Test village', 1);
  db.prepare('INSERT INTO farmer_checks(user_id,document_key,status,updated_at,cultivation_type,verification_route,plot,season) VALUES(?,?,?,?,?,?,?,?)').run(id, document, 'pending', 1, 'owner', route, claim.plot, claim.season);
  if (document) putFile(id, document);
}
for (const id of ['farmer', 'other', 'stale', 'malformed', 'wrong-file']) seed(id);
seed('field', '', 'field');
let identity = null, calls = 0, providerHook = null;
const cfg = { DOCUMENT_AI_ENABLED: 'true', OPENAI_API_KEY: 'synthetic-test-value' };
const successful = value => Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }] });
const service = load('app/document-ai.ts', {
  'cloudflare:workers': { env: cfg },
  './auth-provider': { appUser: async () => identity, isAdmin: user => user?.source === 'admin' },
  '../db/raw': { database: () => d1, bucket: () => ({ get: async key => files.get(key) || null }) },
  './document-ai-rules': rules
}, { fetch: async (url, options) => {
  calls++;
  assert.equal(url, 'https://api.openai.com/v1/responses');
  const payload = JSON.parse(options.body);
  assert.equal(payload.store, false); assert.equal(payload.text.format.strict, true);
  assert.ok(payload.input[0].content[1].file_data.startsWith('data:application/pdf;base64,'));
  return providerHook ? providerHook() : successful(extraction);
} });
async function call(who, method = 'GET', data = {}, headers = {}) {
  identity = who ? { userId: who, source: who === 'admin' ? 'admin' : 'supabase' } : null;
  const parameters = new URLSearchParams({ kind: data.kind || 'farmer', target: data.target || who || '' });
  const req = new Request('https://agrilink.test/api/document-ai?' + parameters, {
    method, ...(method === 'POST' ? { headers: { Origin: 'https://agrilink.test', 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ kind: 'farmer', consent: true, ...data }) } : {})
  });
  const response = await service.documentAI(req);
  return { status: response.status, data: await response.json() };
}
assert.equal((await call(null)).status, 401);
assert.equal((await call('other', 'GET', { target: 'farmer' })).status, 404);
assert.equal((await call('admin', 'GET', { target: 'farmer' })).status, 200);
assert.equal((await call('admin', 'POST', { target: 'farmer' })).status, 404);
assert.equal((await call('farmer', 'POST', {}, { Origin: 'https://foreign.test' })).status, 403);
assert.equal((await call('farmer', 'POST', { consent: false })).status, 400);
assert.equal((await call('field', 'POST')).status, 400);
putFile('someone-else', 'docs/wrong-file.pdf');
assert.equal((await call('wrong-file', 'POST')).status, 404);
assert.equal(calls, 0); checks++; console.log('PASS: Authentication, ownership, consent, origin and file-owner checks block provider calls');

const first = await call('farmer', 'POST');
assert.equal(first.status, 200); assert.equal(first.data.screening.status, 'consistent');
assert.equal((await call('farmer', 'POST')).data.cached, true);
assert.equal(calls, 1);
assert.ok(!JSON.stringify(first.data).includes('document_key'));
checks++; console.log('PASS: Screening is private, cached and does not repeat provider calls');

let release, started;
const entered = new Promise(resolve => { started = resolve; });
providerHook = async () => { started(); return new Promise(resolve => { release = () => resolve(successful(extraction)); }); };
const pending = call('other', 'POST'); await entered;
assert.equal((await call('other', 'POST')).status, 429);
release(); assert.equal((await pending).status, 200);
checks++; console.log('PASS: Atomic database lock prevents simultaneous provider calls');

providerHook = () => {
  db.prepare("UPDATE farmer_checks SET plot='Changed plot' WHERE user_id='stale'").run();
  return successful(extraction);
};
assert.equal((await call('stale', 'POST')).status, 409);
assert.equal((await call('stale')).data.screening.status, 'not_checked');
checks++; console.log('PASS: Changed claims cannot display an old screening as current');

providerHook = () => successful({ ...extraction, authorityVerified: true });
assert.equal((await call('malformed', 'POST')).status, 503);
assert.equal((await call('malformed')).data.screening.status, 'error');
assert.equal((await call('malformed', 'POST')).status, 429);
assert.equal(db.prepare("SELECT count(*) AS n FROM farmer_checks WHERE status<>'pending'").get().n, 0);
checks++; console.log('PASS: Invalid provider output fails closed; screening never grants approval');

db.prepare('INSERT INTO crops(id,owner_id,name,category,farmer_name,location,price,stock,created_at) VALUES(?,?,?,?,?,?,?,?,?)').run('crop-1', 'farmer', 'Tomato', 'Vegetables', claim.name, 'Test village', 1000, 20, 1);
db.prepare('INSERT INTO crop_evidence VALUES(?,?,?,?,?,?)').run('crop-1', claim.plot, claim.season, 1, '2026-10-11', 'docs/crop.pdf');
putFile('farmer', 'docs/crop.pdf');
providerHook = () => successful({ ...extraction, document_type: 'cultivation_report', cultivator_names: [claim.name], crops: ['Tomato'], seasons: [claim.season] });
assert.equal((await call('other', 'POST', { kind: 'crop', target: 'crop-1' })).status, 404);
assert.equal((await call('farmer', 'POST', { kind: 'crop', target: 'crop-1' })).data.screening.status, 'consistent');
checks++; console.log('PASS: Crop screening checks the saved crop and its owner');
db.close();
console.log(`${checks} synthetic check groups passed. Live extraction accuracy and browser sign-in were not tested.`);
