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
    if (floatRoot) floatRoot.querySelector('style').textContent = floatStyle();
    // The panel floating over the page says all the card would: the card waits until it folds away.
    if (closed || floatState === 'open' || !answer || answer.state === 'not_event') { remove(); return; }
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

  // ---- The panel floating over the page (public/demo/mockups-ext-float.html, B) ----
  // The toolbar button opens it on these sites (worker.js); its fold button leaves a round Loopd button in the corner.
  // It is panel.html in a frame of the extension's own, so the page can neither read nor style it, and it stays as it
  // was left from page to page: open, folded, or gone.
  const FLOAT = 'float';
  let floatHost = null, floatRoot = null, floatState = null, frame = null;
  function floatStyle() {
    const kit = answer?.kit ?? {}, field = kit.field || 'oklch(96.4% 0.19 117)', ink = kit.ink || 'oklch(25% 0.07 252)', action = kit.action || 'oklch(47.6% 0.13 250)';
    return `:host { all: initial; --field: ${field}; --ink: ${ink}; --action: ${action}; --shade: color-mix(in oklch, var(--field) 72%, var(--action)); }
[hidden] { display: none !important; }
.panel { position: fixed; z-index: 2147483646; top: 14px; right: 22px; bottom: 22px; width: min(392px, calc(100vw - 44px)); border-radius: 22px 22px 22px 6px; overflow: hidden; background: oklch(99.3% 0.004 60); box-shadow: 0 0 0 1.5px var(--ink), 7px 7px 0 var(--shade), 0 30px 60px -30px oklch(20% 0.04 30 / .55); animation: in .45s cubic-bezier(.16, 1, .3, 1); }
.panel iframe { width: 100%; height: 100%; border: 0; display: block; color-scheme: light; }
.bubble { position: fixed; z-index: 2147483646; right: 22px; bottom: 22px; width: 58px; height: 58px; padding: 0; border: 0; border-radius: 50%; display: grid; place-items: center; background: var(--field); box-shadow: 0 0 0 1.5px var(--ink), 3px 3px 0 var(--ink); cursor: pointer; animation: in .35s cubic-bezier(.16, 1, .3, 1); }
.bubble img { width: 30px; height: 30px; display: block; }
.bubble:active { transform: translate(2px, 2px); box-shadow: 0 0 0 1.5px var(--ink); }
@keyframes in { from { opacity: 0; transform: translateX(28px); } }
@media (prefers-reduced-motion: reduce) { .panel, .bubble { animation: none; } }`;
  }
  function drawFloat() {
    if (!floatState) { floatHost?.remove(); floatHost = floatRoot = frame = null; render(); return; }
    if (!floatHost?.isConnected) {
      addFont();
      floatHost = document.createElement('loopd-float');
      floatRoot = floatHost.attachShadow({ mode: 'closed' });
      const panel = document.createElement('div'), bubble = document.createElement('button'), img = document.createElement('img');
      panel.className = 'panel';
      frame = document.createElement('iframe');
      frame.src = chrome.runtime.getURL('panel.html?float');
      frame.title = 'Loopd';
      panel.append(frame);
      bubble.type = 'button'; bubble.className = 'bubble'; bubble.title = 'Open Loopd'; bubble.setAttribute('aria-label', 'Open Loopd');
      img.src = chrome.runtime.getURL('icons/icon-48.png'); img.alt = '';
      bubble.append(img);
      bubble.addEventListener('click', () => setFloat('open'));
      floatRoot.replaceChildren(document.createElement('style'), panel, bubble);
      document.documentElement.append(floatHost);
    }
    floatRoot.querySelector('.panel').hidden = floatState !== 'open';
    floatRoot.querySelector('.bubble').hidden = floatState !== 'folded';
    render();
  }
  function setFloat(state) { floatState = state; chrome.storage.local.set({ [FLOAT]: state ?? '' }).catch(() => {}); drawFloat(); }
  // Only the panel's own frame may fold it: a message from the page itself is not that frame.
  window.addEventListener('message', event => { if (frame && event.source === frame.contentWindow && event.data?.loopd === 'fold') setFloat('folded'); });
  chrome.storage.local.get(FLOAT).then(got => { if (got[FLOAT] === 'open' || got[FLOAT] === 'folded') { floatState = got[FLOAT]; drawFloat(); } }).catch(() => {});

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
  chrome.runtime.onMessage.addListener(message => {
    if (message?.kind === 'show') { closed = false; href = ''; check(); }
    // The toolbar button: open the floating panel, or put it away.
    if (message?.kind === 'float') setFloat(floatState === 'open' ? null : 'open');
  });
})();
