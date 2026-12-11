import assert from 'node:assert/strict';
import test from 'node:test';
import { compareTokens, declarationEvidence, difference, portableReport, winningDeclarations } from '../public/analysis.js';
import { cssName, flatten, limits, parseJSON, readProject, resolve } from '../public/model.js';
import { sample } from '../public/sample.js';

test('an alias chain follows themed primitives and retains the definition layer', () => {
  const project = readProject(sample);
  const baseline = project.scopes.get('night').baseline;
  assert.deepEqual(baseline.get('color.toolbar-fill'), {
    id: 'color.toolbar-fill', type: 'color', css: '#253934', layer: 'base',
    target: 'color.canvas', chain: ['color.toolbar-fill', 'color.canvas'],
  });
  assert.equal(baseline.get('color.canvas').layer, 'night');
  assert.notEqual(cssName('layout-a.space'), cssName('layout.a-space'));
  const scope = project.scopes.get('base');
  const changed = compareTokens(scope.baseline, scope.candidate).filter(row => row.type === 'value');
  assert.deepEqual(changed.map(row => row.id), ['size.space', 'size.toolbar-control-gap', 'size.toolbar-gap']);
  assert.ok(changed.every(row => row.before.css === '8px' && row.after.css === '30px'));
});

test('missing, mismatched, and circular alias targets fail validation', () => {
  assert.throws(() => resolve(flatten({ a: { $value: '{b}' } })), /Missing token b/);
  assert.throws(() => resolve(flatten({ a: { $type: 'color', $value: '{b}' },
    b: { $type: 'number', $value: 4 } })), /different type/);
  assert.throws(() => resolve(flatten({ a: { $value: '{b}' }, b: { $value: '{a}' } })), /Alias cycle a → b → a/);
  assert.throws(() => resolve(flatten({ a: { $value: '{a}' } })), /Alias cycle a → a/);
  const changed = structuredClone(sample);
  changed.candidate.themes.night.color.canvas = { $value: '{color.toolbar-fill}' };
  assert.throws(() => readProject(changed), /Alias cycle/);
});

test('winner and direct binding follow source order, selected state and viewport inclusively', () => {
  const project = readProject(sample);
  const component = project.components[0];
  const scope = project.scopes.get('base');
  const style = (state, width, id, property) =>
    winningDeclarations(component, state, width).find(row => row.node === id && row.property === property);
  assert.equal(style('normal', 599, 'heading', 'font-size').css, '21px');
  assert.equal(style('normal', 600, 'heading', 'font-size').css, '24px');
  assert.equal(style('filtering', 440, 'filter', 'background-color').target, 'color.accent');
  assert.equal(style('normal', 440, 'filter', 'background-color').target, 'color.control');
  const bindings = declarationEvidence(component, 'normal', 440, scope.baseline, scope.candidate);
  const changed = bindings.filter(row => row.changed);
  assert.equal(changed.length, 1);
  assert.deepEqual([changed[0].node, changed[0].property, changed[0].token],
    ['toolbar', 'column-gap', 'size.toolbar-control-gap']);

  const before = new Map([['export', { style: {}, geometry: { y: 0 } }]]);
  const after = new Map([['export', { style: {}, geometry: { y: 44 } }]]);
  assert.deepEqual(difference(before, after, bindings), [
    { id: 'export', styles: [], geometry: [{ name: 'y', before: 0, after: 44 }], changedBindings: [] },
  ]);
});

test('safe declarative imports reject invalid styles, tags, unknown fields and oversized inputs', () => {
  const attempt = change => {
    const project = structuredClone(sample);
    change(project, project.components[0]);
    return () => readProject(project);
  };
  assert.throws(attempt((_, component) => { component.tree.tag = 'iframe'; }), /Unsupported tag/);
  assert.throws(attempt((_, component) => { component.tree.onclick = 'placeholder'; }), /unsupported field/);
  assert.throws(attempt((_, component) => { component.rules[0].styles['background-image'] = 'unavailable'; }), /Unsupported property/);
  assert.throws(attempt((_, component) => { component.rules[0].styles.color = 'var(--unknown)'; }), /hexadecimal/);
  assert.throws(attempt((_, component) => { component.rules[0].styles['min-height'] = 'auto'; }), /bounded CSS length/);
  assert.throws(attempt((_, component) => { component.rules[0].styles['font-weight'] = '{color.canvas}'; }), /compatible number/);
  assert.throws(attempt((_, component) => { component.rules[0].when = { minWidth: 650, maxWidth: 500 }; }), /reversed/);
  assert.throws(attempt((_, component) => { component.tree.children.push({ ...component.tree.children[0] }); }), /Duplicate element/);
  assert.throws(() => parseJSON(' '.repeat(limits.bytes + 1)), /1 MB/);
  assert.throws(() => parseJSON('[missing]'), /valid JSON/);
});

test('per-token iterative reference resolution agrees across generated alias graphs', () => {
  let seed = 43811;
  const draw = max => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * max);
  };
  for (let run = 0; run < 80; run++) {
    const input = new Map();
    for (let i = 0; i < 50; i++) input.set('t' + i, i && draw(4) ? '{t' + draw(i) + '}' : draw(97));
    const document = Object.fromEntries([...input].reverse().map(([id, value]) => [id, { $type: 'number', $value: value }]));
    const result = resolve(flatten(document));
    for (const id of input.keys()) {
      const chain = [id];
      let value = input.get(id);
      while (typeof value === 'string') {
        const next = value.slice(1, -1);
        chain.push(next);
        value = input.get(next);
      }
      assert.deepEqual(result.get(id).chain, chain);
      assert.equal(result.get(id).css, String(value));
    }
  }
});

test('repointing a token to an equal literal changes the graph and preserves the resolved value', () => {
  const baseline = resolve(flatten({ a: { $value: '{b}' }, b: { $type: 'number', $value: 8 } }));
  const candidate = resolve(flatten({ a: { $type: 'number', $value: 8 }, b: { $type: 'number', $value: 8 } }));
  assert.equal(compareTokens(baseline, candidate).find(row => row.id === 'a').type, 'provenance');
});

test('impact reports preserve long alias paths without repeating them per token and binding', () => {
  const names = Array.from({ length: 160 }, (_, i) => 'long-design-token-name-' + i);
  const definitions = Object.fromEntries(names.map((id, i) => [id, i ? { $value: '{' + names[i - 1] + '}' } :
    { $type: 'dimension', $value: { unit: 'px', value: 8 } }]));
  const baseline = resolve(flatten(definitions));
  const candidate = resolve(flatten({ ...definitions, [names[0]]: { $type: 'dimension', $value: { unit: 'px', value: 30 } } }));
  const component = { rules: Array.from({ length: 80 }, (_, i) => ({ node: 'node-' + i, min: 240, max: 1200,
    index: i + 1, styles: [{ property: 'width', type: 'dimension', target: names.at(-1) }] })) };
  const report = portableReport({ tokens: compareTokens(baseline, candidate),
    bindings: declarationEvidence(component, 'normal', 440, baseline, candidate) });
  assert.equal(report.bindings.length, 80);
  assert.deepEqual(report.bindings[0], { node: 'node-0', property: 'width', token: names.at(-1), rule: 1,
    before: '8px', after: '30px', changed: true });
  const pointers = new Map(report.tokens.map(token => [token.id, token.after.target]));
  const chain = [];
  for (let at = names.at(-1); at !== null; at = pointers.get(at)) {
    assert.ok(chain.length < names.length);
    chain.push(at);
  }
  assert.deepEqual(chain, [...names].reverse());
  assert.ok(JSON.stringify(report).length < 50_000);
});
