// Builds the sprite sheets the Conga game draws its animals from: every face in public/animals on one image, so a
// visit downloads one file in place of one per animal. Run it again whenever a face is added or changed, with a new
// version, and set the same version (and ROWS, if the sheet grew a row) in public/conga/index.html:
//   node scripts/conga-atlas.mjs 3
// lib/__tests__/conga-sheet.test.ts fails while public/animals holds an animal the game's sheet does not.
// Each cell holds the animal with its ground shadow already under it, so the game draws one image per animal. The
// shadow is a small soft one just under the feet, not an oval plate (v3).
import { readdirSync, statSync } from 'node:fs';
import sharp from 'sharp';

const version = process.argv[2] ?? '1', from = 'public/animals/', to = 'public/conga/', COLS = 7;
const files = readdirSync(from).filter(name => /^\d+\.png$/.test(name)).sort();
for (const cell of [96, 192]) {
  const cells = await Promise.all(files.map(async (name, i) => {
    const place = { left: (i % COLS) * cell, top: Math.floor(i / COLS) * cell };
    const art = sharp(from + name).resize(cell, cell, { kernel: 'lanczos3' }).png(), { data } = await art.clone().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    // Where the animal stands: its lowest solid row, and how wide it is along its last few rows.
    // A few pictures carry a faint frame at their edge, so the outer few pixels are not the animal.
    const edge = Math.ceil(cell * 0.03), solid = (x, y) => x >= edge && x < cell - edge && y < cell - edge && data[(y * cell + x) * 4 + 3] > 60;
    let foot = 0; for (let y = cell - 1; y >= 0 && !foot; y--) for (let x = 0; x < cell; x++) if (solid(x, y)) { foot = y; break; }
    let left = cell, right = 0; for (let y = Math.max(0, foot - Math.round(cell * 0.06)); y <= foot; y++) for (let x = 0; x < cell; x++) if (solid(x, y)) { left = Math.min(left, x); right = Math.max(right, x); }
    const half = Math.max(cell * 0.12, (right - left) / 2 * 1.05);
    const shadow = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cell}" height="${cell}"><filter id="s"><feGaussianBlur stdDeviation="${cell / 80}"/></filter><ellipse cx="${(left + right) / 2}" cy="${foot - cell * 0.005}" rx="${half}" ry="${cell * 0.028}" fill="#2e1d18" fill-opacity=".28" filter="url(#s)"/></svg>`);
    return [{ input: shadow, ...place }, { input: await art.toBuffer(), ...place }];
  }));
  const file = `${to}animals-${cell}.v${version}.webp`;
  await sharp({ create: { width: COLS * cell, height: Math.ceil(files.length / COLS) * cell, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(cells.flat()).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toFile(file);
  console.log(file, statSync(file).size, 'bytes,', files.length, 'faces');
}
