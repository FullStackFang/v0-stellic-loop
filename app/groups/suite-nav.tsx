import Link from 'next/link';
import { groupHandle } from '@/lib/emba/group-path';
import type { TileProps } from '@/lib/emba/group-picture';
import { GroupTile } from './group-picture';
import './suite.css';

type Placed = { namespace: string; slug: string; orgName: string };
export type SuitePage = 'team' | 'members' | 'home' | 'money' | 'tools';

/**
 * The one head of every page of a group (public/demo/mockups-group-head.html): its name, then the same sections in
 * the same order wherever you are. Team, Members and Money are for everyone in the group; Home and Tools are for its
 * owners and organizers, who also see how many people are asking to join on Members. What belongs to one section
 * (Team's tabs, Add people under Members) sits under the head, on that section's page.
 */
export function SuiteHead({ group, base, here, manager, money, tile, note, asking = 0 }: { group: Placed; base: string; here: SuitePage; manager: boolean; /** Dues are set up on this server: without them there is no Money page to link. */ money: boolean; tile: TileProps;
  /** A few words beside the handle: how many people, or the days left. */ note?: string | null; /** How many people are asking to join, for someone who can let them in. */ asking?: number }) {
  const on = (page: SuitePage) => here === page ? 'page' as const : undefined;
  return <section className="gt-tk gt-head gt-ppl gt-suite"><div>
    <header className="gt-plate"><GroupTile {...tile} name={group.orgName} />
      <div><h1>{group.orgName}</h1><p className="gt-handle"><span>{groupHandle(group)}</span>{note && <em>{note}</em>}</p></div></header>
    <nav className="gt-facts" aria-label="Group sections">
      <Link href={`${base}/team`} aria-label="Team" aria-current={on('team')}><b>Team</b><span>Coming up</span></Link>
      <Link href={base} aria-label={asking > 0 ? `Members, ${asking} asking to join` : 'Members'} aria-current={on('members')}><b>Members{asking > 0 && <small>{asking}</small>}</b><span>{asking > 0 ? `${asking} asking to join` : 'Who is in'}</span></Link>
      {manager && <Link href={`${base}/home`} aria-label="Home" aria-current={on('home')}><b>Home</b><span>Needs you</span></Link>}
      {money && <Link href={`${base}/money`} aria-label={manager ? 'Money' : 'Dues'} aria-current={on('money')}><b>{manager ? 'Money' : 'Dues'}</b><span>{manager ? 'Dues' : 'What you owe'}</span></Link>}
      {manager && <Link href={`${base}/tools`} aria-label="Tools" aria-current={on('tools')}><b>Tools</b><span>Works with</span></Link>}
    </nav>
  </div></section>;
}
