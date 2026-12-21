export const SCREENING_VERSION = 'agrilink-document-reading-20261115-v6';
const list = { type: 'array', items: { type: 'string' } };
export const extractionSchema = {
  type: 'object', additionalProperties: false,
  properties: {
    readability: { type: 'string', enum: ['readable', 'partial', 'unreadable'] },
    document_type: { type: 'string', enum: ['land_record', 'lease', 'cultivation_report', 'identity_only', 'other'] },
    owner_names: list, tenant_names: list, cultivator_names: list,
    plot_references: list, lp_numbers: list, khata_numbers: list, seasons: list, crops: list,
    lease_start: { type: ['string', 'null'] }, lease_end: { type: ['string', 'null'] }, notes: list,
    districts: list, mandals: list, villages: list, states: list, areas: list,
    dates_found: list
  },
  required: ['readability', 'document_type', 'owner_names', 'tenant_names', 'cultivator_names', 'plot_references', 'seasons', 'crops', 'lease_start', 'lease_end', 'notes']
};
export type Extraction = {
  readability: string; document_type: string; owner_names: string[]; tenant_names: string[];
  cultivator_names: string[]; plot_references: string[]; seasons: string[];
  crops: string[]; lease_start: string | null; lease_end: string | null; notes: string[];
  districts?: string[]; mandals?: string[]; villages?: string[]; states?: string[]; areas?: string[];
  dates_found?: string[]; lp_numbers?: string[]; khata_numbers?: string[];
};
export type Claim = { kind: 'farmer' | 'crop'; name: string; plot: string; season: string; cultivationType: string; crop: string };
export function parseExtraction(value: unknown): Extraction {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('invalid_ai_output');
  const e = value as Record<string, unknown>;
  const required = [...extractionSchema.required].sort();
  const keys = Object.keys(e).sort();
  const optionalKeys = ['districts', 'mandals', 'villages', 'states', 'areas', 'dates_found', 'lp_numbers', 'khata_numbers'];
  const coreKeys = keys.filter(k => !optionalKeys.includes(k));
  if (coreKeys.join(',') !== required.join(',')) throw Error('invalid_ai_output');
  if (typeof e.readability !== 'string' || typeof e.document_type !== 'string' ||
      !['readable', 'partial', 'unreadable'].includes(e.readability) ||
      !['land_record', 'lease', 'cultivation_report', 'identity_only', 'other'].includes(e.document_type)) throw Error('invalid_ai_output');
  for (const key of ['owner_names', 'tenant_names', 'cultivator_names', 'plot_references', 'seasons', 'crops', 'notes']) {
    const items = e[key];
    if (!Array.isArray(items) || items.length > 30 || items.some(x => typeof x !== 'string' || x.length > 500)) throw Error('invalid_ai_output');
  }
  for (const key of ['districts', 'mandals', 'villages', 'states', 'areas', 'dates_found', 'lp_numbers', 'khata_numbers']) {
    if (key in e) {
      const items = e[key];
      if (!Array.isArray(items) || items.length > 30 || items.some((x: any) => typeof x !== 'string' || x.length > 500)) throw Error('invalid_ai_output');
    }
  }
  for (const key of ['lease_start', 'lease_end']) {
    const date = e[key];
    if (date !== null && (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) throw Error('invalid_ai_output');
  }
  return e as Extraction;
}
const norm = (s: string) => s.normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
export function evaluateExtraction(e: Extraction, claim: Claim, duplicate: boolean, today: string) {
  const checks: { field: string; result: 'matched' | 'missing' | 'different'; detail: string }[] = [];
  function compare(field: string, values: string[], expected: string) {
    const usable = values.filter(s => s.trim());
    const result = !usable.length ? 'missing' : usable.some(s => norm(s) === norm(expected)) ? 'matched' : 'different';
    checks.push({ field, result, detail: result === 'matched' ? 'Extracted text matches your submitted detail.' :
      result === 'missing' ? 'The AI could not read this detail. It may be absent or unclear.' :
      'The extracted wording differs. Check spelling, language and the original document; this does not prove fraud.' });
  }
  const names = claim.kind === 'crop' ? e.cultivator_names : claim.cultivationType === 'tenant'
    ? [...e.tenant_names, ...e.cultivator_names] : [...e.owner_names, ...e.cultivator_names];
  compare(claim.cultivationType === 'tenant' ? 'Tenant / cultivator name' : 'Farmer name', names, claim.name);
  const parcel = claim.plot.match(/^LP: ([^;]+); Khata: (.+)$/);
  if (parcel) {
    compare('LP number', e.lp_numbers || [], parcel[1]);
    compare('Khata number', e.khata_numbers || [], parcel[2]);
  } else {
    compare('Plot reference', e.plot_references, claim.plot);
  }
  if (claim.kind === 'crop' || e.seasons.length) compare('Season', e.seasons, claim.season);
  if (claim.kind === 'crop') compare('Crop', e.crops, claim.crop);
  const allowed = claim.kind === 'crop' ? ['cultivation_report'] : claim.cultivationType === 'tenant'
    ? ['lease', 'cultivation_report'] : ['land_record', 'cultivation_report'];
  if (!allowed.includes(e.document_type)) checks.push({ field: 'Document type', result: 'missing', detail: 'This file does not establish the requested land, tenancy or cultivation details.' });
  if (claim.cultivationType === 'tenant' && ['lease', 'cultivation_report'].includes(e.document_type)) {
    if (!e.lease_start || !e.lease_end) checks.push({ field: 'Lease period', result: 'missing', detail: 'A current lease period could not be established from the text.' });
    else if (e.lease_end < today || e.lease_start > today || e.lease_start > e.lease_end) checks.push({ field: 'Lease period', result: 'different', detail: 'The extracted lease period does not cover today. Confirm the dates against the original.' });
  }
  let status = e.readability === 'unreadable' ? 'unreadable' : checks.some(c => c.result === 'different') ? 'mismatch' :
    e.readability === 'partial' || checks.some(c => c.result === 'missing') ? 'incomplete' : 'consistent';
  const messages = [...e.notes];
  if (duplicate) messages.push('The same file was previously submitted by another account. Shared land or tenancy can be legitimate; independent confirmation is needed.');
  if (claim.kind === 'farmer' && !e.seasons.length) messages.push('Current-season cultivation is not established by this document.');
  if (e.states?.length) messages.push('State identified: ' + e.states.join(', '));
  if (e.districts?.length) messages.push('District: ' + e.districts.join(', '));
  if (e.mandals?.length) messages.push('Mandal/Taluka: ' + e.mandals.join(', '));
  if (e.villages?.length) messages.push('Village: ' + e.villages.join(', '));
  if (e.areas?.length) messages.push('Area: ' + e.areas.join(', '));
  return { status, extracted: e, checks, messages, authorityVerified: false, cultivationVerified: false,
    nextStep: 'Confirm issuer records or obtain an FPO field visit before treating the cultivation claim as verified.' };
}
