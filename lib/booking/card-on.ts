import type { Q } from '../db';
import { there } from '../campus/there';

// Whether an outing asks for a card (openspec pay-if-it-goes), for the rules in booking.ts that must know it: a card
// outing gives no ticket on a bare I'm in, and no ticket is handed back once its cards were charged.

/** Whether the migration (20261225100000_booking_cards.sql) has been run. */
export const cardColumns = (q: Q) => there(q, 'booking_cards',
  "select to_regclass('pay_customer') is not null and exists(select 1 from information_schema.columns where table_name='booking' and column_name='card') as ok");

export async function cardOn(q: Q, bookingId: string): Promise<{ card: boolean; went: boolean }> {
  if (!await cardColumns(q)) return { card: false, went: false };
  const { rows: [row] } = await q.query<{ card: boolean; went: boolean }>('select card,went_at is not null as went from booking where id=$1', [bookingId]);
  return row ?? { card: false, went: false };
}

/** A ticket whose card was given on other terms than the outing's now (design D3, D9) is handed back: its holder is asked again. */
export const release = (q: Q, bookingId: string) => q.query(`update booking_ticket t set left_at=now() from booking b where b.id=t.booking_id and t.booking_id=$1 and t.left_at is null and t.card_state='saved' and b.went_at is null
  and (not b.card or t.held_cents is distinct from b.price_cents or t.held_need is distinct from b.need or t.held_by is distinct from b.decide_at)`, [bookingId]);

/** Whether calling an outing off would leave someone paying for it: a card was charged, or the outing has gone and one is still to be. */
export async function chargesStand(q: Q, bookingId: string): Promise<'paid' | 'saved' | null> {
  if (!await cardColumns(q)) return null;
  const { rows: [row] } = await q.query<{ state: 'paid' | 'saved' }>(`select t.card_state as state from booking_ticket t join booking b on b.id=t.booking_id where b.id=$1
    and (t.card_state='paid' or (t.card_state='saved' and t.left_at is null and b.went_at is not null)) order by t.card_state desc limit 1`, [bookingId]);
  return row?.state ?? null;
}
