import { readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const required = ['package.json', 'public/app.js', 'db/schema.ts', 'app/cultivation.ts', 'app/voice.ts',
  'ml/forecast/train.py', 'public/forecast/results.json', 'public/forecast/forecast.js', 'public/required-fields.js',
  'public/document-ai.js', 'app/document-ai.ts', 'app/document-ai-rules.ts', 'app/api/document-ai/route.ts', 'drizzle/0005_document_ai.sql'];
for (const name of required) if (!existsSync(path.join(root, name))) {
  throw Error('Missing ' + name + '. Install the cultivation and ML forecasting updates first, then merge this ZIP into the folder containing package.json. No existing files changed by this installer.');
}
const appPath = path.join(root, 'public/app.js'), schemaPath = path.join(root, 'db/schema.ts');
const marker = 'AGRILINK_AI_FORMS_V1';
let app = readFileSync(appPath, 'utf8'), schema = readFileSync(schemaPath, 'utf8');
if (!app.includes(marker)) {
  const lines = app.split(/\r?\n/);
  function editFunction(name, change) {
    const index = lines.findIndex(line => line.startsWith('function ' + name + '('));
    if (index < 0 || !lines[index].includes('return ')) throw Error('Unrecognized ' + name + ' function. No existing files changed.');
    lines[index] = change(lines[index]);
  }
  editFunction('listingFields', line => {
    const start = line.indexOf('<h3>AI market price guidance</h3>');
    const endTag = '<div id="price-result" aria-live="polite"></div>';
    const end = line.indexOf(endTag, start);
    if (start < 0 || end < 0) throw Error('Unrecognized old price panel. No existing files changed.');
    return line.slice(0, start) + line.slice(end + endTag.length);
  });
  editFunction('reviewPage', line => {
    const old = /<section class="panel"><h2>Automatic market price guidance<\/h2>.*?<\/section>/;
    if (!old.test(line)) throw Error('Unrecognized admin price panel. No existing files changed.');
    return line.replace(old, '');
  });
  editFunction('voiceAdminPanel', line => line.replace("${vt('note')}", "${vt('phoneEvidence')}"));
  editFunction('ordersPage', line => {
    const previous = '${verificationPanel()}${voiceSettings()}';
    if (!line.includes(previous)) throw Error('Unrecognized farmer dashboard. No existing files changed.');
    line = line.replace(previous, '${verificationPanel()}<section data-document-screen data-kind="farmer" data-target="${esc(session.user.id)}"></section><section data-rf-forecast></section>${voiceSettings()}');
    // Older cultivation packages rendered the same verification/voice controls twice.
    line = line.replace(previous, '');
    const end = "${btn('edit',t('edit'),'secondary',`data-id=\"${c.id}\"`)}</div>";
    if (!line.includes(end)) throw Error('Unrecognized crop row. No existing files changed.');
    return line.replace(end, end + '<details class="doc-ai-crop"><summary>AI crop evidence check</summary><section data-document-screen data-kind="crop" data-target="${esc(c.id)}"></section></details>');
  });
  editFunction('reviewActions', line => line.replace('return `', 'return `<details class="doc-ai-crop"><summary>AI document check result</summary><section data-document-screen data-readonly="1" data-kind="${esc(kind)}" data-target="${esc(id)}"></section></details>'));
  editFunction('cultivationFields', line => line.replace(
    'Each submission needs admin review, including resubmissions.',
    'After saving, request an AI document check from your farmer dashboard. Cultivation verification remains pending until the evidence is independently confirmed.'
  ));
  app = lines.join('\n');
  app += '\n// ' + marker + '\n' +
    "Object.assign(voiceWords.en,{note:'Order follow-up note (farmer reply)',phoneEvidence:'Phone ownership confirmation note'});\n" +
    "Object.assign(voiceWords.te,{note:'ఆర్డర్ గురించి రైతు సమాధానం',phoneEvidence:'ఫోన్ యాజమాన్య నిర్ధారణ గమనిక'});\n" +
    "Object.assign(voiceWords.hi,{note:'ऑर्डर पर किसान का जवाब',phoneEvidence:'फ़ोन स्वामित्व की पुष्टि का विवरण'});\n" +
    '(function(){for(const [id,src] of [["required","/required-fields.js?v=20261011"],["document-ai","/document-ai.js?v=20261011"]]){if(document.querySelector("script[data-agri-addon="+id+"]"))continue;const script=document.createElement("script");script.dataset.agriAddon=id;script.src=src;document.body.appendChild(script);}})();\n';
  if (!app.includes('AGRILINK_FORECAST_LOADER_V1')) app +=
    '\n// AGRILINK_FORECAST_LOADER_V1\n(function(){const s=document.createElement("script");s.src="/forecast/forecast.js";s.dataset.agriForecast="1";document.body.appendChild(s);})();\n';
}
if (!schema.includes('export const documentScreenings=')) schema += `
export const documentScreenings=sqliteTable('document_screenings',{
 id:text('id').primaryKey(),userId:text('user_id').notNull(),kind:text('kind').notNull(),targetId:text('target_id').notNull(),
 documentKey:text('document_key').notNull(),documentHash:text('document_hash').notNull(),claimHash:text('claim_hash').notNull(),
 status:text('status').notNull(),resultJson:text('result_json').notNull().default('{}'),model:text('model').notNull(),
 promptVersion:text('prompt_version').notNull(),attempts:integer('attempts').notNull().default(0),runId:text('run_id').notNull().default(''),
 consentAt:integer('consent_at').notNull(),createdAt:integer('created_at').notNull(),updatedAt:integer('updated_at').notNull()
},t=>[uniqueIndex('document_screenings_claim').on(t.userId,t.kind,t.targetId,t.claimHash),
 index('document_screenings_owner').on(t.userId,t.createdAt),index('document_screenings_hash').on(t.documentHash),
 check('document_screenings_kind',sql\`\${t.kind} IN ('farmer','crop')\`),
 check('document_screenings_status',sql\`\${t.status} IN ('pending','processing','consistent','mismatch','unreadable','incomplete','error','outdated')\`)]);
`;
const changed = [[appPath, app], [schemaPath, schema]].filter(([name, text]) => readFileSync(name, 'utf8') !== text);
const stamp = Date.now();
for (const [name] of changed) copyFileSync(name, name + '.before-ai-forms-' + stamp);
for (const [name, text] of changed) writeFileSync(name, text);
console.log(changed.length ? 'AI forms update installed; backups created for changed files.' : 'AI forms update is already installed.');
console.log('Next: pnpm --dir . setup:local, then pnpm --dir . dev. Open localhost:5173 and press Ctrl+F5.');
console.log('Read AI_FORMS_START_HERE.md for historical-data training and optional AI API setup.');
