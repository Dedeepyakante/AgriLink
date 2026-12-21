/* AgriLink required-field labels. Uses existing validation and conditional routes. */
(function () {
  'use strict';
  if (window.agriRequiredFieldsLoaded) return;
  window.agriRequiredFieldsLoaded = true;

  const markerClass = 'ag-required-mark';
  const noteClass = 'ag-required-note';
  const controls = 'input, select, textarea';
  const observerOptions = {
    subtree: true, childList: true, attributes: true,
    attributeFilter: ['required', 'disabled', 'lang', 'type']
  };
  let queued = false;

  function setRequired(control, required) {
    if (control && control.required !== required) control.required = required;
  }

  function applyConditionalRules() {
    document.querySelectorAll('form').forEach(function (form) {
      const route = form.querySelector('select[name="verificationRoute"]');
      if (!route) return;
      setRequired(route, true);
      setRequired(form.querySelector('[name="cultivationType"]'), true);
      setRequired(form.querySelector('input[name="document"]'), route.value === 'document');
      setRequired(form.querySelector('select[name="fpoId"]'), route.value === 'field');
      for (const [selector, active] of [['[data-route-document]', route.value === 'document'], ['[data-route-field]', route.value === 'field']]) {
        form.querySelectorAll(selector).forEach(group => {
          group.hidden = !active;
          group.querySelectorAll('input,select,textarea').forEach(control => { control.disabled = !active; });
        });
      }
    });

    // These selections already have defaults and are required by their existing handlers.
    document.querySelectorAll([
      '#listing-form select[name="category"]', '#fpo-form select[name="category"]',
      '#edit-form select[name="active"]', '#checkout select[name="slot"]',
      '#voice-settings-form select[name="language"]', '.voice-assist-form select[name="status"]'
    ].join(',')).forEach(function (control) { setRequired(control, true); });

    document.querySelectorAll('.review-item').forEach(function (item) {
      if (!item.querySelector('[data-action="review"]')) return;
      const note = item.querySelector('textarea');
      setRequired(note, true);

    });
  }

  function isRequired(control) {
    return control.required && !control.matches(':disabled') &&
      !['hidden', 'button', 'submit', 'reset', 'image'].includes(control.type);
  }

  function marker() {
    const span = document.createElement('span');
    span.className = markerClass;
    span.textContent = '*';
    span.setAttribute('aria-hidden', 'true');
    return span;
  }

  function markLabel(label) {
    const required = Array.from(label.querySelectorAll(controls)).some(isRequired);
    const existing = label.querySelector('.' + markerClass);
    if (!required) { if (existing) existing.remove(); return; }
    if (existing) return;
    const firstControl = label.querySelector(controls);
    if (firstControl && ['checkbox', 'radio'].includes(firstControl.type)) {
      const caption = Array.from(label.children).find(function (child) {
        return child.tagName === 'SPAN' && !child.querySelector(controls);
      });
      (caption || label).appendChild(marker());
      return;
    }
    // Keep the star beside the caption, including labels with a password-eye wrapper.
    const anchor = Array.from(label.children).find(function (child) {
      return child.matches(controls) || child.querySelector(controls);
    });
    label.insertBefore(marker(), anchor || null);
  }

  function localizeUploads() {
    const tr = key => window.agriTranslate?.(key) || key;
    document.querySelectorAll('input[type="file"]').forEach(input => {
      let box = input.parentElement;
      if (!box.classList.contains('ag-file-picker')) {
        box = document.createElement('span');
        box.className = 'ag-file-picker';
        input.replaceWith(box);
        box.appendChild(input);
        const caption = document.createElement('span');
        caption.className = 'ag-file-caption';
        caption.setAttribute('aria-hidden', 'true');
        box.appendChild(caption);
      }
      box.querySelector('.ag-file-caption').textContent = tr('Choose file') + ' · ' +
        (Array.from(input.files || []).map(file => file.name).join(', ') || tr('No file selected'));
    });
  }

  function refresh() {
    queued = false;
    observer.disconnect();
    try {
      applyConditionalRules();
      document.querySelectorAll(controls).forEach(function (control) {
        if (isRequired(control)) control.setAttribute('aria-required', 'true');
        else if (control.getAttribute('data-ag-required-aria') === '1') {
          control.removeAttribute('aria-required');
        }
        if (isRequired(control)) control.setAttribute('data-ag-required-aria', '1');
      });
      localizeUploads();
      document.querySelectorAll('label').forEach(markLabel);

      // CAPTCHA is checked by the server, so its caption also carries the marker.
      document.querySelectorAll('.captcha-panel > b').forEach(function (caption) {
        if (!caption.querySelector('.' + markerClass)) caption.appendChild(marker());
      });

      const requiredText = window.agriTranslate?.('Required fields') || 'Required fields';
      document.querySelectorAll('form').forEach(function (form) {
        if (form.querySelector('.form-intro')) return;
        const required = Array.from(form.querySelectorAll(controls)).some(isRequired) ||
          !!form.querySelector('.captcha-panel');
        let note = form.querySelector('.' + noteClass);
        if (!required) { if (note) note.remove(); return; }
        if (!note) {
          note = document.createElement('p');
          note.className = noteClass;
          form.insertBefore(note, form.firstChild);
        }
        note.textContent = '* ' + requiredText;
      });
    } finally {
      observer.observe(document.documentElement, observerOptions);
    }
  }

  function schedule() {
    if (queued) return;
    queued = true;
    queueMicrotask(refresh);
  }

  const observer = new MutationObserver(schedule);
  window.agriRefreshRequired = refresh;
  const style = document.createElement('style');
  style.textContent = '.' + markerClass + '{color:#b42318;font-weight:700;margin-inline-start:.25em;white-space:nowrap}' +
    '.' + noteClass + '{font-size:13px;font-weight:400;color:#556457;margin:0 0 12px}';
  style.textContent += '.ag-file-picker{position:relative;display:block;border:1px solid #bbcbbb;border-radius:8px;padding:12px;overflow-wrap:anywhere}.ag-file-picker input[type=file]{position:absolute;inset:0;width:100%;height:100%;margin:0!important;opacity:0;cursor:pointer}.ag-file-picker:focus-within{outline:2px solid #217957;outline-offset:2px}.ag-file-caption{pointer-events:none}';
  document.head.appendChild(style);
  document.addEventListener('change', function (event) {
    if (event.target.matches('select[name="verificationRoute"],input[type="file"]')) refresh();
  }, true);
  document.addEventListener('reset', schedule, true);
  refresh();
})();
