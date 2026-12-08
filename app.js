(() => {
  'use strict';
  const sessions = window.CSAA_DATA.sessions;
  const byId = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const DAYS = [[7, 'Mon 7', 'Pre-fix'], [8, 'Tue 8', 'Day 1'], [9, 'Wed 9', 'Day 2'], [10, 'Thu 10', 'Day 3']];
  const DAY_LABEL = { 7: 'Mon 7 Dec', 8: 'Tue 8 Dec', 9: 'Wed 9 Dec', 10: 'Thu 10 Dec' };
  const NOISE = new Set(['Break', 'Lunch', 'Registration', 'Closing']);
  const isBreak = s => s.kind === 'Break' && !s.people?.length;
  const isPanel = s => s.kind === 'Panel';
  const slotKey = s => s.day + '-' + s.start;
  const range = s => s.end ? s.start + '–' + s.end : s.start;
  const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

  const text = sessions.map(s => [s.title, s.talk, s.room, s.location, s.chair, s.kind, (s.people || []).flat().join(' '),
    (s.tags || []).join(' '), (s.papers || []).map(p => p.title + ' ' + p.presenters + ' ' + p.abstract).join(' '),
    (s.panels || []).map(p => p.title + ' ' + p.description).join(' '), (s.about || []).join(' '), s.details]
    .filter(Boolean).join(' ').toLowerCase());

  // ---------- Sydney clock ----------
  const syd = Object.fromEntries(new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
    .formatToParts(new Date()).map(p => [p.type, p.value]));
  const today = (+syd.year === 2026 && +syd.month === 12 && +syd.day >= 7 && +syd.day <= 10) ? +syd.day : null;
  const nowMin = (+syd.hour) * 60 + (+syd.minute);

  // ---------- picks: one per timeslot ----------
  const KEY = 'csaa26-picks-v3';
  let picks = {};
  try { picks = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { picks = null; }
  if (!picks) { // migrate from the previous version (Going first, then Picked)
    picks = {};
    try {
      const old = [...JSON.parse(localStorage.getItem('csaa26-going-v1') || '[]'), ...JSON.parse(localStorage.getItem('csaa26-my-picks-v2') || '[]')];
      old.forEach(id => { const s = sessions[id]; if (s && !isBreak(s) && !picks[slotKey(s)]) picks[slotKey(s)] = s.id; });
    } catch {}
  }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch {} };
  store();
  const picked = s => picks[slotKey(s)] === s.id;
  const pickList = map => Object.values(map).map(id => sessions[id]).filter(Boolean).sort((a, b) => a.day - b.day || toMin(a.start) - toMin(b.start));
  function togglePick(id) {
    const s = sessions[id], k = slotKey(s);
    const replaced = picks[k] !== undefined && picks[k] !== id;
    if (picks[k] === id) delete picks[k]; else picks[k] = id;
    store(); renderPicks(); renderSchedule();
    if (dialog.open && +dialog.dataset.id === id) showDetails(id);
    notify(picks[k] === id ? (replaced ? 'Swapped your pick for this timeslot' : 'Added to My picks') : 'Removed from My picks');
  }

  // ---------- state ----------
  let day = today && today !== 7 ? today : (today || 8);
  const search = byId('search');
  const dialog = byId('dialog');

  function matches(s, q) {
    if (!q) return true;
    if (q.startsWith('#')) { const t = q.slice(1).toLowerCase(); return (s.tags || []).some(x => x.toLowerCase() === t); }
    return q.toLowerCase().split(/\s+/).every(w => text[s.id].includes(w));
  }

  // ---------- render: My picks ----------
  function pickRows(list, removable) {
    let html = '', lastDay = null;
    list.forEach(s => {
      if (s.day !== lastDay) { html += '<p class="pick-day">' + DAY_LABEL[s.day] + '</p>'; lastDay = s.day; }
      html += '<div class="pick-row"><span class="t">' + range(s) + '</span><div><button class="link" data-detail="' + s.id + '">' + esc(s.title) + '</button>' +
        '<small>' + (s.number ? 'Room ' + s.number + ' · ' : '') + esc(s.room) + '</small></div>' +
        (removable ? '<button class="x" data-pick="' + s.id + '" aria-label="Remove ' + esc(s.title) + '">×</button>' : '<span></span>') + '</div>';
    });
    return html;
  }
  function renderPicks() {
    const list = pickList(picks);
    byId('pick-count').textContent = list.length;
    byId('pick-list').innerHTML = list.length ? pickRows(list, true)
      : '<p class="pick-empty">Nothing yet — tap <b>☆ Pick</b> on any panel below. One pick per timeslot; your list stays in this browser.</p>';
    document.querySelector('.picks-head .picks-actions').dataset.empty = !list.length;
  }

  // ---------- render: days, chips, schedule ----------
  function renderDays() {
    const q = search.value.trim();
    byId('days').innerHTML = DAYS.map(([d, a, b]) => '<button type="button" data-day="' + d + '" aria-pressed="' + (!q && d === day) + '">' + a + ' · ' + b +
      (d === today ? '<span class="today">TODAY</span>' : '') + '</button>').join('');
  }
  function renderChips() {
    const q = search.value.trim();
    const pool = sessions.filter(s => s.day === day);
    const count = new Map();
    pool.forEach(s => (s.tags || []).forEach(t => { if (!NOISE.has(t)) count.set(t, (count.get(t) || 0) + 1); }));
    const top = [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 14).map(([t]) => t);
    byId('chips').innerHTML = top.map(t => '<button type="button" class="tag" data-tag="' + esc(t) + '" aria-pressed="' + (q.toLowerCase() === '#' + t.toLowerCase()) + '">#' + esc(t) + '</button>').join('');
  }
  function card(s) {
    const people = isPanel(s)
      ? [...new Set((s.papers || []).map(p => p.presenters))].join(' · ')
      : (s.people || []).filter(([r]) => r).map(([r, n]) => r + ': ' + n).join(' · ');
    const who = people.length > 120 ? people.slice(0, 117).replace(/\s+\S*$/, '') + '…' : people;
    const q = search.value.trim().toLowerCase();
    return '<article class="card' + (picked(s) ? ' picked' : '') + (isPanel(s) ? '' : ' special') + '">' +
      '<div class="where"><span>' + (s.number ? 'Room ' + s.number : esc(s.kind)) + '</span><span>' + esc(s.room) + '</span></div>' +
      '<h3>' + esc(s.title) + '</h3>' +
      '<div class="tags">' + (s.tags || []).filter(t => !NOISE.has(t)).map(t => '<button type="button" class="tag' + (q === '#' + t.toLowerCase() ? ' hit' : '') + '" data-tag="' + esc(t) + '">#' + esc(t) + '</button>').join('') + '</div>' +
      (who ? '<p class="who">' + (isPanel(s) ? (s.papers || []).length + ' papers · ' : '') + esc(who) + '</p>' : '') +
      '<div class="acts"><button type="button" class="btn ghost" data-detail="' + s.id + '">Details</button>' +
      '<button type="button" class="btn pick" data-pick="' + s.id + '" aria-pressed="' + picked(s) + '">' + (picked(s) ? '★ Picked' : '☆ Pick') + '</button></div></article>';
  }
  function renderSchedule() {
    const q = search.value.trim();
    const pool = sessions.filter(s => (q ? true : s.day === day) && (q ? !isBreak(s) : true) && matches(s, q));
    const groups = new Map();
    pool.forEach(s => { const k = slotKey(s); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); });
    let html = '';
    for (const rows of groups.values()) {
      const f = rows[0];
      const label = (q ? DAY_LABEL[f.day] + ' · ' : '') + range(f);
      const live = f.day === today && f.end && nowMin >= toMin(f.start) && nowMin < toMin(f.end);
      if (rows.every(isBreak)) { html += '<p class="break">' + label + ' · ' + rows.map(r => esc(r.title)).join(', ') + '</p>'; continue; }
      const panels = rows.filter(isPanel).length;
      html += '<section class="slot"><div class="slot-head"><h2>' + label + '</h2><span>' + (live ? '<span class="now">● Now</span> ' : '') +
        (panels > 1 ? panels + ' parallel panels' : '') + '</span></div><div class="grid">' + rows.filter(r => !isBreak(r)).map(card).join('') + '</div></section>';
    }
    byId('schedule').innerHTML = html || '<p class="break">No matches — try another word or hashtag.</p>';
    const n = pool.filter(s => !isBreak(s)).length;
    byId('status').textContent = q ? n + ' result' + (n === 1 ? '' : 's') + ' across all days for “' + q + '”' : DAY_LABEL[day] + ' · Sydney time';
  }
  const renderAll = () => { renderDays(); renderChips(); renderSchedule(); };

  // ---------- details ----------
  function showDetails(id) {
    const s = sessions[id];
    const paras = arr => (arr || []).map(p => '<p>' + esc(p) + '</p>').join('');
    let body = '<p class="meta">' + DAY_LABEL[s.day] + ' · ' + range(s) + ' · ' + (s.number ? 'Parallel Room ' + s.number + ' · ' : '') + esc(s.location || s.room) + '</p>' +
      '<h2 id="d-title">' + esc(s.title) + '</h2>' +
      (s.talk ? '<p><b>' + esc(s.talk) + '</b></p>' : '') +
      '<p class="meta">' + [s.chair ? 'Chair: ' + esc(s.chair) : '', ...(s.people || []).filter(([r]) => r && !(r === 'Chair' && s.chair)).map(([r, n]) => esc(r) + ': ' + esc(n))].filter(Boolean).join(' · ') + '</p>' +
      '<div class="tags">' + (s.tags || []).filter(t => !NOISE.has(t)).map(t => '<button type="button" class="tag" data-tag="' + esc(t) + '">#' + esc(t) + '</button>').join('') + '</div>';
    if (!isBreak(s)) body += '<div class="acts"><button type="button" class="btn pick" data-pick="' + s.id + '" aria-pressed="' + picked(s) + '">' + (picked(s) ? '★ Picked' : '☆ Pick this') + '</button><button type="button" class="btn ghost" data-share="' + s.id + '">Share this session</button></div>';
    (s.panels || []).filter(p => p.description).forEach(p => { body += '<div class="overview"><b>Panel overview</b><p>' + esc(p.description) + '</p></div>'; });
    (s.papers || []).forEach((p, i) => {
      body += '<article><h3>' + (i + 1) + '. ' + esc(p.title) + '</h3><p class="pr">' + esc(p.presenters) + '</p>' +
        (p.abstract && !p.abstract_missing ? '<p>' + esc(p.abstract) + '</p>' : '<p class="missing">No abstract in the abstract booklet.</p>') + '</article>';
    });
    if (s.about) body += '<article>' + paras(s.about) + '</article>';
    if (s.bio && s.bio.length) body += '<article><h3>Speakers</h3>' + paras(s.bio) + '</article>';
    if (!s.papers?.length && !s.about && s.details) body += '<article><p class="program">' + esc(s.details.trim()) + '</p></article>';
    body += '<p class="src"><a href="program.pdf#page=' + s.page + '" target="_blank" rel="noopener">Program p. ' + s.page + '</a>' +
      (s.ap ? ' · <a href="abstracts.pdf#page=' + s.ap + '" target="_blank" rel="noopener">Abstract booklet p. ' + s.ap + '</a>' : '') + '</p>';
    byId('d-body').innerHTML = body;
    dialog.dataset.id = id;
    if (!dialog.open) dialog.showModal();
    history.replaceState(null, '', location.pathname + location.search + '#session-' + id);
  }
  dialog.addEventListener('close', () => history.replaceState(null, '', location.pathname + location.search));
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

  // ---------- share / calendar ----------
  const base = () => location.origin + location.pathname;
  async function shareLink(url, title) {
    try {
      if (navigator.share) { await navigator.share({ title, url }); return; }
      await navigator.clipboard.writeText(url); notify('Link copied — paste it to your friends');
    } catch (e) { if (e?.name !== 'AbortError') prompt('Copy this link:', url); }
  }
  function sharePicks() {
    const list = pickList(picks);
    if (!list.length) return shareLink(base(), 'CSAA 2026 Conference Planner');
    shareLink(base() + '?picks=' + list.map(s => s.id).join(','), 'My CSAA 2026 picks');
  }
  function downloadICS() {
    const list = pickList(picks);
    if (!list.length) return notify('Pick at least one session first');
    const d = (day, t) => '202612' + String(day).padStart(2, '0') + 'T' + t.replace(':', '') + '00';
    const clean = v => String(v || '').replace(/[\\,;]/g, m => '\\' + m).replace(/\n/g, '\\n');
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const ev = list.map(s => ['BEGIN:VEVENT', 'UID:csaa-2026-' + s.id + '@chrischungck028-cell.github.io', 'DTSTAMP:' + stamp,
      'DTSTART;TZID=Australia/Sydney:' + d(s.day, s.start), 'DTEND;TZID=Australia/Sydney:' + d(s.day, s.end || s.start),
      'SUMMARY:' + clean(s.title), 'LOCATION:' + clean((s.number ? 'Room ' + s.number + ' · ' : '') + (s.location || s.room)),
      'DESCRIPTION:' + clean([(s.chair ? 'Chair: ' + s.chair : ''), ...(s.papers || []).map(p => p.title + ' — ' + p.presenters), base() + '#session-' + s.id].filter(Boolean).join('\n')),
      'END:VEVENT'].join('\r\n'));
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CSAA 2026//Conference Planner//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:CSAA 2026 · My picks',
      'BEGIN:VTIMEZONE', 'TZID:Australia/Sydney', 'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+1000', 'TZOFFSETTO:+1100', 'TZNAME:AEDT', 'DTSTART:19701004T020000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=1SU', 'END:DAYLIGHT',
      'BEGIN:STANDARD', 'TZOFFSETFROM:+1100', 'TZOFFSETTO:+1000', 'TZNAME:AEST', 'DTSTART:19700405T030000', 'RRULE:FREQ=YEARLY;BYMONTH=4;BYDAY=1SU', 'END:STANDARD', 'END:VTIMEZONE',
      ...ev, 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    a.download = 'CSAA-2026-my-picks.ics'; document.body.appendChild(a); a.click(); a.remove();
  }

  let toastTimer;
  function notify(msg) { const t = byId('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200); }

  // ---------- events ----------
  search.addEventListener('input', renderAll);
  byId('share-picks').addEventListener('click', sharePicks);
  byId('download-ics').addEventListener('click', downloadICS);
  byId('clear-picks').addEventListener('click', () => { if (confirm('Clear all your picks?')) { picks = {}; store(); renderPicks(); renderSchedule(); } });
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset;
    if (a.day) { day = +a.day; search.value = ''; renderAll(); }
    else if (a.tag) {
      const v = '#' + a.tag;
      search.value = search.value.trim().toLowerCase() === v.toLowerCase() ? '' : v;
      if (dialog.open) dialog.close();
      renderAll(); byId('status').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    else if (a.pick) togglePick(+a.pick);
    else if (a.detail) showDetails(+a.detail);
    else if (a.share) shareLink(base() + '#session-' + a.share, sessions[+a.share].title);
  });

  // ---------- shared picks from a friend ----------
  const shared = new URLSearchParams(location.search).get('picks');
  if (shared) {
    const map = {};
    shared.split(',').map(Number).forEach(id => { const s = sessions[id]; if (s && !isBreak(s)) map[slotKey(s)] = id; });
    const list = pickList(map);
    if (list.length) {
      const box = byId('shared');
      box.hidden = false;
      box.innerHTML = '<b>A friend shared ' + list.length + ' pick' + (list.length === 1 ? '' : 's') + ' with you</b>' + pickRows(list, false) +
        '<div class="picks-actions"><button type="button" class="btn" id="import">Add to my picks</button><button type="button" class="btn ghost" id="dismiss">Dismiss</button></div>';
      const done = () => { box.hidden = true; history.replaceState(null, '', location.pathname); };
      byId('import').addEventListener('click', () => { Object.assign(picks, map); store(); renderPicks(); renderSchedule(); done(); notify('Added to My picks'); });
      byId('dismiss').addEventListener('click', done);
    }
  }

  renderPicks(); renderAll();
  const m = location.hash.match(/^#session-(\d+)$/);
  if (m && sessions[+m[1]]) { day = sessions[+m[1]].day; renderAll(); showDetails(+m[1]); }
})();
