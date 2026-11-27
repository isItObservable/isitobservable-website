// Content helpers for the Concept C rebrand UI (ISI-7950, spec parent plan §5/§14).
// These read the additive rebrand collections (videos, livestreams, news) from ISI-7948 and shape
// them into the cards/rails the Broadcast × Observatory home and detail pages render. Independent
// of the live Craft-replacement model (articles/pages) and of the /api/blog.json contract.
import { getCollection, type CollectionEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';
import { type CategoryId, categoryColor, categoryLabel } from '~/content/taxonomy';

export type Video = CollectionEntry<'videos'>;
export type Livestream = CollectionEntry<'livestreams'>;
export type CloudnativeNews = CollectionEntry<'cloudnative-news'>;
export type OtelNews = CollectionEntry<'otel-news'>;
export type News = CloudnativeNews | OtelNews;

const newest = (a: { data: { publishDate: Date } }, b: { data: { publishDate: Date } }) =>
  b.data.publishDate.getTime() - a.data.publishDate.getTime();

/** Stable URL key: explicit slug when set, otherwise the file id (last path segment). */
export const videoSlug = (v: Video) => v.data.slug ?? v.id.split('/').pop()!;
export const videoUrl = (v: Video) => `/videos/${videoSlug(v)}`;

/** Published videos (past livestreams fold in here once they carry a youtubeId), newest first. */
export const getVideos = async () =>
  (await getCollection('videos', ({ data }) => !data.draft)).sort(newest);

/** Scheduled/live streams for the "next live" banner (filled out by ISI-7952). */
export const getLivestreams = async () =>
  (await getCollection('livestreams', ({ data }) => !data.draft)).sort(
    (a, b) => a.data.startsAt.getTime() - b.data.startsAt.getTime(),
  );

/** Both news feeds, newest edition first, tagged with their feed for the Newsroom. */
export const getNews = async (): Promise<News[]> =>
  [
    ...(await getCollection('cloudnative-news', ({ data }) => !data.draft)),
    ...(await getCollection('otel-news', ({ data }) => !data.draft)),
  ].sort((a, b) => b.data.issueNumber - a.data.issueNumber);

export const newsUrl = (n: News) => `/news/${n.data.slug ?? n.id.split('/').pop()!}`;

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
export const cardImage = (v: Video): CardImage =>
  // `thumbnail` is image()-typed; the shared rebrandBase generic widens it to {}, so narrow it back.
  v.data.thumbnail
    ? { local: v.data.thumbnail as ImageMetadata }
    : v.data.youtubeId
      ? { remote: ytThumb(v.data.youtubeId) }
      : null;
