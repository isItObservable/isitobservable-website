// Content helpers for the Concept C rebrand UI (ISI-7950, spec parent plan §5/§14).
// These read the additive rebrand collections (videos, livestreams, news) from ISI-7948 and shape
// them into the cards/rails the Broadcast × Observatory home and detail pages render. Independent
// of the live Craft-replacement model (articles/pages) and of the /api/blog.json contract.
import { getCollection, type CollectionEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';
import { type CategoryId, categoryColor, categoryLabel } from '~/content/taxonomy';
import { withBase } from '~/lib/site';

export type Video = CollectionEntry<'videos'>;
export type Livestream = CollectionEntry<'livestreams'>;
export type CloudnativeNews = CollectionEntry<'cloudnative-news'>;
export type OtelNews = CollectionEntry<'otel-news'>;
export type News = CloudnativeNews | OtelNews;

const newest = (a: { data: { publishDate: Date } }, b: { data: { publishDate: Date } }) =>
  b.data.publishDate.getTime() - a.data.publishDate.getTime();

/** Stable URL key: explicit slug when set, otherwise the file id (last path segment). */
export const videoSlug = (v: Video) => v.data.slug ?? v.id.split('/').pop()!;
export const videoUrl = (v: Video) => withBase(`/videos/${videoSlug(v)}`);

/** Published videos (past livestreams fold in here once they carry a youtubeId), newest first. */
export const getVideos = async () =>
  (await getCollection('videos', ({ data }) => !data.draft)).sort(newest);

/** Livestreams, soonest first (upcoming before past once they share a status window). */
export const getLivestreams = async () =>
  (await getCollection('livestreams', ({ data }) => !data.draft)).sort(
    (a, b) => a.data.startsAt.getTime() - b.data.startsAt.getTime(),
  );

/** A stream is still ahead of us while it's scheduled or on air; `past` ones fold into the library. */
export const isUpcoming = (l: Livestream) => l.data.status !== 'past';

/** The one for the "next live" banner: a stream that's on air now, else the soonest scheduled one. */
export const nextLive = (streams: Livestream[]): Livestream | null => {
  const upcoming = streams.filter(isUpcoming); // getLivestreams() already sorted soonest-first
  return upcoming.find((l) => l.data.status === 'live') ?? upcoming[0] ?? null;
};

/** Everything still ahead (scheduled + live), soonest first — the /live schedule. */
export const upcomingStreams = (streams: Livestream[]) => streams.filter(isUpcoming);

/** Past streams = recordings. Newest first; these are what folds into the video library. */
export const pastStreams = (streams: Livestream[]) =>
  streams
    .filter((l) => l.data.status === 'past')
    .sort((a, b) => b.data.startsAt.getTime() - a.data.startsAt.getTime());

/** Where a stream's primary action points: the recording (past) or registration (ahead). */
export const streamWatchUrl = (l: Livestream): string | null =>
  l.data.youtubeId ? ytWatch(l.data.youtubeId) : (l.data.registrationUrl ?? null);

/** "Tuesday, May 20 · 17:00 CET" in the hosts' time zone — stable across the static build. */
export const streamWhen = (d: Date) =>
  new Intl.DateTimeFormat('en-US', {
    weekday: 'long', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
    timeZone: 'Europe/Paris', timeZoneName: 'short',
  }).format(d);

// === News feeds (ISI-7952, spec parent plan §6). Two browsable feeds, one hierarchical URL space:
// /news/<feed> indexes a feed, /news/<feed>/<slug> is one issue. `feed` is a short key, independent
// of the taxonomy category id, so the URL stays readable (otelnews → /news/otel). ===
export type NewsFeedKey = 'cloudnative' | 'otel';
export const NEWS_FEEDS = [
  { key: 'cloudnative', collection: 'cloudnative-news', category: 'cloudnative', label: 'CloudNative News' },
  { key: 'otel', collection: 'otel-news', category: 'otelnews', label: 'OTel News' },
] as const satisfies ReadonlyArray<{
  key: NewsFeedKey; collection: 'cloudnative-news' | 'otel-news'; category: CategoryId; label: string;
}>;

export const newsFeed = (key: NewsFeedKey) => NEWS_FEEDS.find((f) => f.key === key)!;
export const newsFeedKey = (n: News): NewsFeedKey => (n.data.category === 'cloudnative' ? 'cloudnative' : 'otel');
export const newsSlug = (n: News) => n.data.slug ?? n.id.split('/').pop()!;
export const newsUrl = (n: News) => withBase(`/news/${newsFeedKey(n)}/${newsSlug(n)}`);

/** Both news feeds, newest edition first, for the home Newsroom. */
export const getNews = async (): Promise<News[]> =>
  [
    ...(await getCollection('cloudnative-news', ({ data }) => !data.draft)),
    ...(await getCollection('otel-news', ({ data }) => !data.draft)),
  ].sort((a, b) => b.data.issueNumber - a.data.issueNumber);

/** One feed, newest edition first — the /news/<feed> index. */
export const getNewsByFeed = async (key: NewsFeedKey): Promise<News[]> =>
  (await getCollection(newsFeed(key).collection, ({ data }) => !data.draft)).sort(
    (a, b) => b.data.issueNumber - a.data.issueNumber,
  );

/** The hero episode: the one flagged `featured`, else the newest video. */
export const featuredVideo = (videos: Video[]) => videos.find((v) => v.data.featured) ?? videos[0];

/** Videos grouped by category id, in newest-first order within each group. */
export const byCategory = (videos: Video[]) => {
  const groups = new Map<CategoryId, Video[]>();
  for (const v of videos) groups.set(v.data.category, [...(groups.get(v.data.category) ?? []), v]);
  return groups;
};

// Category furniture — colour + label come from the single-source taxonomy, never hard-coded here.
export const catColor = (id: CategoryId) => categoryColor(id);
export const catLabel = (id: CategoryId) => categoryLabel(id);

// YouTube: thumbnail + nocookie embed. We never embed before click (lazy facade), so the only
// third-party request on load is the thumbnail image.
export const ytThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const ytEmbed = (id: string) =>
  `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
export const ytWatch = (id: string) => `https://www.youtube.com/watch?v=${id}`;

/** Card image: the optimizable local thumbnail when set, else the remote YouTube thumbnail URL. */
export type CardImage = { local: ImageMetadata } | { remote: string } | null;
// Any rebrand entry with a thumbnail/youtubeId (video or livestream) can supply a card image.
export const cardImage = (v: { data: { thumbnail?: unknown; youtubeId?: string } }): CardImage =>
  // `thumbnail` is image()-typed; the shared rebrandBase generic widens it to {}, so narrow it back.
  v.data.thumbnail
    ? { local: v.data.thumbnail as ImageMetadata }
    : v.data.youtubeId
      ? { remote: ytThumb(v.data.youtubeId) }
      : null;
