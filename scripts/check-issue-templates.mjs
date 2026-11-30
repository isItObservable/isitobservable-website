// ISI-7953 / design ISI-7924 §1e — guard the coupling astro build can't see: the `Category`
// dropdown in the Issue Form templates must list exactly the taxonomy labels from
// src/content/taxonomy.ts. An editor picks a label at issue-open time; scripts/publish-issue.ts maps
// it back to the category id the Zod schema enforces. If a category is added/renamed/removed in
// taxonomy.ts but not in the forms, a published issue would carry an unknown category and fail the
// build — this fails first, at template level, with a clear message. Run: node scripts/check-issue-templates.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const root = new URL('..', import.meta.url);
const taxonomy = readFileSync(new URL('src/content/taxonomy.ts', root), 'utf8');

// The labels editors should see, in taxonomy.ts order.
const labels = [...taxonomy.matchAll(/label:\s*'([^']+)'/g)].map((m) => m[1]);
assert.ok(labels.length >= 5, `expected ≥5 taxonomy labels, found ${labels.length}`);

// Templates that expose a Category dropdown (news picks a stream, not a category).
const templates = ['article', 'livestream'];
for (const name of templates) {
  const yml = readFileSync(new URL(`.github/ISSUE_TEMPLATE/${name}.yml`, root), 'utf8');
  // Extract the `options:` block that immediately follows the `id: category` dropdown.
  const block = yml.match(/id:\s*category[\s\S]*?options:\n((?:\s*-\s*.+\n?)+)/);
  assert.ok(block, `${name}.yml: no Category dropdown options found`);
  const options = [...block[1].matchAll(/-\s*(.+?)\s*$/gm)].map((m) => m[1].replace(/^['"]|['"]$/g, ''));
  assert.deepEqual(
    options,
    labels,
    `${name}.yml Category options drifted from taxonomy.ts.\n  taxonomy: ${labels.join(', ')}\n  template: ${options.join(', ')}`,
  );
}

console.log(`✓ issue templates: Category dropdowns match taxonomy.ts (${labels.join(', ')})`);
