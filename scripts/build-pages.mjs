// index.html and 404.html are written by hand, in English. This script writes the same pages in the other
// languages, with the texts of public/languages, and updates the version of the CSS and JavaScript in all of
// them, because browsers keep those files for days. After a change in any of these files, run:
//   node scripts/build-pages.mjs
// With --check it only tells if a page is out of date.
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';

const site = 'https://luizbizzio.com/';
const languages = {pt: 'pt-BR', es: 'es'};
// Names that are the same in every language.
const names = new Set(['Luiz Bizzio', 'GitHub', 'GitLab', 'Codeberg', 'Medium', 'LinkedIn', 'Ctrl K', 'EN', 'PT', 'ES',
  'EN, English', 'PT, Português', 'ES, Español']);
const check = process.argv.includes('--check');
const outdated = [];

const address = file => new URL('../public/' + file, import.meta.url);
const read = async file => (await fs.readFile(address(file), 'utf8').catch(() => '')).replaceAll('\r\n', '\n');
async function save(file, html) {
  if (await read(file) === html) return;
  outdated.push(file);
  if (check) return;
  await fs.mkdir(new URL('.', address(file)), {recursive: true});
  await fs.writeFile(address(file), html);
}
function replace(html, from, to) {
  if (!html.includes(from)) throw new Error('index.html does not have: ' + from);
  return html.replaceAll(from, to);
}

async function withVersions(html) {
  for (const [found, file] of html.matchAll(/assets\/([\w.-]+\.(?:css|js))\?v=[\w-]*/g)) {
    const version = createHash('sha256').update(await read('assets/' + file)).digest('hex').slice(0, 8);
    html = html.replace(found, 'assets/' + file + '?v=' + version);
  }
  return html;
}

function translate(html, text, code) {
  const word = original => {
    const key = original.trim();
    if (!/\p{L}/u.test(key) || names.has(key)) return original;
    if (!text[key]) throw new Error('languages/' + code + '.json has no translation for: ' + key);
    return original.replace(key, () => text[key]);
  };
  // Texts and the attributes that people read or hear. Scripts and styles stay as they are.
  return html.split(/(<style\b[\s\S]*?<\/style\b[^>]*>|<script\b[\s\S]*?<\/script\b[^>]*>)/i).map((part, i) => i % 2 ? part : part
    .replace(/((?:aria-label|placeholder|title|name="description" content|property="og:(?:title|description)" content)=")([^"]+)/g,
      (all, start, value) => start + word(value))
    .replace(/>([^<>]+)(?=<)/g, (all, value) => '>' + word(value))).join('');
}

const home = await withVersions(await read('index.html')), missing = await withVersions(await read('404.html'));
await save('index.html', home);
await save('404.html', missing);
for (const [code, lang] of Object.entries(languages)) {
  const {text} = JSON.parse(await read('languages/' + code + '.json'));
  const page = html => translate(replace(html, '<html lang="en">', '<html lang="' + lang + '">'), text, code);
  let html = page(home).replace(/  <script id="chooseLanguage">[\s\S]*?<\/script>\n/, '');
  html = replace(html, '<link rel="canonical" href="' + site + '">', '<link rel="canonical" href="' + site + code + '/">');
  html = replace(html, 'property="og:url" content="' + site + '"', 'property="og:url" content="' + site + code + '/"');
  html = replace(html, site + 'social-preview.jpg', site + 'social-preview-' + code + '.jpg');
  html = replace(html, ' aria-current="page"', '');
  html = replace(html, '<a href="/' + code + '/"', '<a aria-current="page" href="/' + code + '/"');
  html = replace(html, '  <link rel="preload" href="/projects.json"',
    '  <link rel="preload" href="/languages/' + code + '.json" as="fetch" crossorigin>\n  <link rel="preload" href="/projects.json"');
  await save(code + '/index.html', html);
  await save(code + '/404.html', replace(page(missing), '<a href="/">', '<a href="/' + code + '/">'));
}
if (check && outdated.length) {
  console.error('Out of date: ' + outdated.join(', ') + '. Run: node scripts/build-pages.mjs');
  process.exitCode = 1;
} else console.log(outdated.length ? 'Written: ' + outdated.join(', ') : 'The pages are up to date.');
