// The social preview set in each GitHub repository is the only source of project
// artwork. This script saves a local WebP copy, so visitors never load images from
// GitHub. To change a picture on the site, change it in the repository settings.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

const owner = 'luizbizzio';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/previews/social');
const manifestFile = path.join(root, 'index.json');
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error('GITHUB_TOKEN is required: the preview URL is only in the GraphQL API');
await fs.mkdir(root, {recursive: true});

async function publicRepos() {
  const query = `query($owner: String!, $after: String) { user(login: $owner) {
    repositories(first: 100, after: $after, privacy: PUBLIC, isFork: false, ownerAffiliations: OWNER) {
      pageInfo { hasNextPage endCursor }
      nodes { name usesCustomOpenGraphImage openGraphImageUrl } } } }`;
  const found = [];
  for (let after = null; ;) {
    const response = await fetch('https://api.github.com/graphql', {
      method: 'POST', signal: AbortSignal.timeout(20000),
      headers: {Authorization: 'Bearer ' + token, 'User-Agent': 'LuizBizzio-Site-Previews'},
      body: JSON.stringify({query, variables: {owner, after}})
    });
    const {data, errors} = await response.json();
    if (!response.ok || errors) throw new Error('GitHub GraphQL: ' + JSON.stringify(errors || response.status));
    const page = data.user.repositories;
    found.push(...page.nodes);
    if (!page.pageInfo.hasNextPage) return found;
    after = page.pageInfo.endCursor;
  }
}

const previous = JSON.parse(await fs.readFile(manifestFile, 'utf8').catch(() => '{"previews":{}}')).previews;
const listed = new Set(Object.keys(JSON.parse(await fs.readFile(path.join(root, '../../projects.json'), 'utf8')).projects).map(name => name.toLowerCase()));
const repos = (await publicRepos()).filter(repo => listed.has(repo.name.toLowerCase()) && repo.usesCustomOpenGraphImage);
// An empty answer means that something is wrong, not that every preview is gone.
if (!repos.length) throw new Error('No social previews found. The saved copies were kept.');
const previews = {};
let saved = 0, kept = 0;

async function save({name, openGraphImageUrl: url}) {
  const key = name.toLowerCase();
  const source = url.split('/').pop();
  // The smallest one is for the wall on phones.
  const [large, small, phone] = ['', '-640', '-400'].map(size => path.join(root, key + size + '.webp'));
  const present = await Promise.all([large, small, phone].map(file => fs.stat(file))).then(() => true, () => false);
  if (present && previous[key]?.source === source) { previews[key] = previous[key]; kept++; return; }
  try {
    const response = await fetch(url, {signal: AbortSignal.timeout(20000)});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const image = sharp(Buffer.from(await response.arrayBuffer())).flatten({background: '#0b0b0c'})
      .resize(1280, 640, {fit: 'cover'});
    await fs.writeFile(large, await image.clone().webp({quality: 88, effort: 6}).toBuffer());
    await fs.writeFile(small, await image.clone().resize(640, 320).webp({quality: 86, effort: 6}).toBuffer());
    await fs.writeFile(phone, await image.clone().resize(400, 200).webp({quality: 82, effort: 6}).toBuffer());
    const {data: [r, g, b]} = await image.clone().resize(1, 1).raw().toBuffer({resolveWithObject: true});
    previews[key] = {source, tone: '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')};
    saved++;
  } catch (error) {
    console.warn('[KEPT]', name, error.message);
    if (present && previous[key]) previews[key] = previous[key];
  }
}
const queue = [...repos];
await Promise.all(Array.from({length: 6}, async () => { while (queue.length) await save(queue.shift()); }));

// A listed project that is private, deleted or without a preview keeps its last picture.
for (const key of listed) {
  if (previews[key]) continue;
  if (previous[key]) previews[key] = previous[key];
  console.log('::warning::' + key + (previous[key] ? ' has no social preview on GitHub now. The last one was kept.' : ' needs a social preview on GitHub.'));
}
// Pictures of projects that left projects.json go away.
for (const file of await fs.readdir(root)) {
  if (file.endsWith('.webp') && !previews[file.replace(/(?:-640|-400)?\.webp$/, '')]) await fs.rm(path.join(root, file));
}
const sorted = Object.fromEntries(Object.entries(previews).sort(([a], [b]) => a.localeCompare(b)));
await fs.writeFile(manifestFile, JSON.stringify({version: 1, previews: sorted}, null, 2) + '\n');
console.log(`Social previews: ${Object.keys(sorted).length} on the site, ${saved} saved, ${kept} unchanged`);
