import { index, route, type RouteConfig } from '@react-router/dev/routes';

export default [
  index('routes/home.tsx'),
  route('docs/*', 'routes/docs.tsx'),
  route('docs/api/search', 'routes/search.ts'),
  route('docs/og/*', 'routes/og.docs.tsx'),
  route('docs/llms.txt', 'routes/llms.txt.ts'),
  route('docs/llms-full.txt', 'routes/llms-full.txt.ts'),
  route('docs/llms.mdx/*', 'routes/llms.mdx.ts'),
  route('*', 'routes/not-found.tsx'),
] satisfies RouteConfig;
