// Browser tests for the static site. No backend or framework required.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';
import {serve} from './static-server.mjs';

const read = async file => JSON.parse(await fs.readFile(new URL('../public/' + file, import.meta.url), 'utf8'));
const metadata = (await read('project-metadata.json')).repos;
const previews = (await read('previews/social/index.json')).previews;
const {projects, featured} = await read('projects.json');
const sites = Object.values(projects).filter(item => item.site);
const inCategory = name => Object.values(projects).filter(item => item.category === name || item.also === name).length;
for (const [repo, item] of Object.entries(projects)) {
  assert(!item.also || (item.also !== item.category && Object.values(projects).some(other => other.category === item.also)), repo + ': check the second category');
}
const total = Object.keys(projects).length;
const origin = 'http://127.0.0.1:8123';
const server = await serve(8123);
const browser = await chromium.launch({args: ['--no-sandbox'], channel: process.env.TEST_BROWSER || undefined});

async function open(width, height, options = {}, address = '/') {
  const page = await browser.newPage({viewport: {width, height}, colorScheme: 'dark', ...options});
  const problems = [];
  page.on('pageerror', error => problems.push(error.message));
  page.on('response', response => { if (response.status() >= 400) problems.push(response.status() + ' ' + response.url()); });
  // Visitors must never load anything from another host.
  await page.route(url => url.origin !== origin, route => { problems.push('external ' + route.request().url()); return route.abort(); });
  await page.goto(origin + address);
  await page.waitForFunction(() => document.querySelector('.card'));
  return {page, problems, cards: page.locator('.card')};
}

async function catalog() {
  const {page, problems, cards} = await open(1440, 900);
  assert.equal(await page.locator('h1').innerText(), 'Luiz Bizzio');
  assert.equal(await cards.count(), total, 'Every project of the list has a card');
  const keys = await cards.locator('[data-project]').evaluateAll(links => links.map(link => link.dataset.project));
  assert.equal(new Set(keys).size, total, 'One card per project');
  assert.deepEqual(keys.slice(0, featured.length), featured.map(repo => repo.toLowerCase()), 'The picked projects come first');
  const born = key => Object.entries(metadata).filter(([repo]) => repo.toLowerCase() === key).map(([, item]) => item.releasePublishedAt || item.created)[0] || '';
  const dates = keys.slice(featured.length, -2).map(born);
  assert.deepEqual(dates, [...dates].sort().reverse(), 'The others go from the latest release to the oldest');
  assert.equal(await page.locator('.card.is-lead').count(), 1);
  // A new project gets its picture from the preview workflow a moment later, so this is only a warning.
  for (const repo of Object.keys(projects)) if (!previews[repo.toLowerCase()]) console.log('::warning::' + repo + ' needs a social preview');
  await cards.locator('img').evaluateAll(images => Promise.all(images.map(image => { image.loading = 'eager'; return image.decode(); })));

  const wall = await page.locator('.wall-row').evaluateAll(rows => rows.map(row =>
    [...row.children].map(tile => tile.getAttribute('href').slice(1))));
  const half = wall.flatMap(row => row.slice(0, row.length / 2));
  const pictures = Object.keys(projects).filter(repo => previews[repo.toLowerCase()] && !/^luizbizzio(\.com)?$/i.test(repo));
  const onWall = new Set(half);
  assert.equal(onWall.size, pictures.length, 'Every picture is on the wall');
  assert(!['luizbizzio', 'luizbizzio.com'].some(repo => onWall.has(repo)));
  assert(await page.locator('.wall a').evaluateAll(links => links.every(link => link.tabIndex === -1)), 'The wall is not a keyboard stop');

  const releases = Object.entries(metadata).filter(([repo]) => projects[repo])
    .flatMap(([repo, item]) => Object.entries(item.releases || {}).map(([version, published]) => ({repo, version, published})))
    .sort((a, b) => b.published.localeCompare(a.published) || a.repo.toLowerCase().localeCompare(b.repo.toLowerCase()));
  assert.deepEqual(await page.locator('.release-link').evaluateAll(links => links.map(link => link.getAttribute('href'))),
    releases.map(({repo, version}) => 'https://github.com/luizbizzio/' + encodeURIComponent(repo) + '/releases/tag/' + encodeURIComponent(version)));
  // The arrows go through all of them and back.
  const newer = page.locator('#newerReleases'), older = page.locator('#olderReleases');
  const settled = async () => {
    for (let before = -1, now; now !== before; await page.waitForTimeout(150)) {
      before = now;
      now = await page.locator('#releasesList').evaluate(list => list.scrollLeft);
    }
  };
  const inView = index => page.locator('#releasesList li').nth(index).evaluate(item => {
    const box = item.getBoundingClientRect(), view = item.parentElement.getBoundingClientRect();
    return box.left >= view.left - 1 && box.right <= view.right + 1;
  });
  await page.evaluate(() => scrollTo(0, 0));
  assert.equal(await newer.getAttribute('aria-disabled'), 'true');
  await page.waitForFunction(() => document.querySelectorAll('#releasesList a[tabindex="0"]').length);
  assert(await page.locator('#releasesList a[tabindex="0"]').count() < 12, 'The Tab key stops only at the releases in view');
  for (let i = 0; i < releases.length && await older.getAttribute('aria-disabled') === 'false'; i++) { await older.click(); await settled(); }
  assert(await inView(releases.length - 1), 'The arrow reaches the first release ever made');
  for (let i = 0; i < releases.length && await newer.getAttribute('aria-disabled') === 'false'; i++) { await newer.click(); await settled(); }
  assert(await inView(0), 'The other arrow comes back to the newest one');
  assert.equal(await page.locator('.visit').count(), sites.length);
  assert.deepEqual(problems, []);
  await page.close();
}

async function searchAndFilters() {
  const {page, problems, cards} = await open(1440, 900);
  await page.keyboard.press('/');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'searchInput');
  const search = page.locator('#searchInput');
  await search.fill('uf.do');
  assert.equal(await cards.count(), 1);
  await search.press('Enter');
  await page.locator('#previewTitle').waitFor();
  assert.equal(await page.locator('#previewTitle').innerText(), 'URLForge');
  await page.keyboard.press('Escape');
  await search.fill('nothing-like-this');
  assert(await page.locator('#emptyState').isVisible());
  await page.locator('#clearButton').click();
  assert.equal(await cards.count(), total);
  for (const chip of await page.locator('#filters button').all()) {
    await chip.click();
    const label = (await chip.textContent()).trim();
    assert.equal(await cards.count(), Number(label.match(/\d+$/)[0]), label);
    assert.equal(await chip.getAttribute('aria-pressed'), 'true');
    const name = await chip.getAttribute('data-filter');
    if (name !== 'All') assert.equal(await cards.count(), inCategory(name), name + ' has the projects of projects.json');
  }
  // A filter chosen far down the page must not leave an empty screen.
  await page.locator('[data-filter="All"]').click();
  await page.evaluate(() => scrollTo(0, 2600));
  await page.locator('#filters button').last().click();
  await page.waitForFunction(() => {
    const box = document.querySelector('.card').getBoundingClientRect();
    return box.top >= 0 && box.top < innerHeight / 2;
  });
  await page.locator('[data-filter="All"]').click();
  await page.locator('#sortSelect').selectOption('name');
  const titles = await cards.locator('h3').allTextContents();
  assert.deepEqual(titles, [...titles].sort((a, b) => a.localeCompare(b, 'en', {sensitivity: 'base'})));
  assert.deepEqual(problems, []);
  await page.close();
}

async function details() {
  const {page, problems} = await open(1440, 900);
  await page.locator('[data-project="scandeck"]').click();
  const dialog = page.locator('#previewDialog');
  await dialog.waitFor(); // The details open when the address changes, a moment after the click
  assert(page.url().endsWith('#scandeck'), 'The address points to the open project');
  assert.deepEqual(await page.locator('#detailLinks a').evaluateAll(links => links.map(link => link.hostname)),
    ['scandeck.luizbizzio.com', 'github.com', 'gitlab.com', 'codeberg.org']);
  await page.locator('#previewArea img').evaluate(image => image.decode());
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => location.hash !== '#scandeck');
  const next = new URL(page.url()).hash.slice(1);
  assert.notEqual(next, 'scandeck');
  await page.keyboard.press('Escape');
  // The browser sends the close event a moment after the dialog is gone.
  await page.waitForFunction(() => !location.hash && !document.querySelector('#previewDialog').open);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.project), next, 'Focus returns to the project');
  await page.locator('[data-project="mypixel"]').click();
  await dialog.waitFor();
  await page.goBack();
  await dialog.waitFor({state: 'hidden'}); // The Back button closes the details
  // Closing leaves no dead step: one press of Back goes to the page that was open before this one.
  await page.goto(origin + '/404.html');
  await page.goto(origin + '/');
  await page.locator('[data-project="mypixel"]').click();
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !location.hash);
  await page.goBack();
  assert(page.url().endsWith('/404.html'));
  assert.deepEqual(problems, []);
  await page.close();

  const linked = await open(1440, 900, {}, '/#bannerlordfg');
  await linked.page.locator('#previewTitle').waitFor();
  assert.equal(await linked.page.locator('#previewTitle').innerText(), 'BannerlordFG', 'A direct link opens the project');
  await linked.page.close();
  // The texts are links to Medium, and the one about refresh rate is also in its project.
  const texts = await open(1440, 900, {}, '/#refreshrate');
  const article = texts.page.locator('#detailLinks a', {hasText: 'Read the article'});
  await article.waitFor();
  const writing = await texts.page.locator('#writingList a').evaluateAll(links => links.map(link => link.href));
  assert(writing.every(href => href.startsWith('https://medium.com/@luizbizzio/')));
  assert(writing.includes(await article.evaluate(link => link.href)));
  await texts.page.close();
  // Where people install a project comes before the code, and the first button is the main one.
  const mod = await open(1440, 900, {}, '/#taskbar-zones');
  await mod.page.locator('#previewTitle').waitFor();
  assert.deepEqual(await mod.page.locator('#detailLinks a').evaluateAll(links => links.map(link => link.hostname)),
    ['windhawk.net', 'github.com', 'gitlab.com', 'codeberg.org']);
  assert.equal(await mod.page.locator('#detailLinks .is-primary').innerText(), 'Windhawk');
  assert.equal(await mod.page.locator('#detailCategory').innerText(), 'Windhawk, Windows');
  await mod.page.close();
  const papers = await open(1440, 900, {}, '/#covering-papers');
  await papers.page.locator('#previewTitle').waitFor();
  assert.deepEqual((await papers.page.locator('#detailLinks a').evaluateAll(links => links.map(link => link.hostname))).slice(-2),
    ['doi.org', 'hexagonmath.org']);
  await papers.page.close();
  const old = await open(1440, 900, {}, '/#sites');
  assert.equal(await old.cards.count(), inCategory('Web'), 'The old #sites address still works');
  const filter = old.page.locator('[data-filter="' + projects.mypixel.category + '"]');
  await filter.click();
  await old.cards.locator('[data-project="mypixel"]').click();
  await old.page.locator('#previewDialog').waitFor();
  await old.page.keyboard.press('Escape');
  await old.page.waitForFunction(() => location.hash === '#sites');
  assert.equal(await filter.getAttribute('aria-pressed'), 'true', 'Closing a project keeps the filter');
  await old.cards.locator('[data-project="mypixel"]').click();
  await old.page.locator('#previewDialog').waitFor();
  await old.page.goBack();
  await old.page.locator('#previewDialog').waitFor({state: 'hidden'});
  await old.page.waitForTimeout(150);
  assert(old.page.url().endsWith('/#sites'), 'The Back button moves only one step');
  await old.page.close();
}

async function commandsAndEmail() {
  const {page, problems} = await open(1440, 900);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard',
    {configurable: true, value: {writeText: async text => { window.copied = text; }}}));
  await page.locator('#copyEmailButton').click();
  assert.equal(await page.evaluate(() => window.copied), ['contact', '@', 'luizbizzio', '.com'].join(''));
  assert.equal(await page.locator('#copyEmailButton').innerText(), 'Email copied');
  assert(!(await page.content()).includes(['contact', 'luizbizzio.com'].join('@')), 'The address is not in the HTML');
  await page.keyboard.press('Control+k');
  for (const host of ['GitHub', 'GitLab', 'Codeberg']) {
    await page.locator('#commandInput').fill('> ' + host.toLowerCase() + ' scandeck');
    assert.match(await page.locator('#commandResults').innerText(), new RegExp('Open on ' + host));
  }
  await page.locator('#commandInput').fill('winsteady');
  await page.keyboard.press('Enter');
  await page.locator('#previewTitle').waitFor();
  assert.equal(await page.locator('#previewTitle').innerText(), 'WinSteady');
  assert.deepEqual(problems, []);
  await page.close();
}

async function layoutOnLaptops() {
  for (const [width, height, address] of [[1280, 720, '/'], [1366, 768, '/pt/'], [1280, 720, '/es/'], [1440, 900, '/']]) {
    const {page} = await open(width, height, {}, address + '#scandeck');
    await page.locator('#previewDialog').waitFor();
    await page.waitForFunction(() => document.querySelector('dialog[open]').getAnimations().every(item => item.playState === 'finished'));
    assert(await page.locator('#detailLinks').evaluate(links => links.getBoundingClientRect().bottom <= innerHeight),
      'The links of a project are in view at ' + width + 'x' + height);
    await page.keyboard.press('Escape');
    assert(await page.locator('#filters').evaluate(filters => filters.scrollWidth <= filters.clientWidth + 1),
      'No filter is cut off at ' + width + ' in ' + address);
    if (await page.locator('#filters').evaluate(filters => filters.clientHeight > 50)) console.log('::warning::The filters take two lines at ' + width + ' in ' + address);
    await page.close();
  }
}

async function loadingAndErrors() {
  // The data can arrive before the second script, and a direct link must work anyway.
  const late = await browser.newPage();
  await late.route('**/explorer.js*', async route => { await new Promise(resolve => setTimeout(resolve, 500)); await route.continue(); });
  await late.goto(origin + '/#scandeck');
  await late.locator('#previewTitle').waitFor();
  await late.close();
  // A reload keeps the place in the list.
  const again = await browser.newPage({viewport: {width: 1440, height: 900}});
  await again.goto(origin);
  await again.locator('.card').first().waitFor();
  await again.evaluate(() => scrollTo(0, 2600));
  await again.reload();
  await again.locator('.card').first().waitFor();
  await again.waitForTimeout(300);
  assert.equal(await again.evaluate(() => Math.round(scrollY)), 2600, 'A reload keeps the place in the list');
  // The chosen picture grows into the details, which open only once.
  await again.evaluate(() => scrollTo(0, 0));
  await again.locator('.card [data-project]').nth(1).click();
  await again.locator('#previewDialog.from-picture[open]').waitFor();
  await again.waitForTimeout(600);
  await again.keyboard.press('Escape');
  assert.equal(await again.locator('dialog[open]').count(), 0);
  await again.close();
  // Without the list, the page says so and can try again.
  const broken = await browser.newPage();
  await broken.route('**/projects.json', route => route.abort());
  await broken.goto(origin);
  await broken.getByText('The projects did not load.').waitFor();
  await broken.unroute('**/projects.json');
  await broken.getByRole('button', {name: 'Try again'}).click();
  await broken.locator('.card').first().waitFor();
  await broken.close();
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});
  await page.route('**/*.json', async route => { await new Promise(resolve => setTimeout(resolve, 600)); await route.continue(); });
  await page.goto(origin);
  await page.evaluate(() => {
    window.shift = 0;
    new PerformanceObserver(list => list.getEntries().forEach(entry => { window.shift += entry.value; }))
      .observe({type: 'layout-shift', buffered: true});
  });
  await page.locator('.card').first().waitFor();
  await page.waitForTimeout(400);
  const shift = await page.evaluate(() => window.shift);
  assert(shift < .02, 'The page does not jump while it loads: ' + shift);
  // Everything a phone needs to install the page as an app.
  const session = await page.context().newCDPSession(page);
  assert.deepEqual((await session.send('Page.getInstallabilityErrors')).installabilityErrors.filter(error => error.errorId !== 'in-incognito'), []);
  const {icons} = await (await page.request.get(origin + '/manifest.json')).json();
  for (const {src} of icons) assert.equal((await page.request.get(origin + src)).status(), 200, src);
  // The first version of the site left a service worker in the browsers. sw.js removes it and must stay.
  assert.match(await (await page.request.get(origin + '/sw.js')).text(), /unregister/);
  assert.match(await (await page.request.get(origin + '/sitemap.xml')).text(), /luizbizzio\.com\/pt\//);
  const wrong = await page.goto(origin + '/some/wrong/address');
  assert.equal(wrong.status(), 404);
  assert.equal(await page.locator('h1').innerText(), 'Page not found');
  assert.equal(await page.locator('main a').evaluate(link => link.href), origin + '/');
  assert.equal(await page.locator('html').evaluate(html => getComputedStyle(html).backgroundColor), 'rgb(11, 11, 12)');
  await page.close();
}

async function languages() {
  const ways = [['pt-BR', '/pt/', 'pt-BR'], ['es-MX', '/es/', 'es'], ['en-US', '/', 'en'], ['fr-FR', '/', 'en']];
  for (const [locale, address, lang] of ways) {
    const {page, problems} = await open(1440, 900, {locale}, '/#scandeck');
    await page.locator('#previewTitle').waitFor();
    assert.equal(page.url(), origin + address + '#scandeck', 'The first visit follows the browser: ' + locale);
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
    assert.deepEqual(problems, []);
    await page.close();
  }
  for (const [code, lang] of [['pt', 'pt-BR'], ['es', 'es']]) {
    const words = await read('languages/' + code + '.json');
    const {page, problems, cards} = await open(1440, 900, {locale: 'en-US'}, '/' + code + '/');
    assert.equal(await cards.count(), total);
    assert.equal(await page.locator('.hero-row p').innerText(), words.text['Here are some of the projects I work on in my spare time.']);
    const shown = await cards.evaluateAll(items => Object.fromEntries(items.slice(1).map(item =>
      [item.querySelector('a').dataset.project, item.querySelector('p').textContent])));
    for (const repo of Object.keys(projects)) {
      const summary = words.projects[repo]?.summary;
      // A project without a translation appears in English.
      if (!summary || !words.projects[repo].description) console.log('::warning::' + repo + ' is not translated in languages/' + code + '.json');
      if (shown[repo.toLowerCase()]) assert.equal(shown[repo.toLowerCase()], summary || projects[repo].summary);
    }
    await page.locator('#searchInput').fill('matematica');
    const found = await cards.count();
    assert(found > 0, 'The search ignores accents');
    await page.locator('#searchInput').fill('mathematics');
    assert.equal(await cards.count(), found, 'The search also understands English');
    await page.locator('#searchInput').fill('zzzz');
    assert.equal(await page.locator('#emptyMessage').innerText(), words.text['Nothing matches “%s”.'].replace('%s', 'zzzz'));
    const missing = await page.goto(origin + '/' + code + '/nothing');
    assert.equal(missing.status(), 404);
    assert.equal(await page.locator('h1').innerText(), words.text['Page not found']);
    // The choice made in the page wins over the language of the browser.
    await page.goto(origin + '/' + code + '/');
    await page.locator('.languages a[hreflang="en"]').click();
    await page.waitForURL(origin + '/');
    await page.goto(origin + '/' + code + '/');
    await page.locator('.languages a[hreflang="' + code + '"]').click();
    await page.goto(origin + '/');
    await page.waitForURL(origin + '/' + code + '/');
    assert.equal(await page.locator('.languages [aria-current]').getAttribute('lang'), lang);
    assert.deepEqual(problems.filter(problem => !problem.startsWith('404')), []);
    await page.close();
  }
}

async function mobileAndMotion() {
  const {page, problems, cards} = await open(390, 844, {hasTouch: true, isMobile: true});
  assert.equal(await cards.count(), total);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No sideways scroll');
  assert(await page.locator('h1').evaluate(title => title.getBoundingClientRect().right <= innerWidth));
  const wall = await page.locator('.wall img').evaluateAll(images => images.map(image => image.getAttribute('src')).filter(Boolean));
  assert(wall.length < 40 && wall.every(source => source.includes('-400.webp')), 'Phones load only the small pictures they show');
  const row = page.locator('.wall-row').first();
  const position = () => row.evaluate(item => getComputedStyle(item).transform);
  await page.locator('#wallToggle').tap();
  assert.equal(await page.locator('#wallToggle').getAttribute('aria-label'), 'Play the moving pictures');
  await page.waitForTimeout(100); // A paused animation settles on the next frame
  const stopped = await position();
  await page.waitForTimeout(300);
  assert.equal(await position(), stopped, 'The button stops the wall');
  await page.locator('#wallToggle').tap();
  await page.waitForTimeout(300);
  assert.notEqual(await position(), stopped, 'The button starts the wall again');
  await page.locator('[data-project="capybara"]').tap();
  await page.locator('#previewDialog').waitFor();
  assert(await page.locator('#previewDialog').evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth));
  assert.deepEqual(problems, []);
  await page.close();
  const calm = await open(1440, 900, {reducedMotion: 'reduce'});
  assert.equal(await calm.page.locator('.wall-row').first().evaluate(row => getComputedStyle(row).animationName), 'none');
  assert(await calm.page.locator('#wallToggle').isHidden());
  await calm.page.close();
}

try {
  await Promise.all([catalog(), searchAndFilters(), details(), commandsAndEmail(),
    layoutOnLaptops(), loadingAndErrors(), languages(), mobileAndMotion()]);
  console.log('PASS: catalog, wall, releases, search, filters, details, direct links, install, commands, email, laptop sizes, loading, wrong addresses, languages, mobile and reduced motion');
} finally {
  await browser.close();
  server.close();
}
