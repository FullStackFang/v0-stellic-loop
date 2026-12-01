import { expect, it } from 'vitest';
import { cardTotal } from '@/lib/dues/fee';

// Spec: openspec/changes/group-dues, design D8.

it('with the fee on the member, $10 dues is a $10.95 charge and the club gets $10', () => {
  expect(cardTotal(1000, 'member')).toEqual({ chargeCents: 1095, groupCents: 1000, loopdCents: 33, cardCents: 62 });
});

it('with the fee on the club, the member pays the dues and the club gets less', () => {
  expect(cardTotal(1000, 'club')).toEqual({ chargeCents: 1000, groupCents: 911, loopdCents: 30, cardCents: 59 });
});

it('for every amount dues can be, the club gets the dues in full, from the smallest charge that does it', () => {
  for (let dues = 100; dues <= 50000; dues += 1) {
    const { chargeCents, groupCents, loopdCents, cardCents } = cardTotal(dues, 'member');
    expect(groupCents).toBeGreaterThanOrEqual(dues);
    expect(groupCents + loopdCents + cardCents).toBe(chargeCents);
    const less = chargeCents - 1;
    expect(less - Math.round(less * 0.03) - Math.round(less * 0.029) - 30).toBeLessThan(dues);
  }
});
