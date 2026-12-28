import { index, route, type RouteConfig } from '@react-router/dev/routes';

export default [
  index('routes/docs.tsx'),
  route('api/search', 'routes/search.ts'),
  route('og/*', 'routes/og.docs.tsx'),
  route('llms.txt', 'routes/llms.txt.ts'),
  route('llms-full.txt', 'routes/llms-full.txt.ts'),
  route('llms.mdx/*', 'routes/llms.mdx.ts'),
  route('*', 'routes/docs.tsx', { id: 'docs-page' }),
] satisfies RouteConfig;
