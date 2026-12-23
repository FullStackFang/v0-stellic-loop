// Runs the model of the card charges (CardCharges.tla) with TLC. See SKILL.md.
//   node .claude/skills/verify-card-charges/check.mjs            the code as it is: exit 0 when only the known findings break
//   node .claude/skills/verify-card-charges/check.mjs --breaks   removes one guard at a time: exit 0 when every break is caught
// Exit 1: a run did not come out as expected. Exit 2: they did, but the covered code has changed since the model was matched to it.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(os.homedir(), '.cache', 'verify-card-charges');
const PROMISES = ['OncePerPerson', 'OnlyIfItGoes', 'NobodyPaysForCalledOff', 'OnAgreedTerms'];
const FIXES = { SaveRefusesSecondCard: 'TRUE', CancelLooksInside: 'TRUE', EditReleasesInside: 'TRUE' };
// The bounds: each scenario is every order of steps for these people, sheets, runs of settleUp and presses.
const SCENARIOS = {
  sheets: { Persons: '{"alex"}', TwoSheets: '{"alex"}', Settlers: '{run1, run2}', Presses: '{"refund"}', Prices: '{25}', Needs: '{2}' },
  together: { Persons: '{"alex", "priya"}', TwoSheets: '{}', Settlers: '{run1, run2}', Presses: '{}', Prices: '{25}', Needs: '{3}' },
  calloff: { Persons: '{"alex"}', TwoSheets: '{}', Settlers: '{run1, run2}', Presses: '{"calloff", "refund"}', Prices: '{25}', Needs: '{2}' },
  edit: { Persons: '{"alex", "priya"}', TwoSheets: '{}', Settlers: '{run1}', Presses: '{"edit"}', Prices: '{25, 30}', Needs: '{3, 4}' },
};
// Findings in the code today: a promise that breaks, and the scenario that shows it. Remove a line once its finding is fixed.
const KNOWN = [['sheets', 'OncePerPerson'], ['calloff', 'NobodyPaysForCalledOff'], ['edit', 'OnAgreedTerms']];
// One guard taken out of otherwise sound code, and the promise that must then break.
const BREAKS = [
  ['together', 'OncePerPerson', { KeyPerCard: 'FALSE' }], ['sheets', 'OncePerPerson', { SaveRefusesSecondCard: 'FALSE' }],
  ['together', 'OnlyIfItGoes', { DueChecksWent: 'FALSE' }], ['together', 'OnlyIfItGoes', { SaveChecksLapsed: 'FALSE' }],
  ['calloff', 'NobodyPaysForCalledOff', { CancelLooksInside: 'FALSE' }],
  ['edit', 'OnAgreedTerms', { SaveChecksTerms: 'FALSE' }], ['edit', 'OnAgreedTerms', { EditReleasesInside: 'FALSE' }],
];

async function fetched(name, url, sha256) {
  const file = path.join(cache, name);
  const right = bytes => createHash('sha256').update(bytes).digest('hex') === sha256;
  if (fs.existsSync(file) && right(fs.readFileSync(file))) return file;
  console.log(`Fetching ${url}`);
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
  const bytes = Buffer.from(await answer.arrayBuffer());
  if (!right(bytes)) throw new Error(`${name} is not the file this check was written with (sha256 differs)`);
  fs.mkdirSync(cache, { recursive: true }); fs.writeFileSync(file, bytes);
  return file;
}
/** VERIFY_JAVA, or a pinned portable Java on Windows on ARM (an emulated one is many times slower), or the java on the path (11 or later). */
async function javaPath() {
  if (process.env.VERIFY_JAVA) return process.env.VERIFY_JAVA;
  if (process.platform === 'win32' && /ARM/.test(process.env.PROCESSOR_IDENTIFIER ?? '')) {
    const exe = path.join(cache, 'jdk-21.0.12.1+1-jre', 'bin', 'java.exe');
    if (!fs.existsSync(exe)) {
      const zip = await fetched('jre.zip', 'https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.12.1%2B1/OpenJDK21U-jre_aarch64_windows_hotspot_21.0.12.1_1.zip', 'e82cc17e0bf89a25b0b0ed106d072f2ea420587d0a6870534b71b1dce3ae28c3');
      execFileSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', cache]);
    }
    return exe;
  }
  try { execFileSync('java', ['-version'], { stdio: 'ignore' }); return 'java'; } catch { throw new Error('No Java found. Set VERIFY_JAVA to a java executable, version 11 or later.'); }
}

const base = fs.readFileSync(path.join(here, 'current.cfg'), 'utf8');
function config(constants, promises) {
  let text = base.replace(/INVARIANTS[\s\S]*?(?=CHECK_DEADLOCK)/, `INVARIANTS\n${promises.map(each => `  ${each}\n`).join('')}`);
  for (const [name, value] of Object.entries(constants)) {
    const line = new RegExp(`^  ${name} = .*$`, 'm');
    if (!line.test(text)) throw new Error(`current.cfg has no ${name}`);
    text = text.replace(line, `  ${name} = ${value}`);
  }
  return text;
}

/** TLC's counterexample as the actions in order, each with the variables it changed. */
function steps(out) {
  const states = [...out.matchAll(/^State (\d+): <?(\w+)[^\n]*\n([\s\S]*?)(?=^State \d+:|^\d+ states generated)/gm)];
  let before = {};
  return states.map(([, n, action, body]) => {
    const now = Object.fromEntries(body.split(/^\/\\ /m).filter(each => each.trim()).map(each => { const at = each.indexOf(' = '); return [each.slice(0, at), each.slice(at + 3).replace(/\s+/g, ' ').trim()]; }));
    const changed = Object.entries(now).filter(([name, value]) => before[name] !== value).map(([name, value]) => `       ${name} = ${value}`);
    before = now;
    return n === '1' ? '    1. Start' : [`    ${n}. ${action}`, ...changed].join('\n');
  }).join('\n');
}

const mode = process.argv[2];
if (mode && mode !== '--breaks') throw new Error('Use no option, or --breaks.');
const java = await javaPath(), jar = await fetched('tla2tools-1.7.4.jar', 'https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar', '936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'card-charges-'));
let made = 0, keep = false;
/** One TLC run. One worker: the counterexample is a shortest one and the same every time (and 1.7.4 fails at the end of runs with more). */
function tlc(job) {
  const dir = path.join(scratch, String(++made)); fs.mkdirSync(path.join(dir, 'tmp'), { recursive: true });
  fs.copyFileSync(path.join(here, 'CardCharges.tla'), path.join(dir, 'CardCharges.tla'));
  fs.writeFileSync(path.join(dir, 'run.cfg'), config({ ...SCENARIOS[job.scenario], ...job.constants }, job.promises));
  return new Promise((done, fail) => {
    // Its own temporary folder: runs side by side would otherwise unpack TLA+'s modules over each other.
    const run = spawn(java, ['-XX:+UseSerialGC', '-Xmx1g', `-Djava.io.tmpdir=${path.join(dir, 'tmp')}`, '-cp', jar, 'tlc2.TLC', '-workers', '1', '-config', 'run.cfg', '-metadir', 'states', 'CardCharges.tla'], { cwd: dir });
    let out = '';
    run.stdout.on('data', each => { out += each; }); run.stderr.on('data', each => { out += each; });
    run.on('error', fail);
    run.on('close', () => {
      const broke = out.match(/Invariant (\w+) is violated/)?.[1] ?? null, held = /No error has been found/.test(out);
      // Neither answer means TLC itself stopped: that is never a pass.
      if (!broke && !held) return fail(new Error(`TLC did not finish (${job.scenario}):\n${out.slice(-2500)}`));
      done({ ...job, broke, out, dir, states: out.match(/(\d+) distinct states found/g)?.at(-1) ?? '' });
    });
  });
}

const jobs = mode === '--breaks' ? BREAKS.map(([scenario, promise, guard]) => ({ scenario, promises: [promise], constants: { ...FIXES, ...guard }, want: promise, name: `${Object.keys(guard)[0]} removed` }))
  : [...Object.keys(SCENARIOS).map(scenario => ({ scenario, promises: PROMISES.filter(each => !KNOWN.some(([where, what]) => where === scenario && what === each)), constants: {}, want: null })),
    ...KNOWN.map(([scenario, promise]) => ({ scenario, promises: [promise], constants: {}, want: promise, name: 'known finding' })),
    // A known finding hides any other way to break the same promise: so that promise is also checked with the findings closed.
    ...KNOWN.map(([scenario, promise]) => ({ scenario, promises: [promise], constants: FIXES, want: null, name: 'known findings closed' }))];
let bad = 0;
try {
  const waiting = [...jobs];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job; (job = waiting.shift());) {
      const got = await tlc(job), right = got.broke === job.want;
      if (!right) bad++;
      const label = job.name ? `${job.scenario}, ${job.name}` : job.scenario;
      if (got.broke) {
        console.log(`${right ? job.name === 'known finding' ? 'KNOWN ' : 'CAUGHT' : 'BROKEN'} ${label}: ${got.broke}${right ? '' : `\n${steps(got.out)}`}`);
        if (mode !== '--breaks') { keep = true; console.log(`       model and config: ${got.dir} (CardCharges.tla, run.cfg)`); }
      } else console.log(`${right ? 'HOLDS ' : 'MISSED'} ${label}: ${job.promises.join(', ')} (${got.states})`);
    }
  }));
} finally { if (!keep) fs.rmSync(scratch, { recursive: true, force: true }); }

// The model is only worth something while it describes the code: say so when the code has moved on.
const skill = fs.readFileSync(path.join(here, 'SKILL.md'), 'utf8'), sync = skill.match(/^Sync commit: `([0-9a-f]{40})`/m)?.[1];
const covered = [...(skill.match(/<!-- covered -->([\s\S]*?)<!-- \/covered -->/)?.[1] ?? '').matchAll(/^\| `([^`]+)`/gm)].map(each => each[1]);
if (!sync || !covered.length) throw new Error('SKILL.md has lost its sync commit or its covered files.');
const root = execFileSync('git', ['-C', here, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const moved = execFileSync('git', ['-C', root, 'diff', '--name-only', sync, '--', ...covered], { encoding: 'utf8' }).trim();
if (moved) console.log(`\nSTALE: covered code changed since the model was last matched to it (${sync.slice(0, 7)}). The result above is about the old code until you read:\n  git diff ${sync.slice(0, 7)} -- ${moved.split('\n').join(' ')}`);
console.log(bad ? `\n${bad} of ${jobs.length} runs did not come out as expected.` : `\nAll ${jobs.length} runs came out as expected${!mode && KNOWN.length ? `; ${KNOWN.length} known findings are still in the code` : ''}.`);
process.exitCode = bad ? 1 : moved ? 2 : 0;
