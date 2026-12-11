import { cssName } from './model.js';

export const presentRules = (component, state) => component.rules.filter(rule => !rule.state || rule.state === state);

export function winningDeclarations(component, state, width) {
  const winning = new Map();
  for (const rule of presentRules(component, state)) {
    if (width < rule.min || width > rule.max) continue;
    for (const style of rule.styles) {
      const key = rule.node + '.' + style.property;
      winning.set(key, { node: rule.node, rule: rule.index, ...style });
    }
  }
  return [...winning.values()];
}

export function compareTokens(baseline, candidate) {
  const all = [...new Set([...baseline.keys(), ...candidate.keys()])].sort();
  return all.map(id => {
    const before = baseline.get(id) ?? null;
    const after = candidate.get(id) ?? null;
    if (!before || !after || before.css !== after.css || before.type !== after.type) {
      return { id, type: before && after ? 'value' : before ? 'removed' : 'added', before, after };
    }
    const rewired = before.chain.length !== after.chain.length || before.chain.some((token, index) => token !== after.chain[index]);
    return { id, before, after, type: rewired || before.layer !== after.layer ? 'provenance' : 'unchanged' };
  });
}

export function declarationEvidence(component, state, width, baseline, candidate) {
  return winningDeclarations(component, state, width).filter(item => item.target).map(item => {
    const before = baseline.get(item.target);
    const after = candidate.get(item.target);
    return { node: item.node, property: item.property, rule: item.rule, token: item.target,
      before: before.css, after: after.css, changed: before.css !== after.css };
  });
}

export function portableReport(report) {
  const definition = token => token && { type: token.type, css: token.css, layer: token.layer, target: token.target };
  const tokens = report.tokens.map(({ id, type, before, after }) => ({ id, type, before: definition(before), after: definition(after) }));
  return { ...report, tokens };
}

export function styleSheet(component, state, tokens) {
  const declarations = [...tokens.values()].map(token =>
    cssName(token.id) + ':' + (token.target ? 'var(' + cssName(token.target) + ')' : token.css));
  const rules = presentRules(component, state).map(rule => {
    const body = rule.styles.map(style => style.property + ':' +
      (style.target ? 'var(' + cssName(style.target) + ')' : style.css)).join(';');
    return '@media (min-width:' + rule.min + 'px) and (max-width:' + rule.max +
      'px){[data-node="' + rule.node + '"]{' + body + '}}';
  });
  return ':root{' + declarations.join(';') + '}\n' + rules.join('\n');
}

export function difference(baseline, candidate, bindings) {
  return [...baseline].map(([id, before]) => {
    const after = candidate.get(id);
    const styles = Object.entries(before.style).filter(([name, value]) => after.style[name] !== value)
      .map(([property, value]) => ({ property, before: value, after: after.style[property] }));
    const geometry = Object.entries(before.geometry).filter(([name, value]) => after.geometry[name] !== value)
      .map(([name, value]) => ({ name, before: value, after: after.geometry[name] }));
    const own = bindings.filter(binding => binding.node === id && binding.changed).map(binding => binding.token);
    return { id, styles, geometry, changedBindings: [...new Set(own)] };
  }).filter(entry => entry.styles.length || entry.geometry.length);
}
