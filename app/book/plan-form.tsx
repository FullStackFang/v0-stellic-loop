import type { Said } from './actions';
import { Act, Press } from './act';
import { Panel } from '../when/parts';

// The plan for an outing: what and where, the group price, how to be paid back, and what the venue needs. The same
// fields make one (/book/new) and change one (/book/[id]/edit).

export type PlanValues = Partial<Record<'title' | 'venue' | 'place' | 'date' | 'time' | 'minutes' | 'price' | 'usual' | 'need' | 'most' | 'includes' | 'venmo' | 'zelle' | 'venueEmail' | 'waiver' | 'perk' | 'punchEvery' | 'tz', string>> & { cash?: boolean };
/** Paying by card, only if it goes (openspec pay-if-it-goes): what the organizer may pick, and what is set. */
export type CardValues = { /** No Stripe keys on this server. */ soon: boolean; groups: { orgId: string; loopId: string; name: string }[]; on: boolean; group: string; date: string; time: string; /** Why it could not be switched on, after making the outing. */ said?: string };

const Field = ({ label, name, value, wide, ...rest }: { label: string; name: string; value?: string; wide?: boolean } & React.InputHTMLAttributes<HTMLInputElement>) =>
  <label className={`wn-f${wide ? ' wide' : ''}`}><span>{label}</span><input name={name} defaultValue={value ?? ''} {...rest} /></label>;

export function PlanForm({ action, values, making, card }: { action: (state: Said, data: FormData) => Promise<Said>; values: PlanValues; making: boolean; card?: CardValues }) {
  return <Act action={action} className="bk-plan">
    <input type="hidden" name="tz" value={values.tz ?? 'America/New_York'} />
    <Panel tab="The outing"><div className="wn-fields">
      <Field label="What" name="title" value={values.title} placeholder="Climbing Saturday" required maxLength={80} wide />
      <Field label="Venue" name="venue" value={values.venue} placeholder="The gym's name" required maxLength={80} />
      <Field label="Where (optional)" name="place" value={values.place} placeholder="Neighborhood or address" maxLength={120} />
      <Field label="Day" name="date" type="date" value={values.date} required />
      <Field label="Time" name="time" type="time" value={values.time ?? '10:00'} required />
      <Field label="How long, minutes" name="minutes" type="number" min={15} max={1440} value={values.minutes ?? '120'} />
      <Field label="Included (optional)" name="includes" value={values.includes} placeholder="Shoes and harness" maxLength={120} />
    </div></Panel>
    <Panel tab="The group price"><div className="wn-fields">
      <Field label="Each, for the group" name="price" value={values.price} placeholder="$25" required inputMode="decimal" />
      <Field label="Usual price (optional)" name="usual" value={values.usual} placeholder="$43" inputMode="decimal" />
      <Field label="When this many go" name="need" type="number" min={2} max={100} value={values.need ?? '6'} required />
      <Field label="Most (optional)" name="most" type="number" min={2} max={200} value={values.most} placeholder="No limit" />
    </div></Panel>
    <Panel tab="You pay the venue; they pay you back"><div className="wn-fields">
      <Field label="Your Venmo (optional)" name="venmo" value={values.venmo} placeholder="@your-handle" maxLength={31} />
      <Field label="Your Zelle (optional)" name="zelle" value={values.zelle} placeholder="Phone or email" maxLength={80} />
      <label className="bk-tick wide"><input type="checkbox" name="cash" defaultChecked={values.cash ?? true} />Cash is fine too</label>
      {making && <label className="bk-tick wide"><input type="checkbox" name="going" defaultChecked />I&apos;m going too (ticket #1, nothing to pay back)</label>}
    </div></Panel>
    {card && <Panel tab="Pay by card, only if it goes"><div className="wn-fields">
      {card.said && <p className="wn-note bad wide" role="alert">The outing is made. Paying by card is not on yet: {card.said}</p>}
      {card.soon ? <p className="wn-note wide">Coming soon. Until then people pay you back as above.</p>
        : !card.groups.length ? <p className="wn-note wide">This needs a group you run with Loopd Pay set up, for the money to land in. Open that group&apos;s Money page to set it up.</p>
        : <>
          <label className="bk-tick wide"><input type="checkbox" name="card" defaultChecked={card.on} />Save a card at I&apos;m in and charge everyone together when the number is reached. Loopd takes nothing; Stripe&apos;s card fee comes out of what lands.</label>
          <label className="wn-f wide"><span>The money goes to</span><select name="payGroup" defaultValue={card.group || `${card.groups[0].orgId}/${card.groups[0].loopId}`}>{card.groups.map(each => <option key={each.loopId} value={`${each.orgId}/${each.loopId}`}>{each.name}</option>)}</select></label>
          <Field label="Decide by, day" name="decideDate" type="date" value={card.date} />
          <Field label="Decide by, time" name="decideTime" type="time" value={card.time || '18:00'} />
        </>}
    </div></Panel>}
    <Panel tab="For the venue"><div className="wn-fields">
      <Field label="Venue's email (optional)" name="venueEmail" type="email" value={values.venueEmail} placeholder="groups@thegym.com" maxLength={120} wide />
      <label className="wn-f wide"><span>The venue&apos;s waiver, word for word (optional)</span><textarea name="waiver" rows={6} defaultValue={values.waiver ?? ''} maxLength={20000} placeholder="Paste the venue's release here. Everyone signs it on their ticket." /></label>
      <Field label="Perk for regulars (optional)" name="perk" value={values.perk} placeholder="5th climb $15" maxLength={80} />
      <Field label="Every how many visits" name="punchEvery" type="number" min={2} max={50} value={values.punchEvery} placeholder="5" />
    </div></Panel>
    <Press className="cs-btn go wn-big">{making ? 'Make the link' : 'Save the changes'}</Press>
  </Act>;
}
