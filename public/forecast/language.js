/* Shared language preference for the standalone forecast page. */
(function () {
  const select = document.getElementById('forecast-language');
  for (const [code, name] of languageNames) {
    const option = document.createElement('option');
    option.value = code; option.textContent = name; select.appendChild(option);
  }
  function paint() {
    select.value = lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = ['ur', 'ks', 'sd'].includes(lang) ? 'rtl' : 'ltr';
    document.title = 'AgriLink · ' + t('Mandi price forecasting');
    document.querySelectorAll('[data-i18n]').forEach(node => {node.textContent = t(node.dataset.i18n)});
    select.setAttribute('aria-label', t('language'));
  }
  select.addEventListener('change', () => {
    lang = select.value;
    try {localStorage.setItem('agrilink-language', lang)} catch {}
    paint();
    const old = document.getElementById('forecast-app');
    const replacement = document.createElement('main');
    replacement.id = 'forecast-app'; replacement.setAttribute('aria-live', 'polite');
    replacement.textContent = t('loading'); old.replaceWith(replacement);
  });
  paint();
})();
