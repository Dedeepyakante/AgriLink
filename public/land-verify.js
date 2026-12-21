/**
 * land-verify.js — Official-source assisted verification UI for AgriLink
 *
 * ARCHITECTURE:
 * - Mounts into any [data-land-verify] element.
 * - Three-panel workflow:
 *   (1) Land details form (state, district, taluk, village, survey no., doc type, etc.)
 *   (2) Official-source guided panel ("Open official website" button + instructions)
 *   (3) Outcome recording form (what the farmer saw on the official portal)
 * - All statuses are shown separately from the seller-approval status.
 * - Never claims a link click = verification. Never auto-marks anything as verified.
 * - Residential lease warning shown when doc type is 'lease'.
 */
(function () {
  'use strict';
  if (window.agriLandVerifyLoaded) return;
  window.agriLandVerifyLoaded = true;

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = k => window.agriTranslate?.(k) || k;

  // ── Verification status labels ─────────────────────────────────────────────
  const OUTCOME_LABELS = {
    matched: 'Official record matched',
    mismatch: 'Official-source mismatch',
    unable_to_confirm: 'Unable to confirm — additional evidence needed',
    not_checked: 'Official-source check pending',
    '': 'Not checked',
  };

  // ── Document type options ──────────────────────────────────────────────────
  const DOC_TYPES = [
    ['', 'Select document type'],
    ['land_record', 'Land record (Adangal / Patta / 7-12)'],
    ['lease', 'Agricultural lease agreement'],
    ['cultivation_certificate', 'Cultivation certificate'],
    ['ccrc', 'CCRC (Andhra Pradesh cultivator certificate)'],
    ['other', 'Other evidence'],
  ];

  // ── Indian states list ─────────────────────────────────────────────────────
  const STATES = [
    '', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
    'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
    'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
    'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
    'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
    'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu',
    'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
  ];

  async function api(action, body, method = 'POST') {
    const url = '/api/land-verify' + (action ? '?action=' + action : '');
    const opts = {
      method, credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(30000),
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    };
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'land_verify_unavailable');
    return data;
  }

  async function uploadScreenshot(file) {
    const res = await fetch('/api/land-verify?action=upload-screenshot', {
      method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: { 'Content-Type': file.type }, body: file, signal: AbortSignal.timeout(30000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'land_verify_unavailable');
    return data;
  }

  function statusBadge(outcome) {
    const cls = outcome === 'matched' ? 'lv-badge-ok' : outcome === 'mismatch' ? 'lv-badge-warn' : 'lv-badge-pending';
    return `<span class="lv-badge ${cls}">${esc(t(OUTCOME_LABELS[outcome] || 'Not checked'))}</span>`;
  }

  function detailsForm(details) {
    const d = details || {};
    const stateOpts = STATES.map(s => `<option value="${esc(s)}" ${d.land_state === s ? 'selected' : ''}>${esc(s || t('Select state'))}</option>`).join('');
    const docTypeOpts = DOC_TYPES.map(([v, l]) => `<option value="${esc(v)}" ${d.document_type === v ? 'selected' : ''}>${esc(t(l))}</option>`).join('');
    const isTenant = d.cultivation_type === 'tenant';
    const isLease = d.document_type === 'lease';

    return `
<form id="lv-details-form" class="lv-form">
  <p class="note">${esc(t('Enter the location and document details exactly as they appear on your official land or lease record. Fields marked'))} <span class="ag-required-mark" aria-hidden="true">*</span> ${esc(t('are required.'))}</p>

  <fieldset class="form-section">
    <legend>${esc(t('Land location'))}</legend>
    <div class="form-row">
      <label><span class="field-label">${esc(t('State'))} <span class="ag-required-mark" aria-hidden="true">*</span></span>
        <select name="land_state" required id="lv-state">
          ${stateOpts}
        </select>
      </label>
      <label><span class="field-label">${esc(t('District'))} <span class="ag-required-mark" aria-hidden="true">*</span></span>
        <input name="land_district" value="${esc(d.land_district || '')}" required minlength="2" maxlength="100" placeholder="${esc(t('e.g. Guntur'))}">
      </label>
    </div>
    <div class="form-row">
      <label><span class="field-label">${esc(t('Taluk / Mandal'))}</span>
        <input name="land_taluk" value="${esc(d.land_taluk || '')}" maxlength="100" placeholder="${esc(t('Optional'))}">
      </label>
      <label><span class="field-label">${esc(t('Village'))}</span>
        <input name="land_village" value="${esc(d.land_village || '')}" maxlength="100" placeholder="${esc(t('Village name as on record'))}">
      </label>
    </div>
    <div class="form-row">
      <label><span class="field-label">${esc(t('Survey / plot number'))} <span class="ag-required-mark" aria-hidden="true">*</span></span>
        <input name="survey_number" value="${esc(d.survey_number || '')}" required minlength="1" maxlength="200" placeholder="${esc(t('e.g. 123/A or Khasra 45'))}">
      </label>
      <label><span class="field-label">${esc(t('Subdivision'))}</span>
        <input name="survey_subdivision" value="${esc(d.survey_subdivision || '')}" maxlength="100" placeholder="${esc(t('Optional sub-division or Hissa number'))}">
      </label>
    </div>
  </fieldset>

  <fieldset class="form-section">
    <legend>${esc(t('Document type'))}</legend>
    <label><span class="field-label">${esc(t('Type of document uploaded'))}</span>
      <select name="document_type" id="lv-doc-type">
        ${docTypeOpts}
      </select>
    </label>
    <p class="note lv-lease-warning" ${isLease ? '' : 'hidden'}>${esc(t('A residential rental agreement does not establish agricultural tenancy. Agricultural leases are distinct from rental agreements and may require registration under state tenancy laws. An 11-month agreement is not automatically exempt from registration in every state.'))}</p>

    ${isTenant ? `
    <div class="form-row lv-lease-dates" ${!isLease ? 'hidden' : ''}>
      <label><span class="field-label">${esc(t('Lease start date'))}</span>
        <input name="lease_start" type="date" value="${esc(d.lease_start || '')}">
      </label>
      <label><span class="field-label">${esc(t('Lease end date'))}</span>
        <input name="lease_end" type="date" value="${esc(d.lease_end || '')}">
      </label>
    </div>` : ''}

    <div class="form-row lv-reg-fields">
      <label><span class="field-label">${esc(t('Registration number'))}</span>
        <input name="reg_number" value="${esc(d.reg_number || '')}" maxlength="100" placeholder="${esc(t('Optional'))}">
      </label>
      <label><span class="field-label">${esc(t('Registration year'))}</span>
        <input name="reg_year" type="number" value="${esc(d.reg_year || '')}" min="1900" max="2100" maxlength="10" placeholder="${esc(t('e.g. 2023'))}">
      </label>
    </div>
    <label><span class="field-label">${esc(t('Sub-Registrar Office (SRO)'))}</span>
      <input name="reg_sro" value="${esc(d.reg_sro || '')}" maxlength="200" placeholder="${esc(t('Optional'))}">
    </label>
    <label><span class="field-label">${esc(t('e-Stamp certificate number'))}</span>
      <input name="estamp_number" value="${esc(d.estamp_number || '')}" maxlength="100" placeholder="${esc(t('Optional'))}">
    </label>
  </fieldset>

  <button class="primary" type="submit">${esc(t('Save land details'))}</button>
  <p class="lv-msg" role="status"></p>
</form>`;
  }

  function guidedPanel(sourceInfo, suggestedSource, details) {
    if (!sourceInfo) return `<p>${esc(t('Save land details above to see verification guidance.'))}</p>`;
    const regNum = details?.reg_number;
    const estampNum = details?.estamp_number;
    return `
<div class="lv-source-panel">
  <h4>${esc(t('Open official website'))}</h4>
  <p><strong>${esc(t(sourceInfo.label))}</strong></p>
  <p class="note">${esc(t(sourceInfo.instructions))}</p>
  <a href="${esc(sourceInfo.url)}" target="_blank" rel="noopener noreferrer" class="primary lv-open-btn" id="lv-open-official">
    ${esc(t('Open'))} ${esc(t(sourceInfo.label))} ↗
  </a>
  ${suggestedSource === 'ngdrs' && regNum ? `<p class="note">${esc(t('Registration number to look up:'))} <code>${esc(regNum)}</code></p>` : ''}
  ${suggestedSource === 'shcil_estamp' && estampNum ? `<p class="note">${esc(t('e-Stamp certificate number:'))} <code>${esc(estampNum)}</code></p>` : ''}
  <p class="note lv-disclaimer">${esc(t('Opening this link, uploading a screenshot, or an OCR match does not count as independent official verification. Enter the values you see on the official portal and a reviewer will check them.'))}</p>
</div>
<div class="lv-outcome-section">
  <h4>${esc(t('Record what you found on the official portal'))}</h4>
  <form id="lv-outcome-form" class="lv-form">
    <input type="hidden" name="source" value="${esc(suggestedSource)}">
    <div class="form-row">
      <label><span class="field-label">${esc(t('Recorded holder / owner name (as shown on portal)'))}</span>
        <input name="official_holder" maxlength="200" placeholder="${esc(t('Copy exactly from the portal result'))}">
      </label>
      <label><span class="field-label">${esc(t('Your name (as submitted to AgriLink)'))}</span>
        <input name="expected_name" maxlength="200" placeholder="${esc(t('Your registered name'))}">
      </label>
    </div>
    <div class="form-row">
      <label><span class="field-label">${esc(t('Village (as shown on portal)'))}</span>
        <input name="official_village" maxlength="200">
      </label>
      <label><span class="field-label">${esc(t('Survey number (as shown on portal)'))}</span>
        <input name="official_survey" maxlength="200">
      </label>
    </div>
    <div class="form-row">
      <label><span class="field-label">${esc(t('Area (as shown on portal)'))}</span>
        <input name="official_area" maxlength="100" placeholder="${esc(t('e.g. 1.23 acres or 0.5 hectares'))}">
      </label>
      <label><span class="field-label">${esc(t('Land classification (as shown on portal)'))}</span>
        <input name="official_land_class" maxlength="200" placeholder="${esc(t('e.g. Wet, Dry, Garden Land'))}">
      </label>
    </div>
    <label><span class="field-label">${esc(t('Reference / transaction ID from portal'))}</span>
      <input name="official_reference" maxlength="300" placeholder="${esc(t('Optional: portal transaction number or query ID'))}">
    </label>
    <label><span class="field-label">${esc(t('Your findings'))}</span>
      <select name="official_outcome" required>
        <option value="">${esc(t('Select'))}</option>
        <option value="matched">${esc(t('Record found and details match my submission'))}</option>
        <option value="mismatch">${esc(t('Record found but details differ from my submission'))}</option>
        <option value="unable_to_confirm">${esc(t('Record not found or I could not complete the check'))}</option>
      </select>
    </label>
    <label><span class="field-label">${esc(t('Notes (optional)'))}</span>
      <textarea name="outcome_detail" maxlength="1000" rows="3" placeholder="${esc(t('Describe any differences, why the check could not complete, or any other relevant details.'))}"></textarea>
    </label>
    <label class="upload-field"><span class="field-label">${esc(t('Screenshot of portal result (optional)'))}</span>
      <input name="screenshot" type="file" accept="image/jpeg,image/png,application/pdf">
      <small>${esc(t('Stored for reviewer reference. A screenshot is not independent verification.'))}</small>
    </label>
    <button class="primary" type="submit">${esc(t('Save my findings'))}</button>
    <p class="lv-msg" role="status"></p>
  </form>
</div>`;
  }

  function historyPanel(verifications) {
    if (!verifications?.length) return `<p class="note">${esc(t('No official-source checks recorded yet.'))}</p>`;
    return verifications.map(v => {
      const comps = Array.isArray(v.fields_compared) ? v.fields_compared : JSON.parse(v.fields_compared || '[]');
      return `<article class="lv-history-item">
        <div class="lv-history-header">
          ${statusBadge(v.official_outcome)}
          <small>${esc(new Date(v.recorded_at).toLocaleString(document.documentElement.lang || 'en-IN', { hour12: false }))}</small>
        </div>
        <p><strong>${esc(t(v.source))}</strong> · ${esc(t('Assisted manual'))}</p>
        ${v.official_reference ? `<p class="note">${esc(t('Portal reference:'))} <code>${esc(v.official_reference)}</code></p>` : ''}
        ${comps.length ? `<ul class="lv-comps">${comps.map(c =>
          `<li class="lv-comp-${c.result}"><b>${esc(t(c.field))}:</b> ${esc(t(c.result))}. ${esc(t(c.detail))}</li>`
        ).join('')}</ul>` : ''}
        ${v.outcome_detail ? `<p class="note">${esc(v.outcome_detail)}</p>` : ''}
        <p class="note lv-method-note">${esc(t('This check was recorded by the applicant from an official portal. It is not independent automated verification.'))}</p>
      </article>`;
    }).join('');
  }

  function mount(host) {
    host.dataset.lvMounted = '1';
    host.classList.add('lv-panel');

    let data = null, busy = false, panel = 'details';

    function msg(form, text, isError = false) {
      const el = form?.querySelector('.lv-msg');
      if (el) { el.textContent = t(text); el.className = 'lv-msg' + (isError ? ' lv-error' : ' lv-ok'); }
    }

    function paint() {
      if (!host.isConnected) return;
      const d = data?.details, latest = data?.verifications?.[0];
      const suggestedSource = data?.suggestedSource || 'india_gov';
      const sourceInfo = data?.sources?.[suggestedSource];

      host.innerHTML = `
<h3>${esc(t('Official-source land verification'))}</h3>
<p class="note">${esc(t('These checks are separate from your seller-approval decision. A matching record on an official portal does not automatically grant a verified-farmer or government-verified badge.'))}</p>
<div class="lv-status-row">
  <span>${esc(t('OCR document check:'))} ${esc(t('See Free document check panel'))}</span><br>
  <span>${esc(t('Official-source check:'))} ${statusBadge(latest?.official_outcome || '')}</span>
</div>
<nav class="lv-tabs">
  ${['details', 'guided', 'history'].map(p =>
    `<button type="button" class="lv-tab${panel === p ? ' lv-tab-active' : ''}" data-lv-panel="${p}">${esc(t({ details: 'Land details', guided: 'Official source guidance', history: 'Check history' }[p]))}</button>`
  ).join('')}
</nav>
<div class="lv-tab-content">
  ${panel === 'details' ? detailsForm(d) : ''}
  ${panel === 'guided' ? guidedPanel(sourceInfo, suggestedSource, d) : ''}
  ${panel === 'history' ? historyPanel(data?.verifications) : ''}
</div>
<p class="note lv-authority-note">${esc(t('Meebhoomi, Bhu Bharati, Tamil Nadu e-Services, MahaBhumi and NGDRS are government portals. No automated API connection exists. You must check these portals manually and enter the values you find.'))}</p>`;

      // Wire doc-type change for lease warning
      const docSel = host.querySelector('#lv-doc-type');
      const leaseWarn = host.querySelector('.lv-lease-warning');
      const leaseDates = host.querySelector('.lv-lease-dates');
      if (docSel) {
        docSel.addEventListener('change', () => {
          const isLease = docSel.value === 'lease';
          if (leaseWarn) leaseWarn.hidden = !isLease;
          if (leaseDates) leaseDates.hidden = !isLease;
        });
      }
    }

    async function load() {
      try {
        const res = await fetch('/api/land-verify', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(15000) });
        data = await res.json();
      } catch { data = { details: null, verifications: [], sources: {} }; }
      paint();
    }

    host.addEventListener('click', e => {
      const tab = e.target.closest('[data-lv-panel]');
      if (tab && !busy) { panel = tab.dataset.lvPanel; paint(); }
    });

    host.addEventListener('submit', async e => {
      if (busy) return;
      e.preventDefault();
      const form = e.target;
      if (form.id === 'lv-details-form') {
        busy = true;
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          const fd = new FormData(form);
          const body = Object.fromEntries(fd.entries());
          const result = await api('save-details', body);
          msg(form, 'Saved. Now check the Official source guidance tab.', false);
          if (result.suggestedSource) data = { ...data, suggestedSource: result.suggestedSource, sources: { ...data?.sources, [result.suggestedSource]: result.sourceInfo } };
        } catch (err) { msg(form, err.message || 'land_verify_unavailable', true); }
        finally { busy = false; if (btn) btn.disabled = false; }
      } else if (form.id === 'lv-outcome-form') {
        busy = true;
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          const fd = new FormData(form);
          const screenshotFile = fd.get('screenshot');
          let screenshotKey = '';
          if (screenshotFile?.size) {
            if (screenshotFile.size > 5 * 1024 * 1024) throw new Error('file_size');
            if (!['image/jpeg', 'image/png', 'application/pdf'].includes(screenshotFile.type)) throw new Error('unsupported_file');
            const up = await uploadScreenshot(screenshotFile);
            screenshotKey = up.key || '';
          }
          const body = Object.fromEntries([...fd.entries()].filter(([k]) => k !== 'screenshot'));
          body.screenshot_key = screenshotKey;
          await api('record-outcome', body);
          msg(form, 'Findings saved. This does not change your approval status.', false);
          form.reset();
          await load();
          panel = 'history';
          paint();
        } catch (err) { msg(form, err.message || 'land_verify_unavailable', true); }
        finally { busy = false; if (btn) btn.disabled = false; }
      }
    });

    load();
  }

  // ── Styles ─────────────────────────────────────────────────────────────────
  const style = document.createElement('style');
  style.textContent = `
.lv-panel{border:1px solid #dbe5d7;border-radius:12px;padding:20px;margin:18px 0;background:#fff}
.lv-panel h3{margin-top:0}
.lv-tabs{display:flex;gap:8px;margin:14px 0 8px;flex-wrap:wrap}
.lv-tab{padding:6px 14px;border:1px solid #b5c9b0;border-radius:20px;background:#f3f8f1;cursor:pointer;font-size:.875rem}
.lv-tab-active{background:#2d6a2e;color:#fff;border-color:#2d6a2e}
.lv-tab-content{margin-top:8px}
.lv-badge{display:inline-block;padding:2px 10px;border-radius:12px;font-size:.8rem;font-weight:600}
.lv-badge-ok{background:#d4edda;color:#155724}
.lv-badge-warn{background:#fff3cd;color:#856404}
.lv-badge-pending{background:#e2e3e5;color:#383d41}
.lv-status-row{margin:10px 0;line-height:2}
.lv-source-panel{background:#f3f8f1;border-radius:8px;padding:16px;margin-bottom:16px}
.lv-open-btn{display:inline-block;margin:10px 0}
.lv-disclaimer{color:#6c757d;font-style:italic;margin-top:10px}
.lv-history-item{border:1px solid #dbe5d7;border-radius:8px;padding:12px;margin-bottom:10px}
.lv-history-header{display:flex;align-items:center;gap:10px;margin-bottom:6px}
.lv-comps{padding-left:20px;margin:6px 0}
.lv-comp-matched{color:#155724}
.lv-comp-mismatch{color:#856404}
.lv-comp-not_provided,.lv-comp-official_empty{color:#6c757d}
.lv-method-note{font-style:italic;color:#6c757d;font-size:.8rem}
.lv-authority-note{color:#6c757d;font-size:.82rem;margin-top:14px}
.lv-form .form-row{display:flex;gap:12px;flex-wrap:wrap}
.lv-form .form-row label{flex:1;min-width:180px}
.lv-form label{display:flex;flex-direction:column;gap:4px;margin-bottom:12px}
.lv-form input,.lv-form select,.lv-form textarea{width:100%;padding:6px 10px;border:1px solid #b5c9b0;border-radius:6px;font-size:.9rem;box-sizing:border-box}
.lv-msg{margin-top:8px;padding:6px 10px;border-radius:6px}
.lv-ok{background:#d4edda;color:#155724}
.lv-error{background:#f8d7da;color:#721c24}
.lv-outcome-section{margin-top:18px}
.lv-lease-warning{color:#856404;background:#fff3cd;padding:8px 12px;border-radius:6px;border:1px solid #ffc107}
`;
  document.head.appendChild(style);

  // ── Observer ───────────────────────────────────────────────────────────────
  function attach() {
    document.querySelectorAll('[data-land-verify]').forEach(host => {
      if (!host.dataset.lvMounted) mount(host);
    });
  }

  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; attach(); });
  }).observe(document.body, { childList: true, subtree: true });

  document.addEventListener('toggle', attach, true);
  attach();
})();
