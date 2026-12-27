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
    // Never key off a raw X-Forwarded-For header — clients can rotate it and
    // mint a fresh bucket. On Vercel, trust proxy makes req.ip the real client.
    // Locally, prefer the socket so a forged header cannot bypass the limit.
    const socketIp = req.socket?.remoteAddress;
    const ip = process.env.VERCEL
      ? (typeof req.ip === 'string' && req.ip) || socketIp || 'unknown'
      : socketIp || (typeof req.ip === 'string' && req.ip) || 'unknown';
    return `ip:${ip}`;
  }
}
