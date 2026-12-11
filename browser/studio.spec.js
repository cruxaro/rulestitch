import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const baseline = page => page.frameLocator('#baseline-frame');
const candidate = page => page.frameLocator('#candidate-frame');
const element = (frame, id) => frame.locator('[data-node="' + id + '"]');
const y = locator => locator.evaluate(el => el.getBoundingClientRect().top);

async function accessibility(page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
}

test('desktop measures a real toolbar wrap and exports exact and observed evidence', async ({ page }, info) => {
  const clientErrors = [];
  page.on('pageerror', error => clientErrors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await expect(page.locator('#notice')).toContainText('toolbar child bands: 1 → 2');
  await expect(page.locator('#notice')).toContainText('3 tokens changed · 1 changed winning binding');
  await expect(element(baseline(page), 'toolbar')).toHaveCSS('column-gap', '8px');
  await expect(element(candidate(page), 'toolbar')).toHaveCSS('column-gap', '30px');
  await expect(element(candidate(page), 'toolbar')).toHaveCSS('flex-wrap', 'wrap');
  expect(await y(element(baseline(page), 'export'))).toBe(await y(element(baseline(page), 'select')));
  expect(await y(element(candidate(page), 'export'))).toBeGreaterThan(await y(element(candidate(page), 'select')));
  await expect(page.locator('#token-detail')).toContainText('size.toolbar-gap');
  await accessibility(page);
  await page.screenshot({ path: info.outputPath('rulestitch-desktop.png'), fullPage: true });

  const ready = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export report' }).click();
  const report = JSON.parse(await readFile(await (await ready).path(), 'utf8'));
  expect(report.context.width).toBe(440);
  expect(report.bindings.filter(row => row.changed).map(row => [row.node, row.property, row.token])).toEqual([
    ['toolbar', 'column-gap', 'size.toolbar-control-gap'],
  ]);
  expect(report.tokens.find(row => row.id === 'size.toolbar-control-gap').after.target).toBe('size.toolbar-gap');
  expect(report.tokens.find(row => row.id === 'size.toolbar-gap').after.target).toBe('size.space');
  expect(report.computedTokens.candidate['size.toolbar-control-gap']).toBe('30px');
  expect(report.observations.find(row => row.id === 'export').changedBindings).toEqual([]);
  expect(report.observations.find(row => row.id === 'toolbar').geometry).toContainEqual({ name: 'childBands', before: 1, after: 2 });

  await page.getByRole('combobox', { name: 'Viewport', exact: true }).selectOption('wide');
  await expect(element(candidate(page), 'heading')).toHaveCSS('font-size', '24px');
  expect(await y(element(candidate(page), 'export'))).toBe(await y(element(candidate(page), 'select')));
  await page.getByRole('combobox', { name: 'Theme', exact: true }).selectOption('night');
  await expect(element(candidate(page), 'card')).toHaveCSS('background-color', 'rgb(37, 57, 52)');
  await page.getByRole('combobox', { name: 'State', exact: true }).selectOption('filtering');
  await expect(element(candidate(page), 'filter')).toHaveCSS('font-weight', '680');
  expect(clientErrors).toEqual([]);
});

test('mobile imports an unrelated component and standalone tokens without external preview requests', async ({ browser }, info) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    baseURL: 'http://127.0.0.1:8083' });
  const page = await context.newPage();
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  try {
    await page.goto('/');
    await expect(page.locator('#notice')).toContainText('toolbar child bands: 1 → 2');
    await accessibility(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath('rulestitch-mobile.png'), fullPage: true });

    const picker = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Import project' }).click();
    await (await picker).setFiles('examples/notice.json');
    await expect(page.getByRole('heading', { name: 'Service notice colors' })).toBeVisible();
    await expect(element(candidate(page), 'title')).toHaveText('Pickup desk moved');
    await expect(element(candidate(page), 'panel')).toHaveCSS('background-color', 'rgb(220, 239, 246)');
    await expect(element(baseline(page), 'panel')).toHaveCSS('background-color', 'rgb(244, 247, 237)');
    await page.getByRole('combobox', { name: 'Element', exact: true }).selectOption('panel');
    const moved = page.getByRole('row').filter({ hasText: 'X (px)' });
    await expect(moved.getByRole('cell')).toHaveText(['0', '12']);
    expect(await element(candidate(page), 'panel').evaluate(el => el.ownerDocument.defaultView.innerWidth)).toBe(480);
    await page.getByRole('combobox', { name: 'State', exact: true }).selectOption('priority');
    await expect(element(candidate(page), 'title')).toHaveCSS('font-weight', '900');

    await page.getByText('Token files', { exact: true }).click();
    const tokens = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Import candidate tokens' }).click();
    await (await tokens).setFiles('examples/notice-next.tokens.json');
    await expect(page.getByRole('status')).toHaveText('Candidate tokens imported.');
    await expect(element(candidate(page), 'panel')).toHaveCSS('background-color', 'rgb(244, 247, 237)');
    await expect(element(candidate(page), 'copy')).toHaveCSS('color', 'rgb(33, 79, 106)');
    await expect(page.locator('#binding-list')).toContainText('panel · color');

    const invalid = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Import project' }).click();
    await (await invalid).setFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{') });
    await expect(page.getByRole('status')).toContainText('Import rejected.');
    await expect(element(candidate(page), 'title')).toHaveText('Pickup desk moved');
    expect(requests.filter(url => !url.startsWith('http://127.0.0.1:8083/'))).toEqual([]);
  } finally { await context.close(); }
});

test('protects the static preview boundary and keeps its sandbox scriptless', async ({ page, request }) => {
  const preview = await request.get('/preview.html');
  expect(preview.headers()['content-security-policy']).toContain("default-src 'none'; script-src 'none'; style-src 'none'; connect-src 'none'");
  expect(preview.headers()['content-security-policy']).toContain('sandbox allow-same-origin');
  expect((await request.get('/package.json')).status()).toBe(404);
  expect((await request.post('/preview.html')).status()).toBe(405);
  expect((await request.get('/', { headers: { Host: 'example.invalid:8083' } })).status()).toBe(421);
  await page.goto('/');
  await expect(page.locator('#baseline-frame')).toHaveAttribute('sandbox', 'allow-same-origin');
  await expect(page.locator('#candidate-frame')).toHaveAttribute('sandbox', 'allow-same-origin');
});
