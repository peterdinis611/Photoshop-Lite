import { createGetUrl } from 'fumadocs-core/source';

export const appName = 'PhotoshopLite';
export const docsRoute = '/docs';
export const docsImageRoute = '/docs/og';
export const docsSearchRoute = '/docs/api/search';

export const gitConfig = {
  user: 'peterdinis611',
  repo: 'Photoshop-Lite',
  branch: 'main',
};

export const editorHref = import.meta.env.DEV
  ? 'http://localhost:4200/editor'
  : '/editor';

const getImageUrl = createGetUrl(docsImageRoute);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, 'image.webp'];

  return { segments, url: getImageUrl(segments, page.locale) };
}

export function getMarkdownUrl(pageUrl: string) {
  return `/docs/llms.mdx${pageUrl}.md`;
}
