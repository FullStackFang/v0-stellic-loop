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
/* I'm in, Maybe, Can't (openspec im-in-if; public/demo/mockups-im-in-if-card.html). */
.three { display: grid; grid-template-columns: 1.2fr 1fr 1fr; gap: 6px; }
.btn.may { color: var(--ink); background: var(--field); }
.btn.off, .btn.off:disabled { opacity: 1; color: var(--mute); background: var(--stub); box-shadow: inset 0 0 0 1.5px color-mix(in oklch, var(--ink) 30%, transparent); }
.seat.wait img { filter: grayscale(1); opacity: .55; }
.picks { display: flex; gap: 5px; min-height: 28px; }
.chip { display: inline-flex; align-items: center; gap: 5px; height: 28px; padding: 0 10px 0 3px; border: 0; border-radius: 99px; font: inherit; font-size: 12.5px; font-weight: 640; color: var(--paper); background: var(--ink); white-space: nowrap; cursor: pointer; }
.chip img { width: 22px; height: 22px; border-radius: 50%; object-fit: cover; background: var(--paper); }
.chip.dots { margin-left: auto; padding: 0 10px; font-weight: 800; letter-spacing: .06em; color: var(--ink); background: var(--paper); box-shadow: inset 0 0 0 1.5px var(--ink); }
.deck { display: grid; justify-items: center; gap: 4px; padding: 14px 10px 12px; border-radius: 18px 18px 18px 5px; background: var(--paper); box-shadow: inset 0 0 0 1.5px var(--ink), 3px 3px 0 var(--ink); rotate: -1.2deg; }
.deck img { width: 92px; height: 92px; border-radius: 50%; object-fit: cover; background: var(--stub); box-shadow: 0 0 0 3px var(--field); }
.deck b { margin-top: 4px; font-size: 22px; line-height: 1; font-weight: 760; letter-spacing: -0.04em; }
.deck span { padding: 3px 10px; border-radius: 99px; font-size: 11.5px; font-weight: 700; color: var(--paper); background: var(--action); }
.field { height: 36px; width: 100%; padding: 0 14px; border: 0; border-radius: 99px; font: inherit; font-size: 13.5px; color: var(--ink); background: var(--paper); box-shadow: inset 0 0 0 1.5px var(--ink); }
.note { padding: 6px 11px; border-radius: 12px 12px 12px 3px; font-size: 11.5px; line-height: 1.35; color: var(--mute); background: var(--paper); }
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
  function draw(answer, on, { said = '', busy = false, stepping = false, min = 2, ui = null } = {}) {
    const kit = answer.kit || LOOP, body = [], go = answer.go;
    const press = (text, act, plain = false, small = false, label) => el('button', { type: 'button', class: `btn${plain ? ' plain' : ''}${small ? ' sm' : ''}`, disabled: busy, onclick: act, text, 'aria-label': label });
    let right = el('button', { type: 'button', class: 'btn plain sm', onclick: on.close, text: 'Close' });
    // I'm in, Maybe, Can't (openspec im-in-if, phase 2): in place of I'm in and Go with, once Loopd says the card has them.
    if (answer.pact && ['known', 'in', 'none'].includes(answer.state)) right = drawPact(answer, on, ui || {}, body, press, busy) || right;
    else {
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
    }
    const card = el('section', { class: 'card', role: 'dialog', 'aria-label': 'Loopd' },
      el('div', { class: 'face' }, el('div', { class: 'top' }, rings(), el('span', { text: 'Loopd' }), el('span', { class: 'sp' }), right), body[0]),
      el('div', { class: 'stub' }, body.slice(1, -1), said && el('p', { class: 'said', role: 'alert', text: said }), body[body.length - 1]));
    card.style.setProperty('--field', kit.field); card.style.setProperty('--ink', kit.ink); card.style.setProperty('--action', kit.action);
    return card;
  }

  const or = names => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
  const sendTo = n => n === 1 ? 'Send' : n === 2 ? 'Send to both' : 'Send to all three';
  const pickSeat = pick => pick.photo ? el('span', { class: `seat${pick.said ? '' : ' wait'}` }, el('img', { src: pick.photo, alt: pick.first })) : el('span', { class: 'seat', 'aria-hidden': 'true', text: pick.first.slice(0, 1) });

  /**
   * The card with I'm in, Maybe and Can't (public/demo/mockups-im-in-if-card.html). `ui` is what the content script
   * holds while the person picks, before anything is sent: `view` 'deck' (one person at a time), 'typed' (someone not on
   * Loopd), 'send', or 'answers' (the three buttons again, after "Changed my mind"); `kind` 'maybe' or 'in' (Bring
   * someone); `people`, `at`, `picks`. Fills `body` and returns the button for the top corner, or null for Close.
   * on: in, maybe, cant, bring, copy, skip, pick, unpick(i), typed, add(name, email), back, done, change, send, again.
   */
  function drawPact(answer, on, ui, body, press, busy) {
    const pact = answer.pact, go = answer.go, picks = ui.picks || [], view = ui.view, bring = ui.kind === 'in';
    if (view === 'deck') {
      const person = (ui.people || [])[ui.at || 0];
      body.push(el('p', { class: 'big', text: bring ? 'Who should come with you?' : 'I’d go with…' }));
      if (bring && answer.share) body.push(el('div', { class: 'link' }, el('span', { text: answer.share.replace(/^https?:\/\//, '') }), press('Copy link', () => on.copy(answer.share), false, true)));
      body.push(el('div', { class: 'picks' }, picks.map((pick, i) => el('button', { type: 'button', class: 'chip', onclick: () => on.unpick(i), 'aria-label': `Take ${pick.first} off` },
        pick.photo && el('img', { src: pick.photo, alt: '' }), pick.first)), el('button', { type: 'button', class: 'chip dots', onclick: on.typed, 'aria-label': 'Someone not on Loopd', text: '···' })));
      if (person) {
        body.push(el('div', { class: 'deck' }, el('img', { src: person.photo, alt: '' }), el('b', { text: person.first }), person.in && !bring && el('span', { text: 'In already · pick them and you’re in now' })));
        body.push(el('div', { class: 'two' }, press('Skip', on.skip, true), press(`${person.first} too`, on.pick)));
      } else {
        body.push(el('p', { class: 'line', text: (ui.people || []).length ? 'That’s everyone you know here.' : bring ? 'Nobody you know said Maybe here.' : 'Nobody you know is on Loopd for this yet.' }));
        body.push(el('div', { class: 'two' }, press('Someone not on Loopd', on.typed, true)));
      }
      return press(picks.length ? `Done · ${picks.length}` : 'Cancel', on.done, !picks.length, true);
    }
    if (view === 'typed') {
      const name = el('input', { class: 'field', 'aria-label': 'First name', placeholder: 'First name', maxlength: '80', autocomplete: 'off' });
      const email = el('input', { class: 'field', 'aria-label': 'Their email', placeholder: 'Their email', type: 'email', maxlength: '254', autocomplete: 'off' });
      body.push(el('p', { class: 'big', text: 'Someone not on Loopd' }), name, email);
      body.push(el('p', { class: 'note', text: 'Loopd emails them once, for this event only. If they don’t answer, their address is deleted.' }));
      body.push(el('div', { class: 'two' }, press('Back', on.back, true), press('Add', () => on.add(name.value, email.value))));
      return null;
    }
    if (view === 'send') {
      const names = picks.map(pick => pick.first);
      body.push(el('p', { class: 'big', text: bring ? `Ask ${list(names)}?` : `You’d go with ${or(names)}` }));
      body.push(el('div', { class: 'line' }, el('span', { class: 'seats' }, picks.map(pick => pickSeat({ ...pick, said: false }))), el('span', { text: bring ? 'They’ll hear you’re in.' : 'The first yes makes it on.' })));
      if (!bring) body.push(el('p', { class: 'note', text: 'Nobody sees you picked them unless they say yes.' }));
      body.push(el('div', { class: 'two' }, press('Change', on.change, true), press(sendTo(picks.length), on.send)));
      return null;
    }
    const answers = () => el('div', { class: 'three' }, press('I’m in', on.in),
      el('button', { type: 'button', class: `btn may${pact.off ? ' off' : ''}`, disabled: busy || !!pact.off,'aria-disabled': pact.off ? 'true' : null, onclick: pact.off ? null : on.maybe, text: 'Maybe' }),
      press('Can’t', on.cant, true));
    if (answer.state === 'in') {
      const others = answer.faces.filter(face => !face.me).map(face => face.first);
      body.push(el('p', { class: 'big', text: pact.with.length ? `It’s on with ${list(pact.with)}` : others.length ? `You’re in, with ${list(others)}` : 'You’re in' }));
      body.push(el('div', { class: 'line' }, el('span', { class: 'seats' }, answer.faces.slice(0, 5).map(seat), answer.others > 0 && count(`+${answer.others}`)), answer.others > 0 && el('span', { text: `and ${answer.others} more` })));
      body.push(el('div', { class: 'link' }, el('span', { text: answer.share.replace(/^https?:\/\//, '') }), press('Copy link', () => on.copy(answer.share), true, true)));
      body.push(el('div', { class: 'two' }, press('Bring someone', on.bring), answer.leave && press('Can’t', on.cant, true)));
      return null;
    }
    const known = answer.state === 'known' ? answer.known : [];
    if (view !== 'answers' && pact.last === 'maybe' && pact.picks.length) {
      const yes = pact.picks.filter(pick => pick.said).map(pick => pick.first), n = pact.picks.length;
      body.push(el('p', { class: 'big', text: `Maybe · you’d go with ${or(pact.picks.map(pick => pick.first))}` }));
      body.push(el('div', { class: 'line' }, el('span', { class: 'seats' }, pact.picks.map(pickSeat)),
        el('span', { text: yes.length ? `${list(yes)} said yes.` : `Asked ${n === 1 ? 'them' : n === 2 ? 'both' : 'all three'}. No answer yet.` })));
      if (go && go.mine !== null && go.mine !== undefined) body.push(el('p', { class: 'strip', text: `You’d go if at least ${go.mine} go. ${go.would} would go.` }));
      body.push(el('div', { class: 'two' }, press('Go anyway', on.in), press('Can’t', on.cant, true)));
      return null;
    }
    if (view !== 'answers' && pact.last === 'cant') {
      body.push(el('p', { class: 'big', text: 'You can’t make it' }));
      body.push(el('p', { class: 'line', text: `${known.length ? `${list(known.map(face => face.first))} ${known.length === 1 ? 'is' : 'are'} going. ` : ''}You’re out of the count.` }));
      body.push(el('div', { class: 'two' }, press('Changed my mind', on.again, true)));
      return null;
    }
    if (answer.state === 'known') {
      const names = known.map(face => face.first);
      body.push(el('p', { class: 'big', text: known.length === 1 ? `${names[0]} is in` : known.length < 4 ? `${list(names)} are in` : `${known.length} people you know are in` }));
      body.push(el('div', { class: 'line' }, el('span', { class: 'seats' }, known.slice(0, 5).map(seat)), el('b', { text: names.join(', ') })));
      if (pact.off) body.push(el('p', { class: 'strip', text: pact.off }));
      else if (answer.others) body.push(el('p', { class: 'strip', text: `${answer.others} more from ${answer.campus} ${answer.others === 1 ? 'is' : 'are'} going` }));
    } else {
      body.push(el('p', { class: 'big', text: 'Nobody you know yet' }));
      body.push(el('div', { class: 'line' }, count(answer.others), el('span', { text: answer.seen ? `${answer.others} going. Be the first you know, then bring someone.` : 'New to Loopd.' })));
      if (pact.off) body.push(el('p', { class: 'strip', text: pact.off }));
    }
    body.push(answers());
    return null;
  }
  globalThis.LoopdCard = { CSS, draw };
})();
