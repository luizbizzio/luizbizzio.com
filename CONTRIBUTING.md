# Contributing to luizbizzio.com

Run `node scripts/static-server.mjs` and open <http://localhost:8123>. The main view is [`public/index.html`](public/index.html), the list of projects is [`public/projects.json`](public/projects.json), and cached release and repository information is in [`public/project-metadata.json`](public/project-metadata.json).

## Review a change

- Check the grid and the moving wall on desktop and a narrow screen. Try keyboard navigation, reduced motion, and the fallback when a preview image cannot load.
- For a project entry, verify the live site and repository links, and check how its cover and metadata appear in the list and in its details.
- For changes to the wall, assets, or generated data, use the relevant checks in [`scripts`](scripts), including `test-ui.mjs`, `audit-ux.mjs`, and `audit-assets.mjs`. The [UI workflow](.github/workflows/test-ui.yml) shows their setup and invocation.

Include before and after screenshots for visual changes, or a small example entry for changes to project data.
