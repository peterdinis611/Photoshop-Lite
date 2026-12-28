import { llms, loader } from 'fumadocs-core/source';
import { defineDocs } from 'fumadocs-mdx/macro';
import { docsPublicBase, docsRoute } from './shared';

const docs = defineDocs({
  dir: 'content/docs',
});

export const docsClient = docs.client();

export const source = loader(docs.toFumadocsSource(), {
  baseUrl: docsRoute,
});

export const docsLlms = llms(source, {
  renderPage: async (page) => `# ${page.data.title} (${docsPublicBase}${page.url === '/' ? '' : page.url})

${await page.data.getText('processed')}`,
  renderUrl: (item) =>
    /^\/.*\.(md|txt)$/.test(item.url)
      ? `${docsPublicBase}/llms.mdx${item.url}`
      : `${docsPublicBase}${item.url === '/' ? '' : item.url}`,
});
