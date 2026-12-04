// The side panel (openspec events-across-cornell, design D9, D12, D13). This week across the family's campuses, three
// picks, the person's standing rules and the events only they see. Loopd is reached only through the service worker,
// with what D14 lists. Rules, the calendar's answer and the kept members-only events stay in this extension's storage.
// Every text is set as text, never as markup.
(function () {
  const R = globalThis.LoopdRules, root = document.getElementById('panel');
  const ONLY_YOU = 'onlyYou', RULES = 'rules', CALENDAR = 'calendar', REPORTED = 'ruleReported';
  let week = null, busy = null, said = '', filter = { school: null, day: null, tag: null }, stepping = null, min = {}, editing = null, reading = false;
  let rules = [], kept = [], calendarOn = false, reported = [];

  function el(tag, props = {}, ...kids) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (name === 'text') node.textContent = value;
      else if (name === 'class') node.className = value;
      else if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
      else node.setAttribute(name, value === true ? '' : value);
    }
    for (const kid of kids.flat()) if (kid) node.append(kid);
    return node;
  }
  const pill = (text, act, cls = '', label) => el('button', { type: 'button', class: `btn ${cls}`.trim(), onclick: act, disabled: !!busy, 'aria-label': label, text });
  const ask = message => chrome.runtime.sendMessage(message).catch(() => ({ state: 'refused', message: 'Loopd could not be reached. Try again.' }));
  /** Opens a page in the tab the panel sits beside. */
  const visit = href => chrome.tabs.update({ url: href }).catch(() => window.open(href, '_blank', 'noopener'));

  const DAY_FMT = new Intl.DateTimeFormat('en-US', { weekday: 'short' }), TIME_FMT = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
  const dayOf = event => new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: event.tz }).format(new Date(event.startsAt));
  const whenOf = event => `${dayOf(event)} ${new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: event.tz }).format(new Date(event.startsAt))}`;

  async function load() {
    const stored = await chrome.storage.local.get([ONLY_YOU, RULES, CALENDAR, REPORTED]);
    kept = stored[ONLY_YOU] || []; rules = stored[RULES] || []; calendarOn = !!stored[CALENDAR]; reported = stored[REPORTED] || [];
    const got = await ask({ kind: 'week' });
    if (got.state === 'refused') { said = got.message; week = week || null; } else week = got;
    if (week?.state === 'week' && calendarOn) await checkCalendar(false);
    draw();
    reportMatches();
  }
  async function checkCalendar(interactive) {
    const { token } = await chrome.runtime.sendMessage({ kind: 'calendar', interactive }).catch(() => ({ token: null }));
    if (!token) { busy = null; if (interactive) said = 'The calendar was not connected.'; return false; }
    const now = Date.now(), answer = await R.freeBusy(token, now, now + 8 * 86400000);
    busy = null;
    calendar = answer;
    if (interactive) { calendarOn = !!answer; await chrome.storage.local.set({ [CALENDAR]: calendarOn }); if (!answer) said = 'The calendar did not answer. Try again.'; }
    return !!answer;
  }
  let calendar = null;

  /** Each matching event is reported once, by id only (design D12): Loopd counts them, it never sees the rule. */
  async function reportMatches() {
    if (week?.state !== 'week') return;
    const fresh = R.ruleMatches(rules, week.events, calendar).map(match => match.event.id).filter(id => !reported.includes(id));
    if (!fresh.length) return;
    for (const id of fresh) await ask({ kind: 'rule-match', listing: id });
    reported = [...fresh, ...reported].slice(0, 300);
    await chrome.storage.local.set({ [REPORTED]: reported });
  }

  async function go(event, n, cant = false) {
    busy = event.id; draw();
    const got = await ask(cant ? { kind: 'go', listing: event.id, cant: true } : { kind: 'go', listing: event.id, min: n });
    busy = null;
    if (got.state === 'refused') said = got.message;
    else { said = ''; Object.assign(event, { would: got.would, mine: got.mine, going: got.going }); stepping = null; }
    if (!cant && got.state !== 'refused' && R.ruleMatches(rules, [{ ...event, mine: null }], calendar).length) ask({ kind: 'rule-match', listing: event.id, tapped: true });
    draw();
  }
  async function hide(event) {
    busy = event.id; draw();
    const got = await ask({ kind: 'hide', listing: event.id });
    busy = null;
    if (got.state === 'refused') said = got.message; else week.picks = week.picks.filter(pick => pick.id !== event.id);
    draw();
  }

  /** Go with: the stepper once pressed, then where the person stands. Their number is theirs alone. */
  function goWith(event, start = 2) {
    if (event.mine !== null && event.mine !== undefined) {
      return el('div', { class: 'acts' }, el('span', { class: 'why', text: event.going ? 'Going' : `You’d go if at least ${event.mine} go` }), pill('Can’t', () => go(event, 0, true), 'plain sm'));
    }
    if (stepping !== event.id) return pill('Go with', () => { stepping = event.id; min[event.id] = min[event.id] || start; draw(); }, 'sm');
    const n = min[event.id] || start, set = to => { min[event.id] = Math.min(50, Math.max(2, to)); draw(); };
    return el('div', { class: 'step' }, el('span', { text: 'I’d go if at least' }), pill('−', () => set(n - 1), 'plain sm', 'One fewer'), el('output', { text: String(n) }), pill('+', () => set(n + 1), 'plain sm', 'One more'), pill('Count me in', () => go(event, n), 'sm'));
  }
  function row(event, extra = null, start = 2) {
    const where = event.place ? el('span', { class: event.place.guess ? 'guess' : '', text: event.place.guess ? `${event.place.name} · best guess` : event.place.name }) : null;
    const who = event.would ? el('div', { class: 'who' }, el('span', { class: 'seats' }, event.faces.map(face => el('span', { class: 'seat' }, el('img', { src: face.photo, alt: face.first })))),
      el('span', {}, event.known ? el('strong', { text: event.known }) : null, event.known ? (event.would > 1 ? ` and ${event.would - 1} more would go` : ' would go') : `${event.would} would go`)) : null;
    return el('div', { class: 'row' },
      el('div', { class: 'head' }, el('time', { text: whenOf(event) }), el('b', { text: event.title })),
      el('div', { class: 'meta' }, el('span', { text: event.school.name }), where, ...event.tags.slice(0, 2).map(tag => el('span', { class: 'tag', text: `@${tag}` }))),
      extra, who,
      el('div', { class: 'acts' }, goWith(event, start), event.link && pill(`Open on ${event.link.source}`, () => visit(event.link.href), 'plain sm')));
  }

  function filters() {
    const days = [...new Set(week.events.map(dayOf))], tags = [...new Set(week.events.flatMap(event => event.tags))].slice(0, 10);
    const set = (key, value) => () => { filter = { ...filter, [key]: filter[key] === value ? null : value }; draw(); };
    return el('div', { class: 'filters' },
      week.schools.length > 1 && el('div', { class: 'pills' }, week.schools.map(school => pill(school.name, set('school', school.slug), `plain sm${filter.school === school.slug ? ' on' : ''}`))),
      days.length > 1 && el('div', { class: 'pills' }, days.map(day => pill(day, set('day', day), `plain sm${filter.day === day ? ' on' : ''}`))),
      tags.length > 1 && el('div', { class: 'pills' }, tags.map(tag => pill(`@${tag}`, set('tag', tag), `plain sm${filter.tag === tag ? ' on' : ''}`))));
  }
  const shown = () => week.events.filter(event => (!filter.school || event.school.slug === filter.school) && (!filter.day || dayOf(event) === filter.day) && (!filter.tag || event.tags.includes(filter.tag)));

  // ---- Rules (design D12) ----
  async function saveRules(next) { rules = next; await chrome.storage.local.set({ [RULES]: rules }); reportMatches(); draw(); }
  async function readTyped(text) {
    if (!text.trim()) return;
    reading = true; draw();
    const { rule } = await R.readRule(text, week.tags);
    reading = false; editing = { at: rules.length, rule }; draw();
  }
  function ruleLine(rule) {
    return [...rule.tags.map(tag => `@${tag}`), rule.days.length ? rule.days.map(day => day.slice(0, 3)).join(' ') : 'Any day',
      rule.from ? `${rule.from}–${rule.to || '23:59'}` : 'Any time', `If ${rule.min} go`, rule.free && 'When I’m free'].filter(Boolean);
  }
  function ruleForm() {
    const { rule } = editing, put = change => { editing = { ...editing, rule: { ...rule, ...change } }; draw(); };
    const tags = [...new Set([...rule.tags, ...week.events.flatMap(event => event.tags)])].slice(0, 12);
    return el('div', { class: 'edit' },
      el('div', { class: 'line' }, tags.map(tag => pill(`@${tag}`, () => put({ tags: rule.tags.includes(tag) ? rule.tags.filter(t => t !== tag) : [...rule.tags, tag].slice(0, 4) }), `plain sm${rule.tags.includes(tag) ? ' on' : ''}`))),
      el('div', { class: 'line' }, R.DAYS.map(day => pill(day.slice(0, 3), () => put({ days: rule.days.includes(day) ? rule.days.filter(d => d !== day) : R.DAYS.filter(d => d === day || rule.days.includes(d)) }), `plain sm${rule.days.includes(day) ? ' on' : ''}`))),
      el('div', { class: 'line' }, 'From', el('input', { type: 'time', value: rule.from || '', onchange: e => put({ from: e.target.value || null }), 'aria-label': 'From' }),
        'to', el('input', { type: 'time', value: rule.to || '', onchange: e => put({ to: e.target.value || null }), 'aria-label': 'To' })),
      el('div', { class: 'line' }, 'If at least', pill('−', () => put({ min: Math.max(2, rule.min - 1) }), 'plain sm', 'One fewer'), el('output', { text: String(rule.min) }), pill('+', () => put({ min: Math.min(50, rule.min + 1) }), 'plain sm', 'One more'), 'go',
        pill('When I’m free', () => put({ free: !rule.free }), `plain sm${rule.free ? ' on' : ''}`)),
      el('div', { class: 'acts' }, pill('Save', () => { const next = [...rules]; next[editing.at] = editing.rule; editing = null; saveRules(next); }, 'sm'), pill('Cancel', () => { editing = null; draw(); }, 'plain sm')));
  }
  function rulesBox() {
    const matched = R.ruleMatches(rules, week.events, calendar);
    return el('div', { class: 'box' },
      ...rules.map((rule, at) => editing?.at === at ? ruleForm() : el('div', { class: 'row' }, el('div', { class: 'pills' }, ruleLine(rule).map(text => el('span', { class: 'tag', text }))),
        el('div', { class: 'acts' }, pill('Edit', () => { editing = { at, rule }; draw(); }, 'plain sm'), pill('Delete', () => saveRules(rules.filter((_, i) => i !== at)), 'plain sm')))),
      editing?.at === rules.length ? ruleForm() : el('div', { class: 'edit' },
        el('textarea', { id: 'rule', placeholder: 'Talks on Tuesdays if 3 go, when I’m free', 'aria-label': 'A new rule', maxlength: '200' }),
        el('div', { class: 'acts' }, pill(reading ? 'Reading…' : 'Add rule', () => readTyped(document.getElementById('rule').value), 'sm'))),
      ...matched.slice(0, 5).map(match => row(match.event, el('span', { class: 'why', text: 'Matches your rule' }), match.min)),
      rules.some(rule => rule.free) && !calendar && el('p', { class: 'note', text: 'Rules that ask “when I’m free” match once your calendar is connected.' }));
  }

  // ---- Only you see these (design D13) ----
  function download(item) {
    const ics = R.icsFor(item);
    if (!ics) return;
    const a = el('a', { href: URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })), download: `${item.title.replace(/[^\w ]+/g, '').trim().slice(0, 60) || 'event'}.ics` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function forget(item) { kept = kept.filter(each => each.url !== item.url); await chrome.storage.local.set({ [ONLY_YOU]: kept }); draw(); }
  function onlyYou() {
    return el('div', { class: 'box' }, kept.map(item => el('div', { class: 'row' },
      el('div', { class: 'head' }, el('time', { text: item.starts ? `${DAY_FMT.format(new Date(item.starts))} ${TIME_FMT.format(new Date(item.starts))}` : item.whenText.slice(0, 20) }), el('b', { text: item.title })),
      item.room && el('div', { class: 'meta' }, el('span', { text: item.room })),
      el('div', { class: 'acts' }, pill('Open on CampusGroups', () => visit(item.url), 'plain sm'), item.starts && pill('Add to calendar', () => download(item), 'plain sm'), pill('Remove', () => forget(item), 'plain sm')))));
  }

  function draw() {
    const top = el('div', { class: 'top' }, el('span', { text: 'Loopd' }), el('span', { class: 'sp' }));
    if (!week || week.state !== 'week') {
      root.replaceChildren(top, said && el('p', { class: 'said', text: said }), el('div', { class: 'foot' },
        el('span', { text: week?.say || 'Connect Loopd to see this week across your school and who you know is going.' }), week?.connect && pill('Connect Loopd', () => visit(week.connect), 'sm')));
      return;
    }
    for (const [name, value] of Object.entries(week.kit)) document.documentElement.style.setProperty(`--${name}`, value);
    top.append(calendar ? el('span', { class: 'why', text: 'Calendar on' }) : pill('Connect calendar', async () => { busy = 'calendar'; draw(); await checkCalendar(true); draw(); reportMatches(); }, 'plain sm'));
    const list = shown(), picks = R.topPicks(week.picks, week.events, calendar);
    root.replaceChildren(top, said && el('p', { class: 'said', text: said }),
      el('section', {}, el('h2', { text: `This week across ${week.school}` }), el('div', { class: 'box' }, el('div', { class: 'edit' }, filters()),
        list.length ? list.map(event => row(event)) : el('p', { class: 'note', text: 'Nothing this week with these.' }))),
      picks.length > 0 && el('section', {}, el('h2', { text: 'Picked for you' }), el('div', { class: 'box' }, picks.map(pick => row(pick.event, el('div', { class: 'acts' }, el('span', { class: 'why', text: pick.why }), pill('Not for me', () => hide(pick.event), 'plain sm')))))),
      el('section', {}, el('h2', { text: 'Your rules' }), rulesBox()),
      kept.length > 0 && el('section', {}, el('h2', { text: 'Only you see these' }), onlyYou()),
      el('div', { class: 'foot' }, el('span', { text: 'Loopd gets only the event pages you open, a room for events open to everyone, and what you press. Rules, your calendar and members-only events stay on this laptop.' }), pill('Disconnect', () => visit(week.connect), 'plain sm')));
  }

  // The panel brings back a card closed on the page beside it (design D10).
  chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => tab?.id && chrome.tabs.sendMessage(tab.id, { kind: 'show' }).catch(() => {})).catch(() => {});
  chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local' && changes[ONLY_YOU]) { kept = changes[ONLY_YOU].newValue || []; if (week) draw(); } if (area === 'local' && changes.token) load(); });
  draw();
  load();
})();
