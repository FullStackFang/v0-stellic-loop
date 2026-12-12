import Link from 'next/link';
import type { ReactNode } from 'react';
import { groupHandle } from '@/lib/emba/group-path';
import type { TileProps } from '@/lib/emba/group-picture';
import { GroupTile } from './group-picture';
import { OfficialPill, RememberClub } from '@/components/campus/club';
import { LockedSections } from './club-lock';
import './suite.css';

type Placed = { namespace: string; slug: string; orgName: string };
export type SuitePage = 'team' | 'members' | 'home' | 'money' | 'tools' | 'games';

// The small picture each section wears in the phone's bottom bar. Hidden on a wider screen.
const ICONS: Record<SuitePage, ReactNode> = {
  team: <><rect x="3" y="5" width="16" height="14" rx="3" /><path d="M3 9.5h16M7.5 3v4M14.5 3v4" /></>,
  members: <><circle cx="8" cy="8" r="3.2" /><circle cx="15.5" cy="9" r="2.4" /><path d="M2.5 18c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6M15 13.6c2.2 0 3.9 1.3 4.5 3.7" /></>,
  home: <><path d="M3.5 10 11 3.5l7.5 6.5V18a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z" /><path d="M8.5 19v-5.5h5V19" /></>,
  money: <><circle cx="11" cy="11" r="8" /><path d="M13.8 8.4c-.5-.9-1.5-1.4-2.8-1.4-1.6 0-2.8.8-2.8 2s1 1.7 2.8 2.1 2.8.9 2.8 2.1-1.2 2-2.8 2c-1.3 0-2.4-.5-2.9-1.5M11 5.3v11.4" /></>,
  tools: <><rect x="3.5" y="3.5" width="6" height="6" rx="1.5" /><rect x="12.5" y="3.5" width="6" height="6" rx="1.5" /><rect x="3.5" y="12.5" width="6" height="6" rx="1.5" /><rect x="12.5" y="12.5" width="6" height="6" rx="1.5" /></>,
  games: <><rect x="2.5" y="6" width="17" height="10.5" rx="3.8" /><path d="M7 9.3v3.9M5.05 11.25h3.9" /><circle cx="14.2" cy="10.3" r=".9" fill="currentColor" /><circle cx="16" cy="12.4" r=".9" fill="currentColor" /></>,
};
const Ico = ({ of }: { of: SuitePage }) => <svg className="gs-ico" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[of]}</svg>;

/**
 * The one head of every page of a group (public/demo/mockups-group-head.html): its name, then the same sections in
 * the same order wherever you are. On a phone the sections are a bar along the bottom of the screen. Team, Members
 * and Money are for everyone in the group; Home and Tools are for its owners and organizers. What belongs to one
 * section (Team's tabs, Add people under Members) sits under the head, on that section's page.
 *
 * People asking to join are said in words under Members ("3 asking to join"), never as a bare number beside the
 * word, which would read as how many members there are. On a phone, where the words do not fit, it is a dot.
 *
 * An official club (openspec official-club D6) adds the "Official club" seal under its name and a dark Games section
 * after Tools, the last button of the phone's bottom bar. Only the marked top-level group passes `official`.
 */
export function SuiteHead({ group, base, here, manager, money, tile, note, asking = 0, official = false, locked = false }: { group: Placed; /** The group is an official club: the seal under its name, and Games. */ official?: boolean; base: string; here: SuitePage; manager: boolean; /** Dues are set up on this server: without them there is no Money page to link. */ money: boolean; tile: TileProps;
  /** A few words beside the handle: how many people, or the days left. */ note?: string | null; /** How many people are asking to join, for someone who can let them in. */ asking?: number;
  /** An official club seen by a classmate on its list who has not joined: Games open, the member's other sections locked. */ locked?: boolean }) {
  const on = (page: SuitePage) => here === page ? 'page' as const : undefined;
  const games = official && <Link className="gs-games" href={`${base}/games`} aria-label="Games" aria-current={on('games')}><Ico of="games" /><b>Games</b><span>Who’s close</span></Link>;
  if (official && locked) return <section className="gt-tk gt-head gt-ppl gt-suite"><div><RememberClub namespace={group.namespace} />
    <header className="gt-plate"><GroupTile {...tile} name={group.orgName} />
      <div><h1>{group.orgName}</h1><p className="gt-handle"><OfficialPill /><span>{groupHandle(group)}</span><em>You’re on the class list</em></p></div></header>
    <nav className="gt-facts gs-locked" aria-label="Group sections">
      <LockedSections namespace={group.namespace} club={group.orgName} sections={[
        { label: 'Team', href: `${base}/team`, icon: <Ico of="team" /> },
        { label: 'Members', href: base, icon: <Ico of="members" /> },
        ...money ? [{ label: 'Dues', href: `${base}/money`, icon: <Ico of="money" /> }] : [],
      ]} />
      {games}
    </nav>
  </div></section>;
  return <section className="gt-tk gt-head gt-ppl gt-suite"><div>{official && <RememberClub namespace={group.namespace} />}
    <header className="gt-plate"><GroupTile {...tile} name={group.orgName} />
      <div><h1>{group.orgName}</h1><p className="gt-handle">{official && <OfficialPill />}<span>{groupHandle(group)}</span>{note && <em>{note}</em>}</p></div></header>
    <nav className="gt-facts" aria-label="Group sections">
      <Link href={`${base}/team`} aria-label="Team" aria-current={on('team')}><Ico of="team" /><b>Team</b><span>Coming up</span></Link>
      <Link href={base} aria-label={asking > 0 ? `Members, ${asking} asking to join` : 'Members'} aria-current={on('members')} data-dot={asking > 0 || undefined}><Ico of="members" /><b>Members</b><span>{asking > 0 ? `${asking} asking to join` : 'Who is in'}</span></Link>
      {manager && <Link href={`${base}/home`} aria-label="Home" aria-current={on('home')}><Ico of="home" /><b>Home</b><span>Needs you</span></Link>}
      {money && <Link href={`${base}/money`} aria-label={manager ? 'Money' : 'Dues'} aria-current={on('money')}><Ico of="money" /><b>{manager ? 'Money' : 'Dues'}</b><span>{manager ? 'Dues' : 'What you owe'}</span></Link>}
      {manager && <Link href={`${base}/tools`} aria-label="Tools" aria-current={on('tools')}><Ico of="tools" /><b>Tools</b><span>Works with</span></Link>}
      {games}
    </nav>
  </div></section>;
}
