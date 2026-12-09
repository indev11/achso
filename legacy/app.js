'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LV = ['A1', 'A2', 'B1'];

// FNV-1a 32-bit — must match tools/gen_audio.py (audio file names)
function hash(s) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(s)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
const cleanEn = s => s.replace(/;/g, ',').replace(/\s+/g, ' ').trim();   // must match clean_en() in gen_audio.py

/* ---------- data ---------- */
const CARDS = [], SEEN = new Set();
function parse(txt, lvl, kind) {
  for (const ln of txt.trim().split('\n')) {
    const [de, en] = ln.split('|');
    if (!en) continue;
    const parts = kind === 'w' ? de.split(',') : [de];
    const say = parts[0].trim(), id = kind + hash(say);
    if (SEEN.has(id)) continue;          // same word in a later level: keep the earlier (more frequent) one
    SEEN.add(id);
    CARDS.push({ id, kind, lvl, say, en: en.trim(), pl: parts.slice(1).join(',').trim() });
  }
}
LV.forEach(l => parse(window['WORDS_' + l], l, 'w'));
LV.forEach(l => parse(SENTENCES[l], l, 's'));
const BY = Object.fromEntries(CARDS.map(c => [c.id, c]));

/* ---------- state ---------- */
const KEY = 'deutsch.v1';
const def = () => ({ cards: {}, log: {}, set: { levels: ['A1'], count: 20, shuffle: true, filter: 'all', dir: 'de-en', mode: 'flip', auto: true, autoEn: true, rate: 1, deck: 'w' } });
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.cards) { for (const k in s.cards) if (s.cards[k].ok === undefined) delete s.cards[k]; return { ...def(), ...s, set: { ...def().set, ...s.set } }; }
  } catch (e) {}
  return def();
}
let S = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
const today = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 6e4) / 864e5); };
const dayLog = (t = today()) => S.log[t] || (S.log[t] = { n: 0 });
let tab = 'study', sess = null, sum = null, W = { q: '', lvl: 'all' }, curAudio = null;

/* ---------- free-style study: you pick the cards, you mark the result ---------- */
// per card: { ok: times got it, no: times missed, last: 1|0 }
const state = c => { const s = S.cards[c.id]; return !s ? 'New' : s.last && s.ok >= 2 ? 'Known' : 'Learning'; };
const FILTERS = [['all', 'All cards'], ['todo', 'Not known yet'], ['new', 'Never studied'], ['missed', 'Missed last time']];
function pool() {
  const f = S.set.filter;
  return CARDS.filter(c => c.kind === S.set.deck && S.set.levels.includes(c.lvl) &&
    (f === 'all' || (f === 'todo' && state(c) !== 'Known') || (f === 'new' && state(c) === 'New') ||
     (f === 'missed' && S.cards[c.id] && !S.cards[c.id].last)));
}
function shuf(a) { for (let i = a.length; i > 1;) { const j = Math.random() * i-- | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
function selection() {                       // shuffle on: random N from the pool; off: first N in frequency order
  const p = pool(); if (S.set.shuffle) shuf(p);
  return S.set.count === 'all' ? p : p.slice(0, S.set.count);
}
const nSel = () => { const n = pool().length; return S.set.count === 'all' ? n : Math.min(S.set.count, n); };
function streak() {
  let t = today(), n = 0;
  if (!(S.log[t] && S.log[t].n)) t--;
  while (S.log[t] && S.log[t].n) { n++; t--; }
  return n;
}

/* ---------- audio: pre-generated neural voices (DE Piper, EN Kokoro) -> system voice fallback ---------- */
function tts(t, lang, then) {
  if (!('speechSynthesis' in window)) { then && then(); return; }
  const u = new SpeechSynthesisUtterance(t); u.lang = lang === 'en' ? 'en-US' : 'de-DE'; u.rate = S.set.rate;
  if (then) u.onend = then;
  speechSynthesis.speak(u);
}
function speak(text, lang = 'de', then) {
  try { curAudio && (curAudio.onended = null, curAudio.pause()); speechSynthesis.cancel(); } catch (e) {}
  const a = new Audio(`audio/${lang}/${hash(lang === 'en' ? cleanEn(text) : text)}.mp3`);
  a.playbackRate = S.set.rate; a.preservesPitch = true; curAudio = a;
  if (then) a.onended = then;
  a.play().catch(() => tts(text, lang, then));
}
const sayBoth = c => speak(c.say, 'de', () => speak(c.en, 'en'));

/* ---------- answer checking ---------- */
const norm = s => s.toLowerCase().replace(/ß/g, 'ss').replace(/ä|ae/g, 'a').replace(/ö|oe/g, 'o').replace(/ü|ue/g, 'u')
  .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const dropArt = s => s.replace(/^(der|die|das) /, '');
const dropTo = s => s.replace(/^(to|the|a|an) /, '');
function accepts(c, dir, inp) {
  const u = norm(inp); if (!u) return false;
  if (dir === 'en-de') return u === norm(c.say) || dropArt(u) === dropArt(norm(c.say));
  const alts = c.kind === 's' ? [c.en] : c.en.split(/[;,\/]/);
  return alts.some(a => { const n = norm(a.replace(/\(.*?\)/g, '')); return n && (u === n || dropTo(u) === dropTo(n)); });
}
function options(c, dir) {
  const txt = x => dir === 'de-en' ? x.en : x.say, want = txt(c);
  const others = CARDS.filter(x => x.kind === c.kind && txt(x) !== want);
  const picks = [];
  while (picks.length < 3 && others.length) {
    const x = others.splice(Math.floor(Math.random() * others.length), 1)[0];
    if (!picks.some(p => p.t === txt(x))) picks.push({ t: txt(x), ok: false });
  }
  picks.push({ t: want, ok: true });
  return picks.sort(() => Math.random() - .5);
}

/* ---------- html helpers ---------- */
const artOf = c => { const m = c.kind === 'w' && c.say.match(/^(der|die|das)\s/); return m ? m[1] : 'none'; };
function term(c) {
  const m = c.kind === 'w' && c.say.match(/^(der|die|das)\s+(.*)$/);
  return `<span lang="de">${m ? `<span class="art ${m[1]}">${m[1]}</span> ${esc(m[2])}` : esc(c.say)}</span>`;
}
const long = c => c.say.length > 22 || c.kind === 's';
const plHTML = c => c.pl ? `<div class="pl" title="Plural ending (¨ = umlaut)">Plural: ${esc(c.pl)}</div>` : '';
const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg>';
const spk = (c, lang) => `<button class="spk" data-act="say" data-lang="${lang}" data-id="${c.id}" aria-label="Hear ${lang === 'de' ? 'German' : 'English'}: ${esc(lang === 'de' ? c.say : c.en)}">${ICON}${lang.toUpperCase()}</button>`;
const seg = (act, items, val) => `<div class="seg" role="group">${items.map(([v, l]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${v === val}">${l}</button>`).join('')}</div>`;
const sel = (name, items, val) => `<select data-set="${name}">${items.map(([v, l]) => `<option value="${v}"${String(v) === String(val) ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
const DECKS = [['w', 'Words'], ['s', 'Sentences']];

/* ---------- views ---------- */
function vStudy() {
  if (sess) return vSession();
  const h = new Date().getHours(), hi = h < 11 ? 'Guten Morgen' : h < 18 ? 'Guten Tag' : 'Guten Abend';
  const p = pool(), n = nSel(), k = S.set.deck === 'w' ? 'words' : 'sentences';
  const words = CARDS.filter(c => c.kind === 'w' && S.set.levels.includes(c.lvl));
  const wod = words[today() % words.length], st = streak();
  const known = CARDS.filter(c => c.kind === 'w' && state(c) === 'Known').length;
  const result = sum ? `<div class="panel result" role="status"><b>You got ${sum.got} of ${sum.total}${sum.missed.length ? '' : ' — all of them'}.</b>
      ${sum.missed.length ? `<div class="mlist">${sum.missed.slice(0, 8).map(id => `<div>${term(BY[id])} <span class="muted">${esc(BY[id].en)}</span></div>`).join('')}${sum.missed.length > 8 ? `<span class="muted">and ${sum.missed.length - 8} more</span>` : ''}</div>
      <div><button class="btn primary" data-act="retry">Practise the ${sum.missed.length} you missed</button></div>` : ''}</div>` : '';
  const lvRows = LV.map(l => { const list = CARDS.filter(c => c.kind === 'w' && c.lvl === l), kn = list.filter(c => state(c) === 'Known').length, le = list.filter(c => state(c) === 'Learning').length;
    return `<div class="lv"><b>${l}</b><div class="bar" role="img" aria-label="${kn} known, ${le} learning of ${list.length}"><i class="k" style="width:${100 * kn / list.length}%"></i><i class="l" style="width:${100 * le / list.length}%"></i></div><span class="muted small">${kn}/${list.length}</span></div>`; }).join('');
  const rmax = Math.max(2, Math.min(p.length, 300));
  return `<h1>${hi}</h1>
  <p class="sub">${st ? `Day ${st} of your streak. ` : ''}${known ? `${known} words known so far.` : 'Pick a few cards and start — you decide how much.'}</p>
  ${result}
  <div class="home">
    <div>
      <div class="paper ${artOf(wod)} wod"><span class="cap">Word of the day</span><span class="lang">DE</span>
        <div class="term${long(wod) ? ' long' : ''}">${term(wod)}</div>${plHTML(wod)}<div class="mean">${esc(wod.en)}</div>
        <div class="spks">${spk(wod, 'de')}${spk(wod, 'en')}</div></div>
      <div class="level" aria-label="Words known per level">${lvRows}</div>
    </div>
    <section class="panel" aria-labelledby="bs">
      <h2 id="bs">Build a session</h2>
      <div style="margin-bottom:16px">${seg('deck', DECKS, S.set.deck)}</div>
      <div class="chips" role="group" aria-label="Levels" style="margin-bottom:6px">${LV.map(l => `<button class="chip" data-act="lvl" data-v="${l}" aria-pressed="${S.set.levels.includes(l)}">${l}</button>`).join('')}</div>
      <div class="row"><label for="cnt">How many</label><input class="num" id="cnt" type="number" min="1" max="9999" inputmode="numeric" data-set="count" placeholder="All" value="${S.set.count === 'all' ? '' : S.set.count}"></div>
      <input type="range" id="rng" min="1" max="${rmax}" value="${Math.min(S.set.count === 'all' ? p.length : S.set.count, rmax)}" aria-label="Amount">
      <div class="chips" role="group" aria-label="Quick amounts" style="margin:4px 0 8px">${[10, 20, 50, 100, 'all'].map(v => `<button class="chip" data-act="cnt" data-v="${v}" aria-pressed="${S.set.count === v}">${v === 'all' ? 'All' : v}</button>`).join('')}</div>
      <div class="row"><label for="shf">Shuffle</label><input class="sw" id="shf" type="checkbox" role="switch" data-set="shuffle"${S.set.shuffle ? ' checked' : ''}></div>
      <div class="row"><span>Cards</span>${sel('filter', FILTERS, S.set.filter)}</div>
      <p class="foot" style="margin-bottom:18px">${S.set.shuffle ? 'Random pick from' : 'Most common first, from'} ${p.length} matching ${k}.</p>
      ${n ? `<button class="btn primary block" id="go" data-act="start">Start ${n} card${n > 1 ? 's' : ''}</button>` : `<p class="muted">No cards match. Change the levels or the Cards filter.</p>`}
    </section>
  </div>`;
}

function ticksHTML() {
  if (sess.total > 150) { const pct = Math.round(100 * sess.done / sess.total); return `<div class="ticks" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i class="g" style="flex:${sess.got}"></i><i class="m" style="flex:${sess.missed.length}"></i><i style="flex:${sess.total - sess.done}"></i></div>`; }
  return `<div class="ticks" role="progressbar" aria-valuenow="${sess.done}" aria-valuemin="0" aria-valuemax="${sess.total}">${sess.res.map((r, i) => `<i class="${r === 1 ? 'g' : r === 0 ? 'm' : i === sess.done ? 'c' : ''}"></i>`).join('')}</div>`;
}
function cardHTML(c) {
  const de = sess.dir === 'de-en', L = long(c), a = artOf(c);
  const front = de ? `<div class="term${L ? ' long' : ''}">${term(c)}</div><div class="spks">${spk(c, 'de')}</div>`
                   : `<div class="mean${L ? ' long' : ''}" style="font-size:clamp(28px,5vw,44px)">${esc(c.en)}</div>`;
  const back = `<div class="term${L ? ' long' : ''}">${term(c)}</div>${plHTML(c)}<div class="mean${L ? ' long' : ''}">${esc(c.en)}</div><div class="spks">${spk(c, 'de')}${spk(c, 'en')}</div>`;
  return `<div class="flip${sess.rev ? ' flipped' : ''}" id="flip">
    <div class="face front paper ${a}" id="front"><span class="lang">${de ? 'DE' : 'EN'}</span>${front}</div>
    <div class="face back paper ${a}" id="back"${sess.rev ? '' : ' aria-hidden="true"'}><span class="lang">DE · EN</span>${back}</div></div>`;
}
function ctlHTML() {
  const de = sess.dir === 'de-en', m = S.set.mode;
  if (!sess.rev) {
    return m === 'type'
      ? `<input class="field" id="ans" type="text" placeholder="${de ? 'Type the English' : 'Type the German'}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Your answer">
         <div class="mark"><button class="btn primary" data-act="check">Check <kbd>Enter</kbd></button><button class="btn" data-act="reveal">I don't know</button></div>`
      : m === 'choice'
        ? `<div class="opts">${sess.opts.map((o, i) => `<button class="opt" data-act="pick" data-v="${i}"><kbd>${i + 1}</kbd> ${esc(o.t)}</button>`).join('')}</div>`
        : `<button class="btn primary block" data-act="reveal">Show answer <kbd>Space</kbd></button>`;
  }
  const fb = sess.fb, sug = fb ? (fb.ok ? 1 : 0) : -1;
  const opts = sess.opts ? `<div class="opts" style="margin-bottom:12px">${sess.opts.map(o => `<div class="opt ${o.ok ? 'ok' : o.t === fb.picked ? 'no' : ''}">${esc(o.t)}</div>`).join('')}</div>` : '';
  return `${fb ? `<p class="fb ${fb.ok ? 'ok' : 'no'}" role="status">${fb.ok ? '✓ Correct' : '✗ Not quite' + (fb.typed ? ` — you wrote “${esc(fb.typed)}”` : '')}</p>` : ''}${opts}
    <div class="mark"><button class="btn miss${sug === 0 ? ' sug' : ''}" data-act="mark" data-v="0">✗ Missed <kbd>←</kbd></button><button class="btn got${sug === 1 ? ' sug' : ''}" data-act="mark" data-v="1">✓ Got it <kbd>→</kbd></button></div>`;
}
function vSession() {
  const c = BY[sess.q[0]];
  return `<div class="stage"><div class="top-actions"><button class="link" data-act="end">End session</button><span class="cnt">${sess.done + 1} / ${sess.total}</span></div>
    <div class="sbar">${ticksHTML()}</div>${cardHTML(c)}<div class="ctl" id="ctl">${ctlHTML()}</div>
    <div class="hints"><span><kbd>P</kbd> play audio</span><span><kbd>1</kbd> missed</span><span><kbd>2</kbd> got it</span></div></div>`;
}

function rowHTML(c) {
  const s = state(c), cl = s === 'Known' ? 'k' : s === 'Learning' ? 'l' : '';
  return `<div class="tr"><div class="g">${term(c)}</div><div class="x pl">${esc(c.pl)}</div><div class="e">${esc(c.en)}</div>
    <div class="x"><span class="pill">${c.lvl}</span></div><div class="x"><span class="pill ${cl}">${s}</span></div><div class="a">${spk(c, 'de')}${spk(c, 'en')}</div></div>`;
}
function listHTML() {
  const q = norm(W.q);
  const items = CARDS.filter(c => c.kind === S.set.deck && (W.lvl === 'all' || c.lvl === W.lvl) && (!q || norm(c.say).includes(q) || norm(c.en).includes(q)));
  if (!items.length) return `<div class="empty">No matches. Try another spelling.</div>`;
  const shown = items.slice(0, 300);
  return `<div class="table">${shown.map(rowHTML).join('')}</div><p class="foot">${items.length > shown.length ? `Showing the first ${shown.length} of ${items.length}. Search to narrow down.` : `${items.length} entries, most common first.`}</p>`;
}
function vWords() {
  return `<h1>Words</h1><p class="sub">Everything in the app, most common first. Tap DE or EN to hear it.</p>
  <div class="tools">${seg('deck', DECKS, S.set.deck)}${seg('wl', [['all', 'All'], ...LV.map(l => [l, l])], W.lvl)}
  <input class="search" id="q" type="search" placeholder="Search German or English" value="${esc(W.q)}" aria-label="Search"></div>
  <div id="list">${listHTML()}</div>`;
}

function vProgress() {
  const t = today(), learned = CARDS.filter(c => S.cards[c.id]).length, st = streak();
  const rows = [...LV.map(l => ['Words ' + l, CARDS.filter(c => c.kind === 'w' && c.lvl === l)]), ['Sentences', CARDS.filter(c => c.kind === 's')]].map(([n, list]) => {
    const k = list.filter(c => state(c) === 'Known').length, l = list.filter(c => state(c) === 'Learning').length, tot = list.length;
    return `<div style="margin-bottom:16px"><div style="display:flex;justify-content:space-between;margin-bottom:6px"><span>${n}</span><span class="muted small">${k} known, ${l} learning, ${tot - k - l} new</span></div>
      <div class="bar" role="img" aria-label="${k} known, ${l} learning of ${tot}"><i class="k" style="width:${100 * k / tot}%"></i><i class="l" style="width:${100 * l / tot}%"></i></div></div>`;
  }).join('');
  const weeks = 17, start = t - weeks * 7 + 1, off = (start + 3) % 7, mx = Math.max(1, ...Object.values(S.log).map(x => x.n || 0));
  let cells = '<i style="visibility:hidden"></i>'.repeat(off);
  for (let d = start; d <= t; d++) { const n = (S.log[d] || {}).n || 0, lv = n ? Math.min(4, 1 + Math.floor(3 * (n - 1) / Math.max(1, mx))) : 0;
    cells += `<i class="${lv ? 'h' + lv : ''}" title="${new Date(d * 864e5).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })}: ${n} cards"></i>`; }
  return `<h1>Progress</h1><p class="sub">${st ? `${st}-day streak. ` : ''}${learned} cards studied so far, ${(S.log[t] || {}).n || 0} today.</p>
  <div class="cols"><section class="panel"><h2>Coverage</h2>${rows}<p class="foot" style="margin:0">Known means you got it right 2 or more times, the last one included.</p></section>
  <section class="panel"><h2>Last ${weeks} weeks</h2><div class="heat" role="img" aria-label="Cards studied per day">${cells}</div></section></div>`;
}

function vSettings() {
  const s = S.set;
  return `<h1>Settings</h1><p class="sub">Saved in this browser.</p>
  <div class="cols"><div>
  <section class="panel" style="margin-bottom:24px"><h2>Study</h2>
    <div class="row"><span>Direction</span>${sel('dir', [['de-en', 'German to English'], ['en-de', 'English to German'], ['mixed', 'Mixed']], s.dir)}</div>
    <div class="row"><span>Answer style</span>${sel('mode', [['flip', 'Flip card'], ['type', 'Type answer'], ['choice', 'Multiple choice']], s.mode)}</div></section>
  <section class="panel"><h2>Voice</h2>
    <div class="row"><label for="auto">Play audio automatically</label><input class="sw" id="auto" type="checkbox" role="switch" data-set="auto"${s.auto ? ' checked' : ''}></div>
    <div class="row"><label for="autoEn">Also say the English meaning</label><input class="sw" id="autoEn" type="checkbox" role="switch" data-set="autoEn"${s.autoEn ? ' checked' : ''}></div>
    <div class="row"><span>Speed</span>${sel('rate', [[0.7, 'Slow'], [0.85, 'Relaxed'], [1, 'Normal']], s.rate)}</div>
    <div class="row"><span>Try it</span><button class="link" data-act="say-test">Play German and English</button></div>
    <p class="foot">German: Piper “Thorsten” (high). English: Kokoro. Both open-source and generated offline; your system voice is the fallback.</p></section></div>
  <section class="panel"><h2>Your data</h2>
    <div class="row"><button class="link" data-act="export">Export progress</button></div>
    <div class="row"><button class="link" data-act="import">Import progress…</button><input id="file" type="file" accept="application/json" hidden></div>
    <div class="row"><button class="link red" data-act="reset">Reset all progress</button></div>
    <p class="foot">${CARDS.filter(c => c.kind === 'w').length} words and ${CARDS.filter(c => c.kind === 's').length} sentences. Progress never leaves this device.</p></section></div>`;
}

/* ---------- render ---------- */
function render() {
  $('#view').innerHTML = { study: vStudy, words: vWords, progress: vProgress, settings: vSettings }[tab]();
  document.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-current', b.dataset.v === tab ? 'page' : 'false'));
}

/* ---------- session flow ---------- */
const curCard = () => BY[sess.q[0]];
function startSession(ids) {
  ids = ids || selection().map(c => c.id);
  if (!ids.length) return;
  sum = null; sess = { q: ids.slice(), total: ids.length, done: 0, got: 0, missed: [], res: ids.map(() => undefined) };
  showCard();
}
function showCard() {
  const c = curCard();
  sess.rev = false; sess.fb = null;
  sess.dir = S.set.dir === 'mixed' ? (Math.random() < .5 ? 'de-en' : 'en-de') : S.set.dir;
  sess.opts = S.set.mode === 'choice' ? options(c, sess.dir) : null;
  render();
  if (S.set.auto && sess.dir === 'de-en') speak(c.say, 'de');
  const i = $('#ans'); if (i) i.focus();
}
function reveal(fb) {                      // flip in place so the card animates
  sess.rev = true; sess.fb = fb || null;
  $('#flip').classList.add('flipped'); $('#back').removeAttribute('aria-hidden'); $('#ctl').innerHTML = ctlHTML();
  const c = curCard();
  if (S.set.auto) {
    if (sess.dir === 'de-en') S.set.autoEn && speak(c.en, 'en');
    else S.set.autoEn ? sayBoth(c) : speak(c.say, 'de');
  }
}
function mark(ok) {                        // you decide: got it / missed
  const c = curCard(), st = S.cards[c.id] || (S.cards[c.id] = { ok: 0, no: 0, last: 0 });
  if (ok) { st.ok++; sess.got++; } else { st.no++; sess.missed.push(c.id); }
  st.last = ok ? 1 : 0; dayLog().n++; sess.res[sess.done] = ok ? 1 : 0;
  sess.q.shift(); sess.done++; save();
  if (!sess.q.length) { sum = { total: sess.total, got: sess.got, missed: sess.missed }; sess = null; render(); } else showCard();
}

/* ---------- events ---------- */
function syncStart() {
  const b = $('#go'), n = nSel(); if (b) b.textContent = `Start ${n} card${n > 1 ? 's' : ''}`;
  const i = $('#cnt'); if (i) i.value = S.set.count === 'all' ? '' : S.set.count;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v;
  switch (a) {
    case 'tab': tab = v; render(); window.scrollTo(0, 0); break;
    case 'deck': S.set.deck = v; save(); render(); break;
    case 'lvl': { const L = S.set.levels, i = L.indexOf(v); if (i >= 0) { if (L.length > 1) L.splice(i, 1); } else L.push(v); S.set.levels = LV.filter(x => L.includes(x)); save(); render(); break; }
    case 'start': startSession(); break;
    case 'retry': startSession(sum.missed); break;
    case 'cnt': S.set.count = v === 'all' ? 'all' : +v; save(); render(); break;
    case 'end': sess = null; render(); break;
    case 'reveal': reveal(); break;
    case 'check': { const v2 = $('#ans').value; reveal({ ok: accepts(curCard(), sess.dir, v2), typed: v2 }); break; }
    case 'pick': { const o = sess.opts[+v]; reveal({ ok: o.ok, picked: o.t }); break; }
    case 'mark': mark(v === '1'); break;
    case 'say': { const c = BY[b.dataset.id]; b.dataset.lang === 'en' ? speak(c.en, 'en') : speak(c.say, 'de'); break; }
    case 'say-test': speak('Guten Tag! Schön, dass du Deutsch lernst.', 'de', () => speak('Hello! Nice that you are learning German.', 'en')); break;
    case 'wl': W.lvl = v; render(); break;
    case 'export': {
      const u = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' }));
      const l = document.createElement('a'); l.href = u; l.download = 'deutsch-progress-' + new Date().toISOString().slice(0, 10) + '.json'; l.click(); URL.revokeObjectURL(u); break;
    }
    case 'import': $('#file').click(); break;
    case 'reset': if (confirm('Delete all progress? This cannot be undone.')) { S = def(); save(); render(); } break;
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { W.q = t.value; $('#list').innerHTML = listHTML(); }
  else if (t.id === 'rng') { S.set.count = +t.value; save(); syncStart(); document.querySelectorAll('[data-act=cnt]').forEach(c => c.setAttribute('aria-pressed', String(S.set.count === (c.dataset.v === 'all' ? 'all' : +c.dataset.v)))); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.set) {
    const k = t.dataset.set; S.set[k] = t.type === 'checkbox' ? t.checked : k === 'count' ? (t.value ? Math.max(1, +t.value) : 'all') : k === 'rate' ? +t.value : t.value;
    save(); if (tab === 'study') render();
  } else if (t.id === 'file') {
    const f = t.files[0]; if (!f) return;
    f.text().then(x => { const j = JSON.parse(x); if (!j.cards) throw 0; S = { ...def(), ...j, set: { ...def().set, ...j.set } }; save(); render(); }).catch(() => alert('That file is not a valid progress export.'));
  }
});
document.addEventListener('keydown', e => {
  if (tab !== 'study' || !sess || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.matches('input')) { if (e.key === 'Enter' && !sess.rev && e.target.id === 'ans') { e.preventDefault(); document.querySelector('[data-act=check]').click(); } return; }
  const m = S.set.mode;
  if (e.key === 'p' || e.key === 'P') { sayBoth(curCard()); return; }
  if (!sess.rev) {
    if (m === 'flip' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal(); }
    else if (m === 'choice' && /^[1-4]$/.test(e.key) && sess.opts[+e.key - 1]) { const o = sess.opts[+e.key - 1]; reveal({ ok: o.ok, picked: o.t }); }
  } else if (e.key === '1' || e.key === 'ArrowLeft') mark(false);
  else if (e.key === '2' || e.key === 'ArrowRight') mark(true);
});

render();
