import { AsyncLocalStorage } from 'node:async_hooks';
import { timingSafeEqual } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

export const WORKSPACE_HEADER = 'x-workspace-id';

/** Stable browser / device workspace id (UUID or similar). */
const WORKSPACE_RE = /^[a-zA-Z0-9_-]{8,80}$/;

type WorkspaceStore = { workspaceId: string };

export const workspaceAls = new AsyncLocalStorage<WorkspaceStore>();

export function normalizeWorkspaceId(raw: string | undefined | null): string {
  const id = (raw || '').trim();
  if (!WORKSPACE_RE.test(id)) {
    throw new BadRequestException({
      error: `Valid ${WORKSPACE_HEADER} header required (8–80 chars: letters, numbers, _-)`,
      code: 'VALIDATION',
    });
  }
  return id;
}

export function requireWorkspaceId(): string {
  const id = workspaceAls.getStore()?.workspaceId;
  if (!id) {
    throw new BadRequestException({
      error: `Missing workspace context — send ${WORKSPACE_HEADER}`,
      code: 'VALIDATION',
    });
  }
  return id;
}

/** Constant-time equality for workspace capability ids. */
export function workspaceIdsEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) {
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}

function appendVary(res: Response, value: string): void {
  const current = res.getHeader('Vary');
  const parts = new Set(
    String(current || '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
  );
  parts.add(value);
  res.setHeader('Vary', [...parts].join(', '));
}

export function runWithWorkspace<T>(workspaceId: string, fn: () => T): T {
  return workspaceAls.run({ workspaceId: normalizeWorkspaceId(workspaceId) }, fn);
}

export async function runWithWorkspaceAsync<T>(
  workspaceId: string,
  fn: () => Promise<T>
): Promise<T> {
  return workspaceAls.run({ workspaceId: normalizeWorkspaceId(workspaceId) }, fn);
}

function readWorkspaceHeader(req: Request): string | undefined {
  return (
    (req.header(WORKSPACE_HEADER) as string | undefined) ||
    (req.header('X-Workspace-Id') as string | undefined)
  );
}

/** Express/Nest middleware — scopes the request to a workspace (required). */
export function workspaceMiddleware(req: Request, res: Response, next: NextFunction): void {
  try {
    const workspaceId = normalizeWorkspaceId(readWorkspaceHeader(req));
    appendVary(res, 'X-Workspace-Id');
    workspaceAls.run({ workspaceId }, () => next());
  } catch (err) {
    next(err);
  }
}

/**
 * Soft middleware — if X-Workspace-Id is present, bind ALS (for fair throttling);
 * if absent, continue without workspace context (public reads).
 */
export function optionalWorkspaceMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const header = readWorkspaceHeader(req);
  if (!header?.trim()) {
    next();
    return;
  }
  try {
    const workspaceId = normalizeWorkspaceId(header);
    appendVary(res, 'X-Workspace-Id');
    workspaceAls.run({ workspaceId }, () => next());
  } catch (err) {
    next(err);
  }
}
