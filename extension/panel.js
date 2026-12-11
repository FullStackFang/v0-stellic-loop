// The side panel (openspec events-across-cornell, design D9, D12, D13; look: public/demo/mockups-ext-panel.html). The pick
// for you as a ticket, this week across the family's campuses by day, the person's standing rules and the events only
// they see. Loopd is reached only through the service worker, with what D14 lists. Rules, the calendar's answer and the
// kept members-only events stay in this extension's storage. Every text is set as text, never as markup; the only
// markup parsed is this file's own icons.
(function () {
  const R = globalThis.LoopdRules, root = document.getElementById('panel');
  const ONLY_YOU = 'onlyYou', RULES = 'rules', CALENDAR = 'calendar', REPORTED = 'ruleReported';
  let week = null, busy = null, said = '', filter = { school: null, day: null, tag: null }, stepping = null, min = {}, editing = null, reading = false, pickAt = 0, menu = false;
  let rules = [], kept = [], calendarOn = false, reported = [], calendar = null;

  function el(tag, props = {}, ...kids) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (name === 'text') node.textContent = value;
      else if (name === 'class') node.className = value;
      else if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
      else node.setAttribute(name, value === true ? '' : value);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false && kid !== '') node.append(kid);
    return node;
  }

  /** Drawn by content.js over an event page (panel.html?float), not in Chrome's side panel. */
  const FLOATING = new URLSearchParams(location.search).has('float');
  if (FLOATING) document.documentElement.classList.add('float');

  // ---- Icons: this file's own SVG, one stroke family ----
  const path = d => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICONS = {
    pin: path('<path d="M8 14.5s4.5-4.1 4.5-7.6a4.5 4.5 0 1 0-9 0c0 3.5 4.5 7.6 4.5 7.6Z"/><circle cx="8" cy="6.9" r="1.6"/>'),
    out: path('<path d="M9.5 2.5h4v4M13.5 2.5 7.5 8.5M12 9.5v3a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3"/>'),
    chev: path('<path d="m4 6 4 4 4-4"/>'), left: path('<path d="m10 3.5-4.5 4.5 4.5 4.5"/>'), right: path('<path d="m6 3.5 4.5 4.5L6 12.5"/>'),
    check: path('<path d="m3.5 8.5 3 3 6-7"/>'), fold: path('<path d="M3.5 8h9"/>'), x: path('<path d="m4.5 4.5 7 7M11.5 4.5l-7 7"/>'),
    lock: path('<rect x="3" y="7" width="10" height="7" rx="2"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>'),
    cal: path('<rect x="2.5" y="3.5" width="11" height="10" rx="2"/><path d="M2.5 7h11M5.5 2v3M10.5 2v3"/>'),
    spark: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor"><path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8l5.1-1.4Z"/></svg>',
  };
  // The woven mark, as the app's top bar draws it (components/campus/top-bar.tsx, Rings).
  const ring = (k, cx, cy) => `<mask id="m${k}" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><rect width="100" height="100" fill="white"/><path d="M${cx} ${cy}a21 21 0 1 0 42 0a21 21 0 1 0 -42 0" stroke="black" stroke-width="17.1"/></mask>`;
  const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none" aria-hidden="true"><defs>${ring(0, 43.5, 60)}${ring(1, 29, 35)}${ring(2, 14.5, 60)}</defs>`
    + '<g mask="url(#m0)"><path d="M29 35a21 21 0 1 0 42 0a21 21 0 1 0 -42 0" stroke="var(--lime)" stroke-width="9"/></g>'
    + '<g mask="url(#m1)"><path d="M14.5 60a21 21 0 1 0 42 0a21 21 0 1 0 -42 0" stroke="currentColor" stroke-width="9"/></g>'
    + '<g mask="url(#m2)"><path d="M43.5 60a21 21 0 1 0 42 0a21 21 0 1 0 -42 0" stroke="currentColor" stroke-width="9"/></g></svg>';
  const svg = source => document.importNode(new DOMParser().parseFromString(source, 'image/svg+xml').documentElement, true);
  const icon = name => svg(ICONS[name]);

  const pill = (text, act, cls = '', label, iconName) => el('button', { type: 'button', class: `btn ${cls}`.trim(), onclick: act, disabled: !!busy, 'aria-label': label, title: label }, iconName && icon(iconName), text);
  const ask = message => chrome.runtime.sendMessage(message).catch(() => ({ state: 'refused', message: 'Loopd could not be reached. Try again.' }));
  /** Opens a page in the tab the panel sits beside. */
  const visit = href => chrome.tabs.update({ url: href }).catch(() => window.open(href, '_blank', 'noopener'));

  // ---- Times, on each event's own campus clock ----
  const fmt = (tz, options) => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...options });
  const dayKey = (at, tz) => fmt(tz, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at));
  const timeOf = event => fmt(event.tz, { hour: 'numeric', minute: '2-digit' }).format(new Date(event.startsAt));
  const tzOf = () => week.events[0]?.tz || Intl.DateTimeFormat().resolvedOptions().timeZone;
  /** The seven days from today on the home campus's clock: key, short weekday, day of the month, long name, month day. */
  function sevenDays() {
    const tz = tzOf(), now = Date.now();
    return Array.from({ length: 7 }, (_, i) => {
      const at = now + i * 86400000;
      return { key: dayKey(at, tz), short: i === 0 ? 'Today' : fmt(tz, { weekday: 'short' }).format(at), date: fmt(tz, { day: 'numeric' }).format(at),
        long: i === 0 ? 'Today' : fmt(tz, { weekday: 'long' }).format(at), month: fmt(tz, { month: 'short', day: 'numeric' }).format(at) };
    });
  }
  /** A campus's name without the school's ("Cornell Tech" is "Tech" under Cornell). */
  const short = name => week.school && name.startsWith(`${week.school} `) ? name.slice(week.school.length + 1) : name;

  async function load() {
    const stored = await chrome.storage.local.get([ONLY_YOU, RULES, CALENDAR, REPORTED, ANSWERED]);
    answered = stored[ANSWERED] || {};
    kept = stored[ONLY_YOU] || []; rules = stored[RULES] || []; calendarOn = !!stored[CALENDAR]; reported = stored[REPORTED] || [];
    const got = await ask({ kind: 'week' });
    if (got.state === 'refused') said = got.message; else week = got;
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

  // ---- You're going (openspec browser-agent-cross-service, task 5.2; look: public/demo/mockups-ext-going.html, A′) ----
  // Never "did you go?". A door check-in on Luma already says so; otherwise the morning after the row asks only "Go again
  // with …?", and either answer means the person went. "Didn't make it" records nothing. A row left unanswered leaves the
  // list the next day (the server stops sending it) and nothing is kept as "didn't go".
  const ANSWERED = 'goAgainAnswered';
  let answered = {};
  async function wentTo(event, again) {
    busy = event.id; draw();
    const got = await ask({ kind: 'went', listing: event.id });
    busy = null;
    if (got.state === 'refused') { said = got.message; draw(); return; }
    said = ''; event.ask = false; event.went = true; answered[event.id] = again ? 'again' : 'went';
    await chrome.storage.local.set({ [ANSWERED]: answered }); draw();
  }
  async function notThere(event) { answered[event.id] = 'missed'; await chrome.storage.local.set({ [ANSWERED]: answered }); draw(); }
  async function unshare(event) {
    busy = event.id; draw();
    const got = await ask({ kind: 'unshare', listing: event.id });
    busy = null;
    if (got.state === 'refused') said = got.message; else { said = ''; week.going = week.going.filter(each => each.id !== event.id); }
    draw();
  }
  const firstNames = event => { const names = event.faces.map(face => face.first).slice(0, 3); return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]; };
  function goingRow(event) {
    const started = Date.parse(event.startsAt) <= Date.now(), asking = event.ask && !answered[event.id], tz = event.tz, at = new Date(event.startsAt);
    const late = Number(fmt(tz, { hour: 'numeric', hourCycle: 'h23' }).format(at)) >= 17;
    const when = dayKey(at, tz) === dayKey(Date.now(), tz) ? (late ? 'Tonight' : 'Today') : dayKey(at, tz) === dayKey(Date.now() - 86400000, tz) ? (late ? 'Last night' : 'Yesterday') : fmt(tz, { weekday: 'short' }).format(at);
    const faces = event.faces.length > 0 && el('span', { class: 'stack' }, event.faces.map(face => el('span', { class: 'face' }, el('img', { src: face.photo, alt: face.first }))));
    const state = event.went ? el('span', { class: 'mark' }, icon('check'), event.status === 'in' || answered[event.id] ? 'You went' : `Checked in on ${event.link?.source || 'the page'}`)
      : event.status === 'waitlist' ? el('span', { class: 'mark wait', text: 'Waitlist' }) : null;
    const others = !started && event.guests && event.link ? el('span', { class: 'more', text: `+${Math.max(0, event.guests - event.faces.length)} on ${event.link.source}` }) : null;
    const line = el('span', { class: 'who' }, state, faces, event.faces.length > 0 && !state && el('span', {}, el('b', { text: firstNames(event) })), others);
    const acts = asking
      ? el('div', { class: 'acts' }, el('span', { class: 'q', text: event.faces.length ? `Go again with ${firstNames(event)}?` : 'Go again?' }),
        pill('Yes, again', () => wentTo(event, true), 'sm go'), pill('Not really', () => wentTo(event, false), 'sm'), pill('Didn’t make it', () => notThere(event), 'sm quiet'))
      : !started && (event.link || event.hide) ? el('div', { class: 'acts' }, event.link && pill(`Open on ${event.link.source}`, () => visit(event.link.href), 'sm', null, 'out'), event.hide && pill('Hide from Loopd', () => unshare(event), 'sm quiet')) : null;
    return el('div', { class: `ev${asking ? ' again' : ''}` }, picture(event),
      el('div', { class: 'main' }, el('span', { class: 'tm' }, `${when} ${timeOf(event)}`, event.place && el('span', { text: ` · ${event.place}` })), el('h3', { text: event.title }), line),
      acts && el('div', { class: 'full' }, acts));
  }
  function youreGoing() {
    const rows = (week.going || []).filter(event => answered[event.id] !== 'missed');
    if (!rows.length) return null;
    return el('div', { class: 'sec' }, el('span', { class: 'tab' }, 'You’re going', el('b', { text: String(rows.length) })), el('div', { class: 'card' }, rows.map(goingRow)));
  }

  // ---- The parts of an event ----
  /** Its picture, or the school's colour with who hosts it. A picture that fails to load turns into the second. */
  function picture(event, withCampus = false) {
    const none = () => el('div', { class: 'ph none' }, el('b', { text: event.host || event.title }));
    if (!event.photo) return none();
    const box = el('div', { class: 'ph' });
    box.append(el('img', { src: event.photo, alt: '', referrerpolicy: 'no-referrer', onerror: () => box.replaceWith(none()) }));
    if (withCampus) box.append(el('span', { class: 'camp', text: short(event.school.name) }));
    return box;
  }
  const place = event => event.place && el('span', { class: 'meta' }, icon('pin'), el('span', { class: event.place.guess ? 'guess' : '', text: event.place.guess ? `${event.place.name} · best guess` : event.place.name }));
  function who(event) {
    const stack = () => el('span', { class: 'stack' }, event.faces.map(face => el('span', { class: 'face' }, el('img', { src: face.photo, alt: face.first }))));
    // People you know going from Luma and the like, with nobody pressing Go with yet.
    if (!event.would && event.faces.length) return el('span', { class: 'who' }, stack(), el('span', {}, el('b', { text: event.faces.map(face => face.first).slice(0, 2).join(', ') }), ' going'));
    if (!event.would) return el('span', { class: 'who' }, el('span', { text: 'Be the first to go with' }));
    return el('span', { class: 'who' }, el('span', { class: 'stack' }, event.faces.map(face => el('span', { class: 'face' }, el('img', { src: face.photo, alt: face.first })))),
      el('span', {}, event.known ? el('b', { text: event.known }) : null, event.known ? (event.would > 1 ? ` + ${event.would - 1} would go` : ' would go') : `${event.would} would go`));
  }
  const openLink = event => event.link && pill('', () => visit(event.link.href), 'sm ic', `Open on ${event.link.source}`, 'out');
  const pressed = event => stepping === event.id || event.going || (event.mine !== null && event.mine !== undefined);
  function stepper(event, start) {
    const n = min[event.id] || start, set = to => { min[event.id] = Math.min(50, Math.max(2, to)); draw(); };
    return el('div', { class: 'step' }, el('span', { text: 'I’d go if at least' }),
      el('span', { class: 'n' }, el('button', { type: 'button', onclick: () => set(n - 1), 'aria-label': 'One fewer', text: '−' }), el('output', { text: String(n) }), el('button', { type: 'button', onclick: () => set(n + 1), 'aria-label': 'One more', text: '+' })),
      el('span', { text: 'go' }), el('span', { class: 'sp' }), pill('Count me in', () => go(event, n), 'sm go'));
  }
  /** Go with and its states: the stepper once pressed, then where the person stands. Their number is theirs alone. */
  function action(event, start = 2) {
    if (stepping === event.id) return stepper(event, start);
    if (event.going) return el('div', { class: 'acts' }, el('span', { class: 'state' }, icon('check'), 'You’re going'), el('span', { class: 'sp' }), pill('Can’t', () => go(event, 0, true), 'sm'), openLink(event));
    if (event.mine !== null && event.mine !== undefined) return el('div', { class: 'acts' }, el('span', { class: 'state wait', text: `You go if ${event.mine} go` }), el('span', { class: 'sp' }),
      pill('Change', () => { stepping = event.id; min[event.id] = event.mine; draw(); }, 'sm'), pill('Can’t', () => go(event, 0, true), 'sm'));
    return el('div', { class: 'acts' }, who(event), el('span', { class: 'sp' }), pill('Go with', () => { stepping = event.id; min[event.id] = min[event.id] || start; draw(); }, 'sm go'), openLink(event));
  }
  function row(event, note = null, start = 2) {
    return el('div', { class: 'ev' }, picture(event),
      el('div', { class: 'main' }, el('span', { class: 'tm' }, timeOf(event), el('span', { text: ` · ${short(event.school.name)}` })), el('h3', { text: event.title }), place(event), note),
      el('div', { class: 'full' }, pressed(event) && who(event), action(event, start)));
  }
  const forNote = text => el('span', { class: 'for' }, icon('spark'), text);

  // ---- Picked for you: one ticket at a time ----
  function pickTicket(picks) {
    const at = pickAt % picks.length, pick = picks[at], event = pick.event, tz = event.tz, starts = new Date(event.startsAt);
    const step = by => () => { pickAt = (at + by + picks.length) % picks.length; stepping = null; draw(); };
    return el('div', { class: 'sec' }, el('span', { class: 'tab' }, 'Picked for you', picks.length > 1 && el('b', { text: `${at + 1} of ${picks.length}` })),
      el('div', { class: 'tk' }, picture(event, true),
        picks.length > 1 && el('div', { class: 'pager' }, pill('', step(-1), '', 'Previous pick', 'left'), pill('', step(1), '', 'Next pick', 'right')),
        el('div', { class: 'top' }, el('span', { class: 'tile' }, el('small', { text: fmt(tz, { weekday: 'short' }).format(starts) }), el('b', { text: fmt(tz, { day: 'numeric' }).format(starts) }), el('em', { text: timeOf(event) })),
          el('div', { style: 'display:grid;gap:4px;min-width:0' }, el('h3', { text: event.title }), place(event))),
        el('div', { class: `stub${pressed(event) ? ' near' : ''}` }, el('span', { class: 'why' }, icon('spark'), pick.why),
          pressed(event) ? [who(event), action(event)]
            : [el('div', { class: 'acts' }, who(event)), el('div', { class: 'acts' }, pill('Go with', () => { stepping = event.id; min[event.id] = min[event.id] || 2; draw(); }, 'go grow'), pill('Not for me', () => hide(event)), openLink(event))])));
  }

  // ---- The week: the days, the campus switch, the topic menu, then a card for each day ----
  const inFilter = event => (!filter.school || event.school.slug === filter.school) && (!filter.tag || event.tags.includes(filter.tag));
  function theWeek(picks) {
    const days = sevenDays(), tags = [...new Set(week.events.flatMap(event => event.tags))].sort().slice(0, 20), why = new Map(picks.map(pick => [pick.event.id, pick.why]));
    const onDay = key => week.events.filter(event => inFilter(event) && dayKey(event.startsAt, event.tz) === key);
    const set = (key, value) => () => { filter = { ...filter, [key]: filter[key] === value ? null : value }; menu = false; draw(); };
    const dd = el('div', { class: `dd${menu ? ' open' : ''}` }, el('button', { type: 'button', class: `btn sm${filter.tag ? ' on' : ''}`, 'aria-expanded': String(menu), onclick: () => { menu = !menu; draw(); } }, filter.tag ? `@${filter.tag}` : 'Any topic', icon('chev')),
      el('div', { class: 'menu' }, el('button', { type: 'button', class: filter.tag ? '' : 'on', onclick: () => { filter = { ...filter, tag: null }; menu = false; draw(); }, text: 'Any topic' }),
        tags.map(tag => el('button', { type: 'button', class: filter.tag === tag ? 'on' : '', onclick: set('tag', tag), text: `@${tag}` }))));
    const groups = days.filter(day => !filter.day || day.key === filter.day).map(day => [day, onDay(day.key)]).filter(([, list]) => list.length);
    return [
      el('div', { class: 'days' }, days.map(day => {
        const n = onDay(day.key).length;
        return el('button', { type: 'button', class: `day${n ? ' has' : ''}${filter.day === day.key ? ' on' : ''}`, 'aria-pressed': String(filter.day === day.key), 'aria-label': `${day.long}, ${n} ${n === 1 ? 'event' : 'events'}`, onclick: set('day', day.key) },
          el('small', { text: day.short }), el('b', { text: day.date }), el('i', {}));
      })),
      el('div', { class: 'filters' }, week.schools.length > 1 && el('div', { class: 'seg' }, el('button', { type: 'button', class: filter.school ? '' : 'on', onclick: () => { filter = { ...filter, school: null }; draw(); }, text: 'All' }),
        week.schools.map(school => el('button', { type: 'button', class: filter.school === school.slug ? 'on' : '', onclick: set('school', school.slug), text: short(school.name) }))), el('span', { class: 'sp' }), tags.length > 1 && dd),
      ...groups.length ? groups.map(([day, list]) => el('div', { class: 'sec' }, el('span', { class: 'tab' }, day.long, el('b', { text: day.month })),
        el('div', { class: 'card' }, list.map(event => row(event, why.has(event.id) ? forNote(why.get(event.id)) : null)))))
        : [el('div', { class: 'sec' }, el('span', { class: 'tab', text: 'Nothing here' }), el('div', { class: 'card empty' }, el('span', { text: week.events.length ? 'Nothing this week with these.' : `Nothing on across ${week.school} this week yet.` }),
          (filter.day || filter.school || filter.tag) && pill('Show the whole week', () => { filter = { school: null, day: null, tag: null }; draw(); }, 'sm')))],
    ];
  }

  // ---- Rules (design D12) ----
  async function saveRules(next) { rules = next; await chrome.storage.local.set({ [RULES]: rules }); reportMatches(); draw(); }
  // Your rules (look: public/demo/mockups-ext-rules.html, B). No form: the person types the rule as they like; under it,
  // as they type, the Loopd line it reads as ("@talks · Tue · 3 go · free"), with what the words did not say marked.
  // Saved, the line is the rule and the words sit under it. Edit puts the words back in the box.
  /** Three example rules, on the school's own topics: tapped, one fills the box. */
  const starters = () => { const [a = 'talks', b = 'dinners'] = week.tags; return [`${a} on Tuesdays if 3 go, when I’m free`, `${b} on Fridays after 7 if 4 go`, 'anything on weekend mornings if 3 go']; };
  function loopdLine(rule, asking = false) {
    return el('div', { class: 'lline' }, R.lineOf(rule, asking).flatMap((part, at) => [at > 0 && el('span', { class: 'dot', text: '·' }),
      el('i', { class: `${part.kind}${part.miss ? ' miss' : ''}`, text: part.text })]));
  }
  /** Redraws only the line under the box, so typing keeps its place. */
  function liveLine(text) {
    const box = document.getElementById('rule-line');
    if (box) box.replaceChildren(...(text.trim() ? [loopdLine(R.parseRule(text, week.tags), true)] : []));
  }
  async function saveTyped(text) {
    if (!text.trim() || reading) return;
    reading = true; draw();
    const { rule } = await R.readRule(text, week.tags);
    reading = false;
    const next = [...rules];
    if (editing !== null && editing < rules.length) next[editing] = rule; else next.push(rule);
    editing = null; document.getElementById('rule').value = '';
    saveRules(next);
  }
  function rulesCard() {
    const matched = R.ruleMatches(rules, week.events, calendar), typedNow = document.getElementById('rule')?.value || '';
    const fill = text => { const box = document.getElementById('rule'); box.value = text; box.focus(); liveLine(text); };
    return [el('div', { class: 'sec' }, el('span', { class: 'tab' }, 'Your rules', rules.length > 0 && el('b', { text: String(rules.length) })),
      el('div', { class: 'card rules' },
        rules.map((rule, at) => editing === at ? null : el('div', { class: 'rule' }, loopdLine(rule), rule.text && el('small', { text: `“${rule.text}”` }),
          el('div', { class: 'acts' }, el('span', { class: 'sp' }), pill('Edit', () => { editing = at; draw(); fill(rule.text || ''); }, 'sm'), pill('Delete', () => saveRules(rules.filter((_, i) => i !== at)), 'sm quiet')))),
        el('div', { class: 'write' },
          el('textarea', { id: 'rule', rows: '2', placeholder: 'Type a rule your way: what, when, how many go', 'aria-label': editing !== null ? 'Change this rule' : 'A new rule', maxlength: '200',
            oninput: e => liveLine(e.target.value), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); saveTyped(e.target.value); } } }),
          el('div', { id: 'rule-line' }, typedNow.trim() ? loopdLine(R.parseRule(typedNow, week.tags), true) : null),
          el('div', { class: 'acts' }, el('span', { class: 'sp' }), editing !== null && pill('Cancel', () => { editing = null; document.getElementById('rule').value = ''; draw(); }, 'sm'),
            pill(reading ? 'Reading…' : 'Save the line', () => saveTyped(document.getElementById('rule').value), 'sm go'))),
        !typedNow.trim() && editing === null && el('div', { class: 'starts' }, starters().map(text => el('button', { type: 'button', onclick: () => fill(text) }, loopdLine(R.parseRule(text, week.tags))))),
        rules.some(rule => rule.free) && !calendar && el('p', { class: 'note', text: 'Rules that say “free” match once your calendar is connected.' }))),
      matched.length > 0 && el('div', { class: 'sec' }, el('span', { class: 'tab' }, 'Matches your rules', el('b', { text: String(matched.length) })),
        el('div', { class: 'card' }, matched.slice(0, 5).map(match => row(match.event, forNote('Matches your rule'), match.min))))];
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
    const when = item => item.starts ? new Intl.DateTimeFormat('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(item.starts)) : (item.whenText || '').slice(0, 30);
    return el('div', { class: 'sec' }, el('span', { class: 'tab' }, 'Only you see these', el('b', { text: String(kept.length) })),
      el('div', { class: 'card' }, kept.map(item => el('div', { class: 'only' }, el('span', { class: 'lk' }, icon('lock')),
        el('div', {}, el('h4', { text: item.title }), el('span', { class: 'meta' }, el('span', { text: [when(item), item.room].filter(Boolean).join(' · ') }))),
        el('div', { class: 'acts' }, pill('Open', () => visit(item.url), 'sm', 'Open on CampusGroups', 'out'), item.starts && pill('Add to calendar', () => download(item), 'sm', null, 'cal'), el('span', { class: 'sp' }), pill('', () => forget(item), 'sm ic', 'Remove', 'x'))))));
  }

  function bar() {
    const wordmark = el('span', { class: 'wm' }, svg(MARK), 'Loopd');
    // Floating on an event page, the panel folds to a round button on that page (content.js draws both).
    const fold = FLOATING && el('button', { type: 'button', class: 'btn sm ic', 'aria-label': 'Fold Loopd away', title: 'Fold Loopd away', onclick: () => parent.postMessage({ loopd: 'fold' }, '*') }, icon('fold'));
    if (week?.state !== 'week') return el('div', { class: 'bar' }, wordmark, el('span', { class: 'sp' }), fold);
    return el('div', { class: 'bar' }, wordmark, el('span', { class: 'sp' }),
      calendar ? el('span', { class: 'btn sm', title: 'Checked on this laptop, never sent' }, icon('check'), 'Calendar')
        : pill('Connect calendar', async () => { busy = 'calendar'; draw(); await checkCalendar(true); draw(); reportMatches(); }, 'sm', 'Connect your calendar: checked on this laptop, never sent', 'cal'), fold);
  }

  function draw() {
    const keep = window.scrollY, focus = document.activeElement?.id, typed = document.getElementById('rule')?.value;
    if (!week || week.state !== 'week') {
      root.replaceChildren(bar(), ...[said && el('p', { class: 'said', text: said }),
        el('div', { class: 'sec' }, el('span', { class: 'tab', text: 'Connect Loopd' }), el('div', { class: 'card out' },
          el('p', { text: week?.say || 'See this week across your school, and who you know is going.' }), week?.connect && pill('Connect Loopd', () => visit(week.connect), 'go')))].filter(Boolean));
      return;
    }
    for (const [name, value] of Object.entries(week.kit)) document.documentElement.style.setProperty(`--${name}`, value);
    if (FLOATING) parent.postMessage({ loopd: 'kit', kit: week.kit }, '*');
    const picks = R.topPicks(week.picks, week.events, calendar);
    root.replaceChildren(...[bar(), said && el('p', { class: 'said', role: 'alert', text: said }),
      youreGoing(),
      picks.length > 0 && pickTicket(picks),
      ...theWeek(picks),
      ...rulesCard(),
      kept.length > 0 && onlyYou(),
      el('div', { class: 'foot' }, icon('lock'), el('span', { class: 'sp', text: 'Your calendar, rules and members-only events stay on this laptop. Loopd gets the event pages you open, the room or picture of an open event, what you press, and who you pick under Maybe when you press Send.' }),
        pill('Disconnect', () => visit(week.connect), 'sm'))].filter(Boolean));
    if (typed !== undefined && document.getElementById('rule')) document.getElementById('rule').value = typed;
    if (focus && document.getElementById(focus)) document.getElementById(focus).focus();
    window.scrollTo(0, keep);
  }

  // The side panel brings back a card closed on the page beside it (design D10). Floating, it is on that page already.
  if (!FLOATING) chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => tab?.id && chrome.tabs.sendMessage(tab.id, { kind: 'show' }).catch(() => {})).catch(() => {});
  chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local' && changes[ONLY_YOU]) { kept = changes[ONLY_YOU].newValue || []; if (week) draw(); } if (area === 'local' && changes.token) load(); });
  document.addEventListener('click', event => { if (menu && !event.target.closest('.dd')) { menu = false; draw(); } });
  document.addEventListener('keydown', event => { if (menu && event.key === 'Escape') { menu = false; draw(); } });
  draw();
  load();
})();
