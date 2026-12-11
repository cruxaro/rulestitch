export const limits = Object.freeze({ bytes: 1_000_000, tokens: 320, depth: 12, components: 16,
  nodes: 100, rules: 180, states: 12, themes: 12, breakpoints: 12 });
const idPattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const pathPattern = /^\{([a-z][a-z0-9]*(?:-[a-z0-9]+)*(?:\.[a-z][a-z0-9]*(?:-[a-z0-9]+)*)*)\}$/;
const styleDimensions = ['width', 'height', 'min-width', 'max-width', 'min-height', 'max-height',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'margin-top', 'margin-right', 'margin-bottom',
  'margin-left', 'column-gap', 'row-gap', 'border-width', 'border-radius', 'font-size', 'letter-spacing'];
const styleColors = ['color', 'background-color', 'border-color'];
const styleNumbers = ['flex-grow', 'flex-shrink', 'font-weight', 'line-height', 'opacity'];
const styleChoices = {
  display: ['block', 'inline', 'inline-block', 'flex', 'inline-flex', 'none'],
  'flex-wrap': ['wrap', 'nowrap'],
  'flex-direction': ['row', 'column'],
  'justify-content': ['start', 'center', 'end', 'space-between', 'space-around'],
  'align-items': ['start', 'center', 'end', 'stretch', 'baseline'],
  'white-space': ['normal', 'nowrap', 'pre-wrap'],
  'text-align': ['start', 'center', 'end'],
  'border-style': ['none', 'solid', 'dashed', 'dotted'],
};
const tags = new Set(['div', 'section', 'header', 'nav', 'h2', 'h3', 'p', 'span', 'strong', 'button', 'ul', 'li']);
const tokenTypes = new Set(['dimension', 'number', 'color']);
export const properties = [...styleDimensions, ...styleColors, ...styleNumbers, ...Object.keys(styleChoices)];

function need(test, issue) {
  if (!test) throw new Error(issue);
}
function object(value, label) {
  need(value && typeof value === 'object' && !Array.isArray(value), label + ' must be an object.');
  return value;
}
function array(value, label, limit, min = 0) {
  need(Array.isArray(value) && value.length >= min && value.length <= limit,
    label + ' must have ' + min + ' to ' + limit + ' entries.');
  return value;
}
function text(value, label, max = 80, empty = false) {
  need(typeof value === 'string' && value.length <= max && (empty || value.trim()) && !/[\x00-\x1f\x7f]/.test(value),
    label + ' must be ' + (empty ? 'at most ' : '1 to ') + max + ' characters.');
  return value;
}
function identifier(value, label) {
  need(typeof value === 'string' && value.length <= 40 && idPattern.test(value),
    label + ' must use lowercase letters, digits and single hyphens.');
  return value;
}
function inRange(value, min, max) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}
function viewport(value, label) {
  need(Number.isInteger(value) && inRange(value, 240, 1200), label + ' must be an integer from 240 to 1200.');
  return value;
}
function only(value, keys, label) {
  for (const name of Object.keys(value)) need(keys.includes(name), label + ' contains unsupported field ' + name + '.');
}
function alias(value) {
  return typeof value === 'string' ? pathPattern.exec(value)?.[1] : undefined;
}

function color(value, label) {
  if (typeof value === 'string') {
    need(/^#(?:[a-f0-9]{3}|[a-f0-9]{6}|[a-f0-9]{8})$/i.test(value), label + ' must use a hexadecimal sRGB color.');
    return value.toLowerCase().replace(/^#([a-f0-9])([a-f0-9])([a-f0-9])$/, '#$1$1$2$2$3$3');
  }
  const item = object(value, label);
  only(item, ['colorSpace', 'components', 'alpha', 'hex'], label);
  const alpha = item.alpha ?? 1;
  need(item.colorSpace === 'srgb' && Array.isArray(item.components) && item.components.length === 3 &&
    item.components.every(part => inRange(part, 0, 1)) && inRange(alpha, 0, 1), label + ' must use finite sRGB components.');
  return '#' + [...item.components, ...(alpha < 1 ? [alpha] : [])].map(part =>
    Math.round(part * 255).toString(16).padStart(2, '0')).join('');
}

function literalToken(value, type, name) {
  if (type === 'color') return color(value, name);
  if (type === 'number') {
    need(inRange(value, 0, 2000), name + ' must be between 0 and 2000.');
    return String(value);
  }
  const dim = object(value, name);
  only(dim, ['value', 'unit'], name);
  need((dim.unit === 'px' && inRange(dim.value, 0, 2000)) || (dim.unit === 'rem' && inRange(dim.value, 0, 50)),
    name + ' needs a dimension of 0–2000 px or 0–50 rem.');
  return dim.value + dim.unit;
}

export function flatten(document, layer = 'base') {
  const result = new Map();
  let visited = 0;
  function walk(input, path, inherited) {
    const label = path.join('.') || 'Token group';
    const entry = object(input, label);
    need(path.length <= limits.depth && ++visited <= limits.tokens * 3, 'Token groups exceed the nesting or entry limit.');
    const type = entry.$type ?? inherited;
    if (type !== undefined) need(tokenTypes.has(type), label + ' has an unsupported token type.');
    if (Object.hasOwn(entry, '$value')) {
      only(entry, ['$type', '$value', '$description', '$extensions'], label);
      need(path.length > 0 && result.size < limits.tokens, 'Expected at most 320 named tokens per layer.');
      const target = alias(entry.$value);
      need(target || type, label + ' needs a type or a token alias.');
      result.set(label, { type, layer, target, css: target ? undefined : literalToken(entry.$value, type, label) });
      return;
    }
    for (const [key, value] of Object.entries(entry)) {
      if (['$schema', '$type', '$description', '$extensions'].includes(key)) continue;
      walk(value, [...path, identifier(key, 'Token segment')], type);
    }
  }
  walk(document, [], undefined);
  return result;
}

export function resolve(tokens) {
  const done = new Map();
  const active = new Set();
  function visit(id) {
    if (done.has(id)) return done.get(id);
    need(!active.has(id), 'Alias cycle ' + [...active, id].join(' → ') + '.');
    const item = tokens.get(id);
    need(item, 'Missing token ' + id + '.');
    active.add(id);
    const next = item.target ? visit(item.target) : null;
    need(!next || !item.type || item.type === next.type, 'Token ' + id + ' aliases a different type.');
    const value = { id, type: next?.type ?? item.type, css: next?.css ?? item.css, layer: item.layer,
      target: item.target ?? null, chain: [id, ...(next?.chain ?? [])] };
    active.delete(id);
    done.set(id, value);
    return value;
  }
  for (const id of [...tokens.keys()].sort()) visit(id);
  return done;
}

function named(values, label, max, add = () => ({})) {
  const seen = new Set();
  return array(values, label, max, 1).map(value => {
    const item = object(value, label);
    const id = identifier(item.id, label + ' ID');
    need(!seen.has(id), 'Duplicate ' + label + ' ID ' + id + '.');
    seen.add(id);
    return { id, name: text(item.name, label + ' name'), ...add(item) };
  });
}

function checkNumber(value, property) {
  if (property === 'opacity') return inRange(value, 0, 1);
  if (property === 'font-weight') return Number.isInteger(value) && inRange(value, 1, 1000);
  if (property === 'line-height') return inRange(value, 0, 10);
  return inRange(value, 0, 50);
}
function checkDimension(value) {
  const size = /^(\d+(?:\.\d+)?)(px|rem|%)$/.exec(value);
  return size && inRange(Number(size[1]), 0, { px: 2000, rem: 50, '%': 100 }[size[2]]);
}
function parseStyle(property, value) {
  const target = alias(value);
  const type = styleDimensions.includes(property) ? 'dimension' : styleColors.includes(property) ? 'color' :
    styleNumbers.includes(property) ? 'number' : null;
  if (target && type) return { property, target, type };
  if (type === 'dimension') need(typeof value === 'string' && checkDimension(value) &&
    (!value.endsWith('%') || !['border-width', 'letter-spacing'].includes(property)), property + ' needs a bounded CSS length.');
  else if (type === 'color') return { property, css: value === 'transparent' ? value : color(value, property) };
  else if (type === 'number') need(checkNumber(value, property), property + ' needs a bounded numeric value.');
  else need(styleChoices[property]?.includes?.(value), property + ' has an unsupported value.');
  return { property, css: String(value) };
}

function component(item) {
  only(item, ['id', 'name', 'states', 'tree', 'rules'], 'Component');
  const states = named(item.states, 'State', limits.states, state => {
    only(state, ['id', 'name'], 'State');
  });
  const ids = new Set();
  function addNode(raw, depth) {
    const entry = object(raw, 'Element');
    only(entry, ['id', 'tag', 'text', 'children'], 'Element');
    const id = identifier(entry.id, 'Element ID');
    need(!ids.has(id), 'Duplicate element ' + id + '.');
    need(ids.size < limits.nodes && depth <= limits.depth, 'Component tree exceeds its node or nesting limit.');
    ids.add(id);
    need(tags.has(entry.tag), 'Unsupported tag ' + entry.tag + '.');
    const children = array(entry.children ?? [], 'Children', limits.nodes).map(child => addNode(child, depth + 1));
    return { id, tag: entry.tag, text: text(entry.text ?? '', 'Element text', 180, true), children };
  }
  const tree = addNode(item.tree, 1);
  const rules = array(item.rules, 'Rules', limits.rules).map((value, index) => {
    const rule = object(value, 'Rule');
    only(rule, ['node', 'when', 'styles'], 'Rule');
    need(ids.has(rule.node), 'Rule references an unknown element.');
    const when = object(rule.when ?? {}, 'Rule conditions');
    only(when, ['state', 'minWidth', 'maxWidth'], 'Rule conditions');
    const state = when.state ?? null;
    need(state === null || states.some(row => row.id === state), 'Rule references an unknown state.');
    const min = when.minWidth == null ? 240 : viewport(when.minWidth, 'Rule minimum width');
    const max = when.maxWidth == null ? 1200 : viewport(when.maxWidth, 'Rule maximum width');
    need(min <= max, 'Rule width range is reversed.');
    const styles = Object.entries(object(rule.styles, 'Styles')).map(([property, style]) => {
      need(properties.includes(property), 'Unsupported property ' + property + '.');
      return parseStyle(property, style);
    });
    return { node: rule.node, state, min, max, styles, index: index + 1 };
  });
  return { states, tree, rules };
}

function snapshot(input, label) {
  const value = object(input, label);
  only(value, ['tokens', 'themes'], label);
  const base = flatten(value.tokens);
  const overlays = new Map();
  for (const [id, doc] of Object.entries(object(value.themes ?? {}, 'Themes'))) {
    need(overlays.size < limits.themes && identifier(id, 'Theme ID') !== 'base', 'Use up to 12 named themes other than base.');
    overlays.set(id, flatten(doc, id));
  }
  return { base, overlays };
}
function bindings(components, tokens, context) {
  for (const entry of components) {
    for (const rule of entry.rules) {
      for (const style of rule.styles) {
        if (!style.target) continue;
        const value = tokens.get(style.target);
        need(value && value.type === style.type &&
          (value.type !== 'number' || checkNumber(Number(value.css), style.property)),
        context + ' needs a compatible ' + style.type + ' token ' + style.target + ' for ' + style.property + '.');
      }
    }
  }
}

export function readProject(input) {
  const source = object(input, 'Project');
  only(source, ['version', 'title', 'baseline', 'candidate', 'breakpoints', 'components'], 'Project');
  need(source.version === 1, 'Expected a version 1 Rulestitch project.');
  const title = text(source.title, 'Project title');
  const breakpoints = named(source.breakpoints, 'Viewport', limits.breakpoints, row => {
    only(row, ['id', 'name', 'width'], 'Viewport');
    return { width: viewport(row.width, 'Viewport width') };
  });
  const components = named(source.components, 'Component', limits.components, component);
  const baseline = snapshot(source.baseline, 'Baseline');
  const candidate = snapshot(source.candidate, 'Candidate');
  const themes = ['base', ...[...new Set([...baseline.overlays.keys(), ...candidate.overlays.keys()])].sort()];
  const scopes = new Map();
  for (const theme of themes) {
    const pair = {};
    for (const [name, side] of [['baseline', baseline], ['candidate', candidate]]) {
      pair[name] = resolve(new Map([...side.base, ...side.overlays.get(theme) ?? []]));
      need(pair[name].size <= limits.tokens, 'A resolved theme can contain at most 320 tokens.');
      bindings(components, pair[name], name + ' / ' + theme);
    }
    scopes.set(theme, pair);
  }
  return { title, breakpoints, components, themes, scopes, source };
}

export function parseJSON(input) {
  need(typeof input === 'string' && input.length <= limits.bytes && new TextEncoder().encode(input).length <= limits.bytes,
    'Import files can contain up to 1 MB.');
  try { return JSON.parse(input); }
  catch { throw new Error('The file is not valid JSON.'); }
}

export const cssName = id => '--rs-' + id.replaceAll('.', '--');
