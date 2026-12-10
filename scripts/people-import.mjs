// Reads a class directory PDF (the Cornell EMBA layout: a photo beside each person, then "Preferred Name: … Email: …
// Current Employer: … Title: … Location: City, ST") and writes SQL that loads everyone into `contact`, with their
// headshot in `contact_photo` (openspec people-graph, D16). Every field is kept: the page shows name, email and
// LinkedIn, and agents match on the rest. The output holds classmates' details: write it OUTSIDE the repo.
//   node scripts/people-import.mjs "<directory.pdf>" emba-nyc-2027 > "<somewhere outside the repo>/class.sql"
// Then read the counts it prints, and run the file in the Supabase SQL editor. Safe to run twice: directory fields are
// updated; pull, notes, ties, placements, LinkedIn and any photo the person chose themselves are kept.
import { readFileSync } from 'node:fs';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import sharp from 'sharp';

const [pdfPath, cohort] = process.argv.slice(2);
if (!pdfPath || !/^[a-z0-9-]{1,60}$/.test(cohort ?? '')) { console.error('node scripts/people-import.mjs <directory.pdf> <cohort-slug> > out.sql'); process.exit(1); }

const FIELDS = /Preferred Name\s*:\s*(.*?)\s+Email\s*:\s*(\S+@\S+?\.edu)\s+Current Employer\s*:\s*(.*?)\s+Title\s*:\s*(.*?)\s+Location\s*:\s*(.+?,\s*[A-Z]{2})\b/g;
const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const clean = text => text.replace(/�/g, '–').replace(/\s+/g, ' ').trim();

const doc = await getDocument({ data: new Uint8Array(readFileSync(pdfPath)), isEvalSupported: false, verbosity: 0 }).promise;
const people = new Map(), photos = new Map();
for (let n = 1; n <= doc.numPages; n++) {
  const page = await doc.getPage(n), content = await page.getTextContent();
  // The text in the order it was drawn, a hyphen at the end of a line joined to the next word.
  const text = content.items.map(item => item.str + (item.hasEOL ? '\n' : ' ')).join('').replace(/(\w)-\s*\n\s*/g, '$1-').replace(/\s+/g, ' ');
  let from = 0;
  for (const hit of text.matchAll(FIELDS)) {
    // The name is what comes between the last person (or the page's header and number) and "Preferred Name".
    const name = clean(text.slice(from, hit.index).replace(/^.*\b2027\b/, '').replace(/Page \| \d+/g, ''));
    from = hit.index + hit[0].length;
    const email = hit[2].toLowerCase();
    people.set(email, { email, name, preferred: clean(hit[1]), employer: clean(hit[3]), title: clean(hit[4]), location: clean(hit[5]) });
  }
  // Where each email is drawn, to give each photo to the person it sits beside.
  const spots = content.items.filter(item => /@\S+\.edu/.test(item.str)).map(item => ({ email: item.str.match(/(\S+@\S+\.edu)/)[1].toLowerCase(), x: item.transform[4], y: item.transform[5] }));
  const ops = await page.getOperatorList(), stack = [];
  let ctm = [1, 0, 0, 1, 0, 0];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i], args = ops.argsArray[i];
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
    else if (fn === OPS.transform) ctm = mul(ctm, args);
    else if (fn === OPS.paintImageXObject && spots.length) {
      const [w, h, x, y] = [ctm[0], ctm[3], ctm[4], ctm[5]];
      if (Math.abs(w) < 40 || Math.abs(h) < 40 || Math.abs(w) > 300) continue; // logos, rules, full-page art
      const ranked = spots.map(spot => ({ ...spot, d: Math.hypot(spot.x - (x + w / 2), (spot.y - (y + h / 2)) * 1.5) })).sort((a, b) => a.d - b.d);
      // Too close to call between two people: leave it out rather than give someone the wrong face.
      if (ranked[1] && ranked[1].d / ranked[0].d < 1.3) { console.error(`page ${n}: a photo between ${ranked[0].email} and ${ranked[1].email} was left out`); continue; }
      const img = await new Promise(done => page.objs.get(args[0], done));
      if (!img?.data) continue;
      const channels = img.data.length / (img.width * img.height);
      const jpeg = await sharp(Buffer.from(img.data), { raw: { width: img.width, height: img.height, channels } })
        .resize(256, 256, { fit: 'cover', position: 'attention' }).jpeg({ quality: 82 }).toBuffer();
      photos.set(ranked[0].email, jpeg);
    }
  }
}

const lit = value => value === null || value === undefined || value === '' ? 'null' : `'${String(value).replace(/'/g, "''")}'`;
const out = [];
out.push(`-- ${cohort}: ${people.size} people and ${photos.size} photos, from ${pdfPath.split(/[\\/]/).pop()}. Run after migrations 20261211100000 and 20261211120000.`);
out.push('begin;');
out.push(`insert into contact (email, name, preferred, employer, title, location, cohort, source) values`);
out.push([...people.values()].map(p => `  (${lit(p.email)}, ${lit(p.name)}, ${lit(p.preferred)}, ${lit(p.employer)}, ${lit(p.title)}, ${lit(p.location)}, ${lit(cohort)}, 'directory')`).join(',\n'));
out.push(`on conflict (email) do update set name = excluded.name, preferred = excluded.preferred, employer = excluded.employer, title = excluded.title, location = excluded.location, cohort = excluded.cohort;`);
for (const [email, jpeg] of photos) {
  out.push(`insert into contact_photo (contact_id, image, source) select id, decode('${jpeg.toString('base64')}', 'base64'), 'directory' from contact where email = ${lit(email)}
  on conflict (contact_id) do update set image = excluded.image, added_at = now() where contact_photo.source = 'directory';`);
}
out.push('commit;');
process.stdout.write(out.join('\n') + '\n');
const noPhoto = [...people.keys()].filter(email => !photos.has(email));
console.error(`${people.size} people, ${photos.size} photos${noPhoto.length ? `; no photo for ${noPhoto.join(', ')}` : ''}.`);
