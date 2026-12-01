'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { PortalAction, PortalResult } from '@/components/emba/portal-types';
import type { ToolResult } from '@/app/groups/tools-actions';
import { useRun } from '@/app/groups/use-run';

// The panel a tool opens under the shelf (openspec group-tools-shelf). One is open at a time. Each has one status
// line, which says what the tool does until an action answers.

type Scope = { orgId: string; loopId: string };
const Said = ({ result, children }: { result: PortalResult; children: ReactNode }) => <p className="lp-mb-note" role={result.status === 'error' ? 'alert' : 'status'} data-warn={result.status === 'error' || undefined}>{result.message || children}</p>;

/** Copies text as written. On a phone it opens the share sheet, where the chat is one tap away; a refused share falls back to the clipboard. */
export function CopyPill({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      if (typeof navigator.share === 'function' && window.matchMedia?.('(pointer: coarse)').matches) { await navigator.share({ text }); return; }
    } catch { /* closed or refused: copy it */ }
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { setCopied(false); }
  };
  return <button type="button" className="lp-mb-go" onClick={copy}>{copied ? 'Copied' : label}</button>;
}

export function DiscordPanel({ scope, state, actions }: { scope: Scope; state: 'off' | 'on' | 'attention'; actions: { connect: PortalAction; disconnect: PortalAction } }) {
  const { result, pending, run } = useRun();
  const [address, setAddress] = useState('');
  return <>
    {state === 'on' ? <div className="lp-mb-line"><span className="gs-pill">Connected to a Discord channel</span>
        <button type="button" className="lp-mb-quiet" disabled={pending} onClick={() => run(actions.disconnect, scope)}>Disconnect</button></div>
      : <form className="lp-mb-line" onSubmit={event => { event.preventDefault(); run(actions.connect, { ...scope, address }); setAddress(''); }}>
        {/* The address lets anyone post in the channel, so the browser is told not to remember it. */}
        <input className="lp-mb-field" type="url" required maxLength={400} autoComplete="off" value={address} onChange={event => setAddress(event.target.value)} placeholder="https://discord.com/api/webhooks/..." aria-label="The channel's webhook address" disabled={pending} />
        <button className="lp-mb-go" disabled={pending || !address.trim()}>{pending ? 'Connecting' : state === 'attention' ? 'Reconnect' : 'Connect'}</button>
      </form>}
    <Said result={result}>{state === 'on' ? 'Loopd posts here when an event is added, when a plan is on, and when you send an announcement to members. It never posts a member\'s name, an email or anything about dues. The address is not shown again.'
      : state === 'attention' ? 'Discord needs reconnecting: the last three posts failed, so Loopd stopped posting. Paste the channel\'s webhook address again.'
      : 'In Discord, open the channel\'s settings, then Integrations, then Webhooks. Make a webhook, copy its URL and paste it here. Loopd sends one test post, then posts new events, "It\'s on" and a note when you send an announcement.'}</Said>
  </>;
}

export function SheetPanel({ scope, formula, actions }: { scope: Scope; /** What to paste into a cell, or null while no address has been made. */ formula: string | null; actions: { make: PortalAction; stop: PortalAction } }) {
  const { result, pending, run } = useRun();
  return <>
    {formula ? <><div className="lp-mb-line"><input className="lp-mb-field" readOnly value={formula} aria-label="Formula to paste into your sheet" onFocus={event => event.target.select()} /><CopyPill text={formula} label="Copy formula" /></div>
        <div className="lp-mb-line"><button type="button" className="lp-mb-quiet" disabled={pending} onClick={() => run(actions.make, { ...scope, replace: 'true' })}>Replace the address</button>
          <button type="button" className="lp-mb-quiet" disabled={pending} onClick={() => run(actions.stop, scope)}>Turn off</button></div></>
      : <div className="lp-mb-line"><button type="button" className="lp-mb-go" disabled={pending} onClick={() => run(actions.make, scope)}>{pending ? 'Making' : 'Make the address'}</button></div>}
    <Said result={result}>{formula ? 'Paste the formula into the first cell of an empty sheet. It fills with each member\'s name, email, role and the day they joined, and who has paid when the group has dues. It updates about every hour. Anyone with the address can read the roster, so replace it if it gets out.'
      : 'Loopd makes one private address for this group\'s roster. Anyone with the address can read the roster: names, emails, roles and who has paid. It stays off until you make it.'}</Said>
  </>;
}

export function WhatsAppPanel({ scope, invite, link, event, actions }: { scope: Scope; /** The invite message, when its join link is known. */ invite: string | null; link: 'ready' | 'off' | 'unknown'; /** The next event's message, when the group has one coming. */ event: string | null; actions: { makeInvite: PortalAction } }) {
  const { result, pending, run } = useRun();
  return <>
    {invite && <div className="tl-msg"><p>{invite}</p><CopyPill text={invite} label="Copy invite" /></div>}
    {!invite && <div className="lp-mb-line"><button type="button" className="lp-mb-go" disabled={pending} onClick={() => run(actions.makeInvite, { ...scope, fresh: String(link === 'unknown') })}>{link === 'unknown' ? 'Make a new join link' : 'Make the invite'}</button></div>}
    {event && <div className="tl-msg"><p>{event}</p><CopyPill text={event} label="Copy next event" /></div>}
    <Said result={result}>{invite ? 'WhatsApp does not let apps post in a group chat. Paste this in yours.'
      : link === 'unknown' ? 'WhatsApp does not let apps post in a group chat, so this is a message to paste in yours. This group\'s join link was made on Add people, and Loopd keeps no copy of it. A new link stops the old one.'
      : 'WhatsApp does not let apps post in a group chat, so this is a message to paste in yours. The invite carries the group\'s join link, which this makes. People who use it ask to join.'}</Said>
  </>;
}

export function CalendarPanel({ scope, address, actions }: { scope: Scope; address: string | null; actions: { make: PortalAction } }) {
  const { result, pending, run } = useRun();
  return <>
    {address ? <div className="lp-mb-line"><input className="lp-mb-field" readOnly value={address} aria-label="Calendar address to copy" onFocus={event => event.target.select()} /><CopyPill text={address} label="Copy address" /></div>
      : <div className="lp-mb-line"><button type="button" className="lp-mb-go" disabled={pending} onClick={() => run(actions.make, scope)}>{pending ? 'Making' : 'Make my calendar address'}</button></div>}
    <Said result={result}>{address ? 'Add this address to Google or Apple Calendar as a calendar to subscribe to. It is yours: each member makes their own on the Team page. Members who say they are in also get an invite by email.'
      : 'The group\'s dated events and plans as a calendar to subscribe to. Each member makes their own address. Members who say they are in also get an invite by email.'}</Said>
  </>;
}

export function CampusGroupsPanel({ scope, on, actions }: { scope: Scope; on: boolean; actions: { check: PortalAction; confirm: PortalAction } }) {
  const { result, pending, run } = useRun();
  const [text, setText] = useState('');
  // The check answers with who would be added. It is shown until the text changes, since it was made from that text.
  const [checked, setChecked] = useState('');
  const preview = checked === text ? (result as ToolResult).preview : undefined;
  return <>
    <div className="lp-mb-line">{on ? <span className="gs-pill">Your club page is connected</span> : <Link className="lp-mb-quiet tl-link" href="/organizers/claim">Claim your club page</Link>}</div>
    <form onSubmit={event => { event.preventDefault(); setChecked(text); run(preview ? actions.confirm : actions.check, { ...scope, text }); if (preview) setText(''); }}>
      <textarea className="lp-mb-field tl-paste" required maxLength={200000} value={text} onChange={event => setText(event.target.value)} placeholder="Paste the roster exported from CampusGroups, or any list of emails" aria-label="Roster to paste" disabled={pending} />
      {preview && <ul className="tl-found" aria-label="People to add">{preview.add.map(row => <li key={row.email}>{row.name ? <><b>{row.name}</b> {row.email}</> : row.email}</li>)}</ul>}
      <div className="lp-mb-line"><button className="lp-mb-go" disabled={pending || !text.trim() || (preview && !preview.add.length)}>{pending ? 'Working' : preview ? `Add ${preview.add.length} as ${preview.add.length === 1 ? 'a member' : 'members'}` : 'Check the list'}</button></div>
    </form>
    <Said result={preview ? { status: 'idle', message: '' } : result}>{preview
      ? `${preview.add.length} to add.${preview.already ? ` ${preview.already} ${preview.already === 1 ? 'is' : 'are'} in the group already.` : ''}${preview.over ? ` ${preview.over} more are past the 200 one paste can add.` : ''} Nobody is added until you press Add.`
      : 'CampusGroups has no way in for apps. Export your roster there and paste it here. Loopd finds the email addresses, shows who is new, and adds them as members when you confirm. They are in at once and open the group when they sign in with that address. Loopd sends them no email.'}</Said>
  </>;
}
