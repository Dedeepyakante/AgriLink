(function () {
  'use strict';
  if (window.agriDocumentAILoaded) return;
  window.agriDocumentAILoaded = true;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = key => window.agriTranslate?.(key) || key;
  const running = new Map();
  const failures = new Map();
  const labels = {
    not_checked: 'Document not checked by AI yet', pending: 'Document not checked by AI yet',
    processing: 'Local OCR is reading the document…', consistent: 'Details match — authenticity unverified',
    mismatch: 'Differences need checking', incomplete: 'More evidence or clarification needed',
    unreadable: 'A clearer document is needed', error: 'AI check could not finish', outdated: 'Details changed — check the latest document'
  };
  const errors = {
"local_ocr_unavailable":"The local document reader is not running. Start it on the computer running AgriLink, then try again.","local_ocr_busy":"The local reader is checking another document. Please try again shortly.","local_ocr_timeout":"The local check took too long. Try a clearer or shorter document.","local_ocr_too_many_pages":"Use a PDF with at most 4 pages for this local check. No pages were silently skipped.","local_ocr_image_large":"This image is too large to process locally. Resize it below 24 megapixels.","local_ocr_unreadable":"The local reader could not read this file. Upload a clear, unencrypted PDF, JPG or PNG.","local_ocr_local_only":"This free reader is configured for the local AgriLink installation. Open the site using localhost.",
    signin: 'Sign in again to view your document check.', not_found: 'Save your farmer profile or crop evidence first.',
    ai_not_configured: 'The free document reader is not configured yet.',
    screening_unavailable: 'Document checking is unavailable. Please try again later.',
    provider_configuration: 'The AI service needs attention from the site operator.',
    provider_limit: 'The previous check was blocked by an API limit. Check API billing and limits before retrying; the earlier response did not record the exact cause.',
    provider_quota: 'The AI account has no available API quota or credits. The site operator must check OpenAI API billing before retrying. Waiting alone will not fix this.',
    provider_rate_limit: 'Too many AI requests were sent. Wait at least a minute before trying again.',
    provider_spend_limit: 'The AI account reached its spending limit. The site operator must review the project or organization limit before retrying.',
    provider_usage_limit: 'The AI account reached its approved usage limit. The site operator must check OpenAI account limits.',
    provider_request: 'The AI provider rejected the document request. The site operator must check the file format and model configuration.',
    provider_unavailable: 'The AI provider is temporarily unavailable. Please try again later.',
    check_in_progress_or_limit_reached: 'A check is still running, or the retry limit was reached. Refresh the result after a minute.',
    details_changed_run_again: 'Your saved details changed during the check. Check the latest document again.',
    consent_required: 'Please confirm consent before requesting the AI check.',
    document_missing_use_field_visit: 'No document is saved. Use the FPO field-visit route when you have no land or lease document.'
  };
  async function request(parameters, body) {
    const response = await fetch('/api/document-ai?' + new URLSearchParams(parameters), {
      method: body ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(90000),
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(errors[data.error] || 'The document check could not finish. Your verification status has not changed.');
    return data;
  }
  function announce(key) {
    document.querySelectorAll('[data-document-screen]').forEach(node => {
      if ((node.dataset.kind || 'farmer') + ':' + (node.dataset.target || '') === key) node.dispatchEvent(new Event('ai-result-ready'));
    });
  }
  window.agriDocumentCheckBusy = () => running.size > 0;
  window.agriStartDocumentCheck = (kind, target, consent, force = false) => {
    if (consent !== true || !target) return Promise.resolve(null);
    const key = kind + ':' + target;
    if (running.has(key)) return running.get(key);
    failures.delete(key);
    const job = request({}, { kind, target, consent: true, force }).then(data => {
      if (data.screening?.approvedByAutomation) setTimeout(() => window.dispatchEvent(new Event('agri-farmer-approved')), 0);
      return data;
    }).catch(error => {
      failures.set(key, ['TimeoutError','AbortError'].includes(error.name) ? 'The request timed out. Refresh the status before trying again; the server may still be finishing the check.' : error.message);
      return null;
    }).finally(() => { running.delete(key); announce(key); });
    running.set(key, job);
    announce(key);
    return job;
  };
  function resultHTML(screening, readOnly = false) {
    const s = screening || { status: 'not_checked' }, r = s.result;
    let html = '<p class="doc-ai-status"><b>' + esc(t(s.approvedByAutomation ? 'Approved by automated document check' : labels[s.status] || 'Status unavailable')) + '</b></p>';
    if (r?.error) html += '<p>' + esc(t(errors[r.error] || 'The AI service could not read this document. Please try again later.')) + '</p>';
    if (r?.checks) html += '<ul>' + r.checks.map(c => '<li><b>' + esc(t(c.field)) + ': ' + esc(t(c.result)) + '.</b> ' + esc(t(c.detail)) + '</li>').join('') + '</ul>';
    if (r?.extracted) {
      const fields = { owner_names: 'Owners', tenant_names: 'Tenants', cultivator_names: 'Cultivators', plot_references: 'Plots', lp_numbers: 'LP number', khata_numbers: 'Khata number', seasons: 'Seasons', crops: 'Crops', lease_start: 'Lease start', lease_end: 'Lease end', states: 'State', districts: 'District', mandals: 'Mandal / Taluka', villages: 'Village', areas: 'Area', document_type: 'Document type' };
      html += '<details><summary>' + esc(t("View AI-extracted details")) + '</summary><dl>' + Object.entries(fields).map(([key, name]) => {
        const value = r.extracted[key];
        return '<dt>' + esc(t(name)) + '</dt><dd>' + esc(Array.isArray(value) ? value.join(', ') || t('Not read') : value || t('Not read')) + '</dd>';
      }).join('') + '</dl></details>';
    }
    if (r?.rawText) html += '<details><summary>' + esc(t('Recognized document text')) + '</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(r.rawText) + '</pre></details>';
    if (r?.messages?.length) html += '<ul>' + r.messages.map(message => '<li>' + esc(t(message)) + '</li>').join('') + '</ul>';
    if (s.checkedAt && !['processing', 'pending'].includes(s.status)) html += '<p class="note">' + esc(t(s.status === 'error' ? 'Last attempt' : 'Checked')) + ': ' + esc(new Date(s.checkedAt).toLocaleString(document.documentElement.lang || 'en-IN', {hour12:false})) + '</p>';
    // Show "Run check again" for completed checks (not read-only) so user can force a fresh job.
    if (['consistent', 'mismatch', 'incomplete', 'unreadable'].includes(s?.status) && !readOnly)
      html += '<p class="note">' + esc(t('Run the check again if you have replaced the document or corrected your profile details.')) + '</p>';
    return html;
  }
  function mount(host) {
    host.dataset.aiMounted = '1';
    host.classList.add('doc-ai-panel');
    const parameters = { kind: host.dataset.kind || 'farmer', target: host.dataset.target || '' };
    const key = parameters.kind + ':' + parameters.target;
    const readOnly = host.dataset.readonly === '1';
    let data = null, busy = false;
    function paint(message = '') {
      if (!host.isConnected) return;
      const s = data?.screening;
      if (message && s?.result?.error && message === errors[s.result.error]) message = ''; // Show a failed request once.
      const complete = ['consistent', 'mismatch', 'incomplete', 'unreadable'].includes(s?.status);
      host.innerHTML = '<h3>' + esc(t("Free document check")) + '</h3>' +
        '<p>' + esc(t("Matching farmer documents can approve your AgriLink account automatically. OCR approval does not certify government authenticity.")) + '</p>' +
        (data && !data.configured ? '<p class="doc-ai-status"><b>' + esc(t("AI check has not started \u2014 service setup is required.")) + '</b></p>' : data ? resultHTML(s, readOnly) : '<p>' + esc(t("Loading document status\u2026")) + '</p>') +
        (data?.fieldVisit && !data?.hasDocument ? '<p>' + esc(t("Your FPO field visit is the evidence route. There is no document for AI to read.")) + '</p>' : '') +
        (data && !data.configured ? '<p class="note">' + esc(t("The free document reader is not configured yet.")) + '</p>' : '') +
        (data && !readOnly && data.hasDocument && data.configured && !complete ?
          '<div class="doc-ai-action"><p class="note">' + esc(t("This document is read on the computer running AgriLink. No document is sent to OpenAI and no API credits are used.")) + '</p>' +
          '<label class="check"><input class="doc-ai-consent" type="checkbox" required' + (busy ? ' disabled' : '') + '><span>' + esc(t("I agree to process this saved document with the local reader.")) + '</span></label>' +
          '<button class="primary doc-ai-run" type="button"' + (busy ? ' disabled' : '') + '>' + esc(t(busy ? 'Checking…' : 'Run free document check')) + '</button></div>' : '') +
        (data && !readOnly && data.hasDocument && data.configured && complete ?
          '<div class="doc-ai-action"><label class="check"><input class="doc-ai-consent" type="checkbox" required' + (busy ? ' disabled' : '') + '><span>' + esc(t("I agree to process this saved document with the local reader.")) + '</span></label>' +
          '<button class="secondary doc-ai-run-again" type="button"' + (busy ? ' disabled' : '') + '>' + esc(t(busy ? 'Checking…' : 'Run free document check')) + '</button></div>' : '') +
        (readOnly ? '<p class="note">' + esc(t("The farmer requests the AI check. This panel shows the saved result for review.")) + '</p>' : '') +
        '<button class="secondary doc-ai-refresh" type="button"' + (busy ? ' disabled' : '') + '>' + esc(t("Refresh check status")) + '</button>' +
        '<p class="doc-ai-message" role="status">' + esc(t(message)) + '</p>';
    }
    async function load() {
      try {
        data = await request(parameters);
        busy = running.has(key);
        if (busy) data.screening = { status: 'processing' };
        paint(failures.get(key) || '');
      } catch (e) { if (host.isConnected) host.innerHTML = '<h3>' + esc(t("Free document check")) + '</h3><p>' + esc(t(e.message)) + '</p><button class="secondary doc-ai-refresh" type="button">' + esc(t("Try again")) + '</button>'; }
    }
    host.addEventListener('click', async event => {
      if (event.target.closest('.doc-ai-refresh')) { await load(); return; }
      if (event.target.closest('.doc-ai-run-again') && !busy && !readOnly && !running.has(key)) {
        const consent = host.querySelector('.doc-ai-consent');
        if (!consent?.checked) { consent?.reportValidity(); return; }
        await window.agriStartDocumentCheck(parameters.kind, parameters.target, true, true);
        return;
      }
      if (!event.target.closest('.doc-ai-run') || busy || readOnly || running.has(key)) return;
      const consent = host.querySelector('.doc-ai-consent');
      if (!consent?.checked) { consent?.reportValidity(); return; }
      await window.agriStartDocumentCheck(parameters.kind, parameters.target, true);
    });
    host.addEventListener('ai-result-ready', load);
    load();
  }
  function attach() {
    document.querySelectorAll('[data-document-screen]').forEach(host => {
      const details = host.closest('details');
      if (!host.dataset.aiMounted && (!details || details.open)) mount(host);
    });
  }
  const style = document.createElement('style');
  style.textContent = '.doc-ai-panel{border:1px solid #dbe5d7;border-radius:12px;padding:20px;margin:18px 0;background:#fff}.doc-ai-panel h3{margin-top:0}.doc-ai-panel a{text-decoration:underline}.doc-ai-panel dt{font-weight:600}.doc-ai-panel dd{margin:0 0 8px;overflow-wrap:anywhere}.doc-ai-panel .check{display:flex;align-items:flex-start;gap:10px}.doc-ai-panel .check input{width:18px;min-height:18px;flex-shrink:0}.doc-ai-message{margin-top:12px}.doc-ai-crop{margin:8px 0 20px}.doc-ai-action{margin:16px 0}';
  document.head.appendChild(style);
  document.addEventListener('toggle', attach, true);
  let queued = false;
  new MutationObserver(() => { if (queued) return; queued = true; queueMicrotask(() => { queued = false; attach(); }); }).observe(document.body, { childList: true, subtree: true });
  attach();
})();
