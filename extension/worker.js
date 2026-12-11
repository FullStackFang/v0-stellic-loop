// The service worker (openspec loopd-browser-extension, design D4, D5, D8; openspec events-across-cornell, design D9,
// D11, D12, D14). It keeps the token in the extension's own storage, which no page can read, and makes every call to
// Loopd. What it sends is only what D14 lists: an event page's address, a room and a campusgroups.com picture for an event open to everyone, Go with,
// Can't and Not for me, and rule-match ids; and (openspec im-in-if) the people picked under Maybe, a friend's typed first
// name and email among them, only when Send is pressed. Loopd is reached at the address the token came from.
// The store copy talks to Loopd; a copy loaded from the folder (no update_url) to the Loopd running on this laptop, until
// a Connect page hands it a token, which sets the address it came from.
const LOOPD = 'update_url' in chrome.runtime.getManifest() ? 'https://www.getloopdin.social' : 'http://localhost:3000';
// As the person's agent (openspec browser-agent-cross-service, design D4) it also sends, from Luma pages and only after
// the consent at Connect, the person's own events there and a hash of each guest's Luma id: never a name.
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

const HASH = /^[0-9a-f]{64}$/, LUMA_EVENT = /^https:\/\/luma\.com\/[A-Za-z0-9][A-Za-z0-9._~%-]{0,199}$/;
const STATUSES = ['going', 'waitlist', 'hosting', 'interested', 'cancelled'];
const line = (value, most) => typeof value === 'string' && value.trim() ? value.trim().slice(0, most) : null;
const time = value => typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : null;
/** One of the person's own events: only these fields. No guest's name, picture or profile link has a place here. */
function ownEvent(event) {
  if (!event || typeof event !== 'object' || typeof event.link !== 'string' || !LUMA_EVENT.test(event.link) || !STATUSES.includes(event.status)) return null;
  const title = line(event.title, 200), starts = time(event.starts);
  if (!title || !starts) return null;
  const guests = Number.isInteger(event.guests) && event.guests >= 0 && event.guests <= 100000 ? event.guests : null;
  return { link: event.link, title, starts, ends: time(event.ends), place: line(event.place, 300), host: line(event.host, 200), status: event.status, guests };
}
const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]+\.[^\s@<>".]{2,}$/;
/** A person picked under Maybe (openspec im-in-if, design D10): Loopd's own handle, or a friend's first name and email, typed. */
function named(each) {
  if (!each || typeof each !== 'object') return null;
  if (typeof each.handle === 'string' && each.handle.length <= 400) return { handle: each.handle };
  const name = line(each.name, 80), email = typeof each.email === 'string' ? each.email.trim() : '';
  return name && typeof each.name === 'string' && each.name.trim().length <= 80 && email.length <= 254 && EMAIL.test(email) ? { name, email } : null;
}
/** Only these fields, of these shapes, ever leave for Loopd. */
function outgoing(message) {
  const listing = typeof message.listing === 'string' && UUID.test(message.listing) ? message.listing : null;
  const url = typeof message.url === 'string' ? message.url.slice(0, 4000) : undefined;
  switch (message.kind) {
    case 'look': return url ? ['/api/ext/event?url=' + encodeURIComponent(url), undefined] : null;
    case 'in': case 'leave': return url ? [`/api/ext/${message.kind}`, { url }] : null;
    // I'm in, Maybe and Can't (openspec im-in-if): the people to offer, the picks once Send is pressed, and Can't.
    case 'if-list': return url ? [`/api/ext/if?url=${encodeURIComponent(url)}${message.only === 'maybe' ? '&only=maybe' : ''}`, undefined] : null;
    case 'if-save': {
      const names = Array.isArray(message.names) && message.names.length <= 3 ? message.names.map(named) : [];
      return url && names.length && names.every(Boolean) ? ['/api/ext/if', { url, answer: message.answer === 'in' ? 'in' : 'maybe', names }] : null;
    }
    case 'cant': return url ? ['/api/ext/if', { url, cant: true }] : null;
    case 'week': return ['/api/ext/week', undefined];
    case 'consent': return ['/api/ext/consent', undefined];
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
    // The person's own events and the guests a page showed, as hashes (openspec browser-agent-cross-service, design D4).
    case 'attendance': {
      const events = Array.isArray(message.events) ? message.events.slice(0, 50).map(ownEvent).filter(Boolean) : [];
      return events.length ? ['/api/ext/attendance', { events }] : null;
    }
    case 'guests': {
      const codes = Array.isArray(message.codes) ? message.codes.filter(code => typeof code === 'string' && HASH.test(code)).slice(0, 500) : [];
      return typeof message.link === 'string' && LUMA_EVENT.test(message.link) && codes.length ? ['/api/ext/guests', { link: message.link, codes }] : null;
    }
    case 'self': return message.service === 'luma' && typeof message.h === 'string' && HASH.test(message.h) ? ['/api/ext/self', { service: 'luma', h: message.h }] : null;
    case 'unshare': return listing ? ['/api/ext/unshare', { listing }] : null;
    case 'went': return listing ? ['/api/ext/went', { listing }] : null;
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
  // The person's events and guests come only from a Luma page.
  if (['attendance', 'guests', 'self'].includes(message?.kind) && !/^https:\/\/(lu\.ma|luma\.com)$/.test(from)) return false;
  if (message?.kind === 'connected') { held().then(({ token, base }) => reply({ connected: !!token, base }), () => reply({ connected: false, base: LOOPD })); return true; }
  // The calendar token is asked for here and handed only to the side panel, which calls Google itself (design D8).
  if (message?.kind === 'calendar' && from === `chrome-extension://${chrome.runtime.id}`) {
    chrome.identity.getAuthToken({ interactive: !!message.interactive, scopes: ['https://www.googleapis.com/auth/calendar.freebusy'] })
      .then(got => reply({ token: typeof got === 'string' ? got : got?.token ?? null }), () => reply({ token: null }));
    return true;
  }
  const send = message ? outgoing(message) : null;
  if (!send) return false;
  call(...send).then(got => {
    // The week says whether the person agreed to the words at Connect: the Luma reader sends nothing without it.
    if (message.kind === 'week' || message.kind === 'consent') chrome.storage.local.set({ consent: (got?.state === 'week' || got?.state === 'ok') && got.consent === true }).catch(() => {});
    reply(got);
  }, () => reply(FAILED));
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
