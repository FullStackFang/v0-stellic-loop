// On Luma, Posh, Eventbrite and CampusGroups (openspec loopd-browser-extension, design D2, D5, D10). On a single event
// page it asks the service worker about this page's address, and draws the card in a closed shadow root, so the page
// can neither style it nor read it. The token stays in the service worker. Other pages get nothing and send nothing.
// On a CampusGroups event page (openspec events-across-cornell, design D11, D13) it also reads what the page shows a
// logged-in student: the room is sent only for an event Loopd lists as open to everyone; an event Loopd does not list
// as open is kept on this laptop, for the side panel's "Only you see these", and nothing about it is sent.
(function () {
  const { isEventPage, readCampusGroups, pageAction } = globalThis.LoopdPages, { CSS, draw } = globalThis.LoopdCard;
  let host = null, root = null, href = '', answer = null, closed = false, said = '', busy = false, stepping = false, min = 2;
  // Maybe and Bring someone (openspec im-in-if): what the person is picking, kept here until Send. Nothing of it leaves
  // the page before then, a typed friend's name and email included.
  let ui = null;
  const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]+\.[^\s@<>".]{2,}$/;
  const ONLY_YOU = 'onlyYou', MOST_KEPT = 50;

  function remove() { host?.remove(); host = root = null; }
  /** The app's face, Archivo, from the extension itself: a font is the page's, so it is added once, under a name of its own. */
  let fontAdded = false;
  function addFont() {
    if (fontAdded) return;
    fontAdded = true;
    try { const font = new FontFace('LoopdArchivo', `url(${chrome.runtime.getURL('fonts/Archivo.woff2')})`, { weight: '100 900', stretch: '62% 125%' }); document.fonts.add(font); font.load().catch(() => {}); } catch { /* the card falls back to the system face */ }
  }
  function mount() {
    if (host?.isConnected) return;
    addFont();
    host = document.createElement('loopd-card');
    root = host.attachShadow({ mode: 'closed' });
    document.documentElement.append(host);
  }
  function render() {
    // The panel floating over the page says all the card would: the card waits until it folds away.
    if (closed || globalThis.LoopdFloat.isOpen() || !answer || answer.state === 'not_event') { remove(); return; }
    mount();
    const style = document.createElement('style');
    style.textContent = CSS;
    const on = { in: () => press({ kind: 'in' }), leave: () => press({ kind: 'leave' }), copy, close,
      stepper: () => { stepping = true; render(); }, step: by => { min = Math.min(50, Math.max(2, min + by)); render(); },
      go: n => press({ kind: 'go', listing: answer.go.listing, min: n }), cant: () => press({ kind: 'go', listing: answer.go.listing, cant: true }),
      ...answer.pact ? picking() : {} };
    root.replaceChildren(style, draw(answer, on, { said, busy, stepping, min, ui }));
  }
  /** The buttons of I'm in, Maybe and Can't, and of picking people one at a time. */
  function picking() {
    const set = next => { ui = next && { ...ui, ...next }; said = ''; render(); };
    const deck = async kind => {
      busy = true; render();
      const asked = href, got = await ask({ kind: 'if-list', ...kind === 'in' ? { only: 'maybe' } : {} });
      busy = false;
      if (asked !== href) return;
      if (got.state !== 'people') { said = got.message || 'Loopd could not be reached. Try again.'; render(); return; }
      ui = { view: 'deck', kind, people: got.people, at: 0, picks: [] }; said = ''; render();
    };
    return {
      cant: () => { ui = null; press({ kind: 'cant' }); },
      maybe: () => { if (!answer.pact.off) deck('maybe'); },
      bring: () => deck('in'),
      again: () => set({ view: 'answers' }),
      skip: () => set({ at: ui.at + 1 }),
      pick: () => {
        if (ui.picks.length >= 3) { said = 'Three is the most.'; render(); return; }
        const person = ui.people[ui.at];
        set({ picks: [...ui.picks, { handle: person.handle, first: person.first, photo: person.photo }], at: ui.at + 1 });
      },
      unpick: i => set({ picks: ui.picks.filter((_, at) => at !== i) }),
      typed: () => { if (ui.picks.length >= 3) { said = 'Three is the most.'; render(); } else set({ view: 'typed' }); },
      back: () => set({ view: 'deck' }),
      add: (name, email) => {
        const first = String(name).trim().slice(0, 80), address = String(email).trim();
        if (!first || address.length > 254 || !EMAIL.test(address)) { said = 'Give a first name and an email.'; render(); return; }
        if (ui.picks.some(pick => pick.email && pick.email.toLowerCase() === address.toLowerCase())) { set({ view: 'deck' }); return; }
        set({ view: 'deck', picks: [...ui.picks, { name: first, email: address, first, photo: null }] });
      },
      done: () => { if (ui.picks.length) set({ view: 'send' }); else set(null); },
      change: () => set({ view: 'deck' }),
      send: async () => {
        const names = ui.picks.map(pick => pick.handle ? { handle: pick.handle } : { name: pick.name, email: pick.email });
        await press({ kind: 'if-save', answer: ui.kind, names });
      },
    };
  }
  function ask(message) { return chrome.runtime.sendMessage({ ...message, url: href }).catch(() => ({ state: 'refused', message: 'Loopd could not be reached. Try again.' })); }
  async function look() {
    const asked = href, got = await ask({ kind: 'look' });
    if (asked !== href) return;
    said = got.state === 'refused' ? got.message : '';
    if (got.state !== 'refused') answer = got;
    render();
    campusGroups(asked, got);
    agent(asked, got);
  }
  // As the person's agent on Luma (openspec browser-agent-cross-service, design D3, D4): their own status on this event,
  // and the guests the page shows as hashes that name no one. Only after the consent at Connect, and not again for the
  // same page and state within six hours. Names never leave this page.
  let guestLinks = 0;
  async function agent(asked, got) {
    const luma = globalThis.LoopdLuma;
    if (!luma?.slugOf(asked) || !got || got.state === 'out' || got.state === 'refused' || got.state === 'not_event') return;
    const { consent = null, sent = {} } = await chrome.storage.local.get(['consent', 'sent']);
    // Asked once per page when not known yes: the person may have agreed on Loopd's Connect page since.
    if (consent !== true && (await chrome.runtime.sendMessage({ kind: 'consent' }).catch(() => null))?.consent !== true) return;
    let page = luma.read(document, asked);
    for (let tries = 0; tries < 3 && !page; tries++) { await new Promise(done => setTimeout(done, 700)); if (asked !== href) return; page = luma.read(document, asked); }
    const event = page?.events[0];
    if (!event?.status) return;
    guestLinks = document.querySelectorAll('a[href*="/user/usr-"]').length;
    const codes = event.guestsShown ? await Promise.all(event.guests.map(guest => luma.hash(guest.id))) : [];
    const mark = `${event.status}:${codes.length}`, was = sent[event.link];
    if (was?.mark === mark && Date.now() - was.at < 6 * 3600000) return;
    const { link, title, starts, ends, place, host, status, guestCount } = event;
    const kept = await chrome.runtime.sendMessage({ kind: 'attendance', events: [{ link, title, starts, ends, place, host, status, guests: guestCount }] }).catch(() => null);
    if (kept?.state === 'off') { chrome.storage.local.set({ consent: false }).catch(() => {}); return; }
    if (kept?.state !== 'ok') return;
    if (codes.length) await chrome.runtime.sendMessage({ kind: 'guests', link, codes }).catch(() => null);
    if (page.me) chrome.runtime.sendMessage({ kind: 'self', service: 'luma', h: await luma.hash(page.me) }).catch(() => {});
    const next = Object.fromEntries(Object.entries({ ...sent, [link]: { mark, at: Date.now() } }).sort((a, b) => b[1].at - a[1].at).slice(0, 200));
    chrome.storage.local.set({ sent: next }).catch(() => {});
  }
  // The person opened the full guest list: its rows are read again.
  setInterval(() => { if (answer && globalThis.LoopdLuma?.slugOf(href) && document.querySelectorAll('a[href*="/user/usr-"]').length > guestLinks) agent(href, answer); }, 3000);
  async function press(message) {
    busy = true; render();
    const asked = href, got = await ask(message);
    busy = false;
    if (asked !== href) return;
    if (got.state === 'refused') said = got.message; else { said = ''; answer = got; stepping = false; ui = null; }
    render();
  }
  function copy(link) { navigator.clipboard.writeText(link).then(() => { said = 'Link copied.'; render(); }, () => { said = 'Copy the link from the card.'; render(); }); }
  function close() { closed = true; render(); }

  /** The room and banner an open event still needs go to Loopd; a members-only or unknown event is kept here only. The page may still be drawing. */
  async function campusGroups(asked, got) {
    const act = pageAction(got, asked);
    if (act === 'none') return;
    let seen = readCampusGroups(document);
    const wanted = s => act === 'room' ? (!got.room || s.room) && (!got.photo || s.photo) : s.title;
    for (let tries = 0; tries < 5 && !wanted(seen); tries++) { await new Promise(done => setTimeout(done, 700)); if (asked !== href) return; seen = readCampusGroups(document); }
    if (act === 'room') {
      const room = got.room ? seen.room : '', photo = got.photo ? seen.photo : '';
      if (room || photo) chrome.runtime.sendMessage({ kind: 'place', url: asked, place: room, ...photo ? { photo } : {} }).catch(() => {});
      return;
    }
    if (!seen.title) return;
    const { [ONLY_YOU]: kept = [] } = await chrome.storage.local.get(ONLY_YOU);
    const now = Date.now(), item = { url: asked, title: seen.title, starts: seen.when?.starts ?? null, ends: seen.when?.ends ?? null, whenText: seen.whenText, room: seen.room, address: seen.address, seenAt: new Date(now).toISOString() };
    // Past events are dropped; the newest fifty are kept.
    const fresh = kept.filter(each => each.url !== asked && (!each.starts || Date.parse(each.ends || each.starts) > now - 86400000));
    await chrome.storage.local.set({ [ONLY_YOU]: [item, ...fresh].slice(0, MOST_KEPT) });
  }

  // Loopd floating over the page (float.js): the card waits while it is open, and comes back when it folds away.
  const float = globalThis.LoopdFloat;
  float.onChange(render);
  float.restore();

  /** A new address: a page that swaps itself without a reload gets a fresh look, or loses the card. */
  function check() {
    if (location.href === href) return;
    href = location.href; answer = null; said = ''; closed = false; stepping = false; min = 2; ui = null;
    if (isEventPage(href)) look(); else remove();
  }
  check();
  setInterval(check, 800);
  // Connecting or disconnecting on Loopd's page asks again, so a card drawn before it does not stay signed out.
  chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local' && changes.token) { href = ''; check(); } });
  window.addEventListener('popstate', check);
  // The side panel brings a closed card back (design D10).
  chrome.runtime.onMessage.addListener(message => {
    if (message?.kind === 'show') { closed = false; href = ''; check(); }
    // The toolbar button: open the floating panel, or put it away.
    if (message?.kind === 'float') float.toggle();
  });
})();
