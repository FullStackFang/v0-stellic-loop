// The Loopd card (openspec loopd-browser-extension, design D7, D9; look: public/demo/mockups-ext-panel.html, the card on an
// event page): the app's ticket, its face holding the headline and its stub the people and the buttons.
// It draws what Loopd answered and nothing else. Every text is set as text, never as markup. Every control is a pill.
(function () {
  const CSS = `
:host { all: initial; }
.card { position: fixed; z-index: 2147483647; right: 16px; top: 16px; box-sizing: border-box; width: 300px; --cut: 10px; --paper: oklch(99.3% 0.004 60);
  --stub: color-mix(in oklch, var(--field) 32%, var(--paper)); --shadow: color-mix(in oklch, var(--field) 72%, var(--action)); --mute: color-mix(in oklch, var(--ink) 70%, white);
  font: 14px/1.38 LoopdArchivo, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; letter-spacing: -0.012em; font-variant-numeric: tabular-nums; color: var(--ink);
  -webkit-font-smoothing: antialiased; filter: drop-shadow(0 0 .7px var(--ink)) drop-shadow(0 0 .7px var(--ink)) drop-shadow(4px 4px 0 var(--shadow)); }
.card * { box-sizing: border-box; margin: 0; }
.face, .stub { display: grid; gap: 10px; }
/* The ticket: the paper face, a dashed tear, and the stub in the school's colour (app/c/campus.css, .cs-ev). */
.face { padding: 12px 12px 14px; border-radius: 22px 22px 0 0; background: var(--paper);
  mask: radial-gradient(circle var(--cut) at 0 100%, #0000 calc(var(--cut) - .5px), #000 var(--cut)), radial-gradient(circle var(--cut) at 100% 100%, #0000 calc(var(--cut) - .5px), #000 var(--cut)); mask-composite: intersect; }
.stub { position: relative; padding: 13px 12px 13px; border-radius: 0 0 22px 6px; background: var(--stub);
  mask: radial-gradient(circle var(--cut) at 0 0, #0000 calc(var(--cut) - .5px), #000 var(--cut)), radial-gradient(circle var(--cut) at 100% 0, #0000 calc(var(--cut) - .5px), #000 var(--cut)); mask-composite: intersect; }
.stub::before { content: ""; position: absolute; top: -1px; left: 16px; right: 16px; border-top: 2px dashed color-mix(in oklch, var(--ink) 55%, transparent); }
.top { display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 720; font-stretch: 112%; letter-spacing: -0.045em; }
.top svg { --lime: var(--action); flex: none; width: 30px; height: 30px; padding: 3px; border-radius: 9px 9px 9px 3px; background: var(--paper); box-shadow: 0 0 0 1.5px var(--ink), 2px 2px 0 var(--ink); }
.top .sp { flex: 1; }
.big { font-size: 18px; font-weight: 660; line-height: 1.16; letter-spacing: -0.032em; }
.line { display: flex; align-items: center; gap: 8px; font-size: 13px; line-height: 1.3; color: var(--mute); }
.line b { color: var(--ink); font-weight: 660; }
.strip { padding: 8px 11px; border-radius: 12px 12px 12px 3px; font-size: 12.5px; font-weight: 640; line-height: 1.3; background: var(--field); }
.seats { display: inline-flex; flex: none; padding-left: 5px; }
.seat { flex: none; display: grid; place-items: center; width: 28px; height: 28px; margin-left: -5px; border-radius: 50%; overflow: hidden;
  font-size: 10.5px; font-weight: 720; background: var(--field); box-shadow: 0 0 0 2px var(--stub); }
.seat img { width: 100%; height: 100%; object-fit: cover; display: block; }
.two { display: flex; gap: 6px; } .two > * { flex: 1; }
.btn { display: inline-flex; align-items: center; justify-content: center; height: 36px; padding: 0 14px; border: 0; border-radius: 99px; cursor: pointer;
  font: inherit; font-size: 13.5px; font-weight: 600; white-space: nowrap; text-decoration: none; color: var(--paper); background: var(--action);
  box-shadow: inset 0 0 0 1.5px var(--ink), 2px 2px 0 var(--ink); transition: transform .15s; }
.btn:active { transform: translate(2px, 2px); box-shadow: inset 0 0 0 1.5px var(--ink); }
.btn.plain { color: var(--ink); background: var(--paper); box-shadow: inset 0 0 0 1.5px var(--ink); }
.btn.plain:active { transform: none; background: var(--ink); color: var(--field); }
.btn.sm { height: 28px; padding: 0 11px; font-size: 12.5px; }
.btn:disabled { opacity: .6; cursor: default; }
.btn:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
.link { display: flex; align-items: center; gap: 6px; padding: 4px 4px 4px 12px; border-radius: 99px; font-size: 12px; background: var(--paper); box-shadow: inset 0 0 0 1.5px var(--ink); }
.link span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.said { padding: 8px 11px; border-radius: 12px 12px 12px 3px; font-size: 12.5px; color: var(--paper); background: var(--ink); }
.step { display: flex; align-items: center; gap: 6px; padding: 4px 4px 4px 12px; border-radius: 99px; font-size: 13px; font-weight: 600; background: var(--paper); box-shadow: inset 0 0 0 1.5px var(--ink); }
.step b { min-width: 2ch; text-align: center; font-size: 15px; font-weight: 720; } .step span { flex: 1; }
.step .btn.sm { width: 26px; height: 26px; padding: 0; }
`;
  const LOOP = { field: 'oklch(96.4% 0.19 117)', ink: 'oklch(25% 0.07 252)', action: 'oklch(47.6% 0.13 250)' };

  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'text') node.textContent = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value);
    }
    for (const child of children.flat()) if (child) node.append(child);
    return node;
  }
  // The woven mark, as the app's top bar draws it (components/campus/top-bar.tsx, Rings): three rings, each passing under the next.
  const rings = () => {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), defs = document.createElementNS(ns, 'defs'), id = 'loopd-m' + Math.random().toString(36).slice(2, 8);
    const at = [[29, 35], [14.5, 60], [43.5, 60]], ring = ([x, y]) => `M${x} ${y}a21 21 0 1 0 42 0a21 21 0 1 0 -42 0`;
    svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('fill', 'none'); svg.setAttribute('aria-hidden', 'true'); svg.append(defs);
    at.forEach((spot, i) => {
      const over = at[(i + 2) % 3], mask = document.createElementNS(ns, 'mask'), rect = document.createElementNS(ns, 'rect'), cut = document.createElementNS(ns, 'path');
      mask.setAttribute('id', id + i); mask.setAttribute('maskUnits', 'userSpaceOnUse'); for (const [k, v] of [['x', 0], ['y', 0], ['width', 100], ['height', 100]]) mask.setAttribute(k, v);
      rect.setAttribute('width', 100); rect.setAttribute('height', 100); rect.setAttribute('fill', 'white');
      cut.setAttribute('d', ring(over)); cut.setAttribute('stroke', 'black'); cut.setAttribute('stroke-width', 17.1);
      mask.append(rect, cut); defs.append(mask);
      const g = document.createElementNS(ns, 'g'), line = document.createElementNS(ns, 'path');
      g.setAttribute('mask', `url(#${id}${i})`); line.setAttribute('d', ring(spot)); line.setAttribute('stroke', i === 0 ? 'var(--lime)' : 'currentColor'); line.setAttribute('stroke-width', 9);
      g.append(line); svg.append(g);
    });
    return svg;
  };
  const list = names => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  const seat = face => el('span', { class: 'seat' }, el('img', { src: face.photo, alt: face.first }));
  const count = n => el('span', { class: 'seat', 'aria-hidden': 'true', text: String(n) });
  const open = (href, text, plain = true) => el('a', { class: `btn${plain ? ' plain' : ''}`, href, target: '_blank', rel: 'noopener', text });

  /**
   * The card for one answer. `on` holds what the buttons do: in, leave, copy(link), close, and on a feed event (openspec
   * events-across-cornell, design D5, D6) go(min), cant(), step(by) and stepper(). `said` is a line to show above the
   * buttons (a refusal, in Loopd's words). `busy` turns the buttons off while a press is on its way. `stepping` shows
   * "I'd go if at least" with `min` on it.
   */
  function draw(answer, on, { said = '', busy = false, stepping = false, min = 2 } = {}) {
    const kit = answer.kit || LOOP, body = [], go = answer.go;
    const press = (text, act, plain = false, small = false, label) => el('button', { type: 'button', class: `btn${plain ? ' plain' : ''}${small ? ' sm' : ''}`, disabled: busy, onclick: act, text, 'aria-label': label });
    /** Go with on a feed event, in place of I'm in: the stepper, or where the person stands when they pressed. */
    const goWith = (...more) => {
      if (go.mine !== null && go.mine !== undefined) {
        body.push(el('p', { class: 'strip', text: `You’d go if at least ${go.mine} go. ${go.would} would go.` }));
        return el('div', { class: 'two' }, press('Can’t', on.cant, true), ...more);
      }
      if (!stepping) return el('div', { class: 'two' }, press('Go with', on.stepper), ...more);
      body.push(el('div', { class: 'step' }, el('span', { text: 'I’d go if at least' }), press('−', () => on.step(-1), true, true, 'One fewer'), el('b', { text: String(min) }), press('+', () => on.step(1), true, true, 'One more')));
      return el('div', { class: 'two' }, press('Count me in', () => on.go(min)));
    };
    if (answer.state === 'known') {
      const names = answer.known.map(face => face.first), n = answer.known.length;
      body.push(el('p', { class: 'big', text: n === 1 ? `${names[0]} is in` : `${n} people you know are in` }));
      body.push(el('div', { class: 'line' }, el('span', { class: 'seats' }, answer.known.slice(0, 5).map(seat)), el('b', { text: names.join(', ') })));
      if (answer.others) body.push(el('p', { class: 'strip', text: `${answer.others} more from ${answer.campus} ${answer.others === 1 ? 'is' : 'are'} going` }));
      body.push(go ? goWith(answer.invite && open(answer.invite, 'Invite')) : el('div', { class: 'two' }, press('I’m in', on.in), answer.invite && open(answer.invite, 'Invite')));
    } else if (answer.state === 'in') {
      const others = answer.faces.filter(face => !face.me).map(face => face.first);
      body.push(el('p', { class: 'big', text: others.length ? `You’re in, with ${list(others)}` : 'You’re in' }));
      body.push(el('div', { class: 'line' }, el('span', { class: 'seats' }, answer.faces.slice(0, 5).map(seat), answer.others > 0 && count(`+${answer.others}`)),
        answer.others > 0 && el('span', { text: `and ${answer.others} more` })));
      body.push(el('div', { class: 'link' }, el('span', { text: answer.share.replace(/^https?:\/\//, '') }), press('Copy link', () => on.copy(answer.share), true, true)));
      // Off an event's plan is Can't: the rule would put them back after a Leave.
      body.push(el('div', { class: 'two' }, open(answer.invite, 'Invite'), go ? answer.leave && press('Can’t', on.cant, true) : answer.leave && press('Leave', on.leave, true)));
    } else if (answer.state === 'none') {
      body.push(el('p', { class: 'big', text: 'Nobody you know yet' }));
      body.push(el('div', { class: 'line' }, count(answer.others), el('span', { text: answer.others ? `${answer.others} going. Be the first you know, then bring someone.` : 'Be the first, then bring someone.' })));
      if (!answer.seen) body.push(el('p', { class: 'strip', text: `New to Loopd. Pressing I’m in adds it to ${answer.campus}’s list.` }));
      body.push(go ? goWith() : el('div', { class: 'two' }, press('I’m in', on.in)));
    } else if (answer.state === 'finish') {
      body.push(el('p', { class: 'big', text: 'Finish it in Loopd' }));
      body.push(el('p', { class: 'line', text: 'Pick where you meet, then post it. Your plan opens with this page’s link in it.' }));
      body.push(el('div', { class: 'two' }, open(answer.finish, 'Finish in Loopd', false)));
    } else {
      body.push(el('p', { class: 'big', text: 'See who you know here' }));
      if (answer.going !== null && answer.going !== undefined) body.push(el('div', { class: 'line' }, count(answer.going), el('span', {}, el('b', { text: `${answer.going} ${answer.going === 1 ? 'student' : 'students'}` }), ` ${answer.going === 1 ? 'is' : 'are'} going`)));
      if (answer.say) body.push(el('p', { class: 'line', text: answer.say }));
      body.push(el('div', { class: 'two' }, open(answer.connect, 'Sign in with school email', false)));
    }
    const card = el('section', { class: 'card', role: 'dialog', 'aria-label': 'Loopd' },
      el('div', { class: 'face' }, el('div', { class: 'top' }, rings(), el('span', { text: 'Loopd' }), el('span', { class: 'sp' }), el('button', { type: 'button', class: 'btn plain sm', onclick: on.close, text: 'Close' })), body[0]),
      el('div', { class: 'stub' }, body.slice(1, -1), said && el('p', { class: 'said', role: 'alert', text: said }), body[body.length - 1]));
    card.style.setProperty('--field', kit.field); card.style.setProperty('--ink', kit.ink); card.style.setProperty('--action', kit.action);
    return card;
  }

  globalThis.LoopdCard = { CSS, draw };
})();
