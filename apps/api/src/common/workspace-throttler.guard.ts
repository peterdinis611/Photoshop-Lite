import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';

/**
 * Rate-limit key is always the client IP.
 *
 * Previously we keyed only on X-Workspace-Id, which let attackers rotate forged
 * workspace headers and get a fresh bucket (and burn shared AI credits) forever.
 * IP-based tracking closes that bypass. Per-workspace storage quotas still isolate
 * disk usage for legitimate tenants.
 */
@Injectable()
export class WorkspaceThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Request): Promise<string> {
    const forwarded = req.headers['x-forwarded-for'];
    const forwardedIp = Array.isArray(forwarded)
      ? forwarded[0]
      : typeof forwarded === 'string'
        ? forwarded.split(',')[0]?.trim()
        : '';
    const ip =
      forwardedIp ||
      (typeof req.ip === 'string' && req.ip) ||
      req.socket?.remoteAddress ||
      'unknown';
    return `ip:${ip}`;
  }
}
