import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { createBrotliDecompress } from 'node:zlib';
import { extract } from 'tar-fs';
import { chromium } from '@playwright/test';

const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:3001';
const widths = [281, 317, 359, 413, 527, 683, 877, 1003, 1237, 1499];
const cardGrids = ['.subject-grid', '.progress-stats', '.stats-grid', '.topic-practice-list'];

async function launchOptions() {
  if (process.env.PLAYWRIGHT_EXECUTABLE_PATH) return { headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH };
  if (process.platform !== 'linux') return { headless: true };
  const chromiumPackage = join(process.cwd(), 'node_modules', '@sparticuz', 'chromium');
  const libraryDirectory = join(tmpdir(), 'al2023', 'lib');
  const archive = join(chromiumPackage, 'bin', 'al2023.tar.br');
  if (!existsSync(archive)) throw new Error('Bundled Chromium is missing; run npm install first.');
  if (!existsSync(join(libraryDirectory, 'libnspr4.so'))) {
    await pipeline(createReadStream(archive), createBrotliDecompress(), extract(join(tmpdir(), 'al2023')));
  }
  process.env.LD_LIBRARY_PATH = [libraryDirectory, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
  const { default: bundledChromium } = await import('@sparticuz/chromium');
  return { headless: true, executablePath: await bundledChromium.executablePath(), args: bundledChromium.args };
}

async function assertLayout(page, width, label) {
  const result = await page.evaluate((selectors) => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
    overflowNodes: [...document.querySelectorAll('body *')].map((element) => ({
      element: `${element.tagName.toLowerCase()}${element.className && typeof element.className === 'string' ? `.${element.className.trim().replaceAll(/\\s+/g, '.')}` : ''}`,
      left: Math.round(element.getBoundingClientRect().left),
      right: Math.round(element.getBoundingClientRect().right),
      width: Math.round(element.getBoundingClientRect().width),
    })).filter((element) => element.right > window.innerWidth + 1).slice(0, 8),
    subjectFormOverlaps: (() => {
      const form = document.querySelector('.subject-form');
      if (!form) return [];
      const fields = [...form.children];
      return fields.flatMap((first, index) => fields.slice(index + 1).filter((second) => {
        const a = first.getBoundingClientRect();
        const b = second.getBoundingClientRect();
        return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      }).map((second) => `${first.textContent?.trim().slice(0, 28)} overlaps ${second.textContent?.trim().slice(0, 28)}`));
    })(),
    cards: selectors.flatMap((selector) => [...document.querySelectorAll(selector)].map((element) => ({
      selector,
      columns: getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length,
      overlaps: [...element.children].flatMap((first, index, children) => children.slice(index + 1).filter((second) => {
        const a = first.getBoundingClientRect();
        const b = second.getBoundingClientRect();
        return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      }).map((second) => `${first.textContent?.trim().slice(0, 36)} overlaps ${second.textContent?.trim().slice(0, 36)}`)),
    }))),
    textOverflow: [...document.querySelectorAll('h1,h2,h3,p,strong,small,label,button,a,li')].flatMap((element) => {
      const style = getComputedStyle(element);
      if (style.display === 'none' || style.display === 'inline' || style.overflowX === 'hidden' || style.textOverflow === 'ellipsis' || element.querySelector('select')) return [];
      return element.scrollWidth > element.clientWidth + 2 ? [{ selector: `${element.tagName.toLowerCase()}.${typeof element.className === 'string' ? element.className.trim().replaceAll(/\\s+/g, '.') : ''}`, text: element.textContent?.trim().slice(0, 60), width: element.clientWidth, scrollWidth: element.scrollWidth, whiteSpace: style.whiteSpace }] : [];
    }),
  }), cardGrids);
  assert.equal(result.content, result.viewport, `${width}px ${label}: page has horizontal overflow (${result.content}px content; ${JSON.stringify(result.overflowNodes)})`);
  for (const grid of result.cards) {
    assert.ok(grid.columns <= 2, `${width}px ${label}: ${grid.selector} has ${grid.columns} columns; card grids must never exceed two`);
    assert.deepEqual(grid.overlaps, [], `${width}px ${label}: cards overlap in ${grid.selector}`);
  }
  assert.deepEqual(result.textOverflow, [], `${width}px ${label}: text is overflowing its own layout box`);
  assert.deepEqual(result.subjectFormOverlaps, [], `${width}px ${label}: subject form fields overlap`);
}

const browser = await chromium.launch(await launchOptions());
const page = await browser.newPage({ viewport: { width: 1440, height: 937 } });
const browserErrors = [];
page.on('pageerror', (error) => browserErrors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') browserErrors.push(message.text()); });
try {
  const response = await page.goto(baseUrl, { waitUntil: 'networkidle' });
  assert.equal(response?.status(), 200, `Unable to load ${baseUrl}`);
  await page.getByRole('heading', { name: /Make room for/i }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Try demo · no sign-up' }).count(), 1, 'landing page exposes the demo entry');
  assert.equal(await page.getByRole('button', { name: 'Sign in', exact: true }).count(), 1, 'landing page exposes sign-in');
  assert.equal((await page.locator('.public-brand .brand-name').innerText()).trim(), 'studyline', 'landing page uses the selected Studyline brand');
  const demoButtonStyle = await page.locator('.public-demo-link').evaluate((element) => ({
    backgroundColor: getComputedStyle(element).backgroundColor,
    borderTopStyle: getComputedStyle(element).borderTopStyle,
  }));
  assert.notEqual(demoButtonStyle.backgroundColor, 'rgba(0, 0, 0, 0)', 'demo entry is visibly styled as a button');
  assert.equal(demoButtonStyle.borderTopStyle, 'solid', 'demo entry has a visible button border');
  assert.equal(await page.getByText(/About me|A NOTE FROM ME/i).count(), 0, 'public landing does not show personal profile copy');
  assert.equal(await page.locator('.public-features, .public-feature-grid').count(), 0, 'public landing omits the removed feature-card section');

  for (const width of widths) {
    const height = [553, 701, 847, 913, 677, 1009, 739, 821, 967, 611][widths.indexOf(width)];
    await page.setViewportSize({ width, height });
    await assertLayout(page, width, 'landing');
  }
  console.log(`Landing page: no horizontal overflow or 3-up card grids at ${widths.join(', ')}px widths.`);

  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('heading', { name: 'Welcome back.' }).waitFor();
  assert.equal(await page.getByLabel('Handle / username').count(), 1, 'sign-in uses the handle field');
  const signInBackground = await page.locator('.auth-panel').evaluate((element) => getComputedStyle(element).backgroundColor);
  assert.equal(signInBackground, 'rgb(243, 238, 229)', 'sign-in uses the warm, slightly brown background');
  for (const width of widths) {
    await page.setViewportSize({ width, height: 721 });
    if ([317, 683].includes(width)) await page.screenshot({ path: `.arena/visual-check/sign-in-${width}.png`, fullPage: true });
    await assertLayout(page, width, 'sign-in');
    const form = await page.locator('.auth-panel').boundingBox();
    assert.ok(form && form.width <= width, `${width}px sign-in panel exceeds the viewport`);
    const authParts = await page.evaluate(() => {
      const brand = document.querySelector('.auth-mobile-brand');
      const content = document.querySelector('.auth-panel-content');
      const story = document.querySelector('.auth-story');
      return {
        brandDisplay: brand ? getComputedStyle(brand).display : 'missing',
        brandLeft: brand?.getBoundingClientRect().left ?? 0,
        brandBottom: brand?.getBoundingClientRect().bottom ?? 0,
        contentLeft: content?.getBoundingClientRect().left ?? 0,
        contentTop: content?.getBoundingClientRect().top ?? 0,
        storyDisplay: story ? getComputedStyle(story).display : 'missing',
      };
    });
    if (width <= 860) {
      assert.notEqual(authParts.brandDisplay, 'none', `${width}px sign-in displays its mobile brand`);
      assert.equal(authParts.storyDisplay, 'none', `${width}px sign-in hides the desktop story panel`);
      assert.ok(Math.abs(authParts.brandLeft - authParts.contentLeft) <= 2, `${width}px sign-in brand aligns with the form`);
      assert.ok(authParts.brandBottom < authParts.contentTop, `${width}px sign-in brand sits above the form`);
    }
  }
  console.log(`Sign-in page: fits all ${widths.length} irregular widths.`);

  await page.getByRole('button', { name: /Back to home/i }).click();
  await page.getByRole('button', { name: 'Try demo · no sign-up' }).click();
  await page.getByRole('heading', { name: 'Today at the desk' }).waitFor({ timeout: 20000 });
  await page.locator('.loading-panel').waitFor({ state: 'detached', timeout: 20000 }).catch(() => undefined);
  const screens = [
    ['Today', 'Today at the desk'],
    ['Subjects', 'My subjects'],
    ['My work', 'My work'],
    ['Learn', 'Notes & practice'],
    ['Focus', 'Focus mode'],
    ['Progress', 'My progress'],
  ];
  for (const [navLabel, heading] of screens) {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 733 + (width % 173) });
      await page.getByRole('button', { name: navLabel, exact: true }).click();
      await page.getByRole('heading', { name: heading, level: 1 }).waitFor();
      if (await page.getByRole('button', { name: 'Dismiss margin note' }).count()) await page.getByRole('button', { name: 'Dismiss margin note' }).click();
      await assertLayout(page, width, navLabel);
    }
    console.log(`${navLabel}: no horizontal overflow or 3-up card grids at all irregular widths.`);
  }
  assert.deepEqual(browserErrors, [], 'browser should not log page or console errors');
  console.log('Responsive layout check passed.');
} finally {
  await browser.close();
}
