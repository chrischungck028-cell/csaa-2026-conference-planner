const days = [[8,'Tue 8 Dec'],[9,'Wed 9 Dec'],[10,'Thu 10 Dec'],[7,'Mon 7 Dec · Pre-fix'],['all','All days'],['saved','My shortlist']];
const topics = [
  ['Stuart Hall', /stuart hall/i],
  ['Bodies & embodiment', /embodiment|embodied|bodily|working bodies|body modification|body image/i],
  ['Masculinities', /masculin|manosphere|men and boys|boys and young men|homosocial/i],
  ['AI & creative practice', /generative ai|artificial intelligence|ai personas|with ai|midjourney|large language model/i]
];
const byId = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const searchable = sessions.map(row => [row.title,row.room,row.kind,row.location,row.people.flat().join(" "),row.tags.join(" "),row.details,row.abstract].filter(Boolean).join(' ').replace(/-\s*\n\s*/g,'').replace(/\s+/g,' '));
let day = 8;
let topic = -1;
let saved = new Set();
try { saved = new Set(JSON.parse(localStorage.getItem('csaa26-shortlist') || '[]')); } catch {}
const dialog = byId('dialog');
const labelDay = day => days.find(([id]) => day === id)[1];
const range = session => session.end ? session.start + '–' + session.end : session.start;
const overlaps = (a,b) => a.id !== b.id && a.day === b.day && a.start < b.end && b.start < a.end;
const conflicts = a => sessions.some(b => saved.has(b.id) && overlaps(a,b));
const saveButton = row => '<button data-save="' + row.id + '" aria-pressed="' + saved.has(row.id) + '">' + (saved.has(row.id) ? 'Saved' : 'Shortlist') + '</button>';

function render() {
  byId('days').innerHTML = days.map(([id,label]) => '<button data-day="'+id+'" aria-pressed="'+(day===id)+'">'+label+(id==='saved'?' ('+saved.size+')':'')+'</button>').join('');
  byId('topics').innerHTML = topics.map(([name], i) => '<button data-topic="'+i+'" aria-pressed="'+(topic===i)+'">'+esc(name)+'</button>').join('');
  const terms = byId('search').value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const visible = sessions.filter(row =>
    (day === 'all' || day === row.day || day === 'saved' && saved.has(row.id)) &&
    (topic < 0 || topics[topic][1].test(searchable[row.id])) &&
    terms.every(term => searchable[row.id].toLowerCase().includes(term))
  );
  byId('status').textContent = visible.length + (visible.length === 1 ? ' session' : ' sessions') + ' · Sydney time';
  const groups = new Map();
  for (const row of visible) {
    const key = row.day + ' ' + range(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  byId('schedule').innerHTML = [...groups.values()].map(rows => {
    const first = rows[0];
    const peers = sessions.filter(row => row.kind === 'Panel' && row.day === first.day && row.start === first.start).length;
    return '<section class="slot"><h2>'+esc(labelDay(first.day))+' · '+range(first)+'</h2>'+
      (peers ? '<p>'+peers+' parallel panels</p>' : '')+'<div class="grid">'+rows.map(card).join('')+'</div></section>';
  }).join('') || '<p>'+(day === 'saved' && !saved.size ? 'Shortlist sessions to build your schedule.' : 'No matches. Clear the search or change the day or topic.')+'</p>';
}

function eventFacts(row) {
  const location = row.number ? 'Parallel Room ' + row.number + ' · ' + row.location : row.location;
  const people = row.people.map(([role,names]) =>
    '<div>'+(role ? '<strong>'+esc(role)+'</strong> · ' : '')+esc(names)+'</div>'
  ).join('');
  return '<div class="facts"><div>'+esc(location)+(row.room.startsWith('CB') ?
      ' · <a href="program.pdf#page=3" target="_blank" rel="noopener" title="Open UTS campus map">'+esc(row.room)+'</a>' : '')+
    '</div>'+people+'</div><div class="hashtags">'+row.tags.map(tag =>
      '<button data-tag="'+esc(tag)+'" title="Find sessions tagged '+esc(tag)+'">#'+esc(tag)+'</button>'
    ).join('')+'</div>';
}

function card(row) {
  return '<article class="card" data-saved="'+saved.has(row.id)+'"><div class="meta">'+esc(row.kind)+'</div>'+
    '<h3>'+esc(row.title)+'</h3>'+eventFacts(row)+
    (conflicts(row) ? '<div class="conflict">Overlaps with a saved session</div>' : '')+
    '<div class="actions"><button class="primary" data-detail="'+row.id+'">Details</button>'+saveButton(row)+'</div></article>';
}

function showDetails(row) {
  const abstract = (row.abstract || '').replace(/\n\s*\n/g,'\n\n');
  const readable = abstract.split(/\n\n+/).map(block => '<p>'+esc(block.replace(/([^\n])-\n(?=[a-z])/g,'$1-').replace(/\s*\n\s*/g,' '))+'</p>').join('');
  byId('detail').innerHTML = '<h2 id="detail-title">'+esc(row.title)+'</h2><p class="meta">'+esc([labelDay(row.day),range(row)].join(' · '))+'</p>'+eventFacts(row)+
    saveButton(row)+(conflicts(row)?'<p class="conflict">Overlaps with a saved session</p>':'')+
    '<p><a href="program.pdf#page='+row.page+'" target="_blank" rel="noopener">Program p. '+row.page+'</a>'+
    (row.ap?' · <a href="abstracts.pdf#page='+row.ap+'" target="_blank" rel="noopener">Abstract booklet p. '+row.ap+'</a>':'')+'</p>'+
    (row.details?'<details open><summary>'+(row.kind==='Panel'?'Papers and presenters':'Program details')+'</summary><div class="program">'+esc(row.details)+'</div></details>':'')+
    (abstract?'<h3>Abstract booklet</h3>'+readable:'');
  dialog.dataset.session = row.id;
  if (!dialog.open) dialog.showModal();
}
dialog.addEventListener('close', () => document.querySelector('[data-detail="'+dialog.dataset.session+'"]')?.focus());
byId('search').addEventListener('input', render);
document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const action = button.dataset;
  if (action.day !== undefined) {
    day = Number(action.day) || action.day;
    render();
    byId('days').querySelector('[data-day="'+day+'"]').focus();
  }
  if (action.topic !== undefined) {
    topic = topic === Number(action.topic) ? -1 : Number(action.topic);
    render();
    byId('topics').querySelector('[data-topic="'+action.topic+'"]').focus();
  }
  if (action.tag !== undefined) {
    if (dialog.open) dialog.close();
    day = 'all';
    topic = -1;
    byId('search').value = action.tag;
    render();
    byId('search').focus();
  }
  if (action.detail !== undefined) showDetails(sessions[Number(action.detail)]);
  if (action.save !== undefined) {
    const id = Number(action.save);
    if (saved.has(id)) saved.delete(id);
    else saved.add(id);
    try { localStorage.setItem('csaa26-shortlist', JSON.stringify([...saved])); } catch {}
    render();
    if (dialog.open) {
      button.outerHTML = saveButton(sessions[id]);
      byId('detail').querySelector('[data-save]').focus();
    } else {
      (document.querySelector('[data-save="'+id+'"]') || byId('days').querySelector('[data-day="saved"]')).focus();
    }
  }
});
render();
