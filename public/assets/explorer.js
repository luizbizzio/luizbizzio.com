/* Project details and the Ctrl K command search. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const ui = {
    dialog: $('previewDialog'), area: $('previewArea'), title: $('previewTitle'), text: $('previewDescription'),
    links: $('detailLinks'), category: $('detailCategory'), release: $('detailRelease'), updated: $('detailUpdated'),
    created: $('detailCreated'), close: $('closePreview'), previous: $('previousProject'), next: $('nextProject'),
    palette: $('commandDialog'), input: $('commandInput'), results: $('commandResults'), button: $('commandButton')
  };
  const directory = () => window.HubDirectory;
  const t = (...text) => directory().t(...text);
  const pretty = value => Date.parse(value) ? directory().date(value) : t('Unknown');
  let current = null, chosen = null, isNewStep = false; // True when opening the project added a step to the browser history

  function link(label, url) {
    const anchor = document.createElement('a');
    Object.assign(anchor, {href: url, target: '_blank', rel: 'noopener noreferrer', textContent: label});
    return anchor;
  }

  function open(project, newStep = isNewStep) {
    isNewStep = newStep;
    if (ui.palette.open) ui.palette.close();
    const picture = chosen?.key === project.key && !ui.dialog.open && chosen.picture;
    chosen = null;
    if (!picture || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return show(project);
    // The chosen picture, on the wall or on a card, straightens and grows into the large one.
    picture.style.viewTransitionName = 'picture';
    document.startViewTransition(() => {
      picture.style.viewTransitionName = '';
      show(project, picture.querySelector('img')?.currentSrc || '');
    });
  }
  function show(project, small = null) {
    current = project;
    ui.title.textContent = project.title;
    ui.text.textContent = project.description;
    ui.category.textContent = project.categories.map(name => t(name)).join(', ');
    ui.release.textContent = project.release || t('None');
    ui.updated.textContent = pretty(project.updated);
    ui.created.textContent = pretty(project.created);
    ui.links.replaceChildren(
      ...(project.live ? [link(t('Visit site ↗'), project.live)] : []),
      ...project.get.map(([label, url]) => link(t(label), url)),
      ...project.links.map(({label, url}) => link(label, url)),
      ...project.more.map(([label, url]) => link(t(label), url)));
    ui.links.firstChild.className = 'is-primary';
    ui.area.replaceChildren();
    ui.dialog.style.setProperty('--tone', project.preview?.tone || '');
    // The small picture is already here and fills the place until the large one arrives.
    ui.area.style.backgroundImage = small ? 'url("' + small + '")' : '';
    if (project.preview) {
      const picture = new Image(1280, 640);
      picture.alt = t('Preview of %s', project.title);
      picture.src = directory().image(project);
      ui.area.append(picture);
    }
    const wasOpen = ui.dialog.open;
    if (!wasOpen) ui.dialog.classList.toggle('from-picture', small !== null);
    if (!wasOpen) ui.dialog.showModal();
    ui.dialog.scrollTop = 0;
    // The arrow buttons keep the focus, so they can be pressed again.
    if (!wasOpen) ui.title.focus({preventScroll: true});
  }
  function close() { if (ui.dialog.open) ui.dialog.close(); }

  document.addEventListener('click', event => {
    const box = event.target.closest('.wall a, .card'), address = box?.closest('a') || box?.querySelector('[data-project]');
    chosen = box && {key: address.hash.slice(1), picture: box.querySelector('.card-image') || box};
  });

  function step(by) {
    const list = directory().shown().some(item => item.key === current?.key) ? directory().shown() : directory().projects();
    const at = list.findIndex(item => item.key === current?.key);
    const target = list[(at + by + list.length) % list.length];
    if (!target) return;
    history.replaceState(null, '', '#' + target.key);
    open(target);
  }
  ui.previous.addEventListener('click', () => step(-1));
  ui.next.addEventListener('click', () => step(1));
  ui.close.addEventListener('click', close);
  // Selecting text and letting go outside is not a click outside.
  let pressed = null;
  document.addEventListener('pointerdown', event => { pressed = event.target; });
  const closeOutside = dialog => dialog.addEventListener('click', event => {
    if (event.target === dialog && pressed === dialog) dialog.close();
  });
  closeOutside(ui.dialog);
  ui.dialog.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft') step(-1);
    else if (event.key === 'ArrowRight') step(1);
  });
  ui.dialog.addEventListener('close', () => {
    // After the Back button the address already shows something else.
    if (directory().projects().some(item => '#' + item.key === location.hash.toLowerCase())) {
      // Taking back the step that opened the project leaves no dead step for the Back button.
      if (isNewStep) history.back(); else history.replaceState(null, '', location.pathname + location.search);
    }
    isNewStep = false;
    // Return to the card of the last project seen, which may not be the one that was clicked.
    document.querySelector('[data-project="' + CSS.escape(current?.key || '') + '"]')?.focus({preventScroll: true});
  });

  /* Command search */
  const HOSTS = ['github', 'gitlab', 'codeberg'];
  let options = [], selected = 0;

  function find(query) {
    const {plain} = directory();
    const text = plain(query.trim().replace(/^>\s*/, ''));
    const host = HOSTS.find(name => text === name || text.startsWith(name + ' '));
    const needle = host ? text.slice(host.length).trim() : text;
    const matches = directory().projects()
      .filter(project => project.names.includes(needle))
      .map(project => ({project, target: project.links.find(item => item.host === host)}));
    if (host) return matches.filter(item => item.target).slice(0, 12).map(({project, target}) =>
      ({title: project.title, detail: t('Open on %s', target.label), run: () => window.open(target.url, '_blank', 'noopener,noreferrer')}));
    const actions = [
      {title: t('All projects'), detail: t('Clear the search and the filters'), run: () => directory().all()},
      {title: t('Random project'), detail: t('Open any project'), run() {
        const all = directory().projects();
        location.hash = all[Math.floor(Math.random() * all.length)].key;
      }}
    ].filter(action => plain(action.title).includes(needle));
    const projects = matches.map(({project}) =>
      ({title: project.title, detail: project.summary, run: () => { location.hash = project.key; }}));
    const texts = [...document.querySelectorAll('#writingList a')].map(item =>
      ({title: item.querySelector('strong').textContent, detail: 'Medium', run: () => window.open(item.href, '_blank', 'noopener,noreferrer')}))
      .filter(item => needle && plain(item.title).includes(needle));
    if (query.trim().startsWith('>')) return [...actions, ...projects].slice(0, 12);
    return needle ? [...projects, ...texts, ...actions].slice(0, 12) : [...actions, ...projects.slice(0, 8)];
  }
  function renderOptions() {
    options = find(ui.input.value);
    selected = Math.min(selected, Math.max(0, options.length - 1));
    ui.results.replaceChildren(...options.map((option, i) => {
      const row = document.createElement('div');
      row.id = 'command-option-' + i;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(i === selected));
      const title = document.createElement('strong'), detail = document.createElement('span');
      title.textContent = option.title;
      detail.textContent = option.detail;
      row.append(title, detail);
      row.addEventListener('click', () => choose(i));
      return row;
    }));
    if (!options.length) {
      const nothing = document.createElement('p');
      nothing.textContent = t('Nothing found. Try a project name.');
      ui.results.append(nothing);
    }
    const count = !options.length ? t('Nothing found') : t(options.length === 1 ? '%s result' : '%s results', options.length);
    if ($('commandCount').textContent !== count) $('commandCount').textContent = count;
    ui.input.setAttribute('aria-activedescendant', options.length ? 'command-option-' + selected : '');
  }
  function choose(index) {
    const option = options[index];
    if (!option) return;
    ui.palette.close();
    option.run();
  }
  function showPalette() {
    if (ui.palette.open) return ui.input.select();
    close();
    ui.input.value = '';
    selected = 0;
    renderOptions();
    ui.palette.showModal();
    ui.input.focus();
  }
  ui.button.addEventListener('click', showPalette);
  closeOutside(ui.palette);
  ui.input.addEventListener('input', () => { selected = 0; renderOptions(); });
  ui.input.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); choose(selected); return; }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key) || !options.length) return;
    event.preventDefault();
    selected = (selected + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    renderOptions();
    ui.results.children[selected].scrollIntoView({block: 'nearest'});
  });
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); showPalette(); }
  });
  if (/Mac|iPhone|iPad/i.test(navigator.platform || '')) {
    ui.button.textContent = '⌘ K';
    ui.button.setAttribute('aria-label', ui.button.getAttribute('aria-label').replace('Ctrl', '⌘'));
  }

  window.HubExplorer = Object.freeze({open, close});
})();
