const dim = value => ({ $value: { value, unit: 'px' } });
const color = value => ({ $value: value });
const buttonNodes = [
  { id: 'select', tag: 'button', text: 'Select' }, { id: 'filter', tag: 'button', text: 'Filter' },
  { id: 'columns', tag: 'button', text: 'Columns' }, { id: 'export', tag: 'button', text: 'Export' },
];
const base = {
  size: { $type: 'dimension', space: dim(8), 'toolbar-gap': { $value: '{size.space}' }, 'toolbar-control-gap': { $value: '{size.toolbar-gap}' }, padding: dim(8) },
  color: { $type: 'color', canvas: color('#f5f8f3'), control: color('#ffffff'), ink: color('#203c34'),
    line: color('#a9baad'), accent: color('#d3efe2'), 'toolbar-fill': { $value: '{color.canvas}' } },
};
const night = { color: { $type: 'color', canvas: color('#253934'), control: color('#344d45'),
  ink: color('#edf7ed'), line: color('#6f8d80'), accent: color('#496b5c') } };

export const sample = {
  version: 1,
  title: 'Toolbar spacing revision',
  baseline: { tokens: base, themes: { night } },
  candidate: { tokens: { ...base, size: { ...base.size, space: dim(30) } }, themes: { night } },
  breakpoints: [{ id: 'compact', name: 'Compact', width: 440 }, { id: 'wide', name: 'Wide', width: 640 }],
  components: [{
    id: 'toolbar', name: 'Asset toolbar', states: [{ id: 'normal', name: 'Default' }, { id: 'filtering', name: 'Filter active' }],
    tree: { id: 'card', tag: 'section', children: [
      { id: 'heading', tag: 'h2', text: 'Asset library' },
      { id: 'summary', tag: 'p', text: 'Manage files and collections' },
      { id: 'toolbar', tag: 'div', children: buttonNodes },
    ] },
    rules: [
      { node: 'card', styles: { 'background-color': '{color.toolbar-fill}', color: '{color.ink}',
        'padding-top': '22px', 'padding-bottom': '22px', 'min-height': '166px' } },
      { node: 'heading', styles: { 'font-size': '21px', 'margin-left': '12px', 'margin-right': '12px' } },
      { node: 'summary', styles: { 'font-size': '14px', 'margin-top': '3px', 'margin-left': '12px', 'margin-right': '12px' } },
      { node: 'toolbar', styles: { display: 'flex', 'flex-wrap': 'wrap', 'column-gap': '{size.toolbar-control-gap}',
        'row-gap': '8px', 'margin-top': '14px', 'padding-left': '{size.padding}', 'padding-right': '{size.padding}' } },
      ...buttonNodes.map(({ id }) => ({ node: id, styles: { width: '96px', height: '36px', 'flex-shrink': 0,
        'font-size': '14px', 'white-space': 'nowrap', 'background-color': '{color.control}',
        'border-width': '1px', 'border-style': 'solid', 'border-color': '{color.line}', 'border-radius': '4px' } })),
      { node: 'export', styles: { 'background-color': '{color.accent}' } },
      { node: 'filter', when: { state: 'filtering' }, styles: { 'background-color': '{color.accent}', 'font-weight': 680 } },
      { node: 'heading', when: { minWidth: 600 }, styles: { 'font-size': '24px' } },
    ],
  }],
};
