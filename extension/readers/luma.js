// The Luma reader (openspec browser-agent-cross-service, design D3). It turns a Luma event page into the one shape every
// reader returns: the event, the person's own status, and the guests the page shows, each with Luma's stable profile id
// (`usr-…`). It reads the page's own data (`__NEXT_DATA__`) and, when the person has the guest list open, its profile
// links. Only `luma.hash` and the event go anywhere, and only through content.js and worker.js: names, pictures and
// handles stay here. A hidden guest list is not read at all. Anything missing that it needs: it returns null.
(function () {
  const SLUG = /^[A-Za-z0-9][A-Za-z0-9._~%-]{0,199}$/;
  const USER = /^usr-[A-Za-z0-9]{6,40}$/;
  // Luma's own words for a guest's state, to the reader's. Unknown words: no status (nothing is sent for the event).
  const STATUS = { approved: 'going', going: 'going', checked_in: 'going', waitlist: 'waitlist', pending_approval: 'waitlist', invited: 'interested', declined: 'cancelled', cancelled: 'cancelled' };

  /** The event slug of a Luma event address, or null. */
  function slugOf(href) {
    let url;
    try { url = new URL(href); } catch { return null; }
    const host = url.hostname.toLowerCase().replace(/^www\./, ''), parts = url.pathname.split('/').filter(Boolean);
    if (url.protocol !== 'https:' || (host !== 'lu.ma' && host !== 'luma.com') || parts.length !== 1 || !SLUG.test(parts[0])) return null;
    return globalThis.LoopdPages?.isEventPage(href) === false ? null : parts[0];
  }
  const text = (value, most) => typeof value === 'string' && value.trim() ? value.trim().slice(0, most) : null;
  const when = value => { const at = typeof value === 'string' ? new Date(value) : null; return at && !Number.isNaN(at.getTime()) ? at.toISOString() : null; };

  /**
   * The page as the one shape, or null. `doc`: the page's document; `href`: its address. The data must be this page's own
   * (Luma swaps pages without reloading, and the data stays the first page's).
   */
  function read(doc, href) {
    const slug = slugOf(href);
    if (!slug) return null;
    let data;
    try { data = JSON.parse(doc.getElementById('__NEXT_DATA__')?.textContent || 'null')?.props?.pageProps?.initialData?.data; } catch { return null; }
    const event = data?.event;
    if (!event || typeof event.url !== 'string' || event.url.toLowerCase() !== slug.toLowerCase()) return null;
    const title = text(event.name, 200), starts = when(event.start_at);
    if (!title || !starts) return null;
    const place = text(event.geo_address_info?.address, 300) || text(event.geo_address_info?.city_state, 300);
    const approval = data.guest_data?.approval_status;
    const hostIds = new Set((Array.isArray(data.hosts) ? data.hosts : []).map(each => each?.api_id).filter(id => typeof id === 'string'));
    const me = typeof data.user?.api_id === 'string' && USER.test(data.user.api_id) ? data.user.api_id : null;
    const status = me && hostIds.has(me) ? 'hosting' : STATUS[approval] ?? null;
    const shown = event.show_guest_list === true;
    const guests = new Map();
    if (shown) {
      for (const each of [...(Array.isArray(data.hosts) ? data.hosts : []), ...(Array.isArray(data.featured_guests) ? data.featured_guests : [])])
        if (typeof each?.api_id === 'string' && USER.test(each.api_id)) guests.set(each.api_id, text(each.name, 100));
      // The full list, when the person has it open: rows link to /user/usr-….
      for (const link of doc.querySelectorAll('a[href*="/user/usr-"]')) {
        const id = /\/user\/(usr-[A-Za-z0-9]{6,40})/.exec(link.getAttribute('href') || '')?.[1];
        if (id && !guests.has(id)) guests.set(id, text(link.textContent, 100));
      }
    }
    return {
      kind: 'event',
      events: [{
        link: `https://luma.com/${slug}`, title, starts, ends: when(event.end_at), place, host: text(data.calendar?.name, 200), status,
        guestsShown: shown, guestCount: Number.isInteger(data.guest_count) ? data.guest_count : null,
        guests: [...guests].map(([id, name]) => ({ id, name })),
      }],
      me,
    };
  }

  /** What the server is sent for a guest or for the person: SHA-256 of "luma:<id>", in hex. The id itself never leaves. */
  async function hash(id) {
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`luma:${id}`)));
    return [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  globalThis.LoopdLuma = { slugOf, read, hash, STATUS };
})();
