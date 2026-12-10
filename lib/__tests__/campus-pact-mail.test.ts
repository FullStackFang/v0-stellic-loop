// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { pactInviteMail, pactOnMail, pactSender, type PactAbout, type PactLinks } from '@/lib/campus/pact-mail';

// Spec: openspec/changes/im-in-if/specs/im-in-if ("The invitation is a nudge", "Names only for close ties", the privacy requirements); design D0c.
const ABOUT: PactAbout = { title: 'Innovation Wrap Up', photo: null, date: { month: 'Dec', day: '12', full: 'Saturday, December 12' }, time: '5:45 PM', where: "Granny Annie's", offer: { line: '2 drinks for $12', at: 20 }, going: 12 };
const LINKS: PactLinks = { yes: 'https://loopd.test/if/t?a=yes', no: 'https://loopd.test/if/t?a=no', page: 'https://loopd.test/deal/granny-annies', stop: 'https://loopd.test/if/t?a=stop', privacy: 'https://loopd.test/privacy' };
const all = (mail: { subject: string; text: string; html: string }) => `${mail.subject}\n${mail.text}\n${mail.html}`;

describe('the invitation email', () => {
  it.each([
    [{ names: ['Maya'], others: 0 }, 'Maya wants you there'],
    [{ names: [], others: 1 }, 'Someone wants you there'],
    [{ names: [], others: 3 }, '3 people want you there'],
    [{ names: ['Maya', 'Dev'], others: 0 }, 'Maya and Dev want you there'],
    [{ names: ['Maya'], others: 1 }, 'Maya and 1 other want you there'],
    [{ names: ['Maya', 'Dev'], others: 2 }, 'Maya, Dev and 2 others want you there'],
  ])('%j reads "%s"', (from, line) => {
    const mail = pactInviteMail(from, ABOUT, LINKS);
    expect(mail.subject).toBe(line);
    expect(mail.text).toContain(`${line.replace(' there', ' at Innovation Wrap Up')}.`);
    expect(mail.html).toContain(`${line.replace(' you there', ' you&nbsp;at')}</div>`);
    expect(pactSender(from).who).toBe(line.replace(/ wants? you there/, ''));
  });

  it('is a nudge: it never says "if you do"', () => {
    expect(all(pactInviteMail({ names: ['Maya'], others: 2 }, ABOUT, LINKS))).not.toMatch(/if you/i);
  });

  it('a sender who is not close has no way into the email', () => {
    // The caller counts them in `others`; the template is never handed their name.
    expect(all(pactInviteMail({ names: [], others: 1 }, ABOUT, LINKS))).not.toMatch(/Maya/);
  });

  it('carries the event, the deal, both answers and the opt-out, and a picture only when given one', () => {
    const mail = pactInviteMail({ names: [], others: 1 }, ABOUT, LINKS);
    expect(mail.html).not.toContain('<img');
    expect(pactInviteMail({ names: [], others: 1 }, { ...ABOUT, photo: 'https://loopd.test/p.jpg' }, LINKS).html).toContain('<img src="https://loopd.test/p.jpg"');
    for (const part of ['Innovation Wrap Up', 'Saturday, December 12', '5:45 PM · Granny Annie', '8 more and it’s on', '>of 20<', LINKS.yes, LINKS.no, LINKS.stop, LINKS.privacy]) expect(mail.html).toContain(part);
    for (const part of ['2 drinks for $12 once 20 are in. 12 so far.', LINKS.yes, LINKS.no, LINKS.stop]) expect(mail.text).toContain(part);
  });

  it('escapes what people typed', () => {
    const mail = pactInviteMail({ names: ['<b>Sam</b>'], others: 0 }, { ...ABOUT, title: 'Tea & "cake"' }, LINKS);
    expect(mail.html).not.toContain('<b>Sam</b>');
    expect(mail.html).toContain('&lt;b&gt;Sam&lt;/b&gt; wants you&nbsp;at');
    expect(mail.html).toContain('Tea &amp; &quot;cake&quot;');
  });
});

describe('the "It\'s on" email', () => {
  it('names the others it is given, and nobody when given none', () => {
    expect(pactOnMail(['Sam'], ABOUT, LINKS).text).toContain('You and Sam are in.');
    expect(pactOnMail(['Sam', 'Dev', 'Priya'], ABOUT, LINKS).html).toContain('It’s on. You and Sam, Dev and Priya are&nbsp;in.');
    expect(pactOnMail([], ABOUT, LINKS).text).toContain('You’re in.');
    expect(pactOnMail(['Sam'], ABOUT, LINKS).html).toContain(LINKS.stop);
    expect(pactOnMail(['Sam'], ABOUT, LINKS).html).toContain(LINKS.page);
  });
});
