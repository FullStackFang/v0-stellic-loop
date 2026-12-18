import { siteUrl } from '../campus/public';
import type { BookingView } from './booking';

// The words of a group booking: the time on the venue's clock, the messages to paste into WhatsApp, the email to the venue.

export const money = (cents: number) => `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;
export const bookingUrl = (id: string) => siteUrl(`/book/${id}`);
const part = (at: string, tz: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...options }).format(new Date(at));
/** "Sat Dec 13, 10:00 AM". */
export const whenText = (at: string, tz: string) => `${part(at, tz, { weekday: 'short', month: 'short', day: 'numeric' })}, ${part(at, tz, { hour: 'numeric', minute: '2-digit' })}`;
/** The date tile: "Sat", "13". */
export const tile = (at: string, tz: string) => ({ top: part(at, tz, { weekday: 'short' }), big: part(at, tz, { day: 'numeric' }) });
/** "Dec 13, 9:14 PM" for a time something happened. */
export const stamp = (at: string, tz: string) => part(at, tz, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

type Facts = Pick<BookingView, 'id' | 'title' | 'venue' | 'startsAt' | 'tz' | 'priceCents' | 'usualCents' | 'need' | 'count' | 'on' | 'bookedAt' | 'includes'>;

/** What to paste into the group chat now: how many are in, then going ahead, then booked. */
export function shareText(view: Facts, /** On an outing that asks for a card: the time the number must be reached by, as words. */ cardBy?: string): string {
  const when = whenText(view.startsAt, view.tz), url = bookingUrl(view.id), price = money(view.priceCents);
  if (view.bookedAt) return `We're booked! ${view.title}, ${when} at ${view.venue}, ${view.count} of us. Your ticket is in the link, and the waiver if you haven't signed it:\n${url}`;
  if (view.on) return `We're on: ${view.count} of us for ${view.title}, ${when}, ${price} each. Booking now. Tap in for your ticket:\n${url}`;
  const left = view.need - view.count, usual = view.usualCents ? ` instead of ${money(view.usualCents)}` : '';
  return `${view.title}, ${when} at ${view.venue}${view.includes ? ` (${view.includes})` : ''}. ${view.count} of ${view.need} so far: ${left} more and it's ${price} each${usual}. ${cardBy ? `You save a card and it's charged only if we get there by ${cardBy}` : 'I pay the venue, you pay me back after'}. Tap in for your ticket:\n${url}`;
}

/** A nudge to the people who still owe, with the ways to pay. */
export function oweText(view: Facts, names: string[], ways: { venmo: string | null; zelle: string | null; cash: boolean }): string {
  const how = [ways.venmo && `Venmo @${ways.venmo}`, ways.zelle && `Zelle ${ways.zelle}`, ways.cash && 'cash'].filter(Boolean).join(', ');
  return `${names.join(', ')}: ${money(view.priceCents)} for ${view.title} when you can (${how}). Tap "I paid" on your ticket after:\n${bookingUrl(view.id)}`;
}
export const waiverText = (view: Facts, names: string[]) => `${names.join(', ')}: please sign ${view.venue}'s waiver on your ticket before ${whenText(view.startsAt, view.tz)}, it takes a minute and skips the desk:\n${bookingUrl(view.id)}`;

/** The email that books the venue, as a mailto: address. */
export function venueMail(view: Facts, email: string | null, names: string[]): string {
  const subject = `Group of ${view.count}, ${whenText(view.startsAt, view.tz)}`;
  const body = `Hi,\n\nWe'd like to book the group rate (${money(view.priceCents)} each) for ${view.count} people on ${whenText(view.startsAt, view.tz)}. I'll pay for all ${view.count} (${money(view.count * view.priceCents)}) in one payment.\n\nNames: ${names.join(', ')}.\n\nI can send a receipt with everyone's member numbers and signed waivers. Thanks!`;
  return `mailto:${email ?? ''}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
