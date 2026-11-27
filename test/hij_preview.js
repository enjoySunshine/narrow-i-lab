import * as fontkit from 'fontkit';
import assert from 'assert';

describe('HIJ preview', function () {
  let font = fontkit.openSync(
    new URL('data/OpenSans/OpenSans-Regular.ttf', import.meta.url),
  );

  it('should keep H and J on their own glyphs', function () {
    let h = font.glyphForCodePoint(0x48);
    let j = font.glyphForCodePoint(0x4a);

    assert.equal(h.id, 43);
    assert.equal(h.advanceWidth, 1511);
    assert.equal(h.bbox.minX, 201);

    assert.equal(j.id, 45);
    assert.equal(j.advanceWidth, 547);
    // J reaches left of its own origin; an advance change must not erase it.
    assert.equal(j.bbox.minX, -160);
  });

  it('should use I as glyph 918, not the I.alt at 44', function () {
    let i = font.glyphForCodePoint(0x49);
    assert.equal(i.id, 918);
    assert.equal(i.name, 'I');

    let alt = font.getGlyph(44);
    assert.equal(alt.name, 'I.alt');
    assert.equal(alt.advanceWidth, 682);

    // The two designs differ in advance and in where the outline starts.
    assert.equal(i.advanceWidth, 571);
    assert.notEqual(i.advanceWidth, alt.advanceWidth);
    assert.deepEqual(i.path.commands[0].args.slice(0, 2), [201, 0]);
    assert.deepEqual(alt.path.commands[0].args.slice(0, 2), [598, 0]);
  });

  it('should draw I at 918 with its own outline and advance', function () {
    let i = font.getGlyph(918);

    // Advance and outline must come from the same glyph: I is narrow ink
    // (201..371, width 170) with a much wider 571 advance.
    assert.equal(i.bbox.minX, 201);
    assert.equal(i.bbox.maxX, 371);
    assert.equal(i.bbox.maxX - i.bbox.minX, 170);
    assert.equal(i.bbox.maxY, 1462);
    assert.equal(i.advanceWidth, 571);
  });

  it('should lay out HIJ with total advance 2629', function () {
    let run = font.layout('HIJ');

    assert.deepEqual(
      run.glyphs.map((g) => g.id),
      [43, 918, 45],
    );
    assert.deepEqual(
      run.positions.map((p) => p.xAdvance),
      [1511, 571, 547],
    );
    assert.equal(run.advanceWidth, 2629);

    // 1511 + 571 + 547; 682 for I would give 2740 instead.
    assert.equal(1511 + 571 + 547, 2629);
    assert.notEqual(1511 + 682 + 547, 2629);
  });

  it('should place I after H and keep its outline local start at 201', function () {
    let run = font.layout('HIJ');
    let [, i] = run.glyphs;

    assert.equal(i.id, 918);
    assert.deepEqual(i.path.commands[0].args.slice(0, 2), [201, 0]);

    // Placement comes from the pen, not from rewriting the outline.
    let pen = run.positions[0].xAdvance;
    assert.equal(pen, 1511);
    assert.equal(201 + pen, 1712);
  });

  it('should never put glyph 44 in the HIJ run', function () {
    let run = font.layout('HIJ');
    assert(!run.glyphs.some((g) => g.id === 44));
    assert.deepEqual(
      run.glyphs.map((g) => g.name),
      ['H', 'I', 'J'],
    );
  });
});
