// Refresh public repository data on GitHub Actions, not in visitors' browsers.
// The published site reads only this committed snapshot.
// public/projects.json is the list. This script never adds a project to it and never takes one out.
import fs from 'node:fs/promises';
import path from 'node:path';

const owner = 'luizbizzio';
const file = path.resolve('public/project-metadata.json');
const existing = JSON.parse(await fs.readFile(file, 'utf8'));
const listed = Object.keys(JSON.parse(await fs.readFile(path.resolve('public/projects.json'), 'utf8')).projects);
const saved = new Map(Object.entries(existing.repos || {}).map(([slug, data]) => [slug.toLowerCase(), data]));
const repos = Object.fromEntries(listed.map(slug => [slug, saved.get(slug.toLowerCase()) || {}]));
const token = process.env.GITHUB_TOKEN || '';
const headers = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'LuizBizzio-Portfolio-Snapshot',
  'X-GitHub-Api-Version': '2022-11-28',
  ...(token ? {Authorization: 'Bearer ' + token} : {})
};
async function get(url) {
  const response = await fetch(url, {
    headers, signal: AbortSignal.timeout(18000)
  });
  if (!response.ok) throw Object.assign(new Error('GitHub API HTTP ' + response.status), {status: response.status});
  return response.json();
}
const names = Object.keys(repos);
let next = 0, updated = 0, failed = 0;
await Promise.all(Array.from({length: 5}, async () => {
  while (next < names.length) {
    const name = names[next++];
    const url = 'https://api.github.com/repos/' + owner + '/' + encodeURIComponent(name);
    try {
      const detail = await get(url);
      const base = repos[name] || {};
      let pushed = detail.pushed_at;
      if (name === owner + '.com') {
        // This script commits to this repository, which would change its date and cause one more commit every time.
        const [commit] = await get(url + '/commits?per_page=1&author=' + owner);
        pushed = commit?.commit.committer.date;
      }
      const revision = {
        ...base,
        created: detail.created_at || base.created || '',
        updated: pushed || base.updated || '',
        description: detail.description || base.description || '',
        archived: Boolean(detail.archived)
      };
      try {
        const releases = [];
        for (let page = 1, found; !found || found.length === 100; page++) {
          found = await get(url + '/releases?per_page=100&page=' + page);
          releases.push(...found);
        }
        const published = releases.filter(item => !item.draft && item.tag_name && item.published_at);
        published.sort((a, b) => b.published_at.localeCompare(a.published_at));
        const latest = published[0];
        revision.release = latest?.tag_name || '';
        revision.releasePublishedAt = latest?.published_at || '';
        revision.releases = Object.fromEntries(published.map(item => [item.tag_name, item.published_at]));
        revision.releaseChecked = true;
      } catch (error) {
        // Keep the last verified release, not a made-up version.
        console.warn('[RELEASE-KEPT]', name, error.message);
      }
      if (base.description && base.description !== revision.description) {
        console.log('::warning::' + name + ' has a new description. Its translations are in public/languages.');
      }
      repos[name] = revision;
      updated++;
    } catch (error) {
      // Deleted, renamed or private: the last data stays until the project leaves projects.json.
      if (error.status === 404) console.log('::warning::' + name + ' is not public on GitHub anymore, but it is still in projects.json');
      console.warn('[METADATA-KEPT]', name, error.message);
      failed++;
    }
  }
}));
const sorted = Object.fromEntries(Object.entries(repos)
  .sort((a,b) => a[0].localeCompare(b[0])));
const nextManifest = {
  version: 3,
  source: 'Locally cached public GitHub repository and release metadata',
  updatedAt: existing.updatedAt || '',
  repos: sorted
};
const previousComparable = JSON.stringify({
  version: existing.version, repos: existing.repos,
  source: existing.source
});
const nextComparable = JSON.stringify({
  version: nextManifest.version, repos: nextManifest.repos,
  source: nextManifest.source
});
if (previousComparable !== nextComparable) {
  nextManifest.updatedAt = new Date().toISOString();
  await fs.writeFile(file, JSON.stringify(nextManifest, null, 2) + '\n');
}
console.log('Repository metadata sync:', updated, 'checked,', failed,
  'unavailable,', names.length, 'repositories,',
  previousComparable !== nextComparable ? 'snapshot updated' : 'no changes');
