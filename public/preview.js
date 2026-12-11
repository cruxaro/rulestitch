import { styleSheet } from './analysis.js';
import { cssName, properties } from './model.js';

const base = `
:root{font:16px system-ui,sans-serif;color:#222922;background:#fff;overflow:hidden;}
*{box-sizing:border-box;}
body{margin:0;}
#surface{display:flow-root;overflow:hidden;}
h2,h3,p,ul{margin:0;}
button{font:inherit;color:inherit;letter-spacing:inherit;line-height:inherit;background:transparent;border:0;}
`;

export function prepare(frame) {
  return new Promise((ready, fail) => {
    const timer = setTimeout(() => fail(new Error('The local preview did not load.')), 7000);
    function loaded() {
      if (frame.contentWindow.location.pathname !== '/preview.html') return;
      clearTimeout(timer);
      frame.removeEventListener('load', loaded);
      ready(frame);
    }
    frame.addEventListener('load', loaded);
    frame.src = '/preview.html';
  });
}

export function renderFrame(frame, documentContext, tokens) {
  const { component, state, width } = documentContext;
  frame.style.width = width + 'px';
  const doc = frame.contentDocument;
  const view = frame.contentWindow;
  const nodes = new Map();
  function build(item) {
    const el = doc.createElement(item.tag);
    el.dataset.node = item.id;
    if (item.tag === 'button') {
      el.type = 'button';
      el.tabIndex = -1;
    }
    if (item.text) el.append(doc.createTextNode(item.text));
    nodes.set(item.id, el);
    el.append(...item.children.map(build));
    return el;
  }
  const sheet = new view.CSSStyleSheet();
  sheet.replaceSync(base + styleSheet(component, state, tokens));
  doc.adoptedStyleSheets = [sheet];
  doc.getElementById('surface').replaceChildren(build(component.tree));
  if (view.innerWidth !== width) throw new Error('The preview could not establish the selected viewport width.');
  return nodes;
}

const round = value => Math.round(value * 100) / 100;

function childBands(element) {
  const boxes = [...element.children].map(child => child.getBoundingClientRect())
    .filter(rect => rect.width && rect.height).sort((a, b) => a.top - b.top);
  let count = 0;
  let bottom = -Infinity;
  for (const box of boxes) {
    if (box.top >= bottom) count++;
    bottom = Math.max(bottom, box.bottom);
  }
  return count;
}

export function measureFrame(nodes) {
  const surface = nodes.values().next().value.ownerDocument.getElementById('surface');
  const origin = surface.getBoundingClientRect();
  const metrics = new Map();
  for (const [id, element] of nodes) {
    const style = element.ownerDocument.defaultView.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    const geometry = { x: round(rect.x - origin.x), y: round(rect.y - origin.y),
      width: round(rect.width), height: round(rect.height), scrollWidth: element.scrollWidth };
    if (['flex', 'inline-flex'].includes(style.display) && style.flexDirection === 'row') {
      geometry.childBands = childBands(element);
    }
    const measured = Object.fromEntries(properties.map(name => [name, style.getPropertyValue(name)]));
    metrics.set(id, { geometry, style: measured });
  }
  return metrics;
}

export function computedTokens(frame, tokens) {
  const root = frame.contentDocument.documentElement;
  const style = frame.contentWindow.getComputedStyle(root);
  return Object.fromEntries([...tokens.keys()].map(id => [id, style.getPropertyValue(cssName(id)).trim()]));
}

export function fitPreview(frame, height) {
  const viewport = frame.parentElement;
  const slot = viewport.parentElement;
  const width = parseInt(frame.style.width, 10);
  if (!width) return;
  const scale = Math.min(1, Math.max(1, slot.clientWidth) / width);
  viewport.style.width = Math.ceil(width * scale) + 'px';
  viewport.style.height = Math.ceil(height * scale) + 'px';
  frame.style.height = height + 'px';
  frame.style.transform = 'scale(' + scale + ')';
}
