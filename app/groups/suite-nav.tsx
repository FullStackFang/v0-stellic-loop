import Link from 'next/link';
import { groupHandle } from '@/lib/emba/group-path';
import type { TileProps } from '@/lib/emba/group-picture';
import { GroupTile } from './group-picture';
import './suite.css';

type Placed = { namespace: string; slug: string; orgName: string };
export type SuitePage = 'home' | 'money' | 'tools';

/**
 * The head of the pages a group is run from (public/demo/mockups-group-suite.html): its name, then Home, Members, Money
 * and Tools, with Team first as the way back to what is coming up. Home and Tools are for owners and organizers, so
 * a member is shown Team, Members and Money. The same ticket as the Members page (GroupHead), with one more stub.
 */
export function SuiteHead({ group, base, here, manager, money, tile }: { group: Placed; base: string; here: SuitePage; manager: boolean; /** Dues are set up on this server: without them there is no Money page to link. */ money: boolean; tile: TileProps }) {
  const on = (page: SuitePage) => here === page ? 'page' as const : undefined;
  return <section className="gt-tk gt-head gt-ppl gt-suite"><div>
    <header className="gt-plate"><GroupTile {...tile} name={group.orgName} />
      <div><h1>{group.orgName}</h1><p className="gt-handle"><span>{groupHandle(group)}</span></p></div></header>
    <nav className="gt-facts" aria-label="Group sections">
      <Link href={`${base}/team`} aria-label="Team"><b>Team</b><span>Coming up</span></Link>
      {manager && <Link href={`${base}/home`} aria-label="Home" aria-current={on('home')}><b>Home</b><span>Needs you</span></Link>}
      <Link href={base} aria-label="Members"><b>Members</b><span>Who is in</span></Link>
      {money && <Link href={`${base}/money`} aria-label="Money" aria-current={on('money')}><b>Money</b><span>Dues</span></Link>}
      {manager && <Link href={`${base}/tools`} aria-label="Tools" aria-current={on('tools')}><b>Tools</b><span>Works with</span></Link>}
    </nav>
  </div></section>;
}
