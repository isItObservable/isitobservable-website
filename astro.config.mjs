// @ts-check
import { existsSync, readFileSync } from 'node:fs';
import { copyFile, cp, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import { rehypeHeadingIds, unified } from '@astrojs/markdown-remark';
import sitemap from '@astrojs/sitemap';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';

const SITE = 'https://isitobservable.io';

// Deploy base path. GitHub Pages serves the preview from the subpath /isitobservable-website/, so all
// asset URLs (/_astro/*, processed images) must be prefixed or they 404 at the domain root. The build
// passes ASTRO_BASE=/isitobservable-website (see .github/workflows/deploy.yml); once the custom domain
// isitobservable.io is live, drop ASTRO_BASE and base returns to '/' (nothing else to revert — the
// withBase() helper in src/lib/site.ts and basePrefix below are no-ops for base '/').
const BASE = process.env.ASTRO_BASE ?? '/';
const basePrefix = BASE === '/' ? '' : BASE.replace(/\/$/, ''); // '' | '/isitobservable-website'

// Old URLs (from Craft's Retour plugin). Static hosting has no server redirects: Astro writes a page that forwards at once.
const redirects = Object.fromEntries(JSON.parse(readFileSync(new URL('./redirects.json', import.meta.url), 'utf8')).map((/** @type {{ src: string, dest: string }} */ r) => [r.src, r.dest]));

/**
 * A category is a page and a folder (open-telemetry.html, open-telemetry/…). GitHub Pages redirects a folder URL to
 * /folder/, which is a 404 without an index.html. With one, it is known to serve open-telemetry.html at /open-telemetry
 * (https://til.simonwillison.net/github/github-pages). So every such folder gets an index.html that forwards to the page. @type {(root: string, dir?: string) => Promise<void>}
 */
const folderIndexes = async (root, dir = root) => {
  for (const name of await readdir(dir)) {
    const path = `${dir}/${name}`;
    if (!(await stat(path)).isDirectory()) continue;
    await folderIndexes(root, path);
    if (!(await stat(`${path}.html`).catch(() => null))) continue;
    const url = path.slice(root.length); // /open-telemetry
    // canonical points at the production root domain (no base); the refresh target is a live path on
    // this deploy, so it carries the base prefix (empty for base '/').
    await writeFile(`${path}/index.html`, `<!doctype html><meta charset="utf-8"><title>${url}</title><link rel="canonical" href="${SITE}${url}"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=${basePrefix}${url}">`);
  }
};

/**
 * Astro emits a static stub for every `redirects` entry but does not prefix the deploy base onto the
 * destination, so under the GitHub Pages subpath the old-URL forwards 404. Rewrite the refresh target
 * and visible link (not the canonical, which stays on the production root domain) to carry the base.
 * No-op for base '/'. @type {(dir: string) => Promise<void>}
 */
const baseRedirects = async (dir) => {
  if (!basePrefix) return;
  for (const name of await readdir(dir)) {
    const path = `${dir}/${name}`;
    if ((await stat(path)).isDirectory()) { await baseRedirects(path); continue; }
    if (!name.endsWith('.html')) continue;
    const html = await readFile(path, 'utf8');
    if (!html.startsWith('<!doctype html><title>Redirecting to:')) continue; // Astro redirect stub shape
    await writeFile(path, html
      .replace(/(content="0;url=)(\/)/, `$1${basePrefix}$2`)
      .replace(/(<a href=")(\/)/, `$1${basePrefix}$2`));
  }
};

/** Walks a hast tree; enough for the small rehype step below. @type {(node: any, fn: (node: any) => void) => void} */
const visit = (node, fn) => { fn(node); node.children?.forEach((/** @type {any} */ child) => visit(child, fn)); };
/** Text content of a hast node. @type {(node: any) => string} */
const text = (node) => (node.type === 'text' ? node.value : (node.children ?? []).map(text).join(''));

// External links open in a new tab. Body images link to the original, served at /assets/images/<file> by the hook below.
const contentLinks = () => (/** @type {any} */ tree) => visit(tree, (node) => {
  if (node.tagName === 'a' && /^https?:\/\//.test(node.properties?.href ?? '') && !String(node.properties.href).startsWith(SITE)) {
    node.properties.target = '_blank';
    node.properties.rel = ['noopener', 'noreferrer'];
  }
  // Internal body links are authored root-absolute (/open-telemetry/…). Prefix the deploy base so they
  // resolve under the GitHub Pages subpath; no-op for base '/'. (// protocol-relative and # anchors skip.)
  if (node.tagName === 'a' && basePrefix) {
    const href = String(node.properties?.href ?? '');
    if (href.startsWith('/') && !href.startsWith('//')) node.properties.href = basePrefix + href;
  }
  // ![alt](src "width=200"): display width instead of full column width
  const width = node.tagName === 'img' && String(node.properties?.title ?? '').match(/^width=(\d+)$/)?.[1];
  if (width) { node.properties.style = `width:${width}px`; delete node.properties.title; }
  node.children?.forEach((/** @type {any} */ child, /** @type {number} */ i) => {
    const src = child.tagName === 'img' && node.tagName !== 'a' ? String(child.properties?.src ?? '') : '';
    if (!src.includes('assets/images/')) return;
    const href = `${basePrefix}/assets/images/${encodeURIComponent(decodeURIComponent(src.split('/').pop() ?? ''))}`;
    node.children[i] = { type: 'element', tagName: 'a', properties: { href, target: '_blank', className: ['lightbox'] }, children: [child] };
  });
});

export default defineConfig({
  site: SITE,
  base: BASE,
  // URLs as on the old site: /about, /open-telemetry/traces/<slug> (no trailing slash) → about.html, …/<slug>.html
  trailingSlash: 'never',
  build: { format: 'file' },
  redirects,
  markdown: {
    // Colors as CSS variables (--shiki-dark) instead of inline styles, so the code background is a design token.
    shikiConfig: { themes: { dark: 'github-dark' }, defaultColor: false },
    // unified (remark/rehype) instead of Astro 7's default Sätteri: we need the rehype steps below.
    // smartypants off: no automatic quote or dash rewriting in content.
    processor: unified({
      smartypants: false,
      rehypePlugins: [
        contentLinks,
        rehypeHeadingIds, // ids first, so the anchors below have something to link to
        // <a class="anchor" href="#id">#</a> before the heading text (styled in Prose.astro).
        [rehypeAutolinkHeadings, {
          behavior: 'prepend',
          test: ['h2', 'h3', 'h4', 'h5', 'h6'],
          properties: (/** @type {any} */ heading) => {
            const label = `Direct link to ${text(heading)}`;
            return { class: 'anchor', title: label, ariaLabel: label };
          },
          content: { type: 'text', value: '#' },
        }],
      ],
    }),
  },
  integrations: [
    sitemap({
      // Only the indexable surface belongs in the sitemap (ruling ISI-7994 §3.2). Every concept hub
      // route stays robots=noindex permanently — the `articles` corpus is the canonical indexable copy
      // of that content — so they must not appear here (a sitemap listing noindex URLs sends Google
      // mixed signals). Kept: `/` (concept home), `/blog` + `/categories/*` (the indexable listing
      // surface, ISI-8043), the article corpus, and static pages. `/videos` stays excluded: it renders
      // the same corpus as `/blog` and is kept noindex as the duplicate-content guard.
      filter: (page) => !/^\/(videos|news|newsletter|live|home|search|design-system)(\/|$)/.test(new URL(page).pathname.replace(/\.html$/, '').slice(basePrefix.length)),
    }),
    {
      // Feed Me on dynatrace.com downloads /assets/images/<filename> from /api/blog.json: keep the originals at their old URLs.
      name: 'original-images',
      hooks: {
        'astro:build:done': async ({ dir }) => {
          const images = fileURLToPath(new URL('./assets/images/', dir));
          await cp(fileURLToPath(new URL('./src/assets/images/', import.meta.url)), images, { recursive: true });
          // Craft stored names like kedã.png decomposed (a + ˜), and the feed keeps those URLs. Git has them composed, and Linux
          // tells the two apart, so a copy goes under the old name. macOS treats both as one file: nothing to copy there.
          for (const name of await readdir(images)) {
            if (name.normalize('NFD') !== name && !existsSync(images + name.normalize('NFD'))) await copyFile(images + name, images + name.normalize('NFD'));
          }
          await folderIndexes(fileURLToPath(dir).replace(/\/$/, ''));
          await baseRedirects(fileURLToPath(dir).replace(/\/$/, ''));
        },
      },
    },
  ],
});
