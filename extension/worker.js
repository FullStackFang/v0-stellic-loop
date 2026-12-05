// The service worker (openspec loopd-browser-extension, design D4, D5, D8; openspec events-across-cornell, design D9,
// D11, D12, D14). It keeps the token in the extension's own storage, which no page can read, and makes every call to
// Loopd. What it sends is only what D14 lists: an event page's address, a room and a campusgroups.com picture for an event open to everyone, Go with,
// Can't and Not for me, and rule-match ids. Loopd is reached at the address the token came from.
// The store copy talks to Loopd; a copy loaded from the folder (no update_url) to the Loopd running on this laptop, until
// a Connect page hands it a token, which sets the address it came from.
const LOOPD = 'update_url' in chrome.runtime.getManifest() ? 'https://www.getloopdin.social' : 'http://localhost:3000';
/** Loopd addresses the token may come from: the manifest's host permissions. */
const ALLOWED = ['https://www.getloopdin.social', 'https://getloopdin.social', 'http://localhost:3000'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FAILED = { state: 'refused', message: 'Loopd could not be reached. Try again.' };

async function held() {
  const { token = null, base = LOOPD } = await chrome.storage.local.get(['token', 'base']);
  return { token, base: ALLOWED.includes(base) ? base : LOOPD };
}

async function call(path, body) {
  const { token, base } = await held();
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  const response = body === undefined
    ? await fetch(`${base}${path}`, { headers, credentials: 'omit', cache: 'no-store' })
    : await fetch(`${base}${path}`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit' });
  return response.json();
}

/** Only these fields, of these shapes, ever leave for Loopd. */
function outgoing(message) {
  const listing = typeof message.listing === 'string' && UUID.test(message.listing) ? message.listing : null;
  const url = typeof message.url === 'string' ? message.url.slice(0, 4000) : undefined;
  switch (message.kind) {
    case 'look': return url ? ['/api/ext/event?url=' + encodeURIComponent(url), undefined] : null;
    case 'in': case 'leave': return url ? [`/api/ext/${message.kind}`, { url }] : null;
    case 'week': return ['/api/ext/week', undefined];
    case 'go': {
      if (!listing) return null;
      const min = Number.isInteger(message.min) && message.min >= 2 && message.min <= 50 ? message.min : null;
      return ['/api/ext/go', { listing, ...message.cant === true ? { cant: true } : { min }, ...url ? { url } : {} }];
    }
    case 'place': {
      const place = typeof message.place === 'string' ? message.place.trim().slice(0, 300) : '';
      let photo = '';
      try { const at = new URL(message.photo); if (at.protocol === 'https:' && /(^|.)campusgroups.com$/i.test(at.hostname) && at.href.length <= 1000) photo = at.href; } catch { photo = ''; }
      return url && (place || photo) ? ['/api/ext/place', { url, place, ...photo ? { photo } : {} }] : null;
    }
    case 'hide': return listing ? ['/api/ext/hide', { listing }] : null;
    case 'rule-match': return listing ? ['/api/ext/rule-match', { listing, tapped: message.tapped === true }] : null;
    default: return null;
  }
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const from = sender.url ? new URL(sender.url).origin : '';
  if (message?.kind === 'connect') {
    // Only Loopd's own connect page hands over a token.
    if (!ALLOWED.includes(from) || from !== message.base || typeof message.token !== 'string') { reply(false); return false; }
    chrome.storage.local.set({ token: message.token, base: from }).then(() => reply(true), () => reply(false));
    return true;
  }
  if (message?.kind === 'forget') {
    if (ALLOWED.includes(from)) chrome.storage.local.remove(['token']);
    return false;
  }
  // Only the extension's own pages and its content scripts may ask. A room comes only from a CampusGroups page.
  if (sender.id !== chrome.runtime.id) return false;
  if (message?.kind === 'place' && !/^https:\/\/[a-z0-9-]+\.campusgroups\.com$/.test(from)) return false;
  if (message?.kind === 'connected') { held().then(({ token, base }) => reply({ connected: !!token, base }), () => reply({ connected: false, base: LOOPD })); return true; }
  // The calendar token is asked for here and handed only to the side panel, which calls Google itself (design D8).
  if (message?.kind === 'calendar' && from === `chrome-extension://${chrome.runtime.id}`) {
    chrome.identity.getAuthToken({ interactive: !!message.interactive, scopes: ['https://www.googleapis.com/auth/calendar.freebusy'] })
      .then(got => reply({ token: typeof got === 'string' ? got : got?.token ?? null }), () => reply({ token: null }));
    return true;
  }
  const send = message ? outgoing(message) : null;
  if (!send) return false;
  call(...send).then(reply, () => reply(FAILED));
  return true;
});

// The toolbar button (public/demo/mockups-ext-float.html, B) floats Loopd over the page, and pressed again puts it away.
// On an event site the content script there draws it; on any other web page float.js is added to that tab only then,
// which the press itself allows (activeTab). Where Chrome lets no extension draw (its own pages, the Web Store), the
// button opens Chrome's side panel instead (design D9).
const EVENT_SITES = /^https:\/\/(lu\.ma|luma\.com|posh\.vip|(www\.)?eventbrite\.com|[a-z0-9-]+\.campusgroups\.com)\//;
chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
const CLOSED_TO_EXTENSIONS = /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)/;
chrome.action.onClicked.addListener(tab => {
  if (tab.id === undefined) return;
  const url = tab.url || '';
  if (!/^https?:\/\//.test(url) || CLOSED_TO_EXTENSIONS.test(url)) { chrome.sidePanel.open({ tabId: tab.id }).catch(() => {}); return; }
  // A page with no float.js yet (any other site, or an event page opened before the extension was added) gets it now.
  const add = () => chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['float.js'] })
    .then(() => chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => globalThis.LoopdFloat.toggle() }))
    .catch(() => {});
  if (EVENT_SITES.test(url)) chrome.tabs.sendMessage(tab.id, { kind: 'float' }).catch(add);
  else add();
});
