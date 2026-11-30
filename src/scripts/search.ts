// /search client (ISI-8044): the prominent input is bound live to the Pagefind index; category and
// topic chips filter exactly the way the old listing's checkboxes did — (no category chosen or the
// card's category chosen) and (no topic chosen or the card has a chosen topic) — and 12 cards page.
// Category pages keep ~/scripts/listing.ts; this drives the /search body only.
const PER_PAGE = 12;

const root = document.querySelector<HTMLElement>('[data-search-root]')!;
const cards = [...document.querySelectorAll<HTMLElement>('[data-card]')];
const grid = document.querySelector<HTMLElement>('[data-grid]')!;
const pages = document.querySelector<HTMLElement>('[data-pages]')!;
const empty = document.querySelector<HTMLElement>('[data-empty]')!;
const count = document.querySelector<HTMLElement>('[data-result-count]')!;
const reset = root.querySelector<HTMLButtonElement>('[data-filter-reset]')!;
const chips = [...root.querySelectorAll<HTMLButtonElement>('[data-filter-kind]')];
const input = root.querySelector<HTMLInputElement>('[data-search-input]')!;
const clear = root.querySelector<HTMLButtonElement>('[data-search-clear]')!;

let matches: HTMLElement[] = cards; // search results in score order, or all cards
let page = 1;
let query = new URLSearchParams(location.search).get('q')?.trim() ?? '';

// Pagefind is generated after the build (postbuild), so it is imported at runtime, not bundled.
// Under a deploy base (GitHub Pages subpath) the bundle lives at <base>/pagefind/pagefind.js.
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
let pagefindPromise: Promise<any> | undefined; // eslint-disable-line @typescript-eslint/no-explicit-any
const loadPagefind = () => (pagefindPromise ??= import(/* @vite-ignore */ `${base}/pagefind/pagefind.js`));

const runSearch = async () => {
  if (!query) { matches = cards; return; } // browse mode: everything, newest first
  const pagefind = await loadPagefind();
  const results = await pagefind.search(query);
  // Pagefind reports file URLs (/about.html) relative to the indexed site root; cards carry the page
  // URL (<base>/about), so strip .html and re-apply the base to line the two up.
  const urls: string[] = (await Promise.all(results.results.map((r: { data: () => Promise<{ url: string }> }) => r.data()))).map((d) => base + d.url.replace(/(\/index)?\.html$/, ''));
  const byUrl = new Map(cards.map((card) => [card.dataset.url!, card]));
  matches = urls.map((url) => byUrl.get(url)).filter((card): card is HTMLElement => !!card);
};

const active = (kind: string) => chips.filter((c) => c.dataset.filterKind === kind && c.getAttribute('aria-pressed') === 'true').map((c) => c.dataset.filterValue!);

const render = () => {
  const categories = active('category');
  const topics = active('topic');
  const visible = matches.filter((card) =>
    (!categories.length || categories.includes(card.dataset.category!)) &&
    (!topics.length || card.dataset.topics!.split(',').some((t) => topics.includes(t))));
  const total = Math.max(1, Math.ceil(visible.length / PER_PAGE));
  page = Math.min(page, total);

  for (const card of cards) card.hidden = true;
  visible.forEach((card, i) => {
    grid.append(card); // keeps search score order
    card.hidden = i < (page - 1) * PER_PAGE || i >= page * PER_PAGE;
  });
  empty.hidden = visible.length > 0;
  reset.hidden = !categories.length && !topics.length;
  clear.hidden = !query;
  count.textContent = query
    ? `${visible.length} ${visible.length === 1 ? 'result' : 'results'} for “${query}”`
    : categories.length || topics.length
      ? `${visible.length} of ${cards.length} entries`
      : `Browse all ${cards.length} entries`;

  pages.replaceChildren(...(total > 1 ? Array.from({ length: total }, (_, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(i + 1);
    if (i + 1 === page) button.setAttribute('aria-current', 'page');
    button.addEventListener('click', () => { page = i + 1; render(); grid.scrollIntoView({ behavior: 'smooth' }); });
    return button;
  }) : []));
};

for (const chip of chips) chip.addEventListener('click', () => {
  chip.setAttribute('aria-pressed', chip.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
  page = 1;
  render();
});
reset.addEventListener('click', () => {
  for (const chip of chips) chip.setAttribute('aria-pressed', 'false');
  page = 1;
  render();
});

// Live search: debounced input, Enter commits at once; the URL follows the query so it stays shareable.
let timer: ReturnType<typeof setTimeout> | undefined;
const update = async () => {
  query = input.value.trim();
  const url = new URL(location.href);
  if (query) url.searchParams.set('q', query); else url.searchParams.delete('q');
  history.replaceState(null, '', url);
  page = 1;
  count.textContent = 'Searching…';
  await runSearch();
  render();
};
input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => void update(), 250); });
input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') { event.preventDefault(); clearTimeout(timer); void update(); }
});
clear.addEventListener('click', () => { input.value = ''; clearTimeout(timer); void update(); input.focus(); });

if (query) input.value = query;
await update(); // runs the ?q= search (browse mode otherwise), then renders

export {}; // module: allows the top-level await above
