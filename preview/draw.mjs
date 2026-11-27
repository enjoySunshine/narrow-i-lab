import fs from 'node:fs';
import { openSync } from 'fontkit';

// Delivered word: HIJ. H and J keep their own glyph ids; I must be the
// narrow design (918), never the wider I.alt (44).
const font = openSync(
  new URL('../test/data/OpenSans/OpenSans-Regular.ttf', import.meta.url),
);

const text = 'HIJ';
const expected = {
  ids: [43, 918, 45],
  advances: [1511, 571, 547],
  total: 2629,
};

const run = font.layout(text);

function fail(message) {
  throw new Error(`HIJ preview rejected: ${message}`);
}

function check(glyphs, advances, ids, expectedAdvances, expectedTotal, label) {
  let actualIds = glyphs.map((g) => g.id);
  if (actualIds.join(',') !== ids.join(',')) {
    fail(
      `${label}: glyph ids are [${actualIds}], expected [${ids}]. ` +
        `598,0 is I.alt (44), not I.`,
    );
  }

  if (advances.join(',') !== expectedAdvances.join(',')) {
    fail(
      `${label}: advances are [${advances}], expected [${expectedAdvances}].`,
    );
  }

  let total = advances.reduce((a, b) => a + b, 0);
  if (total !== expectedTotal) {
    fail(
      `${label}: total advance is ${total}, expected ${expectedTotal}. ` +
        `2740 means I was measured as 44 (682), not 918 (571).`,
    );
  }
}

// The delivered preview must carry I's own outline, not just its advance:
// glyph 918 starts at 201,0 and tops out at 1462. Glyph 44 would start at
// 598,0, so an unchanged 598 start means the outline is still 44.
function checkOutlines(glyphs, label) {
  let [h, i, j] = glyphs;
  let iStart = i.path.commands[0].args.slice(0, 2);

  if (iStart[0] !== 201 || iStart[1] !== 0) {
    fail(
      `${label}: I outline starts at ${iStart[0]},${iStart[1]}, expected 201,0. ` +
        `A 598,0 start is glyph 44.`,
    );
  }

  if (i.bbox.maxY !== 1462) {
    fail(`${label}: I outline top is ${i.bbox.maxY}, expected 1462.`);
  }

  if (i.bbox.minX !== 201 || i.bbox.maxX !== 371) {
    fail(
      `${label}: I ink spans ${i.bbox.minX}..${i.bbox.maxX}, expected 201..371.`,
    );
  }

  if (h.id !== 43 || h.advanceWidth !== 1511 || h.bbox.minX !== 201) {
    fail(`${label}: H must stay glyph 43, advance 1511, left at 201.`);
  }

  if (j.id !== 45 || j.advanceWidth !== 547 || j.bbox.minX !== -160) {
    fail(
      `${label}: J must stay glyph 45, advance 547, left edge -160 ` +
        `(it reaches left of its own origin).`,
    );
  }

  if (glyphs.some((g) => g.id === 44)) {
    fail(`${label}: glyph 44 (I.alt) must not appear in the word.`);
  }
}

function place(glyphs, advances) {
  let pen = 0;
  return glyphs.map((glyph, i) => {
    let localStart = glyph.path.commands[0].args.slice(0, 2);
    let placed = {
      glyph,
      pen,
      advance: advances[i],
      localStart,
      absoluteStart: [localStart[0] + pen, localStart[1]],
      // Keep each outline in its own local coordinates (I starts at 201);
      // the pen position is applied by the SVG transform instead.
      path: glyph.path,
    };
    pen += advances[i];
    return placed;
  });
}

function render(placed) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let { glyph, pen } of placed) {
    let box = glyph.bbox;
    minX = Math.min(minX, box.minX + pen);
    minY = Math.min(minY, box.minY);
    maxX = Math.max(maxX, box.maxX + pen);
    maxY = Math.max(maxY, box.maxY);
  }

  let pad = 40;
  let x = minX - pad;
  let y = -maxY - pad;
  let w = maxX - minX + pad * 2;
  let h = maxY - minY + pad * 2;
  let d = placed
    .map(
      ({ glyph, pen }) =>
        `<path d="${glyph.path.toSVG()}" transform="translate(${pen} 0) scale(1,-1)" fill="#f4f1ea"/>`,
    )
    .join('\n  ');

  return {
    width: w,
    height: h,
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${Math.round((480 * w) / h)}" height="480">
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#111"/>
  ${d}
</svg>
`,
  };
}

function describe(placed, total) {
  for (let { glyph, pen, advance, localStart, absoluteStart } of placed) {
    console.log(
      `pen ${pen}  gid ${glyph.id} (${glyph.name})  advance ${advance}  ` +
        `local start ${localStart[0]},${localStart[1]}  ` +
        `absolute start ${absoluteStart[0]},${absoluteStart[1]}  ` +
        `top ${glyph.bbox.maxY}`,
    );
  }
  console.log(`total advance ${total}`);
}

// Delivered version: I is glyph 918.
let advances = run.positions.map((p) => p.xAdvance);
check(
  run.glyphs,
  advances,
  expected.ids,
  expected.advances,
  expected.total,
  'layout',
);
checkOutlines(run.glyphs, 'layout');

let placed = place(run.glyphs, advances);
let delivered = render(placed);
fs.writeFileSync(new URL('./out.svg', import.meta.url), delivered.svg);

console.log(`word ${text}`);
describe(placed, expected.total);
console.log('wrote preview/out.svg (delivered: I is 918, total 2629)');

// Comparison only: I drawn with I.alt (44) and measured at 682. This file is
// a reference for the rejected version and is never the delivered preview.
let altGlyphs = [run.glyphs[0], font.getGlyph(44), run.glyphs[2]];
let altAdvances = [expected.advances[0], 682, expected.advances[2]];
check(
  altGlyphs,
  altAdvances,
  [43, 44, 45],
  [1511, 682, 547],
  2740,
  'comparison',
);

let altPlaced = place(altGlyphs, altAdvances);
let alt = render(altPlaced);
fs.writeFileSync(new URL('./out-44.svg', import.meta.url), alt.svg);
describe(altPlaced, 2740);
console.log(
  'wrote preview/out-44.svg (comparison only: I.alt is 44, total 2740; not delivered)',
);
