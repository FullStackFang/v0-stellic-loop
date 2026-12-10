// Writes the preview page of the "I'd go with…" emails from the real templates, so the page can never show
// something the code does not send. Run: npx tsx scripts/pact-mail-preview.ts
// Output: public/demo/mockups-im-in-if-email.html (not tracked), open at /demo/mockups-im-in-if-email.html
import { writeFileSync } from 'node:fs';
import { pactDeclinedMail, pactExpiredMail, pactInviteMail, pactOnMail, pactProveMail, type PactMail } from '../lib/campus/pact-mail';

// The deal's own stand-in photo (lib/deal/pledge.ts), cut square.
const about = { title: 'Innovation Wrap Up', photo: 'https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=228&h=228&q=75&auto=format&fit=crop', date: { month: 'Dec', day: '12', full: 'Saturday, December 12' }, time: '5:45 PM', where: "Granny Annie's", offer: { line: '2 drinks for $12', at: 20 }, going: 12 };
const links = { yes: '#yes', no: '#no', page: '/deal/granny-annies', stop: '#stop', privacy: '/privacy' };
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const phone = (cap: string, mail: PactMail) => `<div class="one"><span class="cap">${esc(cap)}</span>
<div class="inbox"><u>L</u><div><b>Loopd <i>now</i></b><strong>${esc(mail.subject)}</strong><span>${esc(/opacity:0">([^<]*)</.exec(mail.html)?.[1].replace(/&amp;/g, '&') ?? '')}</span></div></div>
<div class="ph"><div class="scr">
<div class="bar"><b>9:41</b><i></i><span>5G</span></div>
<div class="app"><span class="pill">Inbox</span><span class="pill">Reply</span></div>
<div class="subj">${esc(mail.subject)}</div>
<div class="from"><u>L</u><div><b>Loopd</b><span>to me · now</span></div></div>
<iframe title="${esc(cap)}" scrolling="no" srcdoc="${esc(mail.html)}" onload="this.style.height=this.contentDocument.documentElement.scrollHeight+'px'"></iframe>
</div></div></div>`;
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>I’d go with… · the emails</title>
<style>
body{margin:0;padding:28px 24px 60px;background:#dfe6ec;color:#10254a;font:16px/1.45 -apple-system,'Segoe UI',Roboto,sans-serif}
h1{margin:0 0 10px;font-size:30px;letter-spacing:-.02em}
.lead{max-width:920px;margin:0 0 26px;padding:12px 16px;border-radius:14px;background:#fff}
.sec{margin:0 0 34px;padding:30px 22px 26px;border-radius:22px;background:#eef2f5;position:relative}
.tab{position:absolute;top:-16px;left:20px;padding:8px 16px;border-radius:999px;background:#10254a;color:#fff;font-weight:800}
.why{margin:0 0 26px;padding:9px 14px;border-radius:12px;background:#fff;font-size:15px;max-width:760px}
.row{display:flex;flex-wrap:wrap;gap:30px 24px;align-items:flex-start}
.one{width:390px;max-width:100%}
.cap{position:relative;z-index:1;display:inline-block;margin:0 0 -14px 20px;padding:7px 14px;border-radius:999px;background:#ecff57;font-weight:700;font-size:14px}
.inbox{display:flex;gap:10px;margin:0 0 14px;padding:22px 16px 12px;border-radius:18px;background:#fff;font-size:14px;line-height:1.3}
.inbox u{flex:none;width:36px;height:36px;border-radius:50%;background:#10254a;color:#fff;font-weight:800;text-decoration:none;text-align:center;line-height:36px}
.inbox div{min-width:0;flex:1}.inbox b{display:flex;justify-content:space-between}.inbox b i{font-style:normal;font-weight:400;color:#5a6068;font-size:12.5px}
.inbox strong,.inbox span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.inbox span{color:#5a6068}
.ph{padding:10px;border-radius:52px;background:#10254a;box-shadow:0 2px 4px #10254a33,0 26px 50px -22px #10254a88}
.scr{height:700px;border-radius:42px;overflow:hidden;background:#fff}
.bar,.app,.subj,.from{background:#fff}
.bar{display:flex;align-items:center;justify-content:space-between;padding:14px 26px 6px;font-size:14px}
.bar i{width:92px;height:26px;border-radius:99px;background:#10254a}
.bar span{font-size:12px;font-weight:700}
.app{display:flex;justify-content:space-between;padding:8px 14px 4px}
.pill{padding:7px 13px;border-radius:99px;background:#eef2f5;font-size:13px;font-weight:700}
.subj{padding:10px 18px 0;font-size:18px;font-weight:800;line-height:1.2;letter-spacing:-.02em}
.from{display:flex;gap:10px;align-items:center;padding:10px 18px 12px;border-bottom:1px solid #eef0f3}
.from u{width:34px;height:34px;border-radius:50%;background:#10254a;color:#fff;font-weight:800;text-decoration:none;text-align:center;line-height:34px}
.from b{display:block;font-size:14px}.from span{font-size:12.5px;color:#5a6068}
iframe{display:block;width:100%;height:440px;border:0}
</style></head><body>
<h1>I’d go with… · the emails</h1>
<p class="lead">Made from the real templates in <code>lib/campus/pact-mail.ts</code>, in the manner of Luma’s invitation: a white page, a grey lead-in over the event’s name, its picture, two rows of facts, two answers. It is a nudge: someone wants you there. A name shows only when that person is marked close to the reader. The email waits two hours before it leaves, so several people asking arrive as one. Above each phone is the row as it sits in the inbox.</p>
<div class="row">
${phone('Close: named', pactInviteMail({ names: ['Maya'], others: 0 }, about, links))}
${phone('Not close: no name', pactInviteMail({ names: [], others: 1 }, about, links))}
${phone('Three asked in the wait', pactInviteMail({ names: ['Maya'], others: 2 }, about, links))}
${phone('It’s on', pactOnMail(['Sam'], { ...about, going: 14 }, links))}
</div>
<div class="row" style="margin-top:34px">
${phone('To the sender: prove the address', pactProveMail(about, { ...links, send: '#send' }))}
${phone('To the sender: a no', pactDeclinedMail('Sam', about, { ...links, go: '#go' }))}
${phone('To the sender: no answer', pactExpiredMail(['Priya', 'Dev'], about, { ...links, go: '#go' }))}
</div>
</body></html>`;
writeFileSync('public/demo/mockups-im-in-if-email.html', page);
console.log('written');
