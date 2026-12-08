(() => {
  'use strict';

  const data = window.CSAA_DATA;
  if (!data || !Array.isArray(data.sessions)) return;

  const sessions = data.sessions;
  const byId = id => document.getElementById(id);
  const DAY_LABELS = {
    7: 'Mon 7 Dec · Pre-fix',
    8: 'Tue 8 Dec',
    9: 'Wed 9 Dec',
    10: 'Thu 10 Dec',
  };
  const DAY_FULL = {
    7: 'Monday 7 December',
    8: 'Tuesday 8 December',
    9: 'Wednesday 9 December',
    10: 'Thursday 10 December',
  };
const STORAGE_KEY = 'csaa26-my-picks-v2';
const GOING_KEY = 'csaa26-going-v1';
const $schedule = byId('schedule');
  const $dialog = byId('session-dialog');
  const $search = byId('search');
  const $topic = byId('topic');
  const $showBreaks = byId('show-breaks');
  const $toast = byId('toast');
  let toastTimer;
  let lastFocus = null;

  const state = {
    day: '8',
    query: '',
    topic: '',
    showBreaks: false,
    saved: new Set(),
    going: new Set(),
  };

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (Array.isArray(saved)) {
      state.saved = new Set(saved.filter(id => Number.isInteger(id) && sessions.some(s => s.id === id)));
    }
    const going = JSON.parse(localStorage.getItem(GOING_KEY) || '[]');
    if (Array.isArray(going)) {
      state.going = new Set(going.filter(id => Number.isInteger(id) && sessions.some(s => s.id === id && isPanel(s))));
    }
  } catch (_) {}

  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);

  const normalize = value => String(value || '')
    .replace(/[-‐‑‒–—]\s*\n\s*/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

  const searchText = sessions.map(session => {
    const paperText = (session.papers || []).map(paper =>
      [paper.title, paper.presenters, paper.abstract].filter(Boolean).join(' ')
    ).join(' ');
    const panelText = (session.panels || []).map(panel =>
      [panel.title, panel.description].filter(Boolean).join(' ')
    ).join(' ');
    return normalize([
      session.title, session.abstractTitle, session.kind, session.room, session.location,
      session.chair, session.start, session.end, session.tags?.join(' '),
      paperText, panelText, session.details,
      (session.people || []).flat().join(' '),
    ].filter(Boolean).join(' ')).toLowerCase();
  });

  const allTopics = [...new Set(sessions.flatMap(s => s.tags || []))].sort((a, b) => a.localeCompare(b));
  $topic.innerHTML = '<option value="">All research interests</option>' +
    allTopics.map(topic => `<option value="${escapeHTML(topic)}">${escapeHTML(topic)}</option>`).join('');

  function sessionRange(session) {
    return session.end && session.end !== session.start ? `${session.start}–${session.end}` : session.start;
  }

  function overlaps(a, b) {
    return a.id !== b.id && a.day === b.day && a.start < b.end && b.start < a.end;
  }

  function conflictsFor(session) {
    return sessions.filter(other => (state.saved.has(other.id) || state.going.has(other.id)) && overlaps(session, other));
  }

  function isPanel(session) {
    return session.kind === 'Panel';
  }

  function attendanceStatus(session) {
    if (state.going.has(session.id)) return 'going';
    if (state.saved.has(session.id)) return 'picked';
    return 'available';
  }

  function attendanceLabel(status) {
    return status === 'going' ? 'Going' : status === 'picked' ? 'Picked' : 'Available';
  }

  function whenWhereTable(session) {
    const status = attendanceStatus(session);
    const room = session.room || session.location || 'See program';
    return `<table class="when-where" aria-label="When and where for ${escapeHTML(session.title)}">
      <tbody>
        <tr><th scope="row">When</th><td>${escapeHTML(DAY_LABELS[session.day])} · ${escapeHTML(sessionRange(session))}</td></tr>
        <tr><th scope="row">Where</th><td>${escapeHTML(room)}${session.location && session.location !== room ? `<span class="table-subline">${escapeHTML(session.location)}</span>` : ''}</td></tr>
        <tr><th scope="row">My plan</th><td><span class="status-badge status-${status}">${attendanceLabel(status)}</span></td></tr>
      </tbody>
    </table>`;
  }

  function sourceLink(session) {
    return session.page ? `program.pdf#page=${session.page}` : 'program.pdf';
  }

  function abstractLink(session) {
    return session.ap ? `abstracts.pdf#page=${session.ap}` : 'abstracts.pdf';
  }

  function locationLink(session) {
    if (!session.room || !session.room.startsWith('CB')) return escapeHTML(session.location || 'See program');
    return `<a href="program.pdf#page=3" target="_blank" rel="noopener" title="Open UTS campus map">${escapeHTML(session.location || session.room)}</a>`;
  }

  function saveButton(session, extraClass = '') {
    const saved = state.saved.has(session.id);
    const action = saved ? 'Remove' : 'Save';
    const preposition = saved ? 'from' : 'to';
    return `<button type="button" class="button save-button ${extraClass}" data-save="${session.id}" aria-pressed="${saved}" aria-label="${action} ${escapeHTML(session.title)} ${preposition} my picks">${saved ? 'Saved ✓' : 'Save to my picks'}</button>`;
  }

  function goingButton(session, extraClass = '') {
    if (!isPanel(session)) return '';
    const going = state.going.has(session.id);
    const action = going ? 'Remove' : 'Mark';
    const preposition = going ? 'from' : 'as';
    const suffix = going ? 'my route' : 'going';
    return `<button type="button" class="button going-button ${extraClass}" data-going="${session.id}" aria-pressed="${going}" aria-label="${action} ${escapeHTML(session.title)} ${preposition} ${suffix}">${going ? 'Going ✓' : 'I’m going'}</button>`;
  }

  function paperPreview(session) {
    if (!isPanel(session) || !session.papers?.length) return '';
    const papers = session.papers.slice(0, 3).map(paper =>
      `<li>${escapeHTML(paper.title)}<span>${escapeHTML(paper.presenters)}</span></li>`
    ).join('');
    const more = session.papers.length > 3
      ? `<li class="more-papers">+ ${session.papers.length - 3} more paper${session.papers.length - 3 === 1 ? '' : 's'} in details</li>`
      : '';
    return `<ul class="paper-preview">${papers}${more}</ul>`;
  }

  function detailsButton(session) {
    return `<button type="button" class="button details-button" data-detail="${session.id}" aria-label="Read details for ${escapeHTML(session.title)}">Read details</button>`;
  }

  function card(session) {
    const panel = isPanel(session);
    const saved = state.saved.has(session.id);
    const conflicts = conflictsFor(session).filter(other => isPanel(session) === isPanel(other));
    const people = !panel && session.people?.length
      ? session.people.filter(([, names]) => names).map(([role, names]) =>
          `<p>${role ? `<strong>${escapeHTML(role)}:</strong> ` : ''}${escapeHTML(names)}</p>`
        ).join('')
      : '';
    const panelFacts = panel
      ? `<p><strong>Chair:</strong> ${escapeHTML(session.chair || 'See program')}</p><p>${session.papers.length} paper${session.papers.length === 1 ? '' : 's'}</p>`
      : '';
    const tagButtons = (session.tags || []).slice(0, 4).map(tag =>
      `<button type="button" class="tag" data-tag="${escapeHTML(tag)}" aria-label="Show sessions about ${escapeHTML(tag)}" title="Show all ${escapeHTML(tag)} sessions">${escapeHTML(tag)}</button>`
    ).join('');
    return `<article class="card ${panel ? '' : 'other-session'}" data-saved="${saved}" data-session="${session.id}">
      <div class="card-top">
        <span class="kind-badge ${escapeHTML(session.kind.toLowerCase())}">${escapeHTML(session.kind)}</span>
        ${session.room ? `<span class="room-badge">${escapeHTML(session.number ? `Room ${session.number} · ` : '')}${escapeHTML(session.room)}</span>` : ''}
      </div>
      <h3>${escapeHTML(session.title)}</h3>
      <div class="card-meta"><p>${escapeHTML(sessionRange(session))} · ${escapeHTML(DAY_LABELS[session.day])}</p><p>${locationLink(session)}</p>${panelFacts}${people}</div>
      ${whenWhereTable(session)}
      ${paperPreview(session)}
      ${conflicts.length ? `<p class="conflict">Clashes with ${escapeHTML(conflicts.map(s => s.title).join('; '))}</p>` : ''}
      ${tagButtons ? `<div class="tags" aria-label="Topics">${tagButtons}</div>` : ''}
      <div class="card-actions">${detailsButton(session)}${goingButton(session)}${saveButton(session)}</div>
      ${isPanel(session) ? '<p class="save-help-card">Picked = interested · Going = my final choice</p>' : ''}
    </article>`;
  }

  function matchesFilters(session, index) {
    if (state.day === 'saved') {
      if (!state.saved.has(session.id) && !state.going.has(session.id)) return false;
    } else if (state.day !== 'all' && Number(state.day) !== session.day) {
      return false;
    }
    if (!state.showBreaks && session.kind === 'Break') return false;
    if (state.topic && !(session.tags || []).includes(state.topic)) return false;
    const terms = state.query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return terms.every(term => searchText[index].includes(term));
  }

  function renderDays() {
    const buttons = [
      ['8', 'Tue 8 Dec'], ['9', 'Wed 9 Dec'], ['10', 'Thu 10 Dec'],
      ['7', 'Mon 7 Dec · Pre-fix'], ['all', 'All days'],
      ['saved', `My picks (${state.saved.size})`],
    ];
    byId('days').innerHTML = buttons.map(([id, label]) =>
      `<button type="button" data-day="${id}" class="${id === 'saved' ? 'saved-tab' : ''}" aria-pressed="${state.day === id}">${escapeHTML(label)}</button>`
    ).join('');
  }

  function dailyOverview(rows) {
    if (!rows.length) return '';
    const day = rows[0].day;
    const filtered = state.query.trim() || state.topic;
    const dayRowsAll = sessions.filter(session => session.day === day);
    const dayRows = dayRowsAll
      .filter(session => state.showBreaks || session.kind !== 'Break')
      .filter(session => {
        if (!filtered) return true;
        const index = sessions.indexOf(session);
        return matchesFilters(session, index);
      })
      .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || (a.number || 0) - (b.number || 0));
    const times = [...new Set(dayRows.map(session => `${session.start}|${session.end}`))].sort();
    const body = times.map(key => {
      const [start, end] = key.split('|');
      const rowStatus = dayRowsAll.some(session => session.start === start && session.end === end && state.going.has(session.id)) ? 'going' : dayRowsAll.some(session => session.start === start && session.end === end && state.saved.has(session.id)) ? 'picked' : 'available';
      const slot = dayRows.filter(session => session.start === start && session.end === end);
      const panels = slot.filter(isPanel);
      const conference = slot.filter(session => !isPanel(session));
      const myPicks = panels.filter(session => state.going.has(session.id) || state.saved.has(session.id));
      const alternatives = panels.filter(session => !state.going.has(session.id) && !state.saved.has(session.id));
      const timeText = sessionRange({ start, end });
      const conferenceText = conference.length
        ? conference.map(session => `<span class="overview-event">${escapeHTML(session.title)}<small>${escapeHTML(session.room || session.location || '')}</small></span>`).join('')
        : '<span class="overview-dash">—</span>';
      const myPickText = myPicks.length
        ? myPicks.map(session => {
            const status = attendanceStatus(session);
            return `<span class="overview-pick"><span class="status-badge status-${status}">${attendanceLabel(status)}</span> ${escapeHTML(session.title)}<small>Room ${escapeHTML(session.number)} · ${escapeHTML(session.room)}</small>${status === 'picked' && !state.going.has(session.id) ? `<button type="button" class="overview-going-button" data-going="${session.id}" aria-label="Mark ${escapeHTML(session.title)} as going">I’m going</button>` : ''}</span>`;
          }).join('')
        : `<span class="overview-dash">${panels.length ? 'No pick yet' : '—'}</span>`;
      const optionsText = alternatives.length
        ? `<details class="overview-options"><summary>${alternatives.length} other panel${alternatives.length === 1 ? '' : 's'}</summary>${alternatives.map(session => `<span class="overview-option">${escapeHTML(session.title)}<small>Room ${escapeHTML(session.number)} · ${escapeHTML(session.room)}</small></span>`).join('')}</details>`
        : `<span class="overview-dash">${panels.length ? 'No alternatives' : 'No panel'}</span>`;
      return `<tr data-status="${rowStatus}">
        <th scope="row" data-label="Time">${escapeHTML(timeText)}</th>
        <td data-label="Conference event">${conferenceText}</td>
        <td data-label="My pick">${myPickText}</td>
        <td data-label="Other options">${optionsText}</td>
      </tr>`;
    }).join('');
    return `<section class="day-overview" aria-labelledby="overview-${day}">
      <div class="overview-heading">
        <div>
          <p class="section-kicker">Day at a glance</p>
          <h2 id="overview-${day}">${escapeHTML(DAY_FULL[day])}</h2>
        </div>
        <p>${filtered ? 'Filtered view: showing the sessions that match your search or topic.' : 'Your route, conference events and every other panel choice for the day.'}</p>
      </div>
      <table class="overview-table">
        <caption class="sr-only">${escapeHTML(DAY_FULL[day])} conference overview with time, conference events, my picks and other panel options</caption>
        <thead><tr><th scope="col">Time</th><th scope="col">Conference event</th><th scope="col">My pick</th><th scope="col">Other options</th></tr></thead>
        <tbody>${body}</tbody>
      </table>
    </section>`;
  }

  function render() {
    renderDays();
    byId('saved-count').textContent = state.saved.size;
    const visible = sessions
      .map((session, index) => ({ session, index }))
      .filter(({ session, index }) => matchesFilters(session, index));
    const panelCount = visible.filter(({ session }) => isPanel(session)).length;
    byId('status').textContent = `${visible.length} session${visible.length === 1 ? '' : 's'}${panelCount ? ` · ${panelCount} parallel panel${panelCount === 1 ? '' : 's'}` : ''} · Sydney time`;

    const groups = new Map();
    for (const row of visible) {
      const key = `${row.session.day}|${row.session.start}|${row.session.end}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row.session);
    }
    const sortedGroups = [...groups.entries()].sort(([a], [b]) => {
      const [ad, as, ae] = a.split('|');
      const [bd, bs, be] = b.split('|');
      return Number(ad) - Number(bd) || as.localeCompare(bs) || ae.localeCompare(be);
    });
    const overviewRows = state.day === 'all'
      ? [8, 9, 10].map(day => sessions.filter(session => session.day === day))
      : Number.isInteger(Number(state.day)) && state.day !== 'saved'
        ? [sessions.filter(session => session.day === Number(state.day))]
        : [];
    $schedule.innerHTML = overviewRows.map(rows => dailyOverview(rows)).join('') + (sortedGroups.map(([, rows]) => {
      const first = rows[0];
      const peers = rows.filter(isPanel).length;
      const note = peers > 1 ? `${peers} parallel panels` : peers === 1 ? '1 parallel panel' : '';
      return `<section class="slot" aria-label="${escapeHTML(DAY_FULL[first.day])}, ${escapeHTML(sessionRange(first))}">
        <div class="slot-heading"><h2>${escapeHTML(DAY_LABELS[first.day])} · ${escapeHTML(sessionRange(first))}</h2>${note ? `<p class="slot-count">${escapeHTML(note)}</p>` : ''}</div>
        <div class="session-grid">${rows.map(card).join('')}</div>
      </section>`;
    }).join('') || `<div class="empty-state"><h3>${state.day === 'saved' && !state.saved.size ? 'No picks yet' : 'No sessions found'}</h3><p>${state.day === 'saved' && !state.saved.size ? 'Choose “Save to my picks” on any session to build your personal schedule.' : 'Try another day, clear the search, or reset the filters.'}</p></div>`);

    const savedTools = byId('saved-tools');
    savedTools.hidden = state.day !== 'saved';
    if (state.day === 'saved') {
      const savedSessions = sessions.filter(s => state.saved.has(s.id));
      const clashes = savedSessions.filter(s => state.going.has(s.id) && conflictsFor(s).some(other => state.going.has(other.id) && isPanel(s) === isPanel(other))).length;
      const goingCount = sessions.filter(session => state.going.has(session.id)).length;
      byId('saved-summary').textContent = state.saved.size || goingCount
        ? `${goingCount} going · ${state.saved.size} picked${clashes ? ` · ${clashes} with time clashes` : ''}. Your choices are saved only in this browser.`
        : 'No sessions saved yet. Browse the days, save panels to your picks, then mark “I’m going” for your final route.';
    }
  }

  function paragraphHTML(text) {
    return escapeHTML(text || '').split(/\n{2,}/).map(block => `<p>${block.replace(/\n/g, '<br>')}</p>`).join('');
  }

  function showDetails(session) {
    if (!$dialog.open) lastFocus = document.activeElement;
    const panel = isPanel(session);
    const people = (session.people || []).filter(([, names]) => names).map(([role, names]) =>
      `<p>${role ? `<strong>${escapeHTML(role)}:</strong> ` : ''}${escapeHTML(names)}</p>`
    ).join('');
    const overviews = (session.panels || []).map(panelInfo =>
      `<section class="panel-overview"><h3>${escapeHTML(panelInfo.title)}</h3><p>${escapeHTML(panelInfo.description)}</p></section>`
    ).join('');
    const papers = (session.papers || []).map((paper, index) => {
      const missing = paper.abstract_missing || !paper.abstract;
      const body = missing
        ? '<p class="missing-note">This paper is listed in the conference program, but its abstract is not printed in the supplied abstract booklet.</p>'
        : paragraphHTML(paper.abstract);
      const paperSource = paper.abstract_page || session.ap;
      return `<details class="paper" ${index === 0 ? 'open' : ''}>
        <summary><span class="paper-title">${escapeHTML(paper.title)}</span></summary>
        <div class="paper-body">
          <p class="presenter">${escapeHTML(paper.presenters)}</p>
          <div class="abstract">${body}</div>
          ${paperSource ? `<p class="paper-source"><a href="abstracts.pdf#page=${paperSource}" target="_blank" rel="noopener">Read in abstract booklet p. ${paperSource} ↗</a></p>` : ''}
        </div>
      </details>`;
    }).join('');
    const details = session.details && !panel
      ? `<details class="program-details" open><summary>Program details</summary><p>${escapeHTML(session.details).replace(/\n/g, '<br>')}</p></details>`
      : '';
    const conflicts = conflictsFor(session).filter(other => isPanel(session) === isPanel(other));
    byId('dialog-content').innerHTML = `
      <p class="dialog-kicker">${escapeHTML(session.kind)}${session.number ? ` · Parallel Room ${session.number}` : ''}</p>
      <h2 id="dialog-title">${escapeHTML(session.title)}</h2>
      <p class="dialog-time">${escapeHTML(DAY_FULL[session.day])} · ${escapeHTML(sessionRange(session))}</p>
      <div class="dialog-facts">
        <p><strong>Where:</strong> ${locationLink(session)}</p>
        <p><strong>Time:</strong> ${escapeHTML(sessionRange(session))} · Sydney (AEDT)</p>
        ${panel ? `<p><strong>Chair:</strong> ${escapeHTML(session.chair || 'See program')}</p><p><strong>Papers:</strong> ${session.papers.length}</p>` : people}
      </div>
      <div class="dialog-actions">${isPanel(session) ? goingButton(session) + saveButton(session) + `<span class="save-help">Picked = interested · Going = my final choice for this timeslot</span>` : saveButton(session)}<button type="button" class="button" data-share-session="${session.id}" aria-label="Share ${escapeHTML(session.title)}">Share this session</button></div>
      ${isPanel(session) ? whenWhereTable(session) : ''}
      ${conflicts.length ? `<p class="conflict">Clashes with saved session${conflicts.length === 1 ? '' : 's'}: ${escapeHTML(conflicts.map(s => s.title).join('; '))}</p>` : ''}
      <p class="source-line"><a href="${sourceLink(session)}" target="_blank" rel="noopener">Conference program p. ${session.page} ↗</a>${session.ap ? ` <a href="${abstractLink(session)}" target="_blank" rel="noopener">Abstract booklet p. ${session.ap} ↗</a>` : ''}</p>
      ${overviews}
      ${panel ? `<section class="paper-list"><h3>Papers and abstracts</h3>${papers}</section>` : details}
    `;
    if (!$dialog.open) $dialog.showModal();
    $dialog.scrollTop = 0;
  }

  function persistSaved() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...state.saved]));
    } catch (_) {}
  }

  function persistGoing() {
    try {
      localStorage.setItem(GOING_KEY, JSON.stringify([...state.going]));
    } catch (_) {}
  }

  function toggleGoing(id) {
    const session = sessions.find(s => s.id === id);
    if (!session || !isPanel(session)) return;
    if (state.going.has(id)) {
      state.going.delete(id);
      notify(`Removed “${session.title}” from your route`);
    } else {
      const replaced = sessions.filter(other => other.id !== id && state.going.has(other.id) && overlaps(session, other));
      replaced.forEach(other => state.going.delete(other.id));
      state.going.add(id);
      state.saved.add(id);
      persistSaved();
      notify(replaced.length
        ? `Going here instead of “${replaced[0].title}”`
        : `Added “${session.title}” to your route`);
    }
    persistGoing();
    render();
    if ($dialog.open && byId('dialog-content').querySelector(`[data-save="${id}"]`)) {
      showDetails(session);
    }
  }

  function toggleSaved(id) {
    const session = sessions.find(s => s.id === id);
    if (!session) return;
    if (state.saved.has(id) && !state.going.has(id)) {
      state.saved.delete(id);
      notify(`Removed “${session.title}” from your picks`);
    } else if (state.going.has(id)) {
      notify(`“${session.title}” is in your route. Tap “Going ✓” to remove it from your route first.`);
    } else {
      state.saved.add(id);
      const clashes = conflictsFor(session).filter(other => isPanel(session) === isPanel(other));
      notify(clashes.length
        ? `Saved — note the clash with ${clashes[0].title}`
        : `Saved “${session.title}”`);
    }
    persistSaved();
    render();
    if ($dialog.open && byId('dialog-content').querySelector(`[data-save="${id}"]`)) {
      showDetails(session);
    }
  }

  function notify(message) {
    clearTimeout(toastTimer);
    $toast.textContent = message;
    $toast.classList.add('show');
    toastTimer = setTimeout(() => $toast.classList.remove('show'), 3200);
  }

  function resetFilters() {
    state.day = '8';
    state.query = '';
    state.topic = '';
    state.showBreaks = false;
    $search.value = '';
    $topic.value = '';
    $showBreaks.checked = false;
    render();
  }

  function shareURL() {
    const url = new URL(location.href);
    url.search = '';
    url.hash = '';
    return url.href;
  }

  async function sharePlanner() {
    const shareData = {
      title: data.meta.title,
      text: 'Choose your CSAA 2026 panels, read the abstracts, and build your conference schedule.',
      url: shareURL(),
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(shareURL());
        notify('Planner link copied — send it to your friend');
      }
    } catch (error) {
      if (error?.name !== 'AbortError') notify('Copy this page’s address to share the planner');
    }
  }

  async function shareSession(id) {
    const session = sessions.find(s => s.id === id);
    if (!session) return;
    const url = new URL(shareURL());
    url.hash = `session-${id}`;
    const text = `${session.title} · ${DAY_LABELS[session.day]} ${sessionRange(session)} · ${session.location}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: session.title, text, url: url.href });
      } else {
        await navigator.clipboard.writeText(`${text}\n${url.href}`);
        notify('Session link copied');
      }
    } catch (error) {
      if (error?.name !== 'AbortError') notify('Copy this page’s address to share the session');
    }
  }

  function foldICS(line) {
    const chunks = [];
    let current = '';
    for (const char of line) {
      const length = new TextEncoder().encode(current + char).length;
      if (length > 73) {
        chunks.push(current);
        current = ' ' + char;
      } else {
        current += char;
      }
    }
    chunks.push(current);
    return chunks.join('\r\n');
  }

  function icsDate(day, time) {
    return `202612${String(day).padStart(2, '0')}T${time.replace(':', '')}00`;
  }

  function downloadCalendar() {
    const savedSessions = sessions.filter(s => state.saved.has(s.id) || state.going.has(s.id));
    if (!savedSessions.length) {
      notify('Save at least one session first');
      return;
    }
    const now = new Date();
    const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const events = savedSessions.map(session => {
      const description = [
        `${session.kind} · ${DAY_LABELS[session.day]} ${sessionRange(session)}`,
        session.location,
        session.chair ? `Chair: ${session.chair}` : '',
        ...(session.papers || []).map(p => `${p.title} — ${p.presenters}`),
        `${shareURL()}#session-${session.id}`,
      ].filter(Boolean).join('\n');
      return [
        'BEGIN:VEVENT',
        `UID:csaa-2026-${session.id}@chrischungck028-cell.github.io`,
        `DTSTAMP:${stamp}`,
        `DTSTART;TZID=Australia/Sydney:${icsDate(session.day, session.start)}`,
        `DTEND;TZID=Australia/Sydney:${icsDate(session.day, session.end)}`,
        foldICS(`SUMMARY:${session.title}`),
        foldICS(`LOCATION:${session.location || session.room || 'University of Technology Sydney'}`),
        foldICS(`DESCRIPTION:${description.replace(/\n/g, '\\n')}`),
        'END:VEVENT',
      ].join('\r\n');
    });
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0',
      'PRODID:-//CSAA 2026//Conference Planner//EN',
      'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'X-WR-CALNAME:CSAA 2026 · My picks',
      'X-WR-TIMEZONE:Australia/Sydney',
      'BEGIN:VTIMEZONE',
      'TZID:Australia/Sydney',
      'BEGIN:DAYLIGHT',
      'TZOFFSETFROM:+1000',
      'TZOFFSETTO:+1100',
      'TZNAME:AEDT',
      'DTSTART:19701004T020000',
      'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=1SU',
      'END:DAYLIGHT',
      'BEGIN:STANDARD',
      'TZOFFSETFROM:+1100',
      'TZOFFSETTO:+1000',
      'TZNAME:AEST',
      'DTSTART:19700405T030000',
      'RRULE:FREQ=YEARLY;BYMONTH=4;BYDAY=1SU',
      'END:STANDARD',
      'END:VTIMEZONE',
      ...events,
      'END:VCALENDAR',
    ].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'CSAA-2026-my-picks.ics';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1500);
    notify('Calendar file downloaded — open it to add your picks');
  }

  function printSaved() {
    if (!state.saved.size) {
      notify('Save at least one session first');
      return;
    }
    state.day = 'saved';
    state.query = '';
    state.topic = '';
    state.showBreaks = true;
    $search.value = '';
    $topic.value = '';
    $showBreaks.checked = true;
    render();
    document.body.classList.add('printing-saved');
    setTimeout(() => {
      window.print();
      setTimeout(() => document.body.classList.remove('printing-saved'), 500);
    }, 100);
  }

  byId('days').addEventListener('click', event => {
    const button = event.target.closest('[data-day]');
    if (!button) return;
    state.day = button.dataset.day;
    if (state.day === 'saved') {
      state.query = '';
      state.topic = '';
      state.showBreaks = true;
      $search.value = '';
      $topic.value = '';
      $showBreaks.checked = true;
    }
    render();
    window.scrollTo({ top: byId('planner').offsetTop - 12, behavior: 'smooth' });
  });
  byId('saved-jump').addEventListener('click', () => {
    state.day = 'saved';
    state.query = '';
    state.topic = '';
    state.showBreaks = true;
    $search.value = '';
    $topic.value = '';
    $showBreaks.checked = true;
    render();
    byId('saved-tools').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $search.addEventListener('input', () => {
    state.query = $search.value;
    if (state.query.trim() && state.day !== 'saved') state.day = 'all';
    render();
  });
  $topic.addEventListener('change', () => {
    state.topic = $topic.value;
    render();
  });
  $showBreaks.addEventListener('change', () => {
    state.showBreaks = $showBreaks.checked;
    render();
  });
  byId('reset').addEventListener('click', resetFilters);
  byId('share').addEventListener('click', sharePlanner);
  byId('download-ics').addEventListener('click', downloadCalendar);
  byId('print-schedule').addEventListener('click', printSaved);
  byId('clear-saved').addEventListener('click', () => {
    if (!state.saved.size) return;
    state.saved.clear();
    persistSaved();
    render();
    notify('All picks cleared');
  });
  $dialog.addEventListener('close', () => {
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  });
  document.addEventListener('click', event => {
    const save = event.target.closest('[data-save]');
    if (save) {
      toggleSaved(Number(save.dataset.save));
      return;
    }
    const going = event.target.closest('[data-going]');
    if (going) {
      toggleGoing(Number(going.dataset.going));
      return;
    }
    const detail = event.target.closest('[data-detail]');
    if (detail) {
      const session = sessions.find(s => s.id === Number(detail.dataset.detail));
      if (session) showDetails(session);
      return;
    }
    const tag = event.target.closest('[data-tag]');
    if (tag) {
      state.day = 'all';
      state.topic = '';
      state.query = tag.dataset.tag;
      $topic.value = '';
      $search.value = tag.dataset.tag;
      render();
      if ($dialog.open) $dialog.close();
      window.scrollTo({ top: byId('planner').offsetTop - 12, behavior: 'smooth' });
      return;
    }
    const share = event.target.closest('[data-share-session]');
    if (share) shareSession(Number(share.dataset.shareSession));
  });

  function openHashSession() {
    const match = location.hash.match(/^#session-(\d+)$/);
    if (!match) return;
    const session = sessions.find(s => s.id === Number(match[1]));
    if (session) showDetails(session);
  }
  window.addEventListener('hashchange', openHashSession);
  render();
  openHashSession();
})();