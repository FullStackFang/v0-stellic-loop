(function () {
  const at = (d, h, m = 0) => new Date(Date.UTC(2026, 11, d, h + 5, m)).toISOString();
  const f = (n, first) => ({ first, photo: `/animals/${String(n).padStart(2, '0')}.png` });
  const ev = (id, school, title, d, h, place, guess, tags, would, faces, known, extra = {}) => ({ id, school, title, startsAt: at(d, h), endsAt: null, tz: 'America/New_York', host: null,
    place: place && { name: place, guess }, link: { href: '#', source: 'CampusGroups' }, tags, would, faces, known, mine: null, going: false, ...extra });
  const I = { slug: 'cornell', name: 'Ithaca' }, T = { slug: 'cornell-tech', name: 'Cornell Tech' }, W = { slug: 'weill-cornell', name: 'Weill' };
  const events = [
    ev('e1', I, 'Founders Night: pitch practice', 8, 18, 'Gates Hall G01', false, ['startups', 'talks'], 6, [f(3, 'Priya'), f(7, 'Sam'), f(12, 'Dev')], 'Priya', { mine: 3 }),
    ev('e2', T, 'Rooftop board games', 9, 19, 'Tata Innovation Center', true, ['games'], 4, [f(5, 'Noor'), f(9, 'Bea')], 'Noor'),
    ev('e3', I, 'Climbing at Lindseth Wall', 10, 17, 'Bartels Hall', false, ['climbing'], 3, [f(14, 'Ana'), f(2, 'Leo')], null),
    ev('e4', W, 'Global health speaker series', 10, 12, 'Weill Auditorium', false, ['talks', 'health'], 2, [f(21, 'Kai')], null),
    ev('e5', I, 'Late-night ramen run', 11, 21, 'Collegetown', true, ['food'], 5, [f(18, 'Mia'), f(25, 'Ola'), f(30, 'Jo')], 'Mia'),
  ];
  const week = { state: 'week', school: 'Cornell', kit: { field: 'oklch(82% 0.12 38)', ink: 'oklch(24% 0.035 30)', action: 'oklch(48.5% 0.185 27)' },
    schools: [I, T, W], tags: ['startups', 'talks', 'games', 'climbing', 'food', 'health'], events,
    picks: [{ id: 'e2', why: 'You keep @games' }, { id: 'e5', why: 'Mia and Ola are in' }, { id: 'e3', why: 'Like what you went to: @climbing' }], connect: '#' };
  const store = { rules: [{ text: '', tags: ['talks'], days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday'], from: '17:00', to: '23:59', min: 3, free: true }], ruleReported: ['e1'], calendar: true, onlyYou: [] };
  window.chrome = { runtime: { sendMessage: async m => m.kind === 'week' ? week : m.kind === 'calendar' ? { token: 'x' } : { state: 'ok' }, onMessage: { addListener() {} } },
    storage: { local: { get: async () => store, set: async () => {} }, onChanged: { addListener() {} } }, tabs: { query: async () => [], update: async () => {} } };
  window.fetch = async () => new Response(JSON.stringify({ calendars: { primary: { busy: [] } } }));
})();
