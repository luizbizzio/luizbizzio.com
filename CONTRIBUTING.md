# Contributing to luizbizzio.com

Run `node scripts/static-server.mjs` and open <http://localhost:8123>. The main view is [`public/index.html`](public/index.html), the list of projects is [`public/projects.json`](public/projects.json), and cached release and repository information is in [`public/project-metadata.json`](public/project-metadata.json).

After a change in `public/index.html`, the CSS, the JavaScript, or [`public/languages`](public/languages), run `node scripts/build-pages.mjs`. It writes the Portuguese and Spanish pages again.

## Add a project

Write its repository name, title, category, and summary in [`public/projects.json`](public/projects.json):

```json
"scandeck": {
  "title": "ScanDeck",
  "category": "Games",
  "summary": "Small games stored inside QR codes and barcodes.",
  "site": "https://scandeck.luizbizzio.com/"
}
```

- `also` (a second category), `site`, `get` (where people install it, such as a store), and `links` are optional.
- `featured`, at the top of the file, names the first projects of the page. The first of them gets the large place.
- The translations are in [`public/languages`](public/languages). A project without them appears in English.
- GitHub Actions never adds or removes a project. It refreshes the dates and the releases, and copies the social preview set in each repository.

## Review a change

- Check the grid and the moving wall on desktop and a narrow screen. Try keyboard navigation, reduced motion, and the fallback when a preview image cannot load.
- For a project entry, verify the live site and repository links, and check how its cover and metadata appear in the list and in its details.
- For changes to the wall, assets, or generated data, use the relevant checks in [`scripts`](scripts), including `test-ui.mjs`, `audit-ux.mjs`, and `audit-assets.mjs`. The [UI workflow](.github/workflows/test-ui.yml) shows their setup and invocation.

Include before and after screenshots for visual changes, or a small example entry for changes to project data.
