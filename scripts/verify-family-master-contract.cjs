/* Rendered contract: master scope parity, standalone recipes and semantic roles. */
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { strict: assert } = require('node:assert');
const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const root = path.resolve(__dirname, '..');
const base = option('--base', 'http://127.0.0.1:5195');
const output = path.resolve(option('--out', '/private/tmp/threadline-family-master-contract'));
const runtime = option('--playwright', '/Users/danielenicoletti/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { chromium } = createRequire(__filename)(runtime);
const names = [...fs.readFileSync(path.join(root, 'src/ui/design-tokens.ts'), 'utf8').matchAll(/name:\s*['"](--[\w-]+)['"]/g)].map(m => m[1]);
(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: option('--chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'), args: ['--disable-background-networking', '--disable-component-update'] });
  const evidence = { base, source: root, checks: [], external: [], failures: [], errors: [] };
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || ['blob:', 'data:', 'about:'].includes(url.protocol)) return route.continue();
      evidence.external.push(url.href); return route.abort('internetdisconnected');
    });
    const page = await context.newPage();
    page.on('pageerror', e => evidence.errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) evidence.failures.push({ url: r.url(), status: r.status() }); });
    const app = async route => { await page.goto(base + '/?view=family#' + route, { waitUntil: 'networkidle' }); await page.locator('h1').first().waitFor(); await page.evaluate(() => document.fonts.ready); };
    const story = async id => { await page.goto(base + '/storybook/iframe.html?id=' + id + '&viewMode=story', { waitUntil: 'networkidle' }); await page.locator('.family-ui-scope').waitFor(); };
    const style = locator => locator.evaluate(e => { const s = getComputedStyle(e); return { height: e.getBoundingClientRect().height, display: s.display, padding: s.padding, radius: s.borderRadius, border: s.borderStyle, background: s.backgroundColor, font: s.fontSize }; });
    await app('/family/ux-client-anika/documents');
    const dropzone = await style(page.locator('[data-ui="family-dropzone"]'));
    await story('components-family-actions--document-dropzone');
    const catalogueDropzone = await style(page.locator('[data-ui="family-dropzone"]'));
    assert.deepEqual(catalogueDropzone, dropzone, 'Dropzone must render identically in app and catalogue scopes');
    assert.equal(dropzone.height, 180); assert.equal(dropzone.border, 'dashed');
    evidence.checks.push({ name: 'dropzone scope parity', dropzone, catalogueDropzone });
    await story('components-family-actions--dragging-document');
    const dragging = await page.locator('[data-ui="family-dropzone"]').evaluate(e => { const probe = document.createElement('span'); probe.style.background = 'var(--family-surface-accent)'; e.append(probe); const expected = getComputedStyle(probe).backgroundColor; probe.remove(); return { actual: getComputedStyle(e).backgroundColor, expected, height: e.getBoundingClientRect().height }; });
    assert.equal(dragging.actual, dragging.expected); assert.equal(dragging.height, 180);
    evidence.checks.push({ name: 'standalone dragging dropzone', dragging });
    await story('components-family-actions--disabled-dropzone');
    assert.equal(await page.locator('[data-ui="family-dropzone"]').isDisabled(), true);
    evidence.checks.push({ name: 'disabled dropzone remains disabled' });
    await story('components-family-actions--standalone-connection-choice');
    const choice = await style(page.locator('[data-ui="family-choice-button"]'));
    assert.equal(choice.display, 'flex'); assert.equal(choice.padding, '12px 20px');
    assert.notEqual(choice.background, 'rgba(0, 0, 0, 0)');
    evidence.checks.push({ name: 'standalone selected choice', choice });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      for (const [name, route] of [['home', '/family/ux-client-anika/overview'], ['all-children', '/family'], ['your-story', '/family/ux-client-anika/understanding'], ['assessment', '/family/ux-client-anika/evidence'], ['priorities', '/family/ux-client-anika/priorities'], ['documents', '/family/ux-client-anika/documents']]) {
        await app(route);
        const state = await page.evaluate(names => {
          const scope = document.querySelector('.family-workspace');
          return { overflow: document.documentElement.scrollWidth > innerWidth, emptyTokens: names.filter(n => !getComputedStyle(scope).getPropertyValue(n).trim()), headings: [...document.querySelectorAll('h1,h2,h3')].filter(e => e.getClientRects().length).map(e => ({ text: e.textContent, font: getComputedStyle(e).fontSize })), brokenImages: [...document.images].filter(e => e.complete && !e.naturalWidth).length };
        }, names);
        assert.equal(state.overflow, false, name + ' overflow'); assert.equal(state.emptyTokens.length, 0); assert.equal(state.brokenImages, 0);
        if (width === 1440 && name === 'home') {
          const result = await page.evaluate(() => { const scope = document.querySelector('.family-workspace'); scope.style.setProperty('--family-text-section-title', '48px'); const value = getComputedStyle(document.querySelector('#family-home-ready-title')).fontSize; scope.style.removeProperty('--family-text-section-title'); return value; });
          assert.equal(result, '48px'); evidence.checks.push({ name: 'Home heading role propagates', actual: result });
        }
        if (name === 'your-story') {
          const result = await page.evaluate(() => { const scope = document.querySelector('.family-workspace'); scope.style.setProperty('--family-feature-corner', '60px'); const value = getComputedStyle(document.querySelector('[data-context-variant="picture"]')).borderTopRightRadius; scope.style.removeProperty('--family-feature-corner'); return value; });
          assert.equal(result, '60px'); evidence.checks.push({ name: 'story corner role propagates', width, actual: result });
        }
        if (name === 'assessment') {
          const result = await page.evaluate(() => { const scope = document.querySelector('.family-workspace'); scope.style.setProperty('--family-control-font-questionnaire', '21px'); const value = getComputedStyle(document.querySelector('.family-questionnaire-row-action')).fontSize; scope.style.removeProperty('--family-control-font-questionnaire'); return value; });
          assert.equal(result, '21px'); evidence.checks.push({ name: 'questionnaire recipe role propagates', width, actual: result });
        }
        if (name === 'documents') {
          const pad = await page.locator('[data-padding="upload-content"]').evaluate(e => getComputedStyle(e).padding);
          assert.equal(pad, width === 390 ? '16px' : '32px');
          evidence.checks.push({ name: 'responsive upload density', width, actual: pad });
        }
        await page.screenshot({ path: path.join(output, name + '-' + width + '.png'), fullPage: true });
        evidence.checks.push({ name: name + ' rendered', width, ...state });
      }
    }
    assert.equal(evidence.external.length, 0); assert.equal(evidence.errors.length, 0); assert.equal(evidence.failures.length, 0);
    evidence.pass = true;
  } catch (error) { evidence.pass = false; evidence.error = String(error.stack || error); throw error; }
  finally { fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(evidence, null, 2)); await browser.close(); }
  console.log(JSON.stringify({ pass: evidence.pass, checks: evidence.checks.length, output }, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });
