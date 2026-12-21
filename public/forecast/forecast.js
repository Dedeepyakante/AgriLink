(function () {
  'use strict';
  if (window.agriForecastLoaded) return;
  window.agriForecastLoaded = true;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const t = (key,values) => window.agriTranslate?.(key,values) || key;
  const money = n => Number.isFinite(n) ? '₹' + n.toFixed(2) : t('Unavailable');
  const names = {random_forest: 'Random Forest', last_observed: 'Last observed price', mean7_reports: 'Moving average (7 reports)'};
  const normalize = s => {const v=String(s||'').trim().toLowerCase();return ({tomatoes:'tomato',onions:'onion',potatoes:'potato'})[v]||v;};
  const style=document.createElement('link');style.rel='stylesheet';style.href='/forecast/forecast.css';document.head.appendChild(style);
  let promise, loadedAt = 0;
  function valid(r) {
    if (!r || r.available !== true) return false;
    return r.schema_version === 1 && Array.isArray(r.series) && r.series.length === 3 &&
      Number.isFinite(r.freshness_days) && r.freshness_days >= 0 && r.config && r.source &&
      r.series.every(s => s && typeof s.id === 'string' && typeof s.last_report_date === 'string' &&
        s.forecasts && s.test_metrics && s.split?.test && s.target_gap_days && Array.isArray(s.test_examples) &&
        ['random_forest','last_observed','mean7_reports'].every(m => Number.isFinite(s.forecasts[m]) && s.forecasts[m] > 0 &&
          Number.isFinite(s.test_metrics[m]?.mae) && s.test_metrics[m].mae >= 0 && Number.isFinite(s.test_metrics[m]?.rmse)));
  }
  function isFresh(s, data) {
    const date = new Date(s.last_report_date + 'T00:00:00Z');
    const today = new Date(new Date().toLocaleDateString('en-CA', {timeZone:'Asia/Kolkata'}) + 'T00:00:00Z');
    const age = (today - date) / 86400000;
    return Number.isFinite(age) && age >= 0 && age <= data.freshness_days;
  }
  function results(force=false) {
    if (!promise || force || Date.now() - loadedAt > 60000) {
      loadedAt = Date.now();
      promise = fetch('/forecast/results.json', {cache:'no-store',signal:AbortSignal.timeout(5000)}).then(r=>{if(!r.ok)throw Error();return r.json();})
        .then(r=>valid(r)?r:{available:false,reason:r?.available?'invalid':'untrained'})
        .catch(()=>({available:false,reason:'load'}));
    }
    return promise;
  }
  window.agriPriceAvailable = async () => {const r=await results();return r.available===true&&r.series.some(s=>isFresh(s,r));};
  function view(result, selection, compact) {
    if(!result.available)return '<div class="af-heading"><h3>'+esc(t('Price guidance'))+'</h3></div><p class="af-empty-title">'+esc(t('Price suggestion unavailable'))+'</p><p class="af-note">'+(result.reason==='load'?t("We could not load the price data."):result.reason==='invalid'?t("The price model output needs attention."):t("No trained price model is connected yet."))+' '+esc(t('You can enter your own selling price.'))+'</p><button type="button" class="af-refresh">'+esc(t('Check again'))+'</button>';

    const series=result.series;
    const selected=series.find(s=>s.id===selection)||series[0];
    const fresh=isFresh(selected,result);
    const rows=['random_forest','last_observed','mean7_reports'].map(m=>'<tr><th scope="row">'+esc(t(names[m]))+'</th><td>'+money(selected.forecasts[m])+'</td><td>'+money(selected.test_metrics[m].mae)+'</td><td>'+money(selected.test_metrics[m].rmse)+'</td></tr>').join('');
    const chart=renderChart(selected.recent_observations);
    const source=(()=>{try{const u=new URL(result.source.url);return u.protocol==='https:'?u.href:'';}catch{return '';}})();
    const forest=selected.forecasts.random_forest;
    const usable=fresh&&Number.isFinite(forest)&&forest>0;
    return `<div class="af-heading"><h3>${t("Price guidance")}</h3><span class="af-model">Random Forest</span></div><label>${t("Crop and market")}<select class="af-series">`+series.map(s=>'<option value="'+esc(s.id)+'" '+(selected.id===s.id?'selected':'')+'>'+esc(s.commodity+' · '+s.market+' · '+s.variety)+'</option>').join('')+'</select></label>'+
      '<p>'+esc(selected.state+' · '+selected.district+' · '+selected.market)+`<br>${t("Variety:")} `+esc(selected.variety)+' · '+esc(t('Grade'))+': '+esc(selected.grade)+'</p>'+
      `<div class="af-result"><span>${t("Prediction for the next report after")} `+esc(selected.last_report_date)+'</span><strong>'+money(forest)+` <small>${t("/ kg")}</small></strong><span>${t("Prediction model: Random Forest")}</span></div>`+
      '<p class="af-status '+(fresh?'':'af-stale')+'">'+(fresh?t("Based on the latest imported report; this is not a live feed."):t("Historical / stale estimate — refresh data before using it for current pricing."))+'</p>'+
      (!selected.rf_beats_baseline_on_test?`<p class="af-status af-stale">${t("A simpler method performed at least as well in testing. Review model performance before using this prediction.")}</p>`:'')+
      `<p>${t("Last reported price:")} `+money(selected.last_reported_price)+t(" / kg. Report date: ")+esc(selected.last_report_date)+`. ${t("The date of the next market report is unknown.")}</p><details class="af-analysis"><summary>${t("Model performance & price history")}</summary>`+chart+
      `<div class="af-table-wrap"><table><caption>${t("Forecasts and later-date test errors (₹/kg)")}</caption><thead><tr><th>${t("Method")}</th><th>${t("Estimate")}</th><th>MAE</th><th>RMSE</th></tr></thead><tbody>`+rows+'</tbody></table></div>'+
      '<p>'+esc(selected.test_metrics.random_forest.n)+t(" test predictions, ")+esc(selected.split.test.first_target)+' '+esc(t('to'))+' '+esc(selected.split.test.last_target)+`. ${t("Lower errors are better.")}</p>`+
      '<p class="af-status">'+(selected.rf_beats_baseline_on_test?t("Random Forest had lower test MAE than the baseline selected on validation."):t("Random Forest did not beat the baseline selected on validation. A more complex model is not automatically better."))+'</p>'+
      `<details><summary>${t("What these results mean")}</summary><p>${t("MAE is the average absolute price error. RMSE gives larger errors more weight.")} ${t("Best method on validation:")} `+esc(t(names[selected.selected_method]))+`. ${t("The main card displays Random Forest as the project model, even when a baseline performs better.")} ${t("Forest settings were selected before testing. Test errors describe past one-step predictions, not a guarantee for this forecast.")} ${t("The final forest was refitted on all labelled observations after evaluation.")}</p><p>${t("Missing reporting days are not filled.")} ${t("Training excludes target gaps longer than")} `+esc(result.config.maximum_target_gap_days)+' '+esc(t('days'))+'. '+esc(t('Observed median gap:'))+' '+esc(selected.target_gap_days.median)+' '+esc(t('days'))+`.</p><p>${t("Largest Random Forest test errors:")}</p><ul>`+selected.test_examples.map(x=>'<li>'+esc(x.target_date)+': '+esc(t('actual'))+' '+money(x.actual)+', '+esc(t('predicted'))+' '+money(x.rf)+', '+esc(t('error'))+' '+money(x.absolute_error)+'</li>').join('')+'</ul></details>'+
      (source?'<p><a target="_blank" rel="noopener" href="'+esc(source)+`">${t("Declared data source")}</a> · <a target="_blank" rel="noopener" href="/forecast/results.json">${t("Evaluation details")}</a></p>`:'')+
      `</details><p class="af-note">${t("Wholesale modal price estimate, not a promised retail selling price. Transport, quality differences and retail costs are not included. You choose your price.")}</p>`+
      `<button type="button" class="af-refresh">${t("Refresh price data")}</button>`+(compact?'<button class="af-use" type="button" data-id="'+esc(selected.id)+'" '+(!usable?'disabled':'')+`>${t("Use Random Forest prediction in my price field")}</button><p class="af-feedback" role="status"></p>`:'');
  }
  function renderChart(rows) {
    if(!Array.isArray(rows)||rows.length<2)return '';
    const safe=rows.filter(r=>Number.isFinite(r.price));if(safe.length<2)return '';
    const values=safe.map(r=>r.price),min=Math.min(...values),max=Math.max(...values),span=max-min||1;
    const points=safe.map((r,i)=>(36+i*530/(safe.length-1)).toFixed(1)+','+(140-(r.price-min)*110/span).toFixed(1)).join(' ');
    return `<figure class="af-chart"><figcaption>${t("Last")} `+safe.length+` ${t("reported observations (₹/kg; equally spaced by report)")}</figcaption><svg viewBox="0 0 600 170" role="img" aria-label="${t("Recent reported price trend")}"><text x="1" y="29">`+max.toFixed(1)+'</text><text x="1" y="142">'+min.toFixed(1)+'</text><polyline points="'+points+'" fill="none" stroke="#217957" stroke-width="3"/><text x="36" y="165">'+esc(safe[0].date)+'</text><text x="485" y="165">'+esc(safe[safe.length-1].date)+'</text></svg></figure>';
  }
  async function mount(host, form) {
    host.className='af-panel';host.hidden=true;
    let data=await results();if(!host.isConnected)return;
    let selected=data.series?.find(s=>normalize(s.commodity)===normalize(form?.elements.namedItem('name')?.value))?.id;
    function paint(){
      const usable=data.available?data.series.filter(s=>isFresh(s,data)):[];
      const crop=normalize(form?.elements.namedItem('name')?.value);
      const matching=form?usable.filter(s=>normalize(s.commodity)===crop):usable;
      host.hidden=matching.length===0;
      host.innerHTML=host.hidden?'':view({...data,series:matching},selected,!!form);
    }
    paint();
    form?.elements.namedItem('name')?.addEventListener('change',()=>{const match=data.series?.find(s=>normalize(s.commodity)===normalize(form.elements.namedItem('name').value));selected=match?.id;paint();});
    host.addEventListener('change',e=>{if(e.target.matches('.af-series')){selected=e.target.value;paint();}});
    host.addEventListener('click',async e=>{
      const refresh=e.target.closest('.af-refresh');if(refresh){refresh.disabled=true;data=await results(true);if(host.isConnected)paint();return;}
      const b=e.target.closest('.af-use');if(!b||b.disabled||!form)return;
      const s=data.series.find(s=>s.id===b.dataset.id),crop=form.elements.namedItem('name')?.value;
      if(!s||!isFresh(s,data)){paint();return;}
      if(normalize(crop)!==normalize(s.commodity)){host.querySelector('.af-feedback').textContent=t("This estimate is for ")+s.commodity+t(". Enter that crop name in the listing or choose a matching forecast.");return;}
      const input=form.elements.namedItem('price'),value=s.forecasts.random_forest;if(!input||!Number.isFinite(value)||value<=0)return;input.value=value.toFixed(2);input.dispatchEvent(new Event('input',{bubbles:true}));
      host.querySelector('.af-feedback').textContent=t("Estimate copied. You can edit the selling price before submitting.");
    });
  }
  function attach(){
    const standalone=document.getElementById('forecast-app');if(standalone&&!standalone.dataset.mounted){standalone.dataset.mounted='1';mount(standalone,null);}
    document.querySelectorAll('[data-rf-forecast]').forEach(host=>{if(!host.dataset.mounted){host.dataset.mounted='1';mount(host,host.dataset.compact==='1'?host.closest('form'):null);}});
    document.querySelectorAll('#listing-form,#fpo-form').forEach(form=>{
      if(form.querySelector('.af-panel,[data-rf-forecast]'))return;
      const host=document.createElement('section');
      // insertBefore requires a direct child; submit buttons can be inside form-actions.
      let anchor=form.querySelector('button[type="submit"]');
      while(anchor && anchor.parentNode!==form)anchor=anchor.parentNode;
      if(anchor)form.insertBefore(host,anchor);else form.appendChild(host);
      mount(host,form);
    });
  }
  attach();
  let queued=false;
  const observer=new MutationObserver(()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;attach();});});
  observer.observe(document.body,{childList:true,subtree:true});
  window.addEventListener('pagehide',()=>observer.disconnect(),{once:true});
})();
