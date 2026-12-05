// Standing rules, free/busy and calendar files, all on the laptop (openspec events-across-cornell, design D8, D12, D13).
// A rule is read by Chrome's built-in model where it is there, else by the plain reading below, and is always shown as
// pills to fix before Save. Rules, the calendar token and the calendar's answer never leave the laptop: nothing here
// talks to Loopd. Plain functions on globalThis, as Chrome loads them, so they can be tested.
(function () {
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const NUMBERS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const PARTS = { morning: ['06:00', '12:00'], afternoon: ['12:00', '17:00'], evening: ['17:00', '23:59'], night: ['18:00', '23:59'], lunch: ['11:00', '14:00'] };
  /** A tag as the rule compares it: lower case, letters and numbers, no plural "s". */
  const key = tag => String(tag).toLowerCase().replace(/^@/, '').replace(/[^a-z0-9]/g, '').replace(/(?<=[a-z0-9]{2})(?<!s)s$/, '');

  /** An empty rule: every day, any time, at least 2, without the calendar. */
  const blank = text => ({ text: String(text || '').trim().slice(0, 200), tags: [], days: [], from: null, to: null, min: 2, free: false });

  /** The plain reading of a typed rule: the pills a form starts from when the built-in model is not there. */
  function parseRule(text, tags) {
    const rule = blank(text), said = ` ${rule.text.toLowerCase().replace(/[‘’]/g, "'")} `;
    for (const [n, day] of DAYS.entries()) if (new RegExp(`\\b${day.slice(0, 3).toLowerCase()}(?:${day.slice(3).toLowerCase()})?s?\\b`).test(said)) rule.days.push(DAYS[n]);
    if (/\bweekends?\b/.test(said)) rule.days.push('Saturday', 'Sunday');
    if (/\bweekdays?\b|\bweeknights?\b/.test(said)) rule.days.push('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday');
    rule.days = DAYS.filter(day => rule.days.includes(day));
    const count = /\b(?:if|when|once)\s+(?:at least\s+)?(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)\s+(?:people\s+|of us\s+|others\s+)?(?:go|going|are in|come|join)\b/.exec(said)
      || /\bat least\s+(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)\b/.exec(said) || /\b(\d{1,2})\+/.exec(said);
    if (count) { const n = NUMBERS[count[1]] ?? Number(count[1]); if (n >= 2 && n <= 50) rule.min = n; }
    rule.free = /\b(?:i'?m|i am)\s+free\b|\bif (?:i'?m )?free\b|\bwhen (?:i'?m )?free\b|\bnot busy\b/.test(said);
    for (const [part, [from, to]] of Object.entries(PARTS)) if (new RegExp(`\\b${part}s?\\b`).test(said)) { rule.from = from; rule.to = to; break; }
    const after = /\bafter\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/.exec(said);
    if (after) { let h = Number(after[1]); if (after[3] === 'pm' && h < 12) h += 12; if (!after[3] && h < 8) h += 12; rule.from = `${String(h).padStart(2, '0')}:${after[2] || '00'}`; rule.to = rule.to || '23:59'; }
    // Tags: the family's tags the rule names, by word or with an @.
    const words = new Set(said.split(/[^a-z0-9@]+/).filter(Boolean).map(key));
    rule.tags = [...new Set((tags || []).filter(tag => words.has(key(tag))))].slice(0, 4);
    return rule;
  }

  /**
   * A rule as its Loopd line (public/demo/mockups-ext-rules.html, B): "@talks · Tue · 7 pm on · 3 go · free", one part
   * per kind. While typing, a part the words did not give asks ("what?", "which days?"); saved, it means any ("anything", "any day").
   */
  const clock = at => { const [h, m] = at.split(':').map(Number); return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`; };
  function lineOf(rule, asking = false) {
    const parts = [rule.tags.length ? { kind: 'topic', text: rule.tags.map(tag => `@${tag}`).join(' ') } : asking ? { kind: 'topic', text: 'what?', miss: true } : { kind: 'topic', text: 'anything' }];
    const days = rule.days, weekend = days.length === 2 && days.includes('Saturday') && days.includes('Sunday'), weekdays = days.length === 5 && !days.includes('Saturday') && !days.includes('Sunday');
    parts.push(!days.length ? (asking ? { kind: 'day', text: 'which days?', miss: true } : { kind: 'day', text: 'any day' }) : { kind: 'day', text: weekend ? 'weekends' : weekdays ? 'weekdays' : days.length === 7 ? 'any day' : days.map(day => day.slice(0, 3)).join(' ') });
    if (rule.from) {
      const named = Object.entries(PARTS).find(([, [from, to]]) => from === rule.from && to === rule.to);
      parts.push({ kind: 'time', text: named ? named[0] : !rule.to || rule.to === '23:59' ? `${clock(rule.from)} on` : `${clock(rule.from)}–${clock(rule.to)}` });
    }
    parts.push({ kind: 'count', text: `${rule.min} go` });
    if (rule.free) parts.push({ kind: 'free', text: 'free' });
    return parts;
  }

  /** The JSON shape the built-in model is held to: tags only from the family's list. */
  function ruleSchema(tags) {
    return {
      type: 'object', additionalProperties: false, required: ['tags', 'days', 'from', 'to', 'min_people', 'only_if_free'],
      properties: {
        tags: { type: 'array', maxItems: 4, items: tags && tags.length ? { type: 'string', enum: tags.slice(0, 300) } : { type: 'string' } },
        days: { type: 'array', items: { type: 'string', enum: DAYS } },
        from: { type: ['string', 'null'], pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' },
        to: { type: ['string', 'null'], pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' },
        min_people: { type: 'integer', minimum: 2, maximum: 50 },
        only_if_free: { type: 'boolean' },
      },
    };
  }
  /** A model's answer checked field by field; any field that fails keeps the plain reading's value. */
  function fromModel(text, raw, tags) {
    const rule = parseRule(text, tags), time = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!raw || typeof raw !== 'object') return rule;
    if (Array.isArray(raw.tags)) { const ok = raw.tags.filter(tag => (tags || []).includes(tag)); if (ok.length || !rule.tags.length) rule.tags = [...new Set(ok)].slice(0, 4); }
    if (Array.isArray(raw.days)) rule.days = DAYS.filter(day => raw.days.includes(day));
    if (raw.from === null || time.test(raw.from)) rule.from = raw.from;
    if (raw.to === null || time.test(raw.to)) rule.to = raw.to;
    if (Number.isInteger(raw.min_people) && raw.min_people >= 2 && raw.min_people <= 50) rule.min = raw.min_people;
    if (typeof raw.only_if_free === 'boolean') rule.free = raw.only_if_free;
    return rule;
  }
  /**
   * Reads a typed rule with Chrome's built-in model (the Prompt API's LanguageModel) held to the JSON shape. Returns the
   * rule and how it was read: 'model', or 'form' when the model is not on this laptop or fails, which is the plain reading.
   */
  async function readRule(text, tags, LM = globalThis.LanguageModel) {
    try {
      if (!LM || (await LM.availability()) !== 'available') return { rule: parseRule(text, tags), by: 'form' };
      const session = await LM.create({ initialPrompts: [{ role: 'system', content: `You turn one student's standing rule about campus events into JSON. Today is ${DAYS[new Date().getDay()]}. Use only tags from the list given. Times are 24-hour "HH:mm". "if N go" is min_people N. "if I'm free" is only_if_free true.` }] });
      try {
        const answer = await session.prompt(`Tags: ${(tags || []).slice(0, 300).join(', ')}\nRule: ${text}`, { responseConstraint: ruleSchema(tags) });
        return { rule: fromModel(text, JSON.parse(answer), tags), by: 'model' };
      } finally { session.destroy?.(); }
    } catch { return { rule: parseRule(text, tags), by: 'form' }; }
  }

  /** An event's weekday and "HH:mm" on its campus's clock. */
  function localOf(event) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: event.tz || 'America/New_York', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(event.startsAt)).map(part => [part.type, part.value]));
    return { day: parts.weekday, time: `${parts.hour}:${parts.minute}` };
  }
  const ENDLESS = 2 * 3600000;
  /** The busy stretches overlapping the event (taken as two hours when it gives no end). */
  function isBusy(event, busy) {
    const start = Date.parse(event.startsAt), end = event.endsAt ? Date.parse(event.endsAt) : start + ENDLESS;
    return (busy || []).some(slot => Date.parse(slot.start) < end && Date.parse(slot.end) > start);
  }
  /**
   * Whether an event matches a rule: one of its tags, on one of its days, inside its hours, and, when the rule asks, at a
   * time the calendar says is free. `busy` is null when the calendar is not connected or did not answer: a rule that asks
   * for free time then matches nothing, since it cannot be checked.
   */
  function matches(rule, event, busy) {
    if (rule.tags.length && !(event.tags || []).some(tag => rule.tags.some(want => key(want) === key(tag)))) return false;
    const at = localOf(event);
    if (rule.days.length && !rule.days.includes(at.day)) return false;
    if (rule.from && at.time < rule.from) return false;
    if (rule.to && at.time > rule.to) return false;
    if (rule.free && (!busy || isBusy(event, busy))) return false;
    return true;
  }
  /** The events matching any rule, each once, with the rule's number for its Go with. Events already pressed are left out. */
  function ruleMatches(rules, events, busy) {
    const found = [];
    for (const event of events) {
      if (event.mine !== null && event.mine !== undefined) continue;
      const rule = (rules || []).find(each => matches(each, event, busy));
      if (rule) found.push({ event, min: rule.min });
    }
    return found;
  }

  /** The picks to show: the candidates in order, those at a busy time left out, three at most. */
  function topPicks(candidates, events, busy, count = 3) {
    const byId = new Map(events.map(event => [event.id, event]));
    return candidates.map(pick => ({ ...pick, event: byId.get(pick.id) })).filter(pick => pick.event && !(busy && isBusy(pick.event, busy))).slice(0, count);
  }

  /** Google's free/busy for the next days, from the extension only. Null on any failure; the token and answer go nowhere else. */
  async function freeBusy(token, from, to, fetchFn = globalThis.fetch) {
    try {
      const response = await fetchFn('https://www.googleapis.com/calendar/v3/freeBusy', { method: 'POST', credentials: 'omit',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), items: [{ id: 'primary' }] }) });
      if (!response.ok) return null;
      const busy = (await response.json())?.calendars?.primary?.busy;
      return Array.isArray(busy) ? busy.filter(slot => slot && typeof slot.start === 'string' && typeof slot.end === 'string') : null;
    } catch { return null; }
  }

  /** A calendar file for an event kept on the laptop (design D13). Null without a start time. */
  function icsFor(item, now = new Date()) {
    if (!item || !item.starts || Number.isNaN(Date.parse(item.starts))) return null;
    const stamp = at => new Date(at).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const text = value => String(value || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n').slice(0, 500);
    const end = item.ends && Date.parse(item.ends) > Date.parse(item.starts) ? item.ends : new Date(Date.parse(item.starts) + ENDLESS).toISOString();
    const where = [item.room, item.address].filter(Boolean).join(', ');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Loopd//Extension//EN', 'BEGIN:VEVENT', `UID:${stamp(item.starts)}-${Math.abs(hash(item.url || item.title))}@loopd.extension`,
      `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(item.starts)}`, `DTEND:${stamp(end)}`, `SUMMARY:${text(item.title || 'Event')}`, ...where ? [`LOCATION:${text(where)}`] : [], ...item.url ? [`URL:${text(item.url)}`] : [],
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  }
  function hash(value) { let h = 0; for (const c of String(value)) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }

  globalThis.LoopdRules = { DAYS, parseRule, lineOf, ruleSchema, fromModel, readRule, matches, ruleMatches, isBusy, topPicks, freeBusy, icsFor, localOf };
})();
