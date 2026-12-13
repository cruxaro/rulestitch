# Rulestitch

Review how a design-token revision changes a component before merging it. Rulestitch renders the same component with two token sets, traces the winning token declarations, and records the computed style and layout differences the browser observes.

![The toolbar fits on one row at baseline and wraps in the candidate, with dependency and measurement evidence below](docs/screenshots/desktop.png)

[Narrow layout](docs/screenshots/narrow.png)

## Run

Install Node.js 24 or newer. The local editor has no runtime dependencies.

Sign in to GitHub CLI with an account that has access to the private repository.

```sh
gh repo clone cruxaro/rulestitch
cd rulestitch
npm start
```

Open [http://127.0.0.1:8083](http://127.0.0.1:8083). Set `PORT` to run on another loopback port.

## Compare a change

1. Open the toolbar sample at **Compact**. The candidate raises the gap from 8 px to 30 px. At the same 440 px viewport, four controls fit on one row in the baseline and wrap to two rows in the candidate.
2. Follow **Token dependencies** from `toolbar · column-gap` through `size.toolbar-control-gap` and `size.toolbar-gap` to `size.space`. In **Observed changes**, the Export control moves down even though its own token bindings are stable.
3. Switch to **Wide** to see both versions fit on one row. Select **Night** or **Filter active** to see how theme and state affect the same controlled comparison.
4. Import [Service notice colors](examples/notice.json) to inspect a separate component. The browser records the candidate panel moving 12 px to the right. Under **Token files**, import [the alternate candidate tokens](examples/notice-next.tokens.json). The panel returns to its baseline position and background, and the new text color inherits into its children.
5. **Export report** saves the active browser, component, theme, state, viewport, token graph, winning token declarations and measured differences.

Use the [bundle format](docs/format.md) to write a component and token set. Each comparison holds tree and layout rules constant. Theme overlays apply to each token set before resolving aliases. The browser session keeps the loaded project in memory, and source JSON remains in its original files.

## Verification

```sh
npm ci --ignore-scripts
npm test
npx playwright install chromium
npm run test:browser
```

The Node suite compares alias chains with a separate iterative reference and checks theme overlays, import validation and declaration precedence. Chromium tests exercise the toolbar at two widths, theme and state changes, a custom import, standalone token replacement, report export and desktop and narrow layouts.

The previews cover the documented declarative component grammar. Reports measure one browser and viewport at a time. The visual comparison presents browser renderings and computed differences. It has no screenshot similarity score, and observed movement does not establish a unique causal token when several bindings change.

[Design](docs/design.md) · [Security](SECURITY.md) · [MIT license](LICENSE)
