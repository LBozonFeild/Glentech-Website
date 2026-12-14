import assert from 'node:assert/strict';
import { createReadStream, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createBrotliDecompress } from 'node:zlib';
import { extract } from 'tar-fs';
import { chromium } from '@playwright/test';

const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:3001';
const screenshotDirectory = resolve('.arena/visual-check');
const widths = [1440, 1024, 768, 390, 360, 320];
const screens = [
  { id: 'today', label: 'Today', heading: /student$/i },
  { id: 'subjects', label: 'Subjects', heading: /^My subjects$/ },
  { id: 'work', label: 'My work', heading: /^My work$/ },
  { id: 'learn', label: 'Learn', heading: /^My learning$/ },
  { id: 'focus', label: 'Focus', heading: /^Focus mode$/ },
  { id: 'progress', label: 'Progress', heading: /^My progress$/ },
];

async function getLaunchOptions() {
  if (process.env.PLAYWRIGHT_EXECUTABLE_PATH) {
    return { headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH };
  }

  if (process.platform !== 'linux') {
    return { headless: true };
  }

  const chromiumPackage = join(process.cwd(), 'node_modules', '@sparticuz', 'chromium');
  const libraryDirectory = join(tmpdir(), 'al2023', 'lib');
  const libraryArchive = join(chromiumPackage, 'bin', 'al2023.tar.br');
  if (!existsSync(libraryArchive)) {
    throw new Error('Bundled Chromium is missing. Run npm install before the visual check.');
  }
  if (!existsSync(join(libraryDirectory, 'libnspr4.so'))) {
    await pipeline(
      createReadStream(libraryArchive),
      createBrotliDecompress(),
      extract(join(tmpdir(), 'al2023')),
    );
  }
  process.env.LD_LIBRARY_PATH = [libraryDirectory, process.env.LD_LIBRARY_PATH]
    .filter(Boolean)
    .join(':');

  const { default: bundledChromium } = await import('@sparticuz/chromium');
  return {
    headless: true,
    executablePath: await bundledChromium.executablePath(),
    args: bundledChromium.args,
  };
}

function assertNoHorizontalOverflow(width, label) {
  return page.evaluate(({ expectedWidth, screenLabel }) => {
    const actualWidth = document.documentElement.scrollWidth;
    const viewportWidth = document.documentElement.clientWidth;
    if (actualWidth !== viewportWidth) {
      throw new Error(`${expectedWidth}px ${screenLabel} overflows horizontally: ${actualWidth}px content for a ${viewportWidth}px viewport`);
    }
  }, { expectedWidth: width, screenLabel: label });
}

mkdirSync(screenshotDirectory, { recursive: true });
const browser = await chromium.launch(await getLaunchOptions());
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const browserErrors = [];
page.on('pageerror', (error) => browserErrors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error') browserErrors.push(message.text());
});

try {
  const response = await page.goto(baseUrl, { waitUntil: 'networkidle' });
  assert.equal(response?.status(), 200, `StudySpace did not load at ${baseUrl}`);
  await page.locator('.loading-panel').waitFor({ state: 'detached', timeout: 15_000 });

  for (const width of widths) {
    await page.setViewportSize({ width, height: width <= 620 ? 844 : 900 });
    for (const screen of screens) {
      const navigationButton = page.getByRole('button', { name: screen.label, exact: true });
      assert.equal(await navigationButton.count(), 1, `${width}px: ${screen.label} navigation needs an accessible name`);
      await navigationButton.click();
      const heading = page.locator('main h1');
      await heading.waitFor();
      assert.match((await heading.textContent())?.trim() || '', screen.heading, `${width}px: wrong heading after opening ${screen.label}`);
      await assertNoHorizontalOverflow(width, `student/${screen.label}`);

      if ([1440, 390, 320].includes(width)) {
        await page.screenshot({
          path: join(screenshotDirectory, `student-${screen.id}-${width}.png`),
          fullPage: width === 1440,
        });
      }
    }
    console.log(`${width}px student view: all six screens fit and navigation labels are accessible`);
  }

  await page.getByRole('combobox', { name: 'Demo role' }).selectOption('mentor');
  for (const width of widths) {
    await page.setViewportSize({ width, height: width <= 620 ? 844 : 900 });
    assert.equal((await page.locator('main h1').textContent())?.trim(), 'Teacher / parent view');
    assert.equal(await page.getByRole('button', { name: 'Student view', exact: true }).count(), 1, `${width}px: return navigation needs an accessible name`);
    assert.equal(await page.getByRole('table', { name: 'Daily focus minutes for the last seven days' }).count(), 1, `${width}px: focus chart needs an accessible data table`);
    await assertNoHorizontalOverflow(width, 'teacher/parent demo');

    if ([1440, 390, 320].includes(width)) {
      await page.screenshot({
        path: join(screenshotDirectory, `teacher-parent-${width}.png`),
        fullPage: width === 1440,
      });
    }
    console.log(`${width}px teacher/parent demo: fits and the return control is accessible`);
  }

  assert.deepEqual(browserErrors, [], 'browser console or page errors');
  console.log(`Visual check passed. Desktop and phone screenshots: ${screenshotDirectory}`);
} finally {
  await browser.close();
}
