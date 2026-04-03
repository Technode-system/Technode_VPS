const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const loadTypeScript = require('./load-typescript.cjs');
const api = loadTypeScript(path.resolve(__dirname, '../../next/lib/flow/metrics.ts'), path.resolve(__dirname, '../../next'));
const directory = path.join(__dirname, 'cases');
const seen = new Set();
const files = readdirSync(directory).filter((f) => f.endsWith('.jsonl')).sort();
assert.ok(files.length, 'No regression fixtures found');
for (const file of files) {
  const lines = readFileSync(path.join(directory, file), 'utf8').trim().split('\n');
  for (const line of lines) {
    const c = JSON.parse(line);
    assert.ok(typeof c.name === 'string' && c.name.length > 0);
    assert.ok(!seen.has(c.name), `Duplicate case: ${c.name}`);
    seen.add(c.name);
    test(c.name, () => {
      const before = structuredClone(c);
      assert.equal(c.kind, 'metric');
    assert.equal(api.parseFlowMetricNumber(c.input), c.expected);
    const expected = c.expected === null ? {} : { meter: { 'Flow Rate': c.expected, Totalize: null } };
    assert.deepEqual(api.normalizeIncomingFlowMeters({ meter: { 'Flow Rate': c.input } }), expected);
    assert.equal(api.getFlowMetricValue({ ' FLOW RATE ': c.input }, 'Flow Rate'), c.expected);
      assert.deepEqual(c, before, 'The production function mutated its input');
    });
  }
}
