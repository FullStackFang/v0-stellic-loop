// On Luma, Posh, Eventbrite and CampusGroups (openspec loopd-browser-extension, design D2, D5, D10). On a single event
// page it asks the service worker about this page's address, and draws the card in a closed shadow root, so the page
// can neither style it nor read it. The token stays in the service worker. Other pages get nothing and send nothing.
// On a CampusGroups event page (openspec events-across-cornell, design D11, D13) it also reads what the page shows a
// logged-in student: the room is sent only for an event Loopd lists as open to everyone; an event Loopd does not list
// as open is kept on this laptop, for the side panel's "Only you see these", and nothing about it is sent.
(function () {
  const { isEventPage, readCampusGroups, pageAction } = globalThis.LoopdPages, { CSS, draw } = globalThis.LoopdCard;
  let host = null, root = null, href = '', answer = null, closed = false, said = '', busy = false, stepping = false, min = 2;
  const ONLY_YOU = 'onlyYou', MOST_KEPT = 50;

  function remove() { host?.remove(); host = root = null; }
  function mount() {
    if (host?.isConnected) return;
    host = document.createElement('loopd-card');
    root = host.attachShadow({ mode: 'closed' });
    document.documentElement.append(host);
  }
  function render() {
    if (closed || !answer || answer.state === 'not_event') { remove(); return; }
    mount();
    const style = document.createElement('style');
    style.textContent = CSS;
    const on = { in: () => press({ kind: 'in' }), leave: () => press({ kind: 'leave' }), copy, close,
      stepper: () => { stepping = true; render(); }, step: by => { min = Math.min(50, Math.max(2, min + by)); render(); },
      go: n => press({ kind: 'go', listing: answer.go.listing, min: n }), cant: () => press({ kind: 'go', listing: answer.go.listing, cant: true }) };
    root.replaceChildren(style, draw(answer, on, { said, busy, stepping, min }));
  }
  function ask(message) { return chrome.runtime.sendMessage({ ...message, url: href }).catch(() => ({ state: 'refused', message: 'Loopd could not be reached. Try again.' })); }
  async function look() {
    const asked = href, got = await ask({ kind: 'look' });
    if (asked !== href) return;
    said = got.state === 'refused' ? got.message : '';
    if (got.state !== 'refused') answer = got;
    render();
    campusGroups(asked, got);
  }
  async function press(message) {
    busy = true; render();
    const asked = href, got = await ask(message);
    busy = false;
    if (asked !== href) return;
    if (got.state === 'refused') said = got.message; else { said = ''; answer = got; stepping = false; }
    render();
  }
  function copy(link) { navigator.clipboard.writeText(link).then(() => { said = 'Link copied.'; render(); }, () => { said = 'Copy the link from the card.'; render(); }); }
  function close() { closed = true; render(); }

  /** The room for an open event goes to Loopd; a members-only or unknown event is kept here only. The page may still be drawing. */
  async function campusGroups(asked, got) {
    const act = pageAction(got, asked);
    if (act === 'none') return;
    let seen = readCampusGroups(document);
    for (let tries = 0; tries < 5 && !(act === 'room' ? seen.room : seen.title); tries++) { await new Promise(done => setTimeout(done, 700)); if (asked !== href) return; seen = readCampusGroups(document); }
    if (act === 'room') { if (seen.room) chrome.runtime.sendMessage({ kind: 'place', url: asked, place: seen.room }).catch(() => {}); return; }
    if (!seen.title) return;
    const { [ONLY_YOU]: kept = [] } = await chrome.storage.local.get(ONLY_YOU);
    const now = Date.now(), item = { url: asked, title: seen.title, starts: seen.when?.starts ?? null, ends: seen.when?.ends ?? null, whenText: seen.whenText, room: seen.room, address: seen.address, seenAt: new Date(now).toISOString() };
    // Past events are dropped; the newest fifty are kept.
    const fresh = kept.filter(each => each.url !== asked && (!each.starts || Date.parse(each.ends || each.starts) > now - 86400000));
    await chrome.storage.local.set({ [ONLY_YOU]: [item, ...fresh].slice(0, MOST_KEPT) });
  }

  /** A new address: a page that swaps itself without a reload gets a fresh look, or loses the card. */
  function check() {
    if (location.href === href) return;
    href = location.href; answer = null; said = ''; closed = false; stepping = false; min = 2;
    if (isEventPage(href)) look(); else remove();
  }
  check();
  setInterval(check, 800);
  window.addEventListener('popstate', check);
  // The side panel brings a closed card back (design D10).
  chrome.runtime.onMessage.addListener(message => { if (message?.kind === 'show') { closed = false; href = ''; check(); } });
})();
