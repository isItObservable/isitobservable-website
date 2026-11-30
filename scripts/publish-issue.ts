#!/usr/bin/env node
// ISI-7953 / design ISI-7924 §2 (Track B) + §4 — the lightweight, zero-infra publishing bridge.
// Turns a submitted GitHub Issue Form (article / livestream / news) into a content-collection file
// that validates against the Zod schema (src/content.config.ts), so a human only has to review and
// merge the PR that publish-content.yml opens. This is the day-one fallback: when the ContentRemixer
// homelab operator (Track A) is live it drafts the body via `recycle:*`, and this Action is retired
// behind the unchanged Issue Forms — the front-matter contract here is identical either way.
//
// Input (env, set by publish-content.yml from the issues event):
//   ISSUE_NUMBER   the issue number (drives the branch/slug fallback + "Closes #N")
//   ISSUE_BODY     the Issue Form serialization ("### <label>\n\n<value>" blocks)
//   ISSUE_LABELS   comma-separated label names (carries the content:<type> selector)
// Output (GITHUB_OUTPUT, consumed by the workflow):
//   collection, slug, path, title   on success
//   error                           on a validation problem (workflow comments it on the issue)
//
// Usage: node scripts/publish-issue.ts

import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

const CONTENT = join(import.meta.dirname, '..', 'src', 'content');

// --- Issue Form parsing ------------------------------------------------------
// GitHub serializes a submitted form as "### <field label>\n\n<value>" blocks, with "_No response_"
// for an empty optional field. Parse into { label -> value }, keyed by the labels in the templates.
const parseForm = (body: string): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const part of body.split(/^###[ \t]+/m).slice(1)) {
    const nl = part.indexOf('\n');
    const label = (nl === -1 ? part : part.slice(0, nl)).trim();
    let value = (nl === -1 ? '' : part.slice(nl + 1)).trim();
    if (value === '_No response_') value = '';
    out[label] = value;
  }
  return out;
};

// --- Taxonomy (single-sourced from src/content/taxonomy.ts) ------------------
// The Category dropdown shows labels ("Kubernetes"); the schema's `category` enum wants ids ("k8s").
// Read the map from taxonomy.ts rather than duplicating it, so this never drifts from the content
// model (validate-templates.yml guards the dropdown↔taxonomy coupling from the other direction).
const taxonomySrc = readFileSync(join(import.meta.dirname, '..', 'src', 'content', 'taxonomy.ts'), 'utf8');
const labelToCategoryId = new Map<string, string>(
  [...taxonomySrc.matchAll(/(\w+):\s*\{\s*label:\s*'([^']+)'/g)].map((m) => [m[2]!, m[1]!]),
);

// --- Helpers -----------------------------------------------------------------
const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
const today = () => new Date().toISOString().slice(0, 10);
const isoDay = (s: string) => (s ? new Date(s).toISOString().slice(0, 10) : today());
// Minimal, always-safe YAML string quoting (same approach as scripts/ingest-news.ts).
const yaml = (s: string) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const tagList = (s: string) => s.split(',').map((t) => t.trim()).filter(Boolean);

const fail = (msg: string): never => {
  console.error(`! ${msg}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `error=${msg}\n`);
  process.exit(1);
};

// --- Build a content file per content type -----------------------------------
type Built = { collection: string; slug: string; front: string[]; body: string };

const buildArticle = (f: Record<string, string>): Built => {
  const title = f['Title'] || fail('Article: Title is required.');
  const categoryId = labelToCategoryId.get(f['Category'] ?? '')
    ?? fail(`Article: unknown Category "${f['Category'] ?? ''}".`);
  const description = f['Short description'] || fail('Article: Short description is required.');
  const body = f['Body / source notes'] || fail('Article: Body / source notes is required.');
  const front = [
    `title: ${yaml(title)}`,
    `slug: ${yaml(slugify(title))}`,
    `category: ${categoryId}`,
    `tags: [${tagList(f['Tags'] ?? '').map(yaml).join(', ')}]`,
    ...(f['YouTube video ID'] ? [`youtubeId: ${yaml(f['YouTube video ID'])}`] : []),
    `publishDate: ${isoDay(f['Publish date'] ?? '')}`,
    `description: ${yaml(description)}`,
    'draft: false',
    `featured: ${(f['Featured on home?'] ?? 'no').toLowerCase() === 'yes'}`,
  ];
  return { collection: 'videos', slug: slugify(title), front, body };
};

const buildLivestream = (f: Record<string, string>): Built => {
  const title = f['Title'] || fail('Livestream: Title is required.');
  const categoryId = labelToCategoryId.get(f['Category'] ?? '')
    ?? fail(`Livestream: unknown Category "${f['Category'] ?? ''}".`);
  const startsAt = f['Starts at'] || fail('Livestream: Starts at is required.');
  const status = f['Status'] || fail('Livestream: Status is required.');
  const description = f['Description'] || fail('Livestream: Description is required.');
  const front = [
    `title: ${yaml(title)}`,
    `slug: ${yaml(slugify(title))}`,
    `category: ${categoryId}`,
    `tags: [${tagList(f['Tags'] ?? '').map(yaml).join(', ')}]`,
    ...(f['YouTube video ID'] ? [`youtubeId: ${yaml(f['YouTube video ID'])}`] : []),
    `startsAt: ${yaml(startsAt)}`,
    `status: ${status}`,
    ...(f['Registration URL'] ? [`registrationUrl: ${yaml(f['Registration URL'])}`] : []),
    `description: ${yaml(description)}`,
    'draft: false',
    'featured: false',
  ];
  return { collection: 'livestreams', slug: slugify(title), front, body: description };
};

const buildNews = (f: Record<string, string>): Built => {
  const stream = f['News stream'] ?? '';
  const collection = stream === 'OTel News' ? 'otel-news'
    : stream === 'CloudNative News' ? 'cloudnative-news'
    : fail(`News: unknown News stream "${stream}".`);
  const issueNumber = Number((f['Issue number'] ?? '').match(/\d+/)?.[0]);
  if (!issueNumber) fail('News: Issue number must be a positive integer.');
  const title = f['Title'] || fail('News: Title is required.');
  const sourceUrl = f['Canonical source URL'] || fail('News: Canonical source URL is required.');
  if (!/^https?:\/\//.test(sourceUrl)) fail('News: Canonical source URL must be an http(s) URL.');
  const description = f['Short description'] || fail('News: Short description is required.');
  const body = f['Body'] || fail('News: Body is required.');
  // `type` + `category` are fixed per feed and defaulted by the Zod schema, so they're omitted.
  const slug = `${collection}-issue-${issueNumber}`;
  const front = [
    `title: ${yaml(title)}`,
    `slug: ${yaml(slug)}`,
    `tags: [${tagList(f['Tags'] ?? '').map(yaml).join(', ')}]`,
    `publishDate: ${isoDay(f['Publish date'] ?? '')}`,
    `description: ${yaml(description)}`,
    'draft: false',
    'featured: false',
    `issueNumber: ${issueNumber}`,
    `sourceUrl: ${yaml(sourceUrl)}`,
  ];
  return { collection, slug, front, body };
};

// --- Main --------------------------------------------------------------------
const labels = (process.env.ISSUE_LABELS ?? '').split(',').map((l) => l.trim());
const contentType = labels.map((l) => l.match(/^content:(\w+)$/)?.[1]).find(Boolean);
if (!contentType) fail('No content:<type> label on the issue — nothing to publish.');

const form = parseForm(process.env.ISSUE_BODY ?? '');
const built =
  contentType === 'article' ? buildArticle(form)
  : contentType === 'livestream' ? buildLivestream(form)
  : contentType === 'news' ? buildNews(form)
  : fail(`Unsupported content type "${contentType}".`);

const path = join('src', 'content', built.collection, `${built.slug}.md`);
const abs = join(CONTENT, built.collection, `${built.slug}.md`);
if (existsSync(abs)) fail(`A file already exists at ${path} — pick a different title or edit it directly.`);

const text = `---\n${built.front.join('\n')}\n---\n\n${built.body.trim()}\n`;
mkdirSync(join(CONTENT, built.collection), { recursive: true });
writeFileSync(abs, text);
console.log(`+ wrote ${path}`);

if (process.env.GITHUB_OUTPUT) {
  const title = form['Title'] ?? built.slug;
  appendFileSync(process.env.GITHUB_OUTPUT, `collection=${built.collection}\n`);
  appendFileSync(process.env.GITHUB_OUTPUT, `slug=${built.slug}\n`);
  appendFileSync(process.env.GITHUB_OUTPUT, `path=${path}\n`);
  appendFileSync(process.env.GITHUB_OUTPUT, `title=${title}\n`);
}
