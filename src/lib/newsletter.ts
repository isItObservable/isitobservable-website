import { BUTTONDOWN_RSS_URL } from './site';

export interface NewsletterIssue { title: string; url: string; date: Date; summary: string }

let cache: Promise<NewsletterIssue[]> | undefined;

// Strip a leading CDATA wrapper and collapse whitespace.
const clean = (s: string) => s.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1').replace(/\s+/g, ' ').trim();

/**
 * Past newsletter issues from Buttondown's public RSS, fetched once per build (no API key).
 * [] → the /newsletter archive shows its empty state; also the case before the account exists.
 * Mirrors the YouTube teaser pattern (~/lib/youtube.ts): best-effort, never fails the build.
 * Rebuild to refresh.
 */
export const getNewsletterIssues = () => (cache ??= (async () => {
  try {
    const res = await fetch(BUTTONDOWN_RSS_URL, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`Buttondown RSS ${res.status}`);
    const xml = await res.text();
    const issues = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => {
      const tag = (name: string) => item.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1] ?? '';
      const parsed = new Date(clean(tag('pubDate')));
      return {
        title: clean(tag('title')),
        url: clean(tag('link')),
        date: Number.isNaN(parsed.getTime()) ? new Date(0) : parsed,
        summary: clean(tag('description')).replace(/<[^>]+>/g, '').trim().slice(0, 200),
      };
    }).filter((i) => i.title && i.url);
    return issues.sort((a, b) => b.date.getTime() - a.date.getTime());
  } catch (error) {
    console.warn(`[newsletter] archive unavailable, showing empty state: ${error}`);
    return [];
  }
})());
