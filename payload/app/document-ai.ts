import { env } from 'cloudflare:workers';
import { appUser, isAdmin } from './auth-provider';
import { database, bucket } from '../db/raw';
import { SCREENING_VERSION, parseExtraction, evaluateExtraction, type Claim } from './document-ai-rules';

type Row = Record<string, any>;
const MAX_BYTES = 5 * 1024 * 1024;
const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
class ScreeningError extends Error { constructor(public code: string, public status = 400) { super(code); } }
const config = () => {
  const e = env as unknown as Record<string, string>;
  return { enabled: e.DOCUMENT_AI_ENABLED === 'true' && !!e.LOCAL_OCR_TOKEN, token: e.LOCAL_OCR_TOKEN || '',
    model: 'tesseract-lstm-local-v1' };
};
async function hash(value: string | Uint8Array) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : new Uint8Array(value);
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
}
async function target(kind: string, id: string, user: { userId: string }, admin: boolean) {
  const db = database();
  let row: Row | null;
  if (kind === 'farmer') row = await db.prepare("SELECT f.*,p.name,p.location FROM farmer_checks f JOIN profiles p ON p.user_id=f.user_id AND p.role='farmer' WHERE f.user_id=?").bind(id).first<Row>();
  else if (kind === 'crop') row = await db.prepare("SELECT c.owner_id AS user_id,c.farmer_name AS name,c.name AS crop,c.location,e.*,f.cultivation_type FROM crops c JOIN crop_evidence e ON e.crop_id=c.id JOIN farmer_checks f ON f.user_id=c.owner_id WHERE c.id=?").bind(id).first<Row>();
  else throw new ScreeningError('invalid_target');
  if (!row || (row.user_id !== user.userId && !admin)) throw new ScreeningError('not_found', 404);
  const claim: Claim = { kind: kind as 'farmer' | 'crop', name: row.name, plot: row.plot, season: row.season,
    cultivationType: row.cultivation_type, crop: row.crop || '' };
  const fingerprint = await hash(JSON.stringify({ claim, document: row.document_key, location: row.location,
    area: row.area || null, harvest: row.harvest || '', model: config().model, version: SCREENING_VERSION }));
  return { row, claim, fingerprint };
}
function publicRecord(record: Row | null) {
  if (!record) return { status: 'not_checked' };
  return { status: record.status, result: JSON.parse(record.result_json), model: record.model,
    checkedAt: record.updated_at, attempts: record.attempts };
}
function base64(bytes: Uint8Array) {
  let result = '';
  for (let start = 0; start < bytes.length; start += 16384) result += String.fromCharCode(...bytes.subarray(start, start + 16384));
  return btoa(result);
}


export async function documentAI(req: Request) {
  try {
    const user = await appUser(req);
    if (!user) return json({ error: 'signin' }, 401);
    const url = new URL(req.url), cfg = config(), db = database();
    if (req.method === 'GET') {
      const kind = url.searchParams.get('kind') || 'farmer', id = url.searchParams.get('target') || user.userId;
      const t = await target(kind, id, user, isAdmin(user));
      const record = await db.prepare('SELECT * FROM document_screenings WHERE user_id=? AND kind=? AND target_id=? AND claim_hash=?').bind(t.row.user_id, kind, id, t.fingerprint).first<Row>();
      return json({ provider: 'local', configured: cfg.enabled, hasDocument: !!t.row.document_key, fieldVisit: t.row.verification_route === 'field',
        screening: publicRecord(record), verification: 'AI text matching does not establish authenticity or current cultivation.' });
    }
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    if (req.headers.get('origin') !== url.origin || req.headers.get('sec-fetch-site') === 'cross-site') return json({ error: 'forbidden' }, 403);
    if (!req.headers.get('content-type')?.includes('application/json')) return json({ error: 'invalid_request' }, 400);
    if (Number(req.headers.get('content-length') || 0) > 2000) return json({ error: 'invalid_request' }, 400);
    const raw = await req.text();
    if (raw.length > 2000) return json({ error: 'invalid_request' }, 400);
    const data = JSON.parse(raw);
    if (data?.consent !== true) return json({ error: 'consent_required' }, 400);
    if (!cfg.enabled) return json({ error: 'ai_not_configured' }, 503);
    const kind = data.kind, id = data.target || user.userId;
    if (typeof id !== 'string' || id.length > 100 || !['farmer', 'crop'].includes(kind)) return json({ error: 'invalid_target' }, 400);
    // Only the document owner can request processing of their saved private file.
    const t = await target(kind, id, user, false);
    if (!t.row.document_key) return json({ error: 'document_missing_use_field_visit' }, 400);
    const forceNew = data?.force === true;
    const previous = await db.prepare('SELECT * FROM document_screenings WHERE user_id=? AND kind=? AND target_id=? AND claim_hash=?').bind(user.userId, kind, id, t.fingerprint).first<Row>();
    if (previous && ['consistent', 'mismatch', 'unreadable', 'incomplete'].includes(previous.status) && !forceNew) return json({ screening: publicRecord(previous), cached: true });
    // If forceNew: reset to pending so the lease check allows re-processing.
    if (previous && forceNew && ['consistent', 'mismatch', 'unreadable', 'incomplete'].includes(previous.status)) {
      await db.prepare("UPDATE document_screenings SET status='pending',updated_at=? WHERE id=? AND user_id=?").bind(Date.now(), previous.id, user.userId).run();
    }
    const object = await bucket().get(t.row.document_key);
    if (!object || object.customMetadata?.owner !== user.userId) return json({ error: 'document_unavailable' }, 404);
    if (object.size > MAX_BYTES) return json({ error: 'document_too_large' }, 400);
    const type = object.httpMetadata?.contentType || '';
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(type)) return json({ error: 'unsupported_file' }, 400);
    const bytes = new Uint8Array(await object.arrayBuffer());
    if (bytes.length < 12 || bytes.length > MAX_BYTES) return json({ error: 'invalid_file' }, 400);
    const documentHash = await hash(bytes), now = Date.now();
    const recordId = await hash(JSON.stringify([user.userId, kind, id, t.fingerprint]));
    await db.prepare("INSERT OR IGNORE INTO document_screenings(id,user_id,kind,target_id,document_key,document_hash,claim_hash,status,model,prompt_version,consent_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'pending',?,?,?,?,?)")
      .bind(recordId, user.userId, kind, id, t.row.document_key, documentHash, t.fingerprint, cfg.model, SCREENING_VERSION, now, now, now).run();
    const run = crypto.randomUUID();
    const lease = await db.prepare("UPDATE document_screenings SET status='processing',run_id=?,attempts=attempts+1,consent_at=?,updated_at=? WHERE id=? AND (attempts<3 OR (status='error' AND json_extract(result_json,'$.error') IN ('provider_limit','provider_quota','provider_rate_limit','provider_spend_limit','provider_usage_limit','provider_configuration','provider_unavailable','local_ocr_unavailable','local_ocr_busy','local_ocr_timeout'))) AND (status='pending' OR (status='error' AND updated_at<?) OR (status='processing' AND updated_at<?)) AND (SELECT COALESCE(SUM(attempts),0) FROM document_screenings WHERE user_id=? AND updated_at>=?)<20")
      .bind(run, now, now, recordId, now - 60000, now - 180000, user.userId, now - 86400000).run();
    if (!lease.meta.changes) return json({ error: 'check_in_progress_or_limit_reached' }, 429);
    try {
      // This distribution has no paid-provider fallback. Loopback only.
      if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw Error('local_ocr_local_only');
      let response: Response;
      try {
        response = await fetch('http://127.0.0.1:8788/read', {
          method: 'POST', headers: { Authorization: 'Bearer ' + cfg.token, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(75000),
          body: JSON.stringify({ mime: type, file: base64(bytes) })
        });
      } catch { throw Error('local_ocr_unavailable'); }
      const payload = await response.json() as Row;
      if (!response.ok) throw Error(payload.error || 'local_ocr_unavailable');
      const extraction = parseExtraction(payload.extraction);
      const duplicate = !!await db.prepare('SELECT id FROM document_screenings WHERE document_hash=? AND user_id<>? LIMIT 1').bind(documentHash, user.userId).first();
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
      const result = evaluateExtraction(extraction, t.claim, duplicate, today);
      const latest = await target(kind, id, user, false);
      if (latest.fingerprint !== t.fingerprint) {
        await db.prepare("UPDATE document_screenings SET status='outdated',updated_at=? WHERE id=? AND run_id=?").bind(Date.now(), recordId, run).run();
        return json({ error: 'details_changed_run_again' }, 409);
      }
      await db.prepare('UPDATE document_screenings SET status=?,result_json=?,updated_at=? WHERE id=? AND run_id=?')
        .bind(result.status, JSON.stringify(result), Date.now(), recordId, run).run();
      // Screening never updates farmer_checks, crop_checks or the verified-farmer badge.
      const saved = await db.prepare('SELECT * FROM document_screenings WHERE id=?').bind(recordId).first<Row>();
      return json({ screening: publicRecord(saved) });
    } catch (error) {
      const code = error instanceof Error && ['local_ocr_unavailable','local_ocr_busy','local_ocr_timeout','local_ocr_too_many_pages','local_ocr_image_large','local_ocr_unreadable','local_ocr_local_only','invalid_file','unsupported_file','invalid_ai_output'].includes(error.message) ? error.message : 'local_ocr_unavailable';
      await db.prepare("UPDATE document_screenings SET status='error',result_json=?,updated_at=? WHERE id=? AND run_id=?")
        .bind(JSON.stringify({ error: code }), Date.now(), recordId, run).run();
      return json({ error: code }, 503);
    }
  } catch (error) {
    if (error instanceof ScreeningError) return json({ error: error.code }, error.status);
    if (error instanceof SyntaxError) return json({ error: 'invalid_request' }, 400);
    return json({ error: 'screening_unavailable' }, 503);
  }
}
