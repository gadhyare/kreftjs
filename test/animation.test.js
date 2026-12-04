const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const Kreftjs = require(path.join(__dirname, '..', 'kreftjs.js'));

test('Kreftjs.animate exposes all-platform presets and custom preset registration', () => {
  const presets = Kreftjs.animate.presets;
  for (const name of ['fade', 'slide', 'slide-up', 'slide-down', 'slide-left', 'slide-right', 'scale', 'zoom', 'pop', 'spring', 'flip', 'blur', 'sheet', 'pulse', 'shake']) {
    assert.ok(presets.includes(name), `missing preset: ${name}`);
  }
  Kreftjs.animate.register('custom-bounce', [{ opacity: 0 }, { opacity: 1 }]);
  assert.ok(Kreftjs.animate.presets.includes('custom-bounce'));
  assert.match(Kreftjs.__presetCss, /prefers-reduced-motion:\s*reduce/);
  assert.match(Kreftjs.__presetCss, /\.spring-in\b/);
  assert.match(Kreftjs.__presetCss, /\.sheet-in\b/);
});

test('Kreftjs.animate.run and stagger drive Web Animations API with timing and stagger delays', async () => {
  const calls = [];
  const makeEl = (id) => ({
    nodeType: 1,
    id,
    animate(frames, timing) {
      calls.push({ id, frames, timing });
      return { finished: Promise.resolve() };
    },
  });

  const single = makeEl('card-1');
  await Kreftjs.animate.run(single, 'slide-up', { duration: 220, delay: 10 });
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].timing.duration, 220);
  assert.strictEqual(calls[0].timing.delay, 10);

  calls.length = 0;
  const list = [makeEl('a'), makeEl('b'), makeEl('c')];
  await Kreftjs.animate.stagger(list, 'pop', { stagger: 50, delay: 20 });
  assert.deepStrictEqual(calls.map((c) => c.timing.delay), [20, 70, 120]);
});

test('Kreftjs.animate.spring settles cleanly and respects reducedMotion / setEnabled(false)', async () => {
  const values = [];
  const handle = Kreftjs.animate.spring(0, 100, (v) => values.push(v), { stiffness: 300, damping: 28 });
  const finalVal = await handle.promise;
  assert.strictEqual(finalVal, 100);
  assert.ok(values.length >= 2, 'spring emitted intermediate frames');
  assert.strictEqual(values[values.length - 1], 100);

  Kreftjs.animate.setEnabled(false);
  try {
    assert.strictEqual(Kreftjs.animate.reducedMotion(), true);
    const instant = [];
    const h2 = Kreftjs.animate.spring(0, 50, (v) => instant.push(v));
    assert.strictEqual(await h2.promise, 50);
    assert.deepStrictEqual(instant, [50]);
  } finally {
    Kreftjs.animate.setEnabled(true);
  }
});
