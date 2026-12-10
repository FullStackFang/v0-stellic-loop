import { expect, it } from 'vitest';
import { cardTotal } from '@/lib/dues/fee';
import { BILLING_RATE, CHIP_MONTHLY_RATE, CHIP_ONCE_RATE, chipTotal } from '@/lib/chip/fee';

// Spec: openspec/changes/chip-in/specs/chip-in, "The fee box" and "Loopd's share is one number per kind".

it('takes nothing for Loopd on a gift given once', () => {
  expect(CHIP_ONCE_RATE).toBe(0);
  expect(chipTotal(1000, 'once', false)).toEqual({ chargeCents: 1000, groupCents: 941, loopdCents: 0, cardCents: 59 });
});
it('covering a $10 gift given once charges the least from which the group gets $10', () => {
  const total = chipTotal(1000, 'once', true);
  expect(total).toEqual({ chargeCents: 1061, groupCents: 1000, loopdCents: 0, cardCents: 61 });
  expect(cardTotal(1000, 'member', 0).chargeCents - 1 - (Math.round(1060 * 0.029) + 30)).toBeLessThan(1000);
});
it('takes Loopd 3% and the repeat fee on a monthly gift', () => {
  expect(CHIP_MONTHLY_RATE).toBe(0.03); expect(BILLING_RATE).toBe(0.007);
  expect(chipTotal(1000, 'monthly', false)).toEqual({ chargeCents: 1000, groupCents: 904, loopdCents: 30, cardCents: 66 });
});
it('for every amount, covered means the group gets the whole gift and one cent less would not do', () => {
  for (const kind of ['once', 'monthly'] as const) for (let gift = 100; gift <= 50000; gift += 37) {
    const { chargeCents, groupCents, loopdCents, cardCents } = chipTotal(gift, kind, true);
    expect(groupCents).toBeGreaterThanOrEqual(gift);
    expect(chargeCents - loopdCents - cardCents).toBe(groupCents);
    const less = chargeCents - 1, rate = kind === 'monthly' ? 0.029 + BILLING_RATE : 0.029, share = kind === 'monthly' ? CHIP_MONTHLY_RATE : 0;
    expect(less - Math.round(less * share) - Math.round(less * rate) - 30).toBeLessThan(gift);
  }
});
it('leaves dues as they were', () => {
  expect(cardTotal(1000, 'member')).toEqual({ chargeCents: 1095, groupCents: 1000, loopdCents: 33, cardCents: 62 });
});
