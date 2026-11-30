export const SITE_URL = 'https://isitobservable.io';
export const SITE_NAME = 'Is It Observable';

// Deploy base path. GitHub Pages serves the preview from the subpath /isitobservable-website/, so the
// build runs with ASTRO_BASE=/isitobservable-website (astro.config.mjs → import.meta.env.BASE_URL,
// which Vite normalises to a trailing slash). Once the custom domain isitobservable.io is live, drop
// ASTRO_BASE and base is '/', so BASE_URL is '/' and withBase() below becomes the identity — nothing
// to revert in the content/components, only the env var.
export const BASE_URL = import.meta.env.BASE_URL;
/** Prefix a root-absolute path ("/about", "/videos/x") with the deploy base. No-op for base '/',
 * anchors ("#id"), and absolute/external URLs ("https://…"). */
export const withBase = (path: string) => (path.startsWith('/') ? BASE_URL.replace(/\/$/, '') + path : path);
export const DEFAULT_DESCRIPTION = "Watch tutorials on Observability. Each episode covers a specific technology or framework. Let's explore if your technology is observable!";
export const YOUTUBE_CHANNEL_URL = 'https://www.youtube.com/isitobservable';
export const YOUTUBE_CHANNEL_ID = 'UCRiin4u8YZGlVQRZp7qOOaw';

// Buttondown newsletter ("The Friday Briefing"). Static site, no server: the signup form POSTs
// straight to Buttondown's embed endpoint, and /newsletter reads the public RSS archive at build
// time (graceful empty state when the feed is absent). Confirm the handle before go-live (ISI-7954).
export const BUTTONDOWN_USERNAME = 'isitobservable';
export const BUTTONDOWN_SUBSCRIBE_URL = `https://buttondown.com/api/emails/embed-subscribe/${BUTTONDOWN_USERNAME}`;
export const BUTTONDOWN_RSS_URL = `https://buttondown.com/${BUTTONDOWN_USERNAME}/rss`;
export const BUTTONDOWN_ARCHIVE_URL = `https://buttondown.com/${BUTTONDOWN_USERNAME}/archive`;

export const SOCIAL = [
  { name: 'YouTube', icon: 'youtube', href: YOUTUBE_CHANNEL_URL },
  { name: 'X', icon: 'x', href: 'https://x.com/IsitObservable' },
  { name: 'Bluesky', icon: 'bluesky', href: 'https://bsky.app/profile/isitobservable.bsky.social' },
  { name: 'LinkedIn', icon: 'linkedin', href: 'https://www.linkedin.com/company/76975270' },
] as const;

/** Main navigation. Categories open a dropdown with their children. */
export const NAV = [
  { title: 'Site Reliability Engineering', category: 'site-reliability-engineering' },
  { title: 'Observability', category: 'observability' },
  { title: 'OpenTelemetry', category: 'open-telemetry' },
  { title: 'Events', category: 'events' },
  { title: 'About', href: '/about' },
] as const;
