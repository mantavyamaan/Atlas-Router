/* ─── SMALL TOOLS FOR THE SCREEN ───────────────────────────── */
const $=(q,el=document)=>el.querySelector(q), all=(q,el=document)=>[...el.querySelectorAll(q)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const setMetal=(el,text)=>{ el.textContent=text; el.dataset.t=text; };
const range=el=>el.style.setProperty("--p",(el.value-el.min)/(el.max-el.min));
let toastTimer; function toast(text){ const t=$("#toast"); t.textContent=text; t.classList.add("on"); clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove("on"),3200); }
/* light on the glass follows the mouse, and words of metal catch it */
if(!matchMedia("(max-width: 1020px), (hover: none) and (pointer: coarse)").matches){
  addEventListener("pointermove",e=>{ const f=e.target.closest?.(".foil"); if(f){ const b=f.getBoundingClientRect(); f.style.setProperty("--mx",e.clientX-b.left+"px"); f.style.setProperty("--my",e.clientY-b.top+"px"); } const h=$("h1.metal"); if(h){ const b=h.getBoundingClientRect(); h.style.setProperty("--sheen",e.clientX-b.left-130+"px"); } },{passive:true});
}
/* tabs: one row of buttons, one pane for each */
function tabs(row,onShow=()=>{}){
  const list=all("[role=tab]",row), show=(id,focus)=>{ row.style.setProperty("--i",Math.max(0,list.findIndex(b=>b.dataset.tab===id))); list.forEach(b=>{ const on=b.dataset.tab===id; b.setAttribute("aria-selected",on); b.tabIndex=on?0:-1; if(on&&focus) b.focus(); $("#p-"+b.dataset.tab).hidden=!on; }); onShow(id); };
  row.addEventListener("click",e=>{ const b=e.target.closest("[role=tab]"); if(b&&!b.disabled) show(b.dataset.tab); });
  row.addEventListener("keydown",e=>{ const by={ArrowRight:1,ArrowLeft:-1}[e.key]; if(!by) return; const on=list.filter(b=>!b.disabled), i=on.findIndex(b=>b.getAttribute("aria-selected")==="true"); show(on[(i+by+on.length)%on.length].dataset.tab,true); e.preventDefault(); });
  return show;
}
/* numbers under the scene: light sweeps over one that changed, and a share gets a bar */
all(".fact b").forEach(b=>{ let was=b.textContent, at=0; const see=()=>{ const t=b.textContent.trim(), f=b.closest(".fact"), of=/([\d.]+)\s*(?:of|\/)\s*([\d.]+)/.exec(t), share=/([\d.]+)\s*%/.exec(t), now=performance.now(); f.style.setProperty("--w",of&&+of[2]?Math.min(1,of[1]/of[2]):share?Math.min(1,share[1]/100):0); if(t!==was&&now-at>1500){ f.classList.remove("hit"); void f.offsetWidth; f.classList.add("hit"); } if(t!==was) at=now; was=t; }; new MutationObserver(see).observe(b,{childList:true,characterData:true,subtree:true}); });
{ const v=$(".verdict"); let at=0; if(v) new MutationObserver(()=>{ const now=performance.now(); if(now-at<400) return; at=now; v.classList.remove("new"); void v.offsetWidth; v.classList.add("new"); }).observe(v,{childList:true,characterData:true,subtree:true}); }
/* the four drawings get depth: the same lines twice more behind them, and a light that runs along the bright ones */
all(".steps4 article > svg").forEach((svg,n)=>{ const art=document.createElement("div"), deck=document.createElement("div"); art.className="art"; deck.className="deck"; svg.before(art); art.append(deck); for(let i=0;i<2;i++){ const c=svg.cloneNode(true); c.classList.add("under"); deck.prepend(c); } deck.append(svg);
  all(".hard",svg).slice(0,3).forEach((line,i)=>{ const p=line.cloneNode(); p.setAttribute("class","pulse"); p.setAttribute("pathLength","1"); p.style.animationDelay=-(n*0.7+i*0.5)+"s"; line.after(p); });
  const card=svg.closest("article"); card.addEventListener("pointermove",e=>{ if(e.pointerType!=="mouse") return; const b=card.getBoundingClientRect(); card.style.setProperty("--tx",((e.clientX-b.left)/b.width-0.5).toFixed(3)); card.style.setProperty("--ty",((e.clientY-b.top)/b.height-0.5).toFixed(3)); },{passive:true}); card.addEventListener("pointerleave",()=>{ card.style.setProperty("--tx",0); card.style.setProperty("--ty",0); }); });
{ const io=new IntersectionObserver(list=>list.forEach(e=>e.target.classList.toggle("live",e.isIntersecting))); all(".steps4 article").forEach(x=>io.observe(x)); }
/* panels further down swing up as they come into view */
if(!matchMedia("(prefers-reduced-motion: reduce)").matches){ const io=new IntersectionObserver(list=>list.forEach(e=>{ if(e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target); } }),{rootMargin:"0px 0px -6% 0px"}); all("#how .foil").forEach((x,i)=>{ x.classList.add("wait"); x.style.setProperty("--d",(x.closest(".steps4")?i%4*70:0)+"ms"); io.observe(x); }); }
const copyText=async(text,said="Copied")=>{ try{ await navigator.clipboard.writeText(text); }catch{ const a=document.createElement("textarea"); a.value=text; a.style.cssText="position:fixed;opacity:0"; document.body.append(a); a.select(); document.execCommand("copy"); a.remove(); } toast(said); };

/* ============================================================
   THE SCREEN
   Everything the router needs comes from here, and everything it answers is
   shown here. The router itself is router_logic.js.
   ============================================================ */
const MODELS = ATLAS_MODEL_REGISTRY, indexOf = new Map(MODELS.map((m, i) => [m.name, i]));
const scene = Scene({ host: $('#scene'), box: $('#box'), words: () => $('#words'), models: MODELS, tags: { cities: all('[data-city]'), checks: all('[data-check]'), pick: $('#chosen'), over: $('#over') } });
all('[data-city]').forEach((el, i) => { el.textContent = scene.cities[i] ?? ''; });
scene.start();
const show = tabs($('.bar [role=tablist]')), state = { busy: false, last: null, least: 0.2 };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, narrow = () => innerWidth <= 1020, on = id => $('#' + id).getAttribute('aria-checked') === 'true';
const percent = (v, d = 1) => (v * 100).toFixed(d) + '%';

/* ─── RULES ────────────────────────────────────────────────── */
$('#least').addEventListener('input', e => { range(e.target); $('#least-out').textContent = percent(+e.target.value, 0); state.least = +e.target.value; if (!state.last) scene.rest(state.least); }); range($('#least')); $('#least-out').textContent = '20%';
all('.switch').forEach(b => b.addEventListener('click', () => b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true')));
$('#companies').innerHTML = [...new Set(MODELS.map(m => m.provider))].map(p => `<option value="${esc(p)}">`).join('');

/* ─── FILES ────────────────────────────────────────────────── */
/* the readers for PDFs, sheets, Word files and pictures load with the first file */
const readers = 'https://cdnjs.cloudflare.com/ajax/libs/';
let loading = null;
const load = src => new Promise(done => { const s = document.createElement('script'); s.src = readers + src; s.onload = s.onerror = done; setTimeout(done, 20000); document.head.append(s); });
function loadReaders() {
  return loading ||= Promise.all(['pdf.js/2.16.105/pdf.min.js', 'xlsx/0.18.5/xlsx.full.min.js', 'mammoth/1.4.21/mammoth.browser.min.js', 'tesseract.js/4.0.2/tesseract.min.js'].map(load)).then(() => { if (typeof pdfjsLib !== 'undefined') pdfjsLib.GlobalWorkerOptions.workerSrc = readers + 'pdf.js/2.16.105/pdf.worker.min.js'; });
}
function listFiles() {
  const el = $('#file-list'); el.hidden = !uploadedFiles.length;
  el.innerHTML = uploadedFiles.map((f, i) => `<button type="button" class="chip" data-drop="${i}" title="Remove">${esc(f.name)} <i>${(f.size / 1024).toFixed(1)} KB ×</i></button>`).join('');
}
const add = files => { uploadedFiles.push(...files); listFiles(); if (files.length) loadReaders(); };
$('#attach').addEventListener('click', () => $('#files').click());
$('#files').addEventListener('change', e => { add([...e.target.files]); e.target.value = ''; });
$('#file-list').addEventListener('click', e => { const b = e.target.closest('[data-drop]'); if (b) { uploadedFiles.splice(+b.dataset.drop, 1); listFiles(); } });
const drop = $('#drop');
drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); add([...e.dataTransfer.files]); });

/* ─── WHICH MODELS MAY BE USED ─────────────────────────────── */
function keep(names) { enabledModels = names; try { localStorage.setItem('enabledAtlasModels', JSON.stringify(names)); } catch { /* private window */ } $('#models-count').textContent = `${names.length} of ${MODELS.length}`; }
function listModels() {
  const find = $('#find').value.trim().toLowerCase(), rows = MODELS.filter(m => !find || m.name.toLowerCase().includes(find) || (m.provider || '').toLowerCase().includes(find));
  $('#list').innerHTML = rows.map(m => `<label><input type="checkbox" value="${esc(m.name)}"${enabledModels.includes(m.name) ? ' checked' : ''}><span>${esc(m.name)} <i>${esc(m.provider)}</i></span><i>$${m.pricing?.input_cost || 0}/1M</i></label>`).join('') || '<p>No model matches.</p>';
}
$('#find').addEventListener('input', listModels);
$('#list').addEventListener('change', e => keep(e.target.checked ? [...enabledModels, e.target.value] : enabledModels.filter(n => n !== e.target.value)));
$('#every').addEventListener('click', () => { keep(MODELS.map(m => m.name)); listModels(); });
$('#none').addEventListener('click', () => { keep([]); listModels(); });
const known = new Set(MODELS.map(m => m.name)); let saved = null; try { saved = JSON.parse(localStorage.getItem('enabledAtlasModels')); } catch { /* nothing usable was saved: all models stay on */ }
keep(Array.isArray(saved) ? saved.filter(n => known.has(n)) : enabledModels); listModels();

/* ─── ONE REQUEST ──────────────────────────────────────────── */
let timers = [];
const later = (s, f) => timers.push(setTimeout(f, still ? 0 : s * 1000)), names = v => v.split(',').map(s => s.trim()).filter(Boolean);
async function run() {
  const field = $('#prompt'), prompt = field.value; if (state.busy) return;
  if (!prompt) { field.classList.add('bad'); show('ask'); field.focus(); toast('Write a request first'); setTimeout(() => field.classList.remove('bad'), 1500); return; }
  const btn = $('#route'), label = btn.innerHTML; state.busy = true; btn.disabled = true; btn.innerHTML = `<i class="spin"></i> ${uploadedFiles.length ? 'Reading the files…' : 'Routing…'}`; timers.forEach(clearTimeout); timers = [];
  if (narrow()) $('#words').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
  try {
    if (uploadedFiles.length) { $('#verdict').textContent = 'Reading your files…'; await loadReaders(); }
    const args = {
      prompt, input_formats: [], estimated_tokens: parseInt($('#tokens-in').value) || null, estimated_output_tokens: parseInt($('#tokens-out').value) || null,
      request_constraints: {
        max_latency_ms: parseInt($('#max-latency').value) || null, max_cost_usd: parseFloat($('#max-cost').value) || null, allowed_providers: names($('#allowed').value), disallowed_providers: names($('#banned').value), allowed_tiers: [],
        no_open_weight: on('no-open'), no_web_access: on('no-web'), min_confidence: +$('#least').value, required_region: null, must_use_single_model: on('single'), mandatory_verifier: on('verify')
      },
      tenant_context: defaultTenantContext()
    };
    const task = await parseTaskRequest(args);
    task.workflow_profile = $('#profile').value;
    result(planExecution(task));
  } catch (e) {
    console.error(e); scene.rest(); $('#verdict').innerHTML = `<b>The router stopped with an error.</b> ${esc(e.message)}`; toast('The router stopped with an error');
  } finally { state.busy = false; btn.disabled = false; btn.innerHTML = label; }
}
const chip = (t, c = '') => `<span class="chip ${c}">${t}</span>`, chips = (id, list, none) => { $(id).innerHTML = list.length ? list.join('') : `<p class="hint">${none}</p>`; };
const bar = (name, value, share) => `<div><span>${name}</span><b>${value}</b><div class="rod" aria-hidden="true"><i data-w="${share}"></i></div></div>`;
const grow = () => requestAnimationFrame(() => requestAnimationFrame(() => all('.rod i[data-w]').forEach(i => i.style.setProperty('--w', i.dataset.w + '%'))));
const words = s => titleCaseSnake(s).replace('Qa', 'Q&A').replace('Ocr', 'OCR');

/* why a model was left out, in words */
const reasons = {
  inactive_or_no_api: 'Switched off', runtime_incident_red: 'Down right now', missing_format: 'Can\'t read this kind of file', missing_json_mode: 'Can\'t promise JSON', missing_function_calling: 'Can\'t use tools', missing_web_search: 'Can\'t search the web', missing_ocr: 'Can\'t read scans',
  missing_citation_support: 'Can\'t name its sources', insufficient_context_window: 'The request is too long for it', provider_not_allowed: 'Not one of your companies', provider_disallowed: 'A company you ruled out', open_weight_disallowed: 'Has open weights', estimated_latency_exceeds_limit: 'Slower than your limit',
  estimated_cost_exceeds_budget: 'Dearer than your limit', insufficient_safety: 'Not safe enough for this risk', routing_avoid_high_risk: 'Not for high risk', policy_tier_restriction: 'Not a frontier model'
};

function result(dec) {
  const { task, plan } = dec, wins = dec.confidence_map, final = Object.keys(wins).sort((a, b) => wins[b] - wins[a]), used = new Set(enabledModels);
  /* where each model left: it can't do the job, the rules don't allow it, or another is better on every count */
  const fate = MODELS.map(m => (!used.has(m.name) || dec.excluded[m.name]?.kind === 'ability' ? 0 : dec.excluded[m.name] ? 1 : m.name in wins ? 3 : 2)), left = k => fate.filter(f => f >= k).length, counts = [MODELS.length, left(1), left(2), left(3)];
  const denied = !plan, least = task.request_constraints.min_confidence, best = plan?.primary_model.name, routes = plan?.stage_routes || [], several = plan?.type === 'multi_stage' && !dec.abstain;
  /* with one model it does every step; with several, the first one takes the request and the others follow */
  const team = [...new Set(routes.map(r => r.model))], name = several ? team[0] : best, helpers = plan ? [...new Set([...(several ? team.slice(1) : []), ...plan.verifier_models])].filter(n => n !== name) : [], i = plan ? indexOf.get(name) : -1;
  state.last = dec;
  scene.play({ fate, win: MODELS.map(m => wins[m.name] || 0), pick: i, checks: helpers.map(n => indexOf.get(n)), spare: plan ? plan.fallback_models.map(n => indexOf.get(n)) : [], conf: plan ? plan.confidence : 0, least, quiet: denied || dec.abstain });
  $('#legend').textContent = denied ? 'No crystal is left standing. Change the request, a rule or a limit, and try again.' : dec.abstain ? 'The light on the dial stops before the notch, so Atlas doesn\'t choose.' : (several ? 'The request goes to the first model. Solid lines lead to those that take the next steps or check the answer,' : 'The tallest crystal won. Solid lines lead to the models that check it,') + ' dotted ones to the stand-ins, and the dial shows the confidence.';
  all('.bar [role=tab]').forEach(b => { b.disabled = denied && b.dataset.tab === 'rivals'; }); $('#stopped').hidden = !denied; $('#decided').hidden = denied;
  const { primary_model, ...rest } = plan || {}; $('#raw').textContent = JSON.stringify({ ...dec, plan: plan && { ...rest, primary_model: primary_model.name } }, null, 2);
  ['model', 'conf', 'lat', 'cost'].forEach(k => { $('#f-' + k).textContent = '–'; }); $('#verdict').textContent = 'Testing every model against your request…';
  if (denied) {
    const refused = dec.status === 'POLICY_ABSTAIN', why = {}; for (const { reason } of Object.values(dec.excluded)) { const k = reasons[reason.split(':')[0]] || words(reason.split(':')[0]); why[k] = (why[k] || 0) + 1; }
    const say = refused ? 'The rules don\'t allow this request, so Atlas turned it down before it scored any model.' : !used.size ? 'No model is selected. Choose at least one under "Models it may use".' : counts[1] ? `${counts[1]} of ${MODELS.length} models could do the job, but your rules or limits allow none of them.` : 'None of the models you selected can do what this request needs.';
    const list = refused ? '' : Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div><span>${esc(k)}</span><b>${n} ${n === 1 ? 'model' : 'models'}</b></div>`).join(''), notes = dec.policy_notes.map(n => `<p class="hint">${esc(n)}</p>`).join('');
    later(1.5, () => { $('#verdict').innerHTML = refused ? '<b>Request denied.</b> The rules don\'t allow it.' : !used.size ? '<b>No model is selected.</b> Choose at least one, and route the request again.' : '<b>No model fits.</b> Every one was ruled out by what the request needs, or by your rules and limits.'; });
    $('#stopped').innerHTML = `<section class="card foil"><h2>Why it was turned down</h2><p>${say}</p>${list && `<h3>What ruled them out</h3><div class="rows">${list}</div>`}${notes && `<h3>Notes from the rules</h3>${notes}`}<div class="act"><button type="button" class="btn soft" id="back">Change the request</button></div></section>`;
    $('#back').addEventListener('click', () => show('ask'));
  } else {
    const conf = percent(plan.confidence), checks = plan.verifier_models, money = plan.expected_cost_usd < 0.0001 ? 'under $0.0001' : '$' + plan.expected_cost_usd.toFixed(4), title = several ? `${team.length} models` : name;
    $('#chosen').innerHTML = `${several ? `<i>${esc(words(routes[0].stage))}</i>` : ''}<b>${esc(name)}</b>`; $('#chosen').classList.toggle('on', !dec.abstain);
    all('[data-check]').forEach((el, k) => { const n = helpers[k], stage = several && routes.find(r => r.model === n)?.stage; el.innerHTML = n ? `<i>${stage ? esc(words(stage)) : 'Checks it'}</i><b>${esc(n)}</b>` : ''; });
    later(1.7, () => {
      $('#f-model').textContent = title; $('#f-conf').textContent = conf; $('#f-lat').innerHTML = `${plan.expected_latency_ms.toFixed(0)} <small>ms</small>`; $('#f-cost').textContent = money.replace('under ', '< ');
      const wins1 = `${conf} of 1,500 simulated rounds`;
      $('#verdict').innerHTML = dec.abstain ? `<b>Atlas abstains.</b> The closest model, ${esc(best)}, won only ${conf} of the rounds, and you asked for at least ${percent(least, 0)}. A person should decide.`
        : `<b>${several ? `${routes.length} steps, shared by ${team.length} models.` : `Routed to ${esc(name)}.`}</b> ${final.length === 1 ? 'It was the only model left after the rules.' : several ? `${esc(best)} is the best single model, with ${wins1}, but together they do better.` : `It won ${wins1}.`}${checks.length ? ` ${esc(checks.join(' and '))} ${checks.length > 1 ? 'check' : 'checks'} the answer.` : ''}${dec.escalate_to_human ? ' <b>Escalated:</b> a person should look at this one too.' : ''}`;
    });
    $('#c-task').innerHTML = chip(esc(words(task.primary_family)), 'bright') + chip(esc(words(task.domain)) + ' domain'); const strong = v => v === 'high' || v === 'critical';
    $('#c-risk').innerHTML = chip(`<i>Risk</i> ${esc(task.risk_tier)}`, strong(task.risk_tier) ? 'dashed' : '') + chip(`<i>Complexity</i> ${esc(task.complexity)}`, strong(task.complexity) ? 'dashed' : '');
    $('#c-stages').innerHTML = routes.map((r, k) => `<div><span>${k + 1}. ${esc(words(r.stage))}</span><b>${dec.abstain ? 'Nobody yet' : esc(r.model)}</b></div>`).join('');
    chips('#c-checks', checks.map(n => chip(esc(n))), 'No second model is needed.'); chips('#c-next', plan.fallback_models.map((n, k) => chip(`<i>${k + 1}</i> ${esc(n)}`)), 'No other model is lined up.');
    $('#c-time').innerHTML = [['First word after', `${plan.expected_latency_ms.toFixed(0)} ms`], [checks.length ? 'Whole answer, checks included' : 'Whole answer', `${(plan.expected_total_ms / 1000).toFixed(1)} s`], [checks.length ? 'Cost, checks included' : 'Cost', money]].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
    const lead = plan.confidence_margin; $('#sure').innerHTML = bar('Confidence', conf, plan.confidence * 100) + bar('Lead over the next one', (lead >= 0 ? '+' : '−') + percent(Math.abs(lead)), Math.max(0, lead) * 100) + bar('Lowest it may act on', percent(least, 0), least * 100);
    $('#trace').innerHTML = ['Known', 'Able to do it', 'Allowed by your rules', 'In the final'].map((n, k) => bar(n, counts[k], counts[k] / counts[0] * 100)).join('');
    $('#notes').hidden = !dec.policy_notes.length; $('#notes').innerHTML = `<b>From the rules:</b> ${dec.policy_notes.map(esc).join(' ')}`;
    $('#rivals').innerHTML = final.slice(0, 5).map(id => `<tr><th scope="row">${esc(id)}<div class="rod" aria-hidden="true"><i data-w="${wins[id] * 100}"></i></div></th><td>${several && team.includes(id) ? 'Does a step' : id === best ? (dec.abstain ? 'Closest' : several ? 'Best alone' : 'First choice') : plan.fallback_models.includes(id) ? 'Stand-in' : checks.includes(id) ? 'Checks it' : 'Left out'}</td><td>${percent(wins[id])}</td></tr>`).join('');
  }
  $('#taught').hidden = true; const s = $('#fb-family'); if ([...s.options].some(o => o.value === task.primary_family)) s.value = task.primary_family;
  toast(denied ? (dec.status === 'POLICY_ABSTAIN' ? 'Request denied' : 'No model fits') : dec.abstain ? 'Atlas abstained' : `Decided in ${dec.routing_latency_ms.toFixed(0)} ms`); show('why'); grow();
}
$('#route').addEventListener('click', run); $('#again').addEventListener('click', run);
$('#prompt').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) run(); });
$('#tries').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { $('#prompt').value = b.textContent; run(); } });
$('#copy-raw').addEventListener('click', () => copyText($('#raw').textContent, 'Decision copied'));

/* ─── CORRECTIONS ──────────────────────────────────────────── */
$('#teach').addEventListener('click', () => {
  saveToMemoryBank(state.last.task.raw_prompt, $('#fb-family').value, $('#fb-complexity').value);
  const say = $('#taught'); say.className = 'note loud'; say.innerHTML = '<b>Saved.</b> Route the request again to see the difference.'; say.hidden = false;
});
