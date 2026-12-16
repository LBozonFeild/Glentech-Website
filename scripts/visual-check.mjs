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
  { id: 'today', label: 'Today', heading: /^Today at the desk$/i },
  { id: 'subjects', label: 'Subjects', heading: /^My subjects$/ },
  { id: 'work', label: 'My work', heading: /^My work$/ },
  { id: 'learn', label: 'Learn', heading: /^Notes & practice$/ },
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

async function assertFooterAtBottom(width, label) {
  const layout = await page.evaluate(() => {
    const main = document.querySelector('.main-area');
    const footer = document.querySelector('.page-footer');
    if (!main || !footer) return null;
    return {
      bottomGap: main.getBoundingClientRect().bottom - footer.getBoundingClientRect().bottom,
      mainPaddingBottom: Number.parseFloat(getComputedStyle(main).paddingBottom),
    };
  });
  assert.ok(layout, `${width}px ${label} should render the main area and footer`);
  assert.ok(
    Math.abs(layout.bottomGap - layout.mainPaddingBottom) <= 1,
    `${width}px ${label} footer should sit at the bottom of the main area`,
  );
}

async function waitForPageAnimation() {
  const pageContent = page.locator('.page-content');
  if (await pageContent.count() === 0) return;
  await pageContent.evaluate(async (element) => {
    const entrances = element.getAnimations({ subtree: true }).filter((animation) => (
      ['study-page-arrive', 'study-section-arrive', 'study-section-fade'].includes(animation.animationName)
    ));
    await Promise.all(entrances.map((animation) => animation.finished.catch(() => undefined)));
  });
}

async function getAppFontFamilies() {
  return page.locator('.app-shell').evaluate((app) => {
    const elements = [app, ...app.querySelectorAll('*')];
    return [...new Set(elements.map((element) => getComputedStyle(element).fontFamily))];
  });
}

mkdirSync(screenshotDirectory, { recursive: true });
const browser = await chromium.launch(await getLaunchOptions());
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
await page.emulateMedia({ reducedMotion: 'no-preference' });
const browserErrors = [];
page.on('pageerror', (error) => browserErrors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error') browserErrors.push(message.text());
});

try {
  const response = await page.goto(baseUrl, { waitUntil: 'networkidle' });
  assert.equal(response?.status(), 200, `StudySpace did not load at ${baseUrl}`);
  await page.getByRole('heading', { name: 'Welcome back.' }).waitFor({ timeout: 15_000 });

  for (const width of widths) {
    await page.setViewportSize({ width, height: width <= 860 ? 844 : 900 });
    await assertNoHorizontalOverflow(width, 'authentication');
    const authLayout = await page.evaluate(() => {
      const panel = document.querySelector('.auth-panel');
      const story = document.querySelector('.auth-story');
      return {
        panelWidth: panel?.getBoundingClientRect().width ?? 0,
        viewportWidth: window.innerWidth,
        panelHeight: panel?.getBoundingClientRect().height ?? 0,
        viewportHeight: window.innerHeight,
        storyDisplay: story ? getComputedStyle(story).display : 'missing',
      };
    });
    if (width > 860) {
      const panelRatio = authLayout.panelWidth / authLayout.viewportWidth;
      assert.ok(panelRatio >= 0.3 && panelRatio <= 0.4, `${width}px auth panel should use 30–40% of desktop width (got ${Math.round(panelRatio * 100)}%)`);
      assert.notEqual(authLayout.storyDisplay, 'none', `${width}px desktop auth should retain its story panel`);
    } else {
      assert.equal(authLayout.panelWidth, authLayout.viewportWidth, `${width}px auth should fill the mobile width`);
      assert.ok(authLayout.panelHeight >= authLayout.viewportHeight, `${width}px auth should fill the mobile viewport height`);
      assert.equal(authLayout.storyDisplay, 'none', `${width}px mobile auth should use a single full-screen panel`);
    }
    if ([1440, 390].includes(width)) {
      await page.screenshot({ path: join(screenshotDirectory, `authentication-${width}.png`), fullPage: width === 1440 });
    }
  }
  console.log('Authentication: right-side desktop panel uses 30–40% width; mobile auth fills the screen');
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByRole('heading', { name: 'A fresh start.' }).waitFor();
  assert.equal(await page.getByLabel('Your name').count(), 1, 'registration exposes the name field');
  await page.screenshot({ path: join(screenshotDirectory, 'registration-1440.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoHorizontalOverflow(390, 'registration');
  const registrationMobile = await page.locator('.auth-panel').evaluate((panel) => ({
    width: panel.getBoundingClientRect().width,
    viewport: window.innerWidth,
    height: panel.getBoundingClientRect().height,
    viewportHeight: window.innerHeight,
    storyDisplay: getComputedStyle(document.querySelector('.auth-story')).display,
  }));
  assert.equal(registrationMobile.width, registrationMobile.viewport, 'mobile registration fills the viewport width');
  assert.ok(registrationMobile.height >= registrationMobile.viewportHeight, 'mobile registration fills the viewport height');
  assert.equal(registrationMobile.storyDisplay, 'none', 'mobile registration hides the desktop story panel');
  await page.screenshot({ path: join(screenshotDirectory, 'registration-390.png'), fullPage: true });
  await page.locator('.auth-switch button').click();
  await page.getByRole('heading', { name: 'Welcome back.' }).waitFor();

  const visualEmail = 'visual-check@studyspace.test';
  const visualPassword = 'StudySpace Visual Passphrase 2026';
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.getByLabel('Email address').fill(visualEmail);
  await page.getByLabel('Password').fill(visualPassword);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.locator('.app-shell').waitFor({ state: 'visible', timeout: 15_000 }).catch(() => undefined);
  if (await page.locator('.app-shell').count() === 0) {
    const loginError = await page.locator('.auth-error').textContent();
    assert.match(loginError || '', /incorrect/i, 'visual-check account is created only when it does not exist');
    await page.locator('.auth-switch button').click();
    await page.getByLabel('Your name').fill('Visual Check Student');
    await page.getByLabel('Email address').fill(visualEmail);
    await page.getByLabel('Password').fill(visualPassword);
    await page.getByRole('checkbox', { name: 'Remember me on this device' }).check();
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.locator('.app-shell').waitFor({ state: 'visible', timeout: 15_000 });
  }
  await page.locator('.loading-panel').waitFor({ state: 'detached', timeout: 15_000 });
  await page.getByRole('heading', { name: 'Today at the desk' }).waitFor({ timeout: 15_000 });
  await page.locator('.study-helper-panel').waitFor({ state: 'visible', timeout: 15_000 });
  const todayLayout = await page.evaluate(() => ({
    hasStatCards: Boolean(document.querySelector('.page-content .stats-grid')),
    focusPanelCount: document.querySelectorAll('.page-content .today-focus-stack > .panel').length,
    nextTaskCount: document.querySelectorAll('.page-content .today-focus-stack .task-row').length,
  }));
  assert.equal(todayLayout.hasStatCards, false, 'Today no longer starts with a row of three metric cards');
  assert.equal(todayLayout.focusPanelCount, 2, 'Today keeps the next tasks and study helper as its only focus panels');
  assert.ok(todayLayout.nextTaskCount <= 2, 'Today limits its task preview to two items');
  await page.evaluate(() => document.fonts.ready);
  await waitForPageAnimation();
  const motionStyle = await page.locator('.page-content').evaluate((element) => ({
    animation: getComputedStyle(element).animationName,
    duration: getComputedStyle(element).animationDuration,
  }));
  assert.match(motionStyle.animation, /study-page-arrive/, 'screen changes animate the notebook page');
  assert.ok(Number.parseFloat(motionStyle.duration) >= 0.2, 'page entrance uses a short, visible transition');
  const paperAppearance = await page.evaluate(() => {
    const app = document.querySelector('.app-shell');
    const sheet = app?.querySelector('.page-content');
    const panel = app?.querySelector('.panel');
    const field = app?.querySelector('.appearance-theme-field select');
    const themeField = app?.querySelector('.appearance-theme-field select');
    const primaryButton = app?.querySelector('.button-primary');
    const sidebarTip = app?.querySelector('.sidebar-tip');
    const taskRow = app?.querySelector('.task-row');
    const displayPanel = app?.querySelector('.display-settings-panel');
    return {
      font: app ? getComputedStyle(app.querySelector('.topbar h1')).fontFamily : '',
      fontLoaded: document.fonts.check('16px Handlee'),
      sheetCut: sheet ? getComputedStyle(sheet, '::before').clipPath : 'none',
      cardCut: panel ? getComputedStyle(panel, '::before').clipPath : 'none',
      fieldBorderTop: field ? getComputedStyle(field).borderTopStyle : 'missing',
      fieldBorderBottom: field ? getComputedStyle(field).borderBottomStyle : 'missing',
      themeFieldBorderBottom: themeField ? getComputedStyle(themeField).borderBottomStyle : 'missing',
      buttonBorderTop: primaryButton ? getComputedStyle(primaryButton).borderTopStyle : 'missing',
      buttonBorderBottom: primaryButton ? getComputedStyle(primaryButton).borderBottomStyle : 'missing',
      cardLines: panel ? getComputedStyle(panel, '::before').backgroundImage : 'none',
      menuCut: displayPanel ? getComputedStyle(displayPanel, '::before').clipPath : 'none',
      taskDivider: taskRow ? getComputedStyle(taskRow).borderTopStyle : 'missing',
      taskSideBorder: taskRow ? getComputedStyle(taskRow).borderLeftStyle : 'missing',
      sidebarCut: sidebarTip ? getComputedStyle(sidebarTip, '::before').clipPath : 'none',
    };
  });
  assert.match(paperAppearance.font, /Handlee/i, 'the app uses its self-hosted handwritten font');
  assert.deepEqual(await getAppFontFamilies(), [paperAppearance.font], 'every app element uses the same font');
  assert.equal(paperAppearance.fontLoaded, true, 'the handwritten font is loaded locally');
  assert.match(paperAppearance.sheetCut, /polygon/i, 'the notebook sheet has a torn edge');
  assert.match(paperAppearance.cardCut, /polygon/i, 'paper cards have torn edges');
  assert.equal(paperAppearance.fieldBorderTop, 'none', 'Paper & Ink fields avoid extra rectangular borders');
  assert.equal(paperAppearance.fieldBorderBottom, 'dotted', 'Paper & Ink fields use a softer inked writing line');
  assert.equal(paperAppearance.themeFieldBorderBottom, 'dotted', 'the theme dropdown shares the soft line treatment');
  assert.equal(paperAppearance.buttonBorderTop, 'none', 'Paper & Ink buttons use an ink-line treatment');
  assert.equal(paperAppearance.buttonBorderBottom, 'dotted', 'Paper & Ink buttons keep a hand-marked underline affordance');
  assert.doesNotMatch(paperAppearance.cardLines, /repeating-linear-gradient/i, 'paper cards avoid duplicate straight ruling');
  assert.match(paperAppearance.menuCut, /polygon/i, 'the display dropdown uses a ragged paper edge');
  assert.equal(paperAppearance.taskDivider, 'dotted', 'task rows use a soft dotted separator');
  assert.equal(paperAppearance.taskSideBorder, 'none', 'dotted separators do not become outlined task boxes');
  assert.match(paperAppearance.sidebarCut, /polygon/i, 'the sidebar note is a paper scrap, not a square card');

  for (const width of widths) {
    await page.setViewportSize({ width, height: width <= 620 ? 844 : 900 });
    for (const screen of screens) {
      const navigationButton = page.getByRole('button', { name: screen.label, exact: true });
      assert.equal(await navigationButton.count(), 1, `${width}px: ${screen.label} navigation needs an accessible name`);
      await navigationButton.click();
      const heading = page.locator('main h1');
      await heading.waitFor();
      assert.match((await heading.textContent())?.trim() || '', screen.heading, `${width}px: wrong heading after opening ${screen.label}`);
      await waitForPageAnimation();
      await assertNoHorizontalOverflow(width, `student/${screen.label}`);
      if (screen.id === 'today' && [1440, 390].includes(width)) {
        await assertFooterAtBottom(width, `student/${screen.label}`);
      }
      if (width === 1440 && screen.id === 'progress') {
        const nestedPaper = await page.evaluate(() => {
          const form = document.querySelector('.grade-add-form');
          const subjectCard = document.querySelector('.grade-subject-card');
          return {
            formBackground: form ? getComputedStyle(form).backgroundColor : 'missing',
            formLeftBorder: form ? getComputedStyle(form).borderLeftStyle : 'missing',
            formTopBorder: form ? getComputedStyle(form).borderTopStyle : 'missing',
            subjectCut: subjectCard ? getComputedStyle(subjectCard, '::before').clipPath : 'none',
          };
        });
        assert.equal(nestedPaper.formBackground, 'rgba(0, 0, 0, 0)', 'nested grade forms sit directly on the notebook page');
        assert.equal(nestedPaper.formLeftBorder, 'none', 'grade forms do not add rectangular side borders');
        assert.equal(nestedPaper.formTopBorder, 'dashed', 'grade forms remain separated by a light rule');
        assert.match(nestedPaper.subjectCut, /polygon/i, 'grade summaries remain torn paper slips');
      }

      if ([1440, 390, 320].includes(width)) {
        await page.screenshot({
          path: join(screenshotDirectory, `student-${screen.id}-${width}.png`),
          fullPage: width === 1440,
        });
      }
    }
    console.log(`${width}px student view: all six screens fit and navigation labels are accessible`);
  }

  await page.setViewportSize({ width: 1440, height: 960 });
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await waitForPageAnimation();
  await page.getByText('Display', { exact: true }).click();
  const themeSelect = page.getByRole('combobox', { name: 'Theme' });
  await themeSelect.waitFor({ state: 'visible' });
  const themeSelectIsOnTop = await themeSelect.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    return document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2) === element;
  });
  assert.equal(themeSelectIsOnTop, true, 'Paper & Ink display menu stays above the notebook page');

  for (const theme of [
    { id: 'bluegraph', label: 'Blue Graph' },
    { id: 'rosewood', label: 'Rosewood' },
  ]) {
    await themeSelect.selectOption(theme.id);
    assert.equal(await page.locator('.app-shell').getAttribute('data-theme'), theme.id);
    const alternateStyles = await page.evaluate(() => ({
      font: getComputedStyle(document.querySelector('.topbar h1')).fontFamily,
      sheetCut: getComputedStyle(document.querySelector('.page-content'), '::before').clipPath,
      fieldBorderTop: getComputedStyle(document.querySelector('.appearance-theme-field select')).borderTopStyle,
      buttonBorderTop: getComputedStyle(document.querySelector('.button-primary')).borderTopStyle,
    }));
    assert.match(alternateStyles.font, /Handlee/i, `${theme.label} uses the shared app font`);
    assert.deepEqual(await getAppFontFamilies(), [alternateStyles.font], `${theme.label} keeps one font throughout`);
    assert.equal(alternateStyles.sheetCut, 'none', `${theme.label} keeps its clean, clipped-paper styling separate`);
    assert.equal(alternateStyles.fieldBorderTop, 'solid', `${theme.label} keeps its own boxed-control styling`);
    assert.equal(alternateStyles.buttonBorderTop, 'solid', `${theme.label} keeps its own filled-button styling`);
    for (const width of widths) {
      await page.setViewportSize({ width, height: width <= 620 ? 844 : 900 });
      await assertNoHorizontalOverflow(width, `student/${theme.label}/Today`);
      if ([1440, 390].includes(width)) {
        await page.screenshot({ path: join(screenshotDirectory, `student-${theme.id}-${width}.png`), fullPage: width === 1440 });
      }
    }
    console.log(`${theme.label} theme: responsive at all six viewport widths`);
  }

  await page.setViewportSize({ width: 1440, height: 960 });
  await page.getByRole('checkbox', { name: 'Large text' }).check();
  await page.getByRole('checkbox', { name: 'High contrast' }).check();
  assert.equal(await page.locator('.app-shell').evaluate((element) => element.classList.contains('access-large-text') && element.classList.contains('access-high-contrast')), true);
  const contrastAppearance = await page.evaluate(() => ({
    font: getComputedStyle(document.querySelector('.topbar h1')).fontFamily,
    fieldBorderTop: getComputedStyle(document.querySelector('.appearance-theme-field select')).borderTopStyle,
    buttonBorderTop: getComputedStyle(document.querySelector('.button-primary')).borderTopStyle,
  }));
  assert.match(contrastAppearance.font, /Handlee/i, 'high contrast retains the shared font');
  assert.deepEqual(await getAppFontFamilies(), [contrastAppearance.font], 'high contrast does not introduce a second font');
  assert.equal(contrastAppearance.fieldBorderTop, 'solid', 'high contrast retains clearly bounded form fields');
  assert.equal(contrastAppearance.buttonBorderTop, 'solid', 'high contrast retains filled button controls');
  const activeTheme = await themeSelect.inputValue();
  for (const width of widths) {
    await page.setViewportSize({ width, height: width <= 620 ? 844 : 900 });
    await assertNoHorizontalOverflow(width, `student/${activeTheme}/large-text/high-contrast`);
    if ([1440, 390].includes(width)) {
      await page.screenshot({ path: join(screenshotDirectory, `student-accessibility-${width}.png`), fullPage: width === 1440 });
    }
    console.log(`${width}px student view: theme, large text, and high contrast fit together`);
  }


  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedMotionStyle = await page.evaluate(() => ({
    preferenceHonored: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    durations: [
      getComputedStyle(document.querySelector('.page-content')).animationDuration,
      getComputedStyle(document.querySelector('.topbar-copy')).animationDuration,
      getComputedStyle(document.querySelector('.nav-item.active'), '::before').animationDuration,
      getComputedStyle(document.querySelector('.button')).transitionDuration,
    ],
  }));
  assert.equal(reducedMotionStyle.preferenceHonored, true);
  assert.ok(reducedMotionStyle.durations.every((duration) => {
    const value = Number.parseFloat(duration);
    return duration.trim().endsWith('ms') ? value <= 1 : value <= 0.001;
  }), 'reduced-motion shortens page, navigation, and control motion');
  console.log('Reduced-motion preference: page animations and control transitions are effectively off');

  assert.deepEqual(browserErrors, [], 'browser console or page errors');
  console.log(`Visual check passed. Desktop and phone screenshots: ${screenshotDirectory}`);
} finally {
  await browser.close();
}
