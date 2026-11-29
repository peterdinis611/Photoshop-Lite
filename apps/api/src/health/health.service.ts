import { Inject, Injectable, Optional } from '@nestjs/common';
import type { HealthCheckResponse } from '@photoshop-lite/shared-types';
import { workspaceQuotaLimits } from '../common/workspace-quota';
import { CacheService } from '../cache/cache.service';
import { REDIS_CLIENT, type RedisClient } from '../redis/redis.client';

function envConfigured(name: string): boolean {
  return Boolean(process.env[name]?.trim());
}

@Injectable()
export class HealthService {
  constructor(
    @Optional() private readonly cache?: CacheService,
    @Optional() @Inject(REDIS_CLIENT) private readonly redis?: RedisClient | null
  ) {}

  /** Public probe — no secret / integration recon. */
  getHealth(): HealthCheckResponse {
    const redisStatus: 'connected' | 'memory' =
      this.redis || this.cache?.backend === 'redis' ? 'connected' : 'memory';

    return {
      status: 'ok',
      service: 'Photoshop-Lite AI Engine (NestJS)',
      version: '2.0.0',
      timestamp: new Date().toISOString(),
      redis: redisStatus,
      workspaceLimits: workspaceQuotaLimits(),
      replicateConfigured: envConfigured('REPLICATE_API_TOKEN'),
      removeBgConfigured: envConfigured('REMOVE_BG_API_KEY'),
      unsplashConfigured: envConfigured('UNSPLASH_ACCESS_KEY'),
      pexelsConfigured: envConfigured('PEXELS_API_KEY'),
      pixabayConfigured: envConfigured('PIXABAY_API_KEY'),
      openverseAvailable: true,
      huggingfaceConfigured:
        envConfigured('HF_TOKEN') || envConfigured('HUGGINGFACE_API_KEY'),
      falConfigured: envConfigured('FAL_KEY'),
      togetherConfigured: envConfigured('TOGETHER_API_KEY'),
      fireworksConfigured: envConfigured('FIREWORKS_API_KEY'),
      clipdropConfigured: envConfigured('CLIPDROP_API_KEY'),
      deepAiConfigured: envConfigured('DEEPAI_API_KEY'),
      photoroomConfigured: envConfigured('PHOTOROOM_API_KEY'),
    };
  }
}
