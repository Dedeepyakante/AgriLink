/**
 * land-verify.ts — Official-source assisted verification for AgriLink
 *
 * DESIGN PRINCIPLES:
 * - No automated scraping, CAPTCHA bypass, or API fabrication.
 * - All official sources (Meebhoomi, Bhu Bharati, etc.) provide no public API.
 * - This module: stores user-supplied land details, generates "Open official website"
 *   guidance links, and records user-confirmed field matches from those portals.
 * - Never marks a record "officially verified" from a link click or OCR match alone.
 * - Screenshot uploads are stored but not treated as independent verification.
 * - Status tracking is kept fully separate from the seller-approval decision.
 */

import { database, bucket } from '../db/raw';
import { appUser, isAdmin } from './auth-provider';

type Row = Record<string, any>;
const json = (v: unknown, s = 200) =>
  Response.json(v, { status: s, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

const MAX_SCREENSHOT = 5 * 1024 * 1024;

// Official source configurations — URLs verified October 2025 against live portals.
// No API endpoints exist for any of these sources; all are interactive web portals.
const SOURCES: Record<string, { label: string; url: string; instructions: string }> = {
  meebhoomi_ap: {
    label: 'Meebhoomi (Andhra Pradesh)',
    url: 'https://meebhoomi.ap.gov.in/',
    instructions: 'Select "Adangal" or "1-B (ROR)". Choose your district, mandal and village, enter your survey number and submit. The result shows the recorded pattadar/owner name, area and land classification.',
  },
  bhubharati_ts: {
    label: 'Bhu Bharati (Telangana)',
    url: 'https://bhubharati.telangana.gov.in/',
    instructions: 'Choose "Record of Rights". Select district, mandal and village or enter your 14-digit Bhudhaar parcel ID to view the pattadar name, survey number and area.',
  },
  eservices_tn: {
    label: 'e-Services (Tamil Nadu)',
    url: 'https://eservices.tn.gov.in/eservicesnew/index.html',
    instructions: 'Use "Patta & FMB / Chitta / TSLR Extract". Select district, taluk and village, then enter your survey number or sub-division to see the patta holder name, extent and land class.',
  },
  mahabhumi_mh: {
    label: 'MahaBhumi / Bhulekh (Maharashtra)',
    url: 'https://mahabhumi.gov.in/Mahabhumilink/',
    instructions: 'Select "7/12 Utara" or "8A". Choose district, taluka and village, enter your survey/gat number to see the holder name, area and cultivation details.',
  },
  ngdrs: {
    label: 'NGDRS (Registration Dept.)',
    url: 'https://ngdrs.gov.in/NGDRS_Website/related-links.php',
    instructions: 'Choose your state from the related-links page. On the state portal, use "Search Registered Document" and enter the registration number, year and Sub-Registrar Office to verify the document details.',
  },
  shcil_estamp: {
    label: 'SHCIL e-Stamp Verification',
    url: 'https://www.shcilestamp.com/',
    instructions: 'Click "Verify e-Stamp Certificate". Enter the certificate number shown on your e-stamped document. The portal confirms whether the certificate was issued and its denomination. A verified e-stamp confirms the document was stamped; it does not verify the contents of the agreement.',
  },
  india_gov: {
    label: 'india.gov.in Land Services Directory',
    url: 'https://services.india.gov.in/',
    instructions: 'Search for your state land records service. Navigate to the official state portal to view land records using the guidance provided there.',
  },
};

function stateSource(state: string): string {
  const s = (state || '').toLowerCase().trim();
  if (s.includes('andhra') || s === 'ap') return 'meebhoomi_ap';
  if (s.includes('telangana') || s === 'ts' || s === 'tg') return 'bhubharati_ts';
  if (s.includes('tamil') || s === 'tn') return 'eservices_tn';
  if (s.includes('maharashtra') || s === 'mh') return 'mahabhumi_mh';
  return 'india_gov';
}

function safeStr(v: unknown, max = 500): string {
  if (typeof v !== 'string') return '';
  return v.trim().slice(0, max);
}

function normaliseId(v: string): string {
  return v.normalize('NFKC').replace(/[^a-zA-Z0-9\u0900-\u097F\u0C00-\u0C7F\u0B80-\u0BFF\u0A80-\u0AFF\u0C80-\u0CFF\u0B00-\u0B7F\u0A00-\u0A7F\u0980-\u09FF]/g, '').toUpperCase();
}

function compareField(label: string, official: string, submitted: string): { field: string; result: 'matched' | 'mismatch' | 'not_provided' | 'official_empty'; detail: string } {
  if (!official.trim()) return { field: label, result: 'official_empty', detail: 'This field was not returned by the official portal entry.' };
  if (!submitted.trim()) return { field: label, result: 'not_provided', detail: 'Not submitted by the applicant.' };
  const normO = normaliseId(official), normS = normaliseId(submitted);
  if (normO === normS) return { field: label, result: 'matched', detail: 'Exact match after identifier normalisation.' };
  return { field: label, result: 'mismatch', detail: `Official: "${official.trim()}" — Submitted: "${submitted.trim()}". Check spelling, transliteration and the original document before treating this as fraud.` };
}

export async function landVerify(req: Request): Promise<Response> {
  try {
    const user = await appUser(req);
    if (!user) return json({ error: 'signin' }, 401);
    const db = database(), url = new URL(req.url), admin = isAdmin(user);

    if (req.method === 'GET') {
      // Return current land details and verification history
      const target = url.searchParams.get('target') || user.userId;
      if (target !== user.userId && !admin) return json({ error: 'forbidden' }, 403);
      const row = await db.prepare(
        `SELECT land_state,land_district,land_taluk,land_village,survey_number,survey_subdivision,
         document_type,lease_start,lease_end,reg_number,reg_year,reg_sro,estamp_number,
         cultivation_type,plot,season,status,verification_route
         FROM farmer_checks WHERE user_id=?`
      ).bind(target).first<Row>();
      if (!row) return json({ details: null, verifications: [], sources: {} });
      const verifications = (await db.prepare(
        'SELECT id,source,method,official_outcome,outcome_detail,fields_compared,recorded_at,official_reference,official_holder,official_survey,official_village,official_area,official_land_class,verification_method_note FROM land_verifications WHERE user_id=? ORDER BY recorded_at DESC LIMIT 20'
      ).bind(target).all<Row>()).results;
      // Derive suggested primary source for this farmer's state
      const suggestedSource = stateSource(row.land_state || '');
      return json({
        details: row,
        verifications: verifications.map(v => ({ ...v, fields_compared: JSON.parse(v.fields_compared || '[]') })),
        sources: SOURCES,
        suggestedSource,
        separateFromApproval: 'Official source verification status is separate from the seller-approval decision.',
      });
    }

    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    if (req.headers.get('origin') !== url.origin || req.headers.get('sec-fetch-site') === 'cross-site') return json({ error: 'forbidden' }, 403);

    const action = url.searchParams.get('action');

    // ── Save land details ────────────────────────────────────────────────────
    if (action === 'save-details') {
      if (!req.headers.get('content-type')?.includes('application/json')) return json({ error: 'invalid_request' }, 400);
      if (Number(req.headers.get('content-length') || 0) > 4000) return json({ error: 'invalid_request' }, 400);
      const raw = await req.text();
      if (raw.length > 4000) return json({ error: 'invalid_request' }, 400);
      const d = JSON.parse(raw);

      const docType = safeStr(d.document_type, 30);
      const allowed = ['', 'land_record', 'lease', 'cultivation_certificate', 'ccrc', 'other'];
      if (!allowed.includes(docType)) return json({ error: 'invalid_document_type' }, 400);

      // Tenant: lease dates required when doc type is lease
      const leaseStart = safeStr(d.lease_start, 20);
      const leaseEnd = safeStr(d.lease_end, 20);
      if (docType === 'lease' && leaseStart && leaseEnd) {
        const dateRe = /^\d{4}-\d{2}-\d{2}$/;
        if (!dateRe.test(leaseStart) || !dateRe.test(leaseEnd)) return json({ error: 'invalid_lease_dates' }, 400);
        if (leaseStart > leaseEnd) return json({ error: 'invalid_lease_dates' }, 400);
      }

      const now = Date.now();
      const existing = await db.prepare('SELECT user_id FROM farmer_checks WHERE user_id=?').bind(user.userId).first<Row>();
      if (!existing) return json({ error: 'profile_required' }, 400);

      await db.prepare(
        `UPDATE farmer_checks SET
          land_state=?,land_district=?,land_taluk=?,land_village=?,
          survey_number=?,survey_subdivision=?,document_type=?,
          lease_start=?,lease_end=?,reg_number=?,reg_year=?,reg_sro=?,estamp_number=?,
          updated_at=?
         WHERE user_id=?`
      ).bind(
        safeStr(d.land_state, 100), safeStr(d.land_district, 100),
        safeStr(d.land_taluk, 100), safeStr(d.land_village, 100),
        safeStr(d.survey_number, 200), safeStr(d.survey_subdivision, 100),
        docType, leaseStart, leaseEnd,
        safeStr(d.reg_number, 100), safeStr(d.reg_year, 10), safeStr(d.reg_sro, 200),
        safeStr(d.estamp_number, 100), now, user.userId
      ).run();

      const suggestedSource = stateSource(safeStr(d.land_state, 100));
      return json({ saved: true, suggestedSource, sourceInfo: SOURCES[suggestedSource] });
    }

    // ── Upload screenshot (stored only; not treated as verification) ─────────
    if (action === 'upload-screenshot') {
      const contentType = req.headers.get('content-type') || '';
      if (!['image/jpeg', 'image/png', 'application/pdf'].includes(contentType)) return json({ error: 'unsupported_file' }, 400);
      const bytes = await req.arrayBuffer();
      if (bytes.byteLength < 100 || bytes.byteLength > MAX_SCREENSHOT) return json({ error: 'file_size' }, 400);
      const key = `screenshots/${user.userId}/${Date.now()}-screenshot`;
      await bucket().put(key, bytes, {
        httpMetadata: { contentType },
        customMetadata: { owner: user.userId, purpose: 'official_portal_screenshot', note: 'Uploaded screenshot is stored for review. It is not counted as independent official verification.' },
      });
      return json({ key, note: 'Screenshot stored for review. It is not counted as independent official verification.' });
    }

    // ── Record assisted-manual outcome ───────────────────────────────────────
    if (action === 'record-outcome') {
      if (!req.headers.get('content-type')?.includes('application/json')) return json({ error: 'invalid_request' }, 400);
      if (Number(req.headers.get('content-length') || 0) > 5000) return json({ error: 'invalid_request' }, 400);
      const raw = await req.text();
      if (raw.length > 5000) return json({ error: 'invalid_request' }, 400);
      const d = JSON.parse(raw);

      // Only the farmer or admin can record an outcome for a given user
      const targetUser = safeStr(d.target_user || user.userId, 100);
      if (targetUser !== user.userId && !admin) return json({ error: 'forbidden' }, 403);

      const farmerRow = await db.prepare('SELECT user_id,land_state,survey_number,land_village,cultivation_type FROM farmer_checks WHERE user_id=?').bind(targetUser).first<Row>();
      if (!farmerRow) return json({ error: 'profile_required' }, 400);

      const source = safeStr(d.source, 50);
      if (!SOURCES[source]) return json({ error: 'invalid_source' }, 400);

      const officialOutcome = safeStr(d.official_outcome, 30);
      if (!['matched', 'mismatch', 'unable_to_confirm', 'not_checked'].includes(officialOutcome)) return json({ error: 'invalid_outcome' }, 400);

      // Perform field-level comparison
      const officialHolder = safeStr(d.official_holder, 200);
      const officialVillage = safeStr(d.official_village, 200);
      const officialSurvey = safeStr(d.official_survey, 200);
      const officialArea = safeStr(d.official_area, 100);
      const officialLandClass = safeStr(d.official_land_class, 200);
      const officialReference = safeStr(d.official_reference, 300);

      const comparisons: ReturnType<typeof compareField>[] = [];
      if (officialHolder || farmerRow.land_state) {
        const expectedName = safeStr(d.expected_name || '', 200);
        if (expectedName) comparisons.push(compareField('Recorded holder / pattadar name', officialHolder, expectedName));
      }
      if (officialVillage) comparisons.push(compareField('Village', officialVillage, farmerRow.land_village || ''));
      if (officialSurvey) comparisons.push(compareField('Survey number', officialSurvey, farmerRow.survey_number || ''));

      const id = crypto.randomUUID();
      const now = Date.now();
      const methodNote = 'Farmer accessed official portal manually. Fields entered by farmer/verifier from portal result. Not automated.';

      await db.prepare(
        `INSERT INTO land_verifications(id,user_id,source,method,official_holder,official_village,official_survey,official_area,official_land_class,official_reference,official_outcome,fields_compared,outcome_detail,recorded_by,recorded_at,source_url,screenshot_key,verification_method_note)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      ).bind(
        id, targetUser, source, 'assisted_manual',
        officialHolder, officialVillage, officialSurvey, officialArea, officialLandClass, officialReference,
        officialOutcome, JSON.stringify(comparisons),
        safeStr(d.outcome_detail, 1000),
        user.userId, now,
        SOURCES[source]?.url || '',
        safeStr(d.screenshot_key, 300),
        methodNote
      ).run();

      return json({
        id, outcome: officialOutcome, comparisons,
        warning: officialOutcome === 'matched'
          ? 'A portal match confirms the record exists. It does not constitute independent verification of cultivation or tenancy. The approval decision remains with the AgriLink reviewer.'
          : undefined,
      });
    }

    return json({ error: 'invalid_action' }, 400);
  } catch (e) {
    if (e instanceof SyntaxError) return json({ error: 'invalid_request' }, 400);
    return json({ error: 'land_verify_unavailable' }, 503);
  }
}
