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
  const place = s => (s.location || s.room || '').replace(/^UTS /, '');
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
  const isLive = s => s.day === today && s.end && nowMin >= toMin(s.start) && nowMin < toMin(s.end);
  const groupsOf = d => {
    const g = new Map();
    sessions.filter(s => s.day === d).forEach(s => { const k = slotKey(s); if (!g.has(k)) g.set(k, []); g.get(k).push(s); });
    return [...g.values()];
  };
  const shortList = list => '<ul>' + list.map(s => '<li>' + DAY_LABEL[s.day] + ' ' + range(s) + ' · ' + esc(s.title) + '</li>').join('') + '</ul>';

  // My day: one row per time, only what *you* are doing
  function renderPicks() {
    const rows = groupsOf(day).map(g => {
      const f = g[0], live = g.some(isLive) ? ' now' : '';
      const real = g.filter(x => !isBreak(x));
      const t = '<td class="t">' + range(f) + '</td>';
      if (!real.length) return '<tr class="break' + live + '">' + t + '<td class="what">' + g.map(x => esc(x.title)).join(' · ') + '</td></tr>';
      if (real.filter(isPanel).length > 1) {
        const pid = picks[slotKey(f)], ps = pid !== undefined ? sessions[pid] : null;
        if (ps) return '<tr class="' + live + '">' + t + '<td class="what"><button class="row-btn" data-detail="' + ps.id + '"><span class="badge picked">✓ Picked</span><b>' + esc(ps.title) + '</b>' +
          '<small>' + esc(place(ps)) + '</small></button></td></tr>';
        return '<tr class="' + live + '">' + t + '<td class="what open-slot"><button class="row-btn" data-goto="' + slotKey(f) + '"><b>Parallel sessions</b>' +
          '<small>Not picked yet · ' + real.length + ' panels · <span class="choose">Choose ›</span></small></button></td></tr>';
      }
      return real.map(x => '<tr class="' + (isLive(x) ? 'now' : '') + '">' + t + '<td class="what"><button class="row-btn" data-detail="' + x.id + '">' +
        (picked(x) ? '<span class="badge picked">✓ Picked</span>' : '<span class="badge kind">' + esc(['Keynote', 'Plenary', 'Film'].includes(x.kind) ? x.kind : 'Event') + '</span>') + '<b>' + esc(x.title) + '</b>' +
        '<small>' + esc(place(x)) + '</small></button></td></tr>').join('');
    }).join('');
    byId('timeline').innerHTML = rows;
    const all = pickList(picks);
    byId('picks-title').innerHTML = 'My day <small>' + DAY_LABEL[day] + '</small>';
    const parallel = groupsOf(day).filter(g => g.filter(isPanel).length > 1);
    const open = parallel.filter(g => picks[slotKey(g[0])] === undefined).length;
    byId('pick-hint').textContent = parallel.length
      ? (open ? open + ' of ' + parallel.length + ' parallel slots still open — tap ☆ Pick on a panel below.' : 'All parallel slots picked for this day.') + ' Saved in this browser.'
      : 'No parallel sessions on this day.';
    byId('download-ics').hidden = byId('clear-picks').hidden = !all.length;
    renderDays();
  }

  // ---------- render: days, chips, schedule ----------
  function renderDays() {
    const count = d => Object.values(picks).filter(id => sessions[id] && sessions[id].day === d).length;
    byId('days').innerHTML = DAYS.map(([d, a, b]) => '<button type="button" data-day="' + d + '" aria-pressed="' + (d === day) + '">' + a +
      (d === today ? '<span class="dot" aria-label="today"></span>' : '') + '<small>' + (count(d) ? count(d) + ' picked' : b) + '</small></button>').join('');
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
      '<div class="where">' + (isPanel(s) ? '' : '<b>' + esc(s.kind) + '</b> · ') + esc(place(s)) + '</div>' +
      '<h4>' + esc(s.title) + '</h4>' +
      '<div class="tags">' + (s.tags || []).filter(t => !NOISE.has(t)).map(t => '<button type="button" class="tag' + (q === '#' + t.toLowerCase() ? ' hit' : '') + '" data-tag="' + esc(t) + '">#' + esc(t) + '</button>').join('') + '</div>' +
      (who ? '<p class="who">' + (isPanel(s) ? (s.papers || []).length + ' papers · ' : '') + esc(who) + '</p>' : '') +
      '<div class="acts"><button type="button" class="btn ghost" data-detail="' + s.id + '">Details</button>' +
      '<button type="button" class="btn pick" data-pick="' + s.id + '" aria-pressed="' + picked(s) + '">' + (picked(s) ? '✓ Picked' : '☆ Pick') + '</button></div></article>';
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
      html += '<section class="slot" id="slot-' + slotKey(f) + '"><div class="slot-head"><h3>' + label + '</h3><span>' + (live ? '<span class="now">Now</span> ' : '') +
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
    let body = '<p class="meta">' + DAY_LABEL[s.day] + ' · ' + range(s) + ' · ' + esc(place(s)) + (s.room && s.room !== place(s) && /\d/.test(s.room) ? ' (' + esc(s.room) + ')' : '') + '</p>' +
      '<h2 id="d-title">' + esc(s.title) + '</h2>' +
      (s.talk ? '<p class="talk">' + esc(s.talk) + '</p>' : '') +
      '<p class="meta">' + [s.chair ? 'Chair: ' + esc(s.chair) : '', ...(s.people || []).filter(([r]) => r && !(r === 'Chair' && s.chair)).map(([r, n]) => esc(r) + ': ' + esc(n))].filter(Boolean).join(' · ') + '</p>' +
      '<div class="tags">' + (s.tags || []).filter(t => !NOISE.has(t)).map(t => '<button type="button" class="tag" data-tag="' + esc(t) + '">#' + esc(t) + '</button>').join('') + '</div>';
    if (!isBreak(s)) body += '<div class="acts"><button type="button" class="btn pick" data-pick="' + s.id + '" aria-pressed="' + picked(s) + '">' + (picked(s) ? '✓ Picked' : '☆ Pick this') + '</button><button type="button" class="btn ghost" data-share="' + s.id + '">Share this session</button></div>';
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
  // Plain text that reads well in WhatsApp: *bold* title, one line per item + its place, breaks left out.
  function dayText(link) {
    const out = ['*' + 'CSAA 2026' + ' · My day · ' + DAY_LABEL[day] + '*', ''];
    groupsOf(day).forEach(g => {
      const real = g.filter(x => !isBreak(x));
      if (!real.length) return;
      const t = range(g[0]);
      if (real.filter(isPanel).length > 1) {
        const pid = picks[slotKey(g[0])], ps = pid !== undefined ? sessions[pid] : null;
        if (ps) out.push(t + '  ✓ ' + ps.title, '      ' + place(ps));
        else out.push(t + '  Parallel sessions (not picked yet)');
      } else {
        real.forEach(x => out.push(t + '  ' + (picked(x) ? '✓ ' : '') + x.title, '      ' + place(x)));
      }
    });
    out.push('', 'Plan yours / add my picks: ' + link);
    return out.join('\n');
  }
  async function sharePicks() {
    const ids = pickList(picks).map(s => s.id);
    const link = base() + (ids.length ? '?picks=' + ids.join(',') : '');
    const text = dayText(link);
    try { await navigator.clipboard.writeText(text); notify('My day copied — paste it into WhatsApp'); }
    catch (e) { showCopyBox(text); }
  }
  function showCopyBox(text) { // clipboard blocked: let the user copy by hand
    byId('d-body').innerHTML = '<h2 id="d-title">Copy and paste</h2><textarea class="copybox" readonly rows="14">' + esc(text) + '</textarea>';
    dialog.dataset.id = '';
    if (!dialog.open) dialog.showModal();
    const ta = dialog.querySelector('textarea'); ta.focus(); ta.select();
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
    if (a.day) { day = +a.day; search.value = ''; renderPicks(); renderAll(); }
    else if (a.tag) {
      const v = '#' + a.tag;
      search.value = search.value.trim().toLowerCase() === v.toLowerCase() ? '' : v;
      if (dialog.open) dialog.close();
      renderAll(); byId('status').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    else if (a.goto) {
      if (search.value) { search.value = ''; renderAll(); }
      const el = document.getElementById('slot-' + a.goto);
      if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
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
      box.innerHTML = '<b>A friend shared ' + list.length + ' pick' + (list.length === 1 ? '' : 's') + ' with you</b>' + shortList(list) +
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
