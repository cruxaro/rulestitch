import { compareTokens, declarationEvidence, difference, portableReport } from './analysis.js';
import { limits, parseJSON, readProject } from './model.js';
import { computedTokens, fitPreview, measureFrame, prepare, renderFrame } from './preview.js';
import { sample } from './sample.js';

const $ = id => document.getElementById(id);
const frames = { baseline: $('baseline-frame'), candidate: $('candidate-frame') };
const control = id => $(id).value;
const selectors = ['component', 'theme', 'state', 'viewport'];
const label = name => name.replaceAll('-', ' ').replace(/^./, letter => letter.toUpperCase());
const bound = (number, min, max) => Math.max(min, Math.min(max, number));
let project = readProject(sample);
let report;
let ready = false;
let importKind = 'project';
let importGeneration = 0;
let previewHeight = 180;
const geometryLabels = { x: 'X (px)', y: 'Y (px)', width: 'Width (px)', height: 'Height (px)',
  scrollWidth: 'Scroll width (px)', childBands: 'Vertical child bands' };

function node(tag, className, ...contents) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...contents.flat().filter(value => value !== null && value !== undefined));
  return element;
}
function select(id, entries, fallback = '') {
  const field = $(id);
  const selected = field.value;
  field.replaceChildren(...entries.map(([key, name]) => {
    const entry = node('option', '', name);
    entry.value = key;
    return entry;
  }));
  field.value = entries.some(([key]) => key === selected) ? selected : fallback || entries[0]?.[0] || '';
}
function announce(message, error = false) {
  $('status').textContent = message;
  $('status').classList.toggle('error', error);
}
function pairs(items) {
  return items.map(item => [item.id, item.name]);
}
function renderChoices() {
  $('project-title').textContent = project.title;
  select('component', pairs(project.components));
  select('theme', project.themes.map(name => [name, label(name)]));
  select('viewport', project.breakpoints.map(row => [row.id, row.name + ' · ' + row.width + ' px']));
  updateState();
}
function updateState() {
  select('state', pairs(project.components.find(item => item.id === control('component')).states));
}
function componentNodes(tree) {
  return [tree, ...tree.children.flatMap(componentNodes)];
}
function context() {
  return { component: project.components.find(item => item.id === control('component')), state: control('state'),
    theme: control('theme'), width: project.breakpoints.find(item => item.id === control('viewport')).width };
}
function syncFit() {
  for (const frame of Object.values(frames)) fitPreview(frame, previewHeight);
}

function renderObservation() {
  if (!report) return;
  const selected = control('element');
  const changes = report.observations.filter(item => !selected || item.id === selected);
  if (!changes.length) {
    $('effect-list').replaceChildren(node('p', 'empty', 'No measured differences for this selection.'));
    return;
  }
  const list = changes.map(change => {
    const format = value => value === undefined ? '—' : String(value);
    const distinctStyles = change.styles.filter(({ property, before, after }) => !change.geometry.some(metric =>
      metric.name === property && before === metric.before + 'px' && after === metric.after + 'px'));
    const items = [
      ...change.geometry.map(({ name, before, after }) => [geometryLabels[name], before, after]),
      ...distinctStyles.map(({ property, before, after }) => [property, before, after]),
    ];
    const table = node('table', 'delta-table',
      node('thead', '', node('tr', '', ['Measurement', 'Baseline', 'Candidate'].map(title => node('th', '', title)))),
      node('tbody', '', items.map(([name, before, after]) => node('tr', '',
        node('th', '', name), node('td', '', format(before)), node('td', '', format(after))))));
    const moved = change.geometry.some(entry => entry.name === 'x' || entry.name === 'y');
    const captions = change.changedBindings.length
      ? 'Changed token bindings on this element: ' + change.changedBindings.join(', ') + '.'
      : moved ? 'This element moved without a changed direct token binding. Changes elsewhere in the component may account for its movement.'
        : 'This element has no changed direct token binding in this context.';
    const item = node('details', 'effect', node('summary', '', node('code', '', change.id),
      node('span', '', items.length + (items.length === 1 ? ' change' : ' changes'))),
      node('p', 'annotation', captions), node('div', 'table-scroll', table));
    if (selected || change.geometry.some(entry => entry.name === 'childBands')) item.open = true;
    return item;
  });
  $('effect-list').replaceChildren(...list);
}

function tokenChain(value, side) {
  if (!value) return node('p', 'empty', 'Absent');
  const chain = node('ol', 'chain', value.chain.map(id => node('li', '', node('code', '', id))));
  return node('div', 'chain-side', node('strong', '', side), chain,
    node('p', '', node('code', '', value.css), ' · ' + value.type));
}
function renderToken() {
  if (!report) return;
  const row = report.tokens.find(item => item.id === control('token'));
  const panel = $('token-detail');
  if (!row) {
    panel.replaceChildren(node('p', 'empty', 'No tokens in this context.'));
    return;
  }
  const downstream = report.tokens.filter(item =>
    item.id !== row.id && (item.before?.chain.includes(row.id) || item.after?.chain.includes(row.id)));
  panel.replaceChildren(node('div', 'chain-pair', tokenChain(row.before, 'Baseline'), tokenChain(row.after, 'Candidate')),
    node('p', 'annotation', downstream.length ? 'Alias dependents: ' + downstream.map(item => item.id).join(', ') + '.'
      : 'No aliases depend on this token.'));
}

function renderBindings() {
  if (!report) return;
  const selected = control('element');
  const relevant = report.bindings.filter(row => (!selected || row.node === selected) && (selected || row.changed));
  const list = relevant.map(row => {
    const go = node('button', 'token-link', row.token);
    go.type = 'button';
    go.addEventListener('click', () => {
      $('token').value = row.token;
      renderToken();
      $('token').focus();
    });
    return node('li', '', node('div', 'binding-name', node('code', '', row.node + ' · ' + row.property), go),
      node('p', 'annotation', row.before + ' → ' + row.after + ' · Rule ' + row.rule));
  });
  $('binding-list').replaceChildren(list.length ? node('ul', 'bindings', list) :
    node('p', 'empty', selected ? 'No explicit token declarations win on this element.' : 'No winning token binding changed.'));
  renderToken();
}
function evidenceSummary() {
  const changedBands = report.observations.flatMap(item => item.geometry.filter(metric => metric.name === 'childBands')
    .map(metric => ({ id: item.id, ...metric })));
  const count = report.tokens.filter(item => item.type !== 'unchanged').length;
  const elements = report.observations.length;
  const headline = changedBands.length ? changedBands[0].id + ' child bands: ' + changedBands[0].before + ' → ' + changedBands[0].after :
    elements ? elements + (elements === 1 ? ' element changed in this view' : ' elements changed in this view') : 'No measured changes in this view';
  const bindings = report.bindings.filter(item => item.changed).length;
  const text = count + (count === 1 ? ' token changed' : ' tokens changed') + ' · ' + bindings +
    (bindings === 1 ? ' changed winning binding' : ' changed winning bindings');
  $('notice').replaceChildren(node('strong', '', headline), node('span', '', text));
}

function run() {
  if (!ready) return;
  $('export-report').disabled = true;
  try {
    const current = context();
    const scope = project.scopes.get(current.theme);
    const baseline = renderFrame(frames.baseline, current, scope.baseline);
    const candidate = renderFrame(frames.candidate, current, scope.candidate);
    const left = measureFrame(baseline);
    const right = measureFrame(candidate);
    const bindings = declarationEvidence(current.component, current.state, current.width, scope.baseline, scope.candidate);
    const tokens = compareTokens(scope.baseline, scope.candidate);
    const css = { baseline: computedTokens(frames.baseline, scope.baseline), candidate: computedTokens(frames.candidate, scope.candidate) };
    const mismatch = tokens.find(item => (item.before && css.baseline[item.id] !== item.before.css) ||
      (item.after && css.candidate[item.id] !== item.after.css));
    if (mismatch) throw new Error('Browser token resolution differs for ' + mismatch.id + '.');
    report = {
      version: 1, project: project.title, context: { component: current.component.id, state: current.state, theme: current.theme,
        width: current.width, browser: navigator.userAgent },
      tokens, bindings, observations: difference(left, right, bindings), computedTokens: css,
    };
    const browserHeight = Math.max(frames.baseline.contentDocument.getElementById('surface').scrollHeight,
      frames.candidate.contentDocument.getElementById('surface').scrollHeight);
    previewHeight = bound(browserHeight, 140, 700);
    syncFit();
    for (const side of Object.keys(frames)) $(side + '-width').textContent = current.width + ' px viewport';
    select('token', [...tokens].sort((a, b) => Number(a.type === 'unchanged') - Number(b.type === 'unchanged'))
      .map(item => [item.id, item.id + (item.type === 'unchanged' ? '' : ' · ' + item.type)]),
      bindings.find(item => item.changed)?.token);
    select('element', [['', 'All elements'], ...componentNodes(current.component.tree).map(item => [item.id, item.id])]);
    evidenceSummary();
    renderObservation();
    renderBindings();
    if ($('status').classList.contains('error')) announce('');
    if (browserHeight > 700) announce('Preview height is capped at 700 px. The report includes measured geometry beyond that crop.');
    $('export-report').disabled = false;
  } catch (error) {
    report = null;
    for (const id of ['notice', 'effect-list', 'binding-list', 'token-detail']) $(id).replaceChildren();
    announce(error.message, true);
  }
}
function replace(source, message) {
  const next = readProject(source);
  project = next;
  renderChoices();
  announce(message);
  run();
}

for (const id of selectors) $(id).addEventListener('change', () => {
  if (id === 'component') updateState();
  run();
});
$('element').addEventListener('change', () => { renderObservation(); renderBindings(); });
$('token').addEventListener('change', renderToken);
for (const [id, kind] of [['open-project', 'project'], ['open-baseline', 'baseline'], ['open-candidate', 'candidate']]) {
  $(id).addEventListener('click', () => { importKind = kind; $('file').click(); });
}
$('load-sample').addEventListener('click', () => {
  importGeneration++;
  replace(sample, 'Toolbar sample loaded.');
});
$('file').addEventListener('change', async event => {
  const input = event.currentTarget;
  const file = input.files[0];
  if (!file) return;
  const kind = importKind;
  const generation = ++importGeneration;
  input.value = '';
  try {
    if (file.size > limits.bytes) throw new Error('Import files can contain up to 1 MB.');
    const data = await file.arrayBuffer();
    if (generation !== importGeneration) return;
    const source = parseJSON(new TextDecoder('utf-8', { fatal: true }).decode(data));
    const next = kind === 'project' ? source :
      { ...project.source, [kind]: { ...project.source[kind], tokens: source } };
    replace(next, kind === 'project' ? 'Project imported.' : label(kind) + ' tokens imported.');
  } catch (error) {
    if (generation === importGeneration) announce('Import rejected. ' + error.message, true);
  }
});
$('export-report').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(portableReport(report), null, 2) + '\n'], { type: 'application/json' }));
  const link = node('a');
  link.href = url;
  link.download = 'rulestitch-impact.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
});

const resize = new ResizeObserver(syncFit);
for (const frame of Object.values(frames)) resize.observe(frame.parentElement.parentElement);
renderChoices();
try {
  await Promise.all(Object.values(frames).map(prepare));
  ready = true;
  run();
} catch (error) { announce(error.message, true); }
