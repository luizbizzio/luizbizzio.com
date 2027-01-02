<div align="center">

# Luiz Bizzio

**My developer profile and open-source project index.**

Search the repository index or see what I released recently.

[**Explore the website**](https://luizbizzio.com) · [**GitHub profile**](https://github.com/luizbizzio)

</div>

---

## About the project

This is my personal project index. It brings my websites, tools, experiments, games, and open-source work into one place. Project entries link to GitHub, GitLab, Codeberg, and the live site where available.

## Some of my websites

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://scandeck.luizbizzio.com/"><img src="public/previews/social/scandeck.webp" alt="ScanDeck" width="100%"></a>
      <strong><a href="https://scandeck.luizbizzio.com/">ScanDeck</a></strong><br>
      Small games stored inside QR codes and barcodes.
    </td>
    <td width="50%" valign="top">
      <a href="https://mypixel.luizbizzio.com/"><img src="public/previews/social/mypixel.webp" alt="MyPixel" width="100%"></a>
      <strong><a href="https://mypixel.luizbizzio.com/">MyPixel</a></strong><br>
      A simple pixel art editor that runs in the browser.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://windhawk-inspector.luizbizzio.com/"><img src="public/previews/social/windhawk-inspector.webp" alt="Windhawk Inspector" width="100%"></a>
      <strong><a href="https://windhawk-inspector.luizbizzio.com/">Windhawk Inspector</a></strong><br>
      Explore and compare Windhawk mod source code.
    </td>
    <td width="50%" valign="top">
      <a href="https://windhawk-badges.luizbizzio.com/"><img src="public/previews/social/windhawk-badges.webp" alt="Windhawk Badges" width="100%"></a>
      <strong><a href="https://windhawk-badges.luizbizzio.com/">Windhawk Badges</a></strong><br>
      Create live SVG badges for Windhawk mods.
    </td>
  </tr>
</table>

[**View all websites and projects**](https://luizbizzio.com)

## Features

- **One picture per project:** the same social preview used on GitHub, on a moving wall and in the list.
- **Project details:** descriptions, dates, source links, and more information.
- **Direct links:** every project has its own address, such as [luizbizzio.com/#scandeck](https://luizbizzio.com/#scandeck).
- **Releases:** every published version of every project, from the newest to the oldest.
- **Three languages:** English, Portuguese, and Spanish, each with its own address. The first visit follows the browser.
- **Writing:** links to the texts on Medium, with no content loaded from there.
- **Fast search:** find a website or repository by name.
- **Command palette:** press `Ctrl + K` or `Cmd + K` for quick navigation.
- **Filters and sorting:** browse by category, latest release, or name.
- **Multiple code hosts:** links to GitHub, GitLab, and Codeberg.
- **Responsive design:** a dark interface for desktop and mobile, with reduced-motion support. It can be installed as an app.

## Built to work independently

The site uses locally stored pictures, fonts, and project information. It does not need the GitHub API to load when someone visits.

[`public/projects.json`](public/projects.json) is the list of projects, kept by hand. To add one, write its repository name, title, category, and summary there. `also` (a second category), `site`, `get` (where people install it, such as a store), and `links` are optional. `featured`, at the top of the file, names the first projects of the page, and the first of them gets the large place:

```json
"scandeck": {
  "title": "ScanDeck",
  "category": "Games",
  "summary": "Small games stored inside QR codes and barcodes.",
  "site": "https://scandeck.luizbizzio.com/"
}
```

The translations are in [`public/languages`](public/languages). They are optional too: a project without them appears in English.

GitHub Actions never adds or removes a project. For the ones in the list, it refreshes descriptions, dates, and releases, and copies the social preview set in each repository, so changing a picture on GitHub also changes it here. The latest saved version stays available even if an external service is temporarily down.

## Technology

**HTML · CSS · JavaScript · GitHub Actions · Cloudflare Pages**

The site is static and runs without a database or application server. To open it on your computer, run `node scripts/static-server.mjs` and go to <http://localhost:8123>. After a change in `public/index.html`, the CSS, the JavaScript, or `public/languages`, run `node scripts/build-pages.mjs`. It writes the Portuguese and Spanish pages again.

The original pictures are in [`artwork/social-previews`](artwork/social-previews).

---

<div align="center">

Made by **[Luiz Bizzio](https://github.com/luizbizzio)**

[Website](https://luizbizzio.com) · [Source code](https://github.com/luizbizzio/luizbizzio.com) · [Apache 2.0 License](LICENSE)

</div>
