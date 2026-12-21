import { describe, expect, it } from 'vitest';
import { resolveCorsOrigins } from './cors-origins';

describe('resolveCorsOrigins', () => {
  it('keeps explicit local origins', () => {
    expect(resolveCorsOrigins({ CORS_ORIGINS: 'http://localhost:4200' })).toEqual([
      'http://localhost:4200',
    ]);
  });

  it('adds Vercel deployment hosts as https origins', () => {
    const origins = resolveCorsOrigins({
      CORS_ORIGINS: 'http://localhost:4200',
      VERCEL_URL: 'photoshop-lite-git-main.vercel.app',
      VERCEL_PROJECT_PRODUCTION_URL: 'photoshoplite.app',
    });
    expect(origins).toContain('http://localhost:4200');
    expect(origins).toContain('https://photoshop-lite-git-main.vercel.app');
    expect(origins).toContain('https://photoshoplite.app');
  });

  it('does not duplicate an origin already listed with a scheme', () => {
    const origins = resolveCorsOrigins({
      CORS_ORIGINS: 'https://photoshoplite.app',
      VITE_SITE_URL: 'https://photoshoplite.app/',
    });
    expect(origins).toEqual(['https://photoshoplite.app']);
  });
});
