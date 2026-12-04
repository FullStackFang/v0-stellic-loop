// Which pages are one event (openspec loopd-browser-extension, design D2 and the table in design.md). Only the address is
// looked at, except on CampusGroups event pages, where the room, title and time are read (openspec events-across-cornell,
// design D11, D13; the table below). Every other page gets no card and sends nothing. Loopd's server keys the address
// again on its own (lib/campus/ext-page.ts); this table only decides whether to ask.
(function () {
  const LUMA_PAGES = new Set(['discover', 'home', 'calendar', 'calendars', 'user', 'u', 'signin', 'login', 'signup', 'create', 'settings', 'explore', 'pricing', 'about', 'terms', 'privacy', 'help', 'search', 'events', 'map', 'download', 'check-in']);
  const SLUG = /^[A-Za-z0-9][A-Za-z0-9._~%-]{0,199}$/;

  /** Whether this address is a single event page of Luma, Posh, Eventbrite or CampusGroups. */
  function isEventPage(href) {
    let url;
    try { url = new URL(href); } catch { return false; }
    if (url.protocol !== 'https:') return false;
    const host = url.hostname.toLowerCase().replace(/^www\./, ''), parts = url.pathname.split('/').filter(Boolean);
    if (host === 'lu.ma' || host === 'luma.com') return parts.length === 1 && SLUG.test(parts[0]) && !LUMA_PAGES.has(parts[0].toLowerCase());
    if (host === 'posh.vip' || host === 'eventbrite.com') return parts.length === 2 && parts[0] === 'e' && SLUG.test(parts[1]);
    if (/^[a-z0-9-]{1,63}\.campusgroups\.com$/.test(host)) {
      const last = (parts[parts.length - 1] || '').toLowerCase();
      if ((last === 'rsvp' || last === 'rsvp_boot') && parts.length <= 2) return /^\d{1,12}$/.test(url.searchParams.get('id') || '');
      const at = parts.findIndex(part => part.toLowerCase() === 'events');
      return at >= 0 && parts.length === at + 2;
    }
    return false;
  }

  // ---- What is read on a logged-in CampusGroups event page (openspec events-across-cornell, design D11, D13) ----
  // The one table to change when CampusGroups changes its layout. Each part is tried in order; the first with text wins.
  // A public page says "Sign in to ..." where the room would be: that is no room.
  const CAMPUSGROUPS = {
    title: ['h1', 'meta[property="og:title"]'],
    when: ['[itemprop="startDate"]', '.rsvp__event-date', '.event-date', '#event_date', 'time'],
    room: ['[itemprop="location"] [itemprop="name"]', '.rsvp__event-location', '.event-location', '#event_location', '[itemprop="location"]'],
    address: ['[itemprop="address"]', '.rsvp__event-address', '.event-address', '#event_address'],
    // The event's banner (extension 0.3.0). Only a picture served by campusgroups.com is ever taken.
    photo: ['meta[property="og:image"]', '[itemprop="image"]', '.rsvp__event-image img', '.event-image img', '.event-banner img', 'img[class*="banner" i]', 'img[class*="cover" i]', 'main img[src*="upload" i]'],
  };
  /** A label CampusGroups puts before a value ("Location", "Date"), for pages that mark nothing else. */
  const LABELS = { room: /^(location|where|room)\s*:?$/i, when: /^(date|when|date\s*&\s*time|time)\s*:?$/i, address: /^address\s*:?$/i };
  const clean = text => (text || '').replace(/\s+/g, ' ').trim().slice(0, 300);

  function first(doc, selectors) {
    for (const selector of selectors) {
      for (const node of doc.querySelectorAll(selector)) {
        const text = clean(node.tagName === 'META' ? node.getAttribute('content') : node.textContent);
        if (text) return text;
      }
    }
    return '';
  }
  function labelled(doc, label) {
    for (const node of doc.querySelectorAll('dt, th, label, strong, b, h2, h3, h4, span, div')) {
      if (node.children.length || !label.test(clean(node.textContent))) continue;
      const next = node.nextElementSibling || node.parentElement?.nextElementSibling;
      const text = clean(next?.textContent);
      if (text) return text;
    }
    return '';
  }
  /** The first picture the selectors find that campusgroups.com serves over https, as an address; empty when none. */
  function picture(doc, selectors) {
    for (const selector of selectors) {
      for (const node of doc.querySelectorAll(selector)) {
        const raw = node.tagName === 'META' ? node.getAttribute('content') : node.tagName === 'IMG' ? (node.currentSrc || node.getAttribute('src')) : (node.getAttribute('content') || node.getAttribute('src'));
        let url;
        try { url = new URL(raw || '', doc.baseURI); } catch { continue; }
        if (url.protocol === 'https:' && /(^|.)campusgroups.com$/i.test(url.hostname) && url.href.length <= 1000) return url.href;
      }
    }
    return '';
  }
  /** "Thursday, December 11, 2026 6:00 PM - 8:00 PM" to two times on this laptop's clock; null when it cannot tell. */
  function parseWhen(text) {
    const found = /([A-Z][a-z]+\.? \d{1,2},? \d{4})\D{0,20}?(\d{1,2}(?::\d{2})?\s*[AP]\.?M\.?)(?:\s*[-–]\s*(\d{1,2}(?::\d{2})?\s*[AP]\.?M\.?))?/i.exec(text || '');
    if (!found) return null;
    const at = time => { const t = time.replace(/\./g, '').toUpperCase().replace(/^(\d{1,2})\s*([AP]M)$/, '$1:00 $2'); const d = new Date(`${found[1].replace(',', '')} ${t}`); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };
    const starts = at(found[2]);
    if (!starts) return null;
    let ends = found[3] ? at(found[3]) : null;
    if (ends && ends <= starts) ends = null;
    return { starts, ends };
  }
  /** What a logged-in student's CampusGroups event page shows: title, time, room, address and banner. Empty strings when absent. */
  function readCampusGroups(doc) {
    let room = first(doc, CAMPUSGROUPS.room) || labelled(doc, LABELS.room);
    if (/^sign in to /i.test(room)) room = '';
    const whenText = first(doc, CAMPUSGROUPS.when) || labelled(doc, LABELS.when);
    return { title: first(doc, CAMPUSGROUPS.title), whenText, when: parseWhen(whenText), room, address: first(doc, CAMPUSGROUPS.address) || labelled(doc, LABELS.address), photo: picture(doc, CAMPUSGROUPS.photo) };
  }
  /**
   * What the extension does with a CampusGroups page, from Loopd's answer about it (design D11, D13): send the room or the
   * banner an event Loopd lists as open still needs ('room'), keep a members-only or unknown event on the laptop ('keep'), or nothing. Never
   * anything for another site, or for someone not connected.
   */
  function pageAction(answer, href) {
    let host = '';
    try { host = new URL(href).hostname.toLowerCase(); } catch { return 'none'; }
    if (!/\.campusgroups\.com$/.test(host) || !answer || answer.state === 'out' || answer.state === 'not_event' || answer.state === 'refused') return 'none';
    if (answer.listed) return answer.room || answer.photo ? 'room' : 'none';
    return 'keep';
  }

  globalThis.LoopdPages = { isEventPage, readCampusGroups, parseWhen, pageAction, CAMPUSGROUPS };
})();
