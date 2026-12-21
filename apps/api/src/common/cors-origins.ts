function normalizeOrigin(raw: string): string | null {
  const value = raw.trim().replace(/\/+$/, '');
  if (!value) return null;
  if (value === '*') return '*';
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value}`;
}

/** Browser origins allowed to call the API (credentials enabled). */
export function resolveCorsOrigins(
  env: NodeJS.ProcessEnv = process.env
): string[] {
  const listed = (env.CORS_ORIGINS || 'http://localhost:4200')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const extras = [
    env.VITE_SITE_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL,
    env.VERCEL_BRANCH_URL,
    env.VERCEL_URL,
  ];

  const origins = new Set<string>();
  for (const item of [...listed, ...extras]) {
    if (!item) continue;
    const origin = normalizeOrigin(item);
    if (origin) origins.add(origin);
  }
  return [...origins];
}
