(function () {
  // Days from today, so the panel's seven days always hold them.
  const base = new Date(); base.setHours(0, 0, 0, 0);
  const at = (d, h, m = 0) => new Date(base.getTime() + (d - 7) * 86400000 + (h * 60 + m) * 60000).toISOString();
  const U = id => `https://images.unsplash.com/photo-${id}?w=720&h=420&fit=crop&auto=format&q=70`;
  const f = (n, first) => ({ first, photo: `/animals/${String(n).padStart(2, '0')}.webp` });
  const ev = (id, school, title, d, h, place, guess, tags, would, faces, known, extra = {}) => ({ id, school, title, startsAt: at(d, h), endsAt: null, tz: 'America/New_York', host: null, photo: null,
    place: place && { name: place, guess }, link: { href: '#', source: 'CampusGroups' }, tags, would, faces, known, mine: null, going: false, ...extra });
  const I = { slug: 'cornell', name: 'Ithaca' }, T = { slug: 'cornell-tech', name: 'Cornell Tech' }, W = { slug: 'weill-cornell', name: 'Weill' };
  const events = [
    ev('e1', I, 'Founders Night: pitch practice', 8, 18, 'Gates Hall G01', false, ['startups', 'talks'], 6, [f(3, 'Priya'), f(7, 'Sam'), f(12, 'Dev')], 'Priya', { mine: 3, photo: U('1540575467063-178a50c2df87') }),
    ev('e2', T, 'Rooftop board games', 9, 19, 'Tata Innovation Center', true, ['games'], 4, [f(5, 'Noor'), f(9, 'Bea')], 'Noor', { photo: U('1610890716171-6b1bb98ffd09') }),
    ev('e3', I, 'Climbing at Lindseth Wall', 10, 17, 'Bartels Hall', false, ['climbing'], 3, [f(14, 'Ana'), f(2, 'Leo')], null, { photo: U('1564769662533-4f00a87b4056'), going: true, mine: 2 }),
    ev('e4', W, 'Global health speaker series', 10, 12, 'Weill Auditorium', false, ['talks', 'health'], 2, [f(21, 'Kai')], null, { host: 'Weill Global Health' }),
    ev('e5', I, 'Late-night ramen run', 11, 21, 'Collegetown', true, ['food'], 5, [f(18, 'Mia'), f(25, 'Ola'), f(30, 'Jo')], 'Mia', { photo: U('1569718212165-3a8278d5f624') }),
  ];
  const week = { state: 'week', school: 'Cornell', kit: { field: 'oklch(82% 0.12 38)', ink: 'oklch(24% 0.035 30)', action: 'oklch(48.5% 0.185 27)' },
    schools: [I, T, W], tags: ['startups', 'talks', 'games', 'climbing', 'food', 'health'], events,
    picks: [{ id: 'e2', why: 'You keep @games' }, { id: 'e5', why: 'Mia and Ola are in' }, { id: 'e3', why: 'Like what you went to: @climbing' }], connect: '#' };
  const store = { rules: [{ text: '', tags: ['talks'], days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday'], from: '17:00', to: '23:59', min: 3, free: true }], ruleReported: ['e1'], calendar: true, onlyYou: [] };
  window.chrome = { runtime: { sendMessage: async m => m.kind === 'week' ? week : m.kind === 'calendar' ? { token: 'x' } : { state: 'ok' }, onMessage: { addListener() {} } },
    storage: { local: { get: async () => store, set: async () => {} }, onChanged: { addListener() {} } }, tabs: { query: async () => [], update: async () => {} } };
  window.fetch = async () => new Response(JSON.stringify({ calendars: { primary: { busy: [] } } }));
})();
