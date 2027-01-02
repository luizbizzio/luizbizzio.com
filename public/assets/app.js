/* Static project index. No framework, no analytics and no requests to other hosts. */
(() => {
  'use strict';
  const OWNER = 'luizbizzio';
  // The profile and this site stay off the wall and go to the end of the list.
  const OWN_PAGES = new Set(['luizbizzio', 'luizbizzio.com']);
  const HOSTS = {
    github: ['GitHub', 'https://github.com/'],
    gitlab: ['GitLab', 'https://gitlab.com/'],
    codeberg: ['Codeberg', 'https://codeberg.org/']
  };

  const $ = id => document.getElementById(id);
  const ui = {
    wall: $('wall'), releases: $('recentReleases'), releasesList: $('releasesList'),
    newer: $('newerReleases'), older: $('olderReleases'),
    search: $('searchInput'), filters: $('filters'), sort: $('sortSelect'), list: $('projectsList'),
    count: $('resultCount'), empty: $('emptyState'), emptyMessage: $('emptyMessage'), clear: $('clearButton')
  };
  const state = {projects: [], shown: [], search: '', filter: 'All', sort: 'latest', featured: [], previews: {}, failed: false};
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c =>
    ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const isHttps = url => { try { return new URL(url).protocol === 'https:'; } catch { return false; } };
  const validRepo = repo => /^[a-z0-9._-]+$/i.test(repo || '');
  // Search ignores capital letters and accents.
  const plain = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
  const external = 'target="_blank" rel="noopener noreferrer"';

  // The page is in English. The other languages are in /languages, where the English text is the key.
  const language = document.documentElement.lang;
  let translation = {};
  const t = (text, ...values) => values.reduce((result, value) => result.replace('%s', () => value), translation.text?.[text] || text);
  const date = value => {
    const part = name => new Date(value).toLocaleDateString(language === 'en' ? 'en-GB' : language, {[name]: name === 'month' ? 'short' : 'numeric', timeZone: 'UTC'});
    return part('day') + ' ' + part('month').replace('.', '') + ' ' + part('year');
  };

  async function load(file) {
    try {
      const response = await fetch(file, {signal: AbortSignal.timeout?.(8000)});
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return await response.json();
    } catch (error) {
      console.warn('Could not load ' + file, error);
      return null;
    }
  }

  // projects.json is the list: only what is there is on the site. The metadata adds dates and releases.
  function buildProjects(list, metadata) {
    const known = Object.fromEntries(Object.entries(metadata?.repos || {}).map(([repo, meta]) => [repo.toLowerCase(), meta]));
    return Object.entries(list?.projects || {}).filter(([repo]) => validRepo(repo)).map(([repo, item]) => {
      const key = repo.toLowerCase(), meta = known[key] || {}, translated = translation.projects?.[repo] || {};
      const title = item.title || repo, summary = translated.summary || item.summary || '';
      const original = String(meta.description || '').replace(/^[^\p{L}\p{N}]+/u, '');
      const description = translated.description || original || summary, version = meta.release || '', released = meta.releasePublishedAt || '';
      // The first category is the main one. A few projects are also in a second one.
      const categories = [item.category || 'Other', item.also].filter(Boolean);
      return {
        key, repo, title, categories, summary, description,
        // What the two searches look at, in English and in the language of the page.
        names: plain([title, repo, ...categories, ...categories.map(name => t(name)), summary, item.summary].join('\n')),
        text: plain([description, original, item.site].join('\n')),
        live: isHttps(item.site) ? item.site : '', preview: state.previews[key] || null,
        // Where people install it, and other pages about it.
        get: Object.entries(item.get || {}).filter(([, url]) => isHttps(url)),
        more: Object.entries(item.links || {}).filter(([, url]) => isHttps(url)),
        // A release named after its date reads like the other dates.
        release: version && released.startsWith(version) ? date(version) : version, released,
        releases: Object.entries(meta.releases || {}),
        created: meta.created || '', updated: meta.updated || '',
        // Every project has the same name on the three hosts.
        links: Object.entries(HOSTS).map(([host, [label, base]]) => ({host, label, url: base + OWNER + '/' + repo}))
      };
    });
  }

  // The version changes with the picture, because browsers keep the old file for days.
  const image = (project, size = '') => '/previews/social/' + project.key + size + '.webp?v=' + project.preview.source.slice(0, 8);

  /* The wall behind the name */
  function renderWall() {
    const luminance = hex => [1, 3, 5].reduce((sum, at, i) =>
      sum + parseInt(hex.slice(at, at + 2), 16) * [.299, .587, .114][i], 0);
    const pool = state.projects.filter(project => project.preview && !OWN_PAGES.has(project.key))
      .sort((a, b) => luminance(b.preview.tone) - luminance(a.preview.tone) || a.key.localeCompare(b.key));
    if (!pool.length) return;
    const ROWS = 6, size = matchMedia('(max-width: 679px)').matches ? '-400' : '-640';
    // Dealing from bright to dark spreads the bright pictures over every row.
    const rows = Array.from({length: ROWS}, () => []);
    pool.forEach((project, i) => rows[i % (ROWS * 2) < ROWS ? i % ROWS : ROWS - 1 - i % ROWS].push(project));
    rows.forEach((row, r) => {
      // Bright and dark neighbours alternate inside a row, each row starting elsewhere.
      const half = Math.ceil(row.length / 2), mixed = [];
      for (let i = 0; i < half; i++) { mixed.push(row[i]); if (row[i + half]) mixed.push(row[i + half]); }
      // With few projects a row could be shorter than the screen. Repeating it keeps the loop closed.
      while (mixed.length < 7) mixed.push(...mixed.slice(0, 7 - mixed.length));
      const shift = (r * 3) % mixed.length;
      rows[r] = [...mixed.slice(shift), ...mixed.slice(0, shift)];
    });
    ui.wall.innerHTML = rows.map(row => {
      const tiles = row.map(project => '<a href="#' + project.key + '" tabindex="-1" style="background:' +
        escapeHTML(project.preview.tone) + '"><img data-src="' + image(project, size) +
        '" width="640" height="320" alt="" decoding="async" draggable="false"></a>').join('');
      return '<div class="wall-row">' + tiles + tiles + '</div>';
    }).join('');
    // Only the pictures on the screen load now. The others load just before they drift in.
    const hero = ui.wall.parentElement, edge = hero.getBoundingClientRect();
    const show = picture => { picture.src = picture.dataset.src; };
    const near = new IntersectionObserver(entries => entries.forEach(({isIntersecting, target}) => {
      if (isIntersecting) { near.unobserve(target); show(target); }
    }), {root: hero, rootMargin: '60px 160px'});
    for (const picture of ui.wall.querySelectorAll('img')) {
      const box = picture.getBoundingClientRect();
      if (box.right > 0 && box.left < edge.right && box.bottom > 0 && box.top < edge.bottom) {
        picture.fetchPriority = 'high';
        show(picture);
      } else near.observe(picture);
    }
    new IntersectionObserver(([entry]) => ui.wall.classList.toggle('is-away', !entry.isIntersecting))
      .observe(hero);
  }

  /* Every release of every project, from the newest to the oldest */
  function renderReleases() {
    const all = state.projects.flatMap(project => project.releases.map(([version, published]) => ({project, version, published})))
      .sort((a, b) => b.published.localeCompare(a.published) || a.project.key.localeCompare(b.project.key));
    ui.releases.hidden = !all.length;
    ui.releasesList.innerHTML = all.map(({project, version, published}) => '<li><a class="release-link" href="https://github.com/' +
      OWNER + '/' + encodeURIComponent(project.repo) + '/releases/tag/' + encodeURIComponent(version) + '" ' + external + '>' +
      '<strong>' + escapeHTML(project.title) + '</strong>' +
      // Some releases are named after their date, which would show twice.
      (published.startsWith(version) ? '' : '<span>' + escapeHTML(version) + '</span>') + '<time datetime="' +
      escapeHTML(published) + '">' + date(published) + '</time></a></li>').join('');
    // The Tab key stops only at the releases in view. The arrows bring the others.
    const seen = new IntersectionObserver(entries => entries.forEach(({target, intersectionRatio}) => {
      target.firstChild.tabIndex = intersectionRatio > .98 ? 0 : -1;
    }), {root: ui.releasesList, threshold: [0, .99]});
    for (const item of ui.releasesList.children) seen.observe(item);
    markEnds();
  }
  function markEnds() {
    const {scrollLeft, clientWidth, scrollWidth} = ui.releasesList;
    const first = scrollLeft < 2, last = scrollLeft + clientWidth > scrollWidth - 2;
    ui.newer.setAttribute('aria-disabled', String(first));
    ui.older.setAttribute('aria-disabled', String(last));
    ui.releasesList.classList.toggle('has-newer', !first);
    ui.releasesList.classList.toggle('has-older', !last);
  }
  function moveReleases(by) {
    const items = [...ui.releasesList.children], view = ui.releasesList.getBoundingClientRect();
    // Going on starts at the first release that is cut off. Going back shows the ones just before.
    const target = by > 0 ? items.find(item => item.getBoundingClientRect().right > view.right + 1)
      : items.find(item => item.getBoundingClientRect().left >= view.left - view.width) || items[0];
    const fade = 44;
    if (target) ui.releasesList.scrollTo({left: target.getBoundingClientRect().left - items[0].getBoundingClientRect().left - fade});
  }

  const inFilter = (project, filter) => filter === 'All' || project.categories.includes(filter);

  function renderFilters() {
    // A category that is not in this list goes to the end.
    const order = ['Windows', 'Windhawk', 'Web', 'Games', 'Homelab', 'Devices', 'Developer', 'Mathematics'];
    const used = new Set(state.projects.flatMap(project => project.categories));
    const names = ['All', ...order.filter(name => used.has(name)), ...[...used].filter(name => !order.includes(name))];
    ui.filters.innerHTML = names.map(name => '<button type="button" data-filter="' + escapeHTML(name) + '" aria-pressed="' +
      (state.filter === name) + '">' + escapeHTML(t(name)) + ' <span>' +
      state.projects.filter(project => inFilter(project, name)).length + '</span></button>').join('');
  }

  function card(project, lead) {
    const sizes = lead ? '(min-width: 1280px) calc(50vw - 68px), (min-width: 1080px) calc(61.3vw - 8px), 92vw'
      : '(min-width: 1280px) calc(25vw - 46px), (min-width: 1080px) calc(30.7vw - 16px), 46vw';
    // On a small screen the wall comes first and the large card is further down.
    const loading = !lead ? 'loading="lazy"' :
      'loading="eager" fetchpriority="' + (matchMedia('(min-width: 1080px)').matches ? 'high' : 'low') + '"';
    return '<article class="card' + (lead ? ' is-lead' : '') + '">' +
      '<div class="card-image" style="background:' + escapeHTML(project.preview?.tone || '#1b1b1e') + '">' +
      (project.preview ? '<img src="' + image(project, '-640') + '" srcset="' + image(project, '-640') + ' 640w, ' +
        image(project) + ' 1280w" sizes="' + sizes + '" width="1280" height="640" alt="" ' +
        loading + ' decoding="async">' : '') + '</div>' +
      '<h3><a href="#' + project.key + '" data-project="' + project.key + '">' + escapeHTML(project.title) + '</a></h3>' +
      '<p>' + escapeHTML(lead ? project.description : project.summary) + '</p>' +
      '<div class="card-meta"><span>' + escapeHTML(project.release || t(project.categories[0])) + '</span>' +
      (project.live ? '<a class="visit" href="' + escapeHTML(project.live) + '" ' + external + ' aria-label="' +
        escapeHTML(t('Visit site: %s', project.title)) + '">' + t('Visit site ↗') + '</a>' : '') + '</div></article>';
  }

  function render() {
    const words = plain(state.search.trim()).split(/\s+/).filter(Boolean);
    state.shown = state.projects.filter(project => {
      if (!inFilter(project, state.filter)) return false;
      return words.every(word => project.names.includes(word) || project.text.includes(word));
    }).sort((a, b) => (state.sort === 'latest' ? (b.released || b.created).localeCompare(a.released || a.created) : 0) ||
      a.title.localeCompare(b.title, 'en', {sensitivity: 'base'}));
    // The first screen starts with the projects picked in projects.json. The first of them is the large one.
    const overview = !words.length && state.filter === 'All' && state.sort === 'latest';
    if (overview) {
      const place = ({key}) => state.featured.includes(key) ? state.featured.indexOf(key) : OWN_PAGES.has(key) ? 1000 : 999;
      state.shown.sort((a, b) => place(a) - place(b));
    }
    ui.list.innerHTML = state.shown.map(project => card(project, overview && project.key === state.featured[0])).join('');
    ui.list.hidden = !state.shown.length;
    ui.empty.hidden = Boolean(state.shown.length);
    ui.clear.textContent = t(state.failed ? 'Try again' : 'Show all projects');
    ui.emptyMessage.textContent = state.failed ? t('The projects did not load.') : state.search.trim()
      ? t(state.filter === 'All' ? 'Nothing matches “%s”.' : 'Nothing matches “%s” in %s.', state.search.trim(), t(state.filter))
      : t('No projects here yet.');
    ui.count.textContent = t(state.shown.length === 1 ? '%s project' : '%s projects', state.shown.length);
    for (const chip of ui.filters.children) chip.setAttribute('aria-pressed', String(chip.dataset.filter === state.filter));
    ui.sort.value = state.sort;
  }

  // A shorter list can end above the visible part of the page, which would look empty.
  const catalog = document.querySelector('.catalog');
  function toListTop() { if (catalog.getBoundingClientRect().top < 0) catalog.scrollIntoView({block: 'start'}); }
  function setFilter(filter) {
    state.filter = filter;
    render();
    toListTop();
    const chip = [...ui.filters.children].find(button => button.dataset.filter === filter);
    if (chip) ui.filters.scrollTo({left: chip.offsetLeft - ui.filters.clientWidth / 2 + chip.clientWidth / 2, behavior: 'smooth'});
  }
  function reset() {
    Object.assign(state, {search: '', filter: 'All', sort: 'latest'});
    ui.search.value = '';
    setFilter('All');
  }

  /* The address keeps the open project: luizbizzio.com/#scandeck */
  function followAddress(isNewStep = false, fromProject = false) {
    const key = location.hash.slice(1).toLowerCase();
    // The address of the old list of sites. Coming back from a project keeps the filter that was chosen before it.
    if (key === 'sites' && !fromProject) { setFilter('Web'); catalog.scrollIntoView({block: 'start'}); }
    const project = state.projects.find(item => item.key === key);
    if (project) window.HubExplorer?.open(project, isNewStep);
    else window.HubExplorer?.close();
  }

  ui.filters.addEventListener('click', event => {
    const chip = event.target.closest('[data-filter]');
    if (chip) setFilter(chip.dataset.filter);
  });
  ui.sort.addEventListener('change', () => { state.sort = ui.sort.value; render(); toListTop(); });
  ui.search.addEventListener('input', () => { state.search = ui.search.value; render(); toListTop(); });
  ui.search.addEventListener('keydown', event => {
    if (event.key === 'Escape' && ui.search.value) {
      event.preventDefault();
      state.search = ui.search.value = '';
      render();
    } else if (event.key === 'Enter' && state.shown.length) {
      event.preventDefault();
      if (state.shown.length === 1) location.hash = state.shown[0].key;
      else ui.list.querySelector('[data-project]').focus();
    }
  });
  ui.clear.addEventListener('click', () => { if (state.failed) return location.reload(); reset(); ui.search.focus(); });
  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey ||
        event.target.closest('input, textarea, select, dialog')) return;
    event.preventDefault();
    ui.search.focus();
  });
  window.addEventListener('hashchange', event => {
    const before = new URL(event.oldURL).hash.slice(1).toLowerCase();
    const fromProject = state.projects.some(item => item.key === before);
    followAddress(!fromProject, fromProject);
  });

  // The same as the plain link, without adding a step to the browser history.
  document.querySelector('.skip-link').addEventListener('click', event => {
    event.preventDefault();
    $('directory').scrollIntoView({block: 'start'});
    $('directory').focus({preventScroll: true});
  });

  ui.newer.addEventListener('click', () => moveReleases(-1));
  ui.older.addEventListener('click', () => moveReleases(1));
  ui.releasesList.addEventListener('scroll', markEnds, {passive: true});
  window.addEventListener('resize', markEnds);

  document.querySelector('.languages').addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link) return;
    try { localStorage.setItem('language', link.hreflang); } catch { /* The choice lasts only for this page */ }
  });

  const wallToggle = $('wallToggle');
  wallToggle.addEventListener('click', () => {
    const paused = ui.wall.classList.toggle('is-paused');
    wallToggle.setAttribute('aria-label', t(paused ? 'Play the moving pictures' : 'Pause the moving pictures'));
  });

  // The address is not written in the HTML, which keeps basic harvesters away.
  const emailButton = $('copyEmailButton'), emailStatus = $('emailCopyStatus');
  const emailCode = [86,90,91,65,84,86,65,117,89,64,92,79,87,92,79,79,92,90,27,86,90,88];
  let emailTimer;
  emailButton.addEventListener('click', async () => {
    const email = String.fromCharCode(...emailCode.map(value => value ^ 0x35));
    let message = t('Email copied');
    try { await navigator.clipboard.writeText(email); }
    catch { message = email; }
    emailButton.textContent = emailStatus.textContent = message;
    clearTimeout(emailTimer);
    emailTimer = setTimeout(() => { emailButton.textContent = t('Copy email'); emailStatus.textContent = ''; },
      message === email ? 12000 : 2200);
  });
  $('year').textContent = String(new Date().getFullYear());

  window.HubDirectory = Object.freeze({
    projects: () => state.projects,
    shown: () => state.shown,
    image, t, date, plain,
    all() { reset(); catalog.scrollIntoView({block: 'start'}); }
  });

  // After a reload the browser looks for the old position while the page is still short, so it is kept here.
  const place = 'scroll ' + location.pathname;
  let oldScroll = 0;
  try {
    if (['reload', 'back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type)) oldScroll = Number(sessionStorage.getItem(place));
    window.addEventListener('pagehide', () => sessionStorage.setItem(place, scrollY));
  } catch { /* Without storage the browser does what it can */ }

  const files = ['/projects.json', '/project-metadata.json', '/previews/social/index.json'];
  if (language !== 'en') files.push('/languages/' + language.slice(0, 2) + '.json');
  Promise.all(files.map(load))
    .then(([list, metadata, previews, words]) => {
      translation = words || {};
      state.failed = !list;
      state.previews = previews?.previews || {};
      state.featured = (list?.featured || []).map(repo => repo.toLowerCase());
      state.projects = buildProjects(list, metadata);
      renderWall();
      renderReleases();
      renderFilters();
      render();
      // The data can arrive before explorer.js, which opens the project in the address.
      if (window.HubExplorer) followAddress();
      else document.addEventListener('DOMContentLoaded', () => followAddress(), {once: true});
      if (oldScroll) scrollTo(0, oldScroll);
    });
})();
