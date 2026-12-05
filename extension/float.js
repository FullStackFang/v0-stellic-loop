// Loopd floating over a page (public/demo/mockups-ext-float.html, B). On Luma, Posh, Eventbrite and CampusGroups it is
// a content script beside content.js, and comes back as it was left (open, folded or gone) from page to page. On any
// other page worker.js adds it only when the toolbar button is pressed there (activeTab), and nothing is read from that
// page. It is panel.html in a frame of the extension's own, inside a closed shadow root, so the page can neither read
// nor style it. Its fold button leaves a round Loopd button in the corner.
(function () {
  if (globalThis.LoopdFloat) return;
  const FLOAT = 'float';
  // Loopd's own colours until the panel says the school's.
  let host = null, root = null, state = null, frame = null, kit = { field: 'oklch(96.4% 0.19 117)', ink: 'oklch(25% 0.07 252)', action: 'oklch(47.6% 0.13 250)' };
  const changed = [];

  const css = () => `:host { all: initial; --field: ${kit.field}; --ink: ${kit.ink}; --action: ${kit.action}; --shade: color-mix(in oklch, var(--field) 72%, var(--action)); }
[hidden] { display: none !important; }
.panel { position: fixed; z-index: 2147483646; top: 14px; right: 22px; bottom: 22px; width: min(392px, calc(100vw - 44px)); border-radius: 22px 22px 22px 6px; overflow: hidden; background: oklch(99.3% 0.004 60); box-shadow: 0 0 0 1.5px var(--ink), 7px 7px 0 var(--shade), 0 30px 60px -30px oklch(20% 0.04 30 / .55); animation: in .45s cubic-bezier(.16, 1, .3, 1); }
.panel iframe { width: 100%; height: 100%; border: 0; display: block; color-scheme: light; }
.bubble { position: fixed; z-index: 2147483646; right: 22px; bottom: 22px; width: 58px; height: 58px; padding: 0; border: 0; border-radius: 50%; display: grid; place-items: center; background: var(--field); box-shadow: 0 0 0 1.5px var(--ink), 3px 3px 0 var(--ink); cursor: pointer; animation: in .35s cubic-bezier(.16, 1, .3, 1); }
.bubble img { width: 30px; height: 30px; display: block; }
.bubble:active { transform: translate(2px, 2px); box-shadow: 0 0 0 1.5px var(--ink); }
@keyframes in { from { opacity: 0; transform: translateX(28px); } }
@media (prefers-reduced-motion: reduce) { .panel, .bubble { animation: none; } }`;

  function draw() {
    if (!state) { host?.remove(); host = root = frame = null; }
    else {
      if (!host?.isConnected) {
        host = document.createElement('loopd-float');
        root = host.attachShadow({ mode: 'closed' });
        const panel = document.createElement('div'), bubble = document.createElement('button'), img = document.createElement('img');
        panel.className = 'panel';
        frame = document.createElement('iframe');
        frame.src = chrome.runtime.getURL('panel.html?float');
        frame.title = 'Loopd';
        panel.append(frame);
        bubble.type = 'button'; bubble.className = 'bubble'; bubble.title = 'Open Loopd'; bubble.setAttribute('aria-label', 'Open Loopd');
        img.src = chrome.runtime.getURL('icons/icon-48.png'); img.alt = '';
        bubble.append(img);
        bubble.addEventListener('click', () => set('open'));
        root.replaceChildren(document.createElement('style'), panel, bubble);
        document.documentElement.append(host);
      }
      root.querySelector('style').textContent = css();
      root.querySelector('.panel').hidden = state !== 'open';
      root.querySelector('.bubble').hidden = state !== 'folded';
    }
    for (const each of changed) each();
  }
  function set(next, keep = true) {
    state = next;
    if (keep) chrome.storage.local.set({ [FLOAT]: next ?? '' }).catch(() => {});
    draw();
  }
  // Only the panel's own frame may fold it or colour it: a message from the page itself is not that frame.
  window.addEventListener('message', event => {
    if (!frame || event.source !== frame.contentWindow) return;
    const said = event.data;
    if (said?.loopd === 'fold') set('folded');
    if (said?.loopd === 'kit' && said.kit && ['field', 'ink', 'action'].every(k => typeof said.kit[k] === 'string' && /^[a-z0-9%.(),# -]{1,60}$/i.test(said.kit[k]))) {
      kit = { field: said.kit.field, ink: said.kit.ink, action: said.kit.action };
      if (root) root.querySelector('style').textContent = css();
    }
  });

  globalThis.LoopdFloat = {
    /** The toolbar button: open it, or put it away. */
    toggle: () => set(state === 'open' ? null : 'open'),
    /** As it was left on the last event page. */
    restore: () => chrome.storage.local.get(FLOAT).then(got => { if (got[FLOAT] === 'open' || got[FLOAT] === 'folded') set(got[FLOAT], false); }).catch(() => {}),
    isOpen: () => state === 'open',
    onChange: each => changed.push(each),
  };
})();
