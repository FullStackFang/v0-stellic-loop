import 'server-only';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { Db, Q } from '../db';
import { there } from '../campus/there';
import type { PayApi, PaySession } from '../pay/api';

// What Stripe's word does to a gift (openspec chip-in, design D4, D5 and D12). Everything here is reached from
// lib/pay/pay.ts and the webhook, after Stripe has been asked; nothing here trusts a caller. It reads no rule of
// Loopd Pay, so lib/pay can call it.

const UUID = z.uuid();

/** Whether the Chip in migration (20261210100000) has been run. */
export const chipTables = (q: Q) => there(q, 'group_chip', "select to_regclass('group_chip') is not null as ok");

/**
 * Stripe says this checkout, on this account, is paid: mark its gift paid. The gift must belong to the group that
 * owns the account, and one Stripe payment marks one gift once. A monthly gift also starts its support.
 * Answers the gift's id when it is now paid by this payment, else null.
 */
export async function settleChip(db: Db, account: string, session: PaySession): Promise<string | null> {
  const chip = UUID.safeParse(session.metadata.chip);
  if (!chip.success || !session.paid || !session.intent || !await chipTables(db)) return null;
  return db.tx(async q => {
    const { rows: [paid] } = await q.query<{ id: string; kind: string; org: string; loop: string; gift: number }>(`update group_chip c set state='paid',paid_at=now(),stripe_ref=$2,email=$4
      from group_pay_account a where c.id=$1 and c.state='started' and a.org_id=c.org_id and a.loop_id=c.loop_id and a.stripe_account=$3
        and not exists(select 1 from group_chip x where x.stripe_ref=$2)
      returning c.id,c.kind,c.org_id as org,c.loop_id as loop,c.gift_cents as gift`, [chip.data, session.intent, account, session.email?.slice(0, 254) ?? null]);
    if (!paid) return (await q.query<{ id: string }>("select id from group_chip where id=$1 and stripe_ref=$2 and state='paid'", [chip.data, session.intent])).rows[0]?.id ?? null;
    if (paid.kind === 'monthly' && session.sub) {
      await q.query('insert into group_chip_sub(org_id,loop_id,stripe_sub,gift_cents,stop_token) values($1,$2,$3,$4,$5) on conflict(stripe_sub) do nothing',
        [paid.org, paid.loop, session.sub, paid.gift, randomBytes(32).toString('base64url')]);
      await q.query('update group_chip set sub_id=(select id from group_chip_sub where stripe_sub=$2) where id=$1', [paid.id, session.sub]);
    }
    return paid.id;
  });
}

/** A full refund made at Stripe: the gift is refunded and leaves the wall. */
export async function chipRefunded(db: Db, account: string, intent: string): Promise<void> {
  if (!await chipTables(db)) return;
  await db.query(`update group_chip c set state='refunded' from group_pay_account a
    where c.stripe_ref=$1 and c.state='paid' and a.org_id=c.org_id and a.loop_id=c.loop_id and a.stripe_account=$2`, [intent, account]);
}

/**
 * Something happened to a monthly support at Stripe: ask Stripe where it stands and write that. `renewal` names the
 * invoice of a later month that was paid; the same invoice counts once.
 */
export async function syncSub(db: Db, api: PayApi, account: string, stripeSub: string, renewal?: string): Promise<void> {
  if (!/^sub_[A-Za-z0-9]{6,80}$/.test(stripeSub) || !await chipTables(db)) return;
  const owned = `from group_pay_account a where s.stripe_sub=$1 and a.org_id=s.org_id and a.loop_id=s.loop_id and a.stripe_account=$2`;
  if (!(await db.query(`select 1 from group_chip_sub s, group_pay_account a where s.stripe_sub=$1 and a.org_id=s.org_id and a.loop_id=s.loop_id and a.stripe_account=$2`, [stripeSub, account])).rows.length) return;
  const state = await api.subscription(account, stripeSub);
  await db.query(`update group_chip_sub s set state=$3,ended_at=case when $3='ended' then coalesce(s.ended_at,now()) else null end ${owned}`, [stripeSub, account, state]);
  if (renewal) await db.query(`update group_chip_sub s set paid_count=s.paid_count+1,last_paid_at=now(),last_invoice=$3 ${owned} and s.last_invoice is distinct from $3`, [stripeSub, account, renewal]);
}
