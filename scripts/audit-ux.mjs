// Accessibility and layout audit at five sizes. Saves a report and screenshots in audit-output/.
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import axe from 'axe-core';
import {serve} from './static-server.mjs';

const output = new URL('../audit-output/', import.meta.url);
await fs.mkdir(output, {recursive: true});
const server = await serve(8124);
const browser = await chromium.launch({args: ['--no-sandbox'], channel: process.env.TEST_BROWSER || undefined});
const sizes = [['wide', 2200, 1200], ['desktop', 1440, 900], ['tablet', 820, 1100], ['mobile', 390, 844], ['small-mobile', 320, 640]];
const scenes = ['home', 'spanish', 'details', 'commands'];
const results = [];

async function audit([name, width, height]) {
  const page = await browser.newPage({viewport: {width, height}, colorScheme: 'dark', reducedMotion: 'reduce'});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const scene of scenes) {
    await page.goto('http://127.0.0.1:8124/' + ({spanish: 'es/', details: '#scandeck'}[scene] || ''));
    if (scene === 'details') await page.reload();
    await page.waitForFunction(() => document.querySelector('.card'));
    if (scene === 'commands') await page.keyboard.press('Control+k');
    await page.waitForLoadState('networkidle');
    await page.screenshot({path: fileURLToPath(new URL(name + '-' + scene + '.png', output))});
    await page.addScriptTag({content: axe.source});
    const {overflow, small, violations} = await page.evaluate(async () => {
      const found = await window.axe.run(document, {runOnly: {type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']}});
      const open = document.querySelector('dialog[open]');
      return {
        overflow: Math.max(document.documentElement.scrollWidth - innerWidth, open ? open.scrollWidth - open.clientWidth : 0),
        small: [...(open || document).querySelectorAll('button, .visit, .profile-links a, .release-link, .detail-links a')]
          .filter(item => item.getClientRects().length).filter(item => {
            const box = item.getBoundingClientRect();
            return box.width < 24 || box.height < 24;
          }).map(item => item.textContent.trim()),
        violations: found.violations.map(({id, impact, help, nodes}) =>
          ({id, impact, help, count: nodes.length, examples: nodes.slice(0, 3).map(node => node.target.join(' '))}))
      };
    });
    results.push({name, scene, overflow, small, violations, errors: [...errors]});
    console.log('[AUDIT]', name, scene, 'overflow=' + Math.max(0, overflow), 'small=' + small.length,
      'issues=' + (violations.map(item => item.id + '(' + item.count + ')').join(',') || 'none'));
  }
  await page.close();
}
try {
  await Promise.all(sizes.map(audit));
} finally {
  await fs.writeFile(new URL('report.json', output), JSON.stringify(results, null, 2) + '\n');
  await browser.close();
  server.close();
}
const failed = results.filter(item => item.overflow > 0 || item.small.length || item.errors.length ||
  item.violations.some(({impact}) => impact === 'critical' || impact === 'serious'));
if (failed.length) throw new Error('Audit failed: ' + failed.map(item => item.name + ' ' + item.scene).join(', '));
console.log('PASS: no overflow, no small targets and no serious accessibility problem');
