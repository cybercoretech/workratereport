// @ts-check
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';

const site = 'https://workratereport.com';
/** Lists every built page that search engines may show. Forum topics have their own list: functions/sitemap-forum.xml.ts. */
const sitemap = {
  name: 'sitemap',
  hooks: {
    'astro:build:done': (/** @type {{ dir: URL }} */ { dir }) => {
      const out = fileURLToPath(dir), head = '<?xml version="1.0" encoding="UTF-8"?>\n', ns = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
      const pages = readdirSync(out, { recursive: true, encoding: 'utf8' }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('index.html') && f !== 'forum/t/index.html' && !/name="robots" content="noindex|http-equiv="refresh"/.test(readFileSync(out + f, 'utf8')));
      writeFileSync(`${out}sitemap-pages.xml`, `${head}<urlset ${ns}>${pages.sort().map((f) => `<url><loc>${site}/${f.replace(/index\.html$/, '')}</loc></url>`).join('')}</urlset>`);
      writeFileSync(`${out}sitemap.xml`, `${head}<sitemapindex ${ns}>${['pages', 'forum'].map((x) => `<sitemap><loc>${site}/sitemap-${x}.xml</loc></sitemap>`).join('')}</sitemapindex>`);
    },
  },
};

export default defineConfig({
  site,
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [sitemap],
});
