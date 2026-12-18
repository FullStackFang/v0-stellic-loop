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
