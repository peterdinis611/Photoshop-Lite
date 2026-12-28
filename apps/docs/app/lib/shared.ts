import { createGetUrl } from 'fumadocs-core/source';

export const appName = 'PhotoshopLite';
export const docsRoute = '/';
export const docsPublicBase = '/docs';
export const docsImageRoute = '/og';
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
  const path = getImageUrl(segments, page.locale);

  return { segments, url: `${docsPublicBase}${path}` };
}

export function getMarkdownUrl(pageUrl: string) {
  const suffix = pageUrl === '/' ? '/index.md' : `${pageUrl}.md`;
  return `${docsPublicBase}/llms.mdx${suffix}`;
}
