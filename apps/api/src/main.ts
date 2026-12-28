import 'reflect-metadata';
import './env';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import * as express from 'express';
import { GlobalExceptionFilter } from './common/global-exception.filter';
import { resolveCorsOrigins } from './common/cors-origins';

async function bootstrap() {
  // Disable Nest's default body parser so we can apply per-route size limits.
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  app.setGlobalPrefix('api');
  app.useGlobalFilters(new GlobalExceptionFilter());

  // Trust one proxy hop only when we actually sit behind Vercel or an opted-in proxy.
  // Local :3001 must not honor a client-supplied X-Forwarded-For.
  const expressApp = app.getHttpAdapter().getInstance() as express.Express;
  if (process.env.VERCEL || process.env.TRUST_PROXY === '1') {
    expressApp.set('trust proxy', 1);
  }

  const corsOrigins = resolveCorsOrigins();

  if (corsOrigins.includes('*')) {
    throw new Error(
      'CORS_ORIGINS=* is not allowed with credentials. List explicit origins (e.g. https://app.example.com).'
    );
  }

  app.enableCors({
    origin: corsOrigins,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Workspace-Id'],
  });

  const largeLimit = process.env.JSON_BODY_LIMIT_LARGE || '40mb';
  const defaultLimit = process.env.JSON_BODY_LIMIT || '1mb';

  // Large payloads only on project / asset write routes (full path includes /api prefix).
  app.use('/api/projects', express.json({ limit: largeLimit }));
  app.use('/api/assets', express.json({ limit: largeLimit }));
  app.use(express.json({ limit: defaultLimit }));
  app.use(express.urlencoded({ limit: defaultLimit, extended: true }));

  // Basic security headers (API has no helmet dep — keep minimal).
  app.use((
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  const PORT = process.env.PORT || 3001;
  await app.listen(PORT);
  console.log(`Photoshop-Lite API running at http://localhost:${PORT}/api`);
}

bootstrap().catch((err) => {
  console.error('Failed to start API', err);
  process.exit(1);
});
