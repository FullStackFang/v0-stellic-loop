import 'server-only';
import { db } from '../db';
import { report } from '@/lib/errors/logged';

/**
 * Whether this person belongs to any group: a live role in a group they are a live member of. With the campus screen in
 * front, this is what opens the groups site to someone who is not the admin (openspec loop-on-you, design D12). It says
 * only that the site opens; every page and write still checks the person's role in the group it touches.
 */
export async function inAGroup(personId: string): Promise<boolean> {
  try {
    const { rows } = await db().query(`select 1 from emba_role r join emba_membership m on m.org_id=r.org_id and m.person_id=r.person_id
      where r.person_id=$1 and r.revoked_at is null and m.revoked_at is null limit 1`, [personId]);
    return rows.length > 0;
  } catch (error) { report('in a group', error); return false; }
}

/**
 * Whether this person is on an official club's list (openspec official-club D3): a contact linked to their account and
 * placed in a club. That opens the groups site too, so they can reach the club and join it with one press; it grants
 * nothing in the club itself. False when the club tables are not there yet.
 */
export async function placedInAClub(personId: string): Promise<boolean> {
  try {
    const { rows } = await db().query(`select 1 from group_official g join group_contact gc on gc.org_id=g.org_id and gc.loop_id=g.loop_id
      join contact c on c.id=gc.contact_id where c.person_id=$1 limit 1`, [personId]);
    return rows.length > 0;
  } catch (error) { report('placed in a club', error); return false; }
}
