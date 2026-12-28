import { afterEach, describe, expect, it } from 'vitest';
import * as path from 'path';
import { getDataRoot, newId } from './data-paths';

describe('getDataRoot', () => {
  const prevDataDir = process.env.DATA_DIR;
  const prevVercel = process.env.VERCEL;

  afterEach(() => {
    if (prevDataDir === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = prevDataDir;
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
  });

  it('prefers DATA_DIR when set', () => {
    process.env.DATA_DIR = '/var/photoshoplite';
    process.env.VERCEL = '1';
    expect(getDataRoot()).toBe(path.resolve('/var/photoshoplite'));
  });

  it('uses /tmp on Vercel when DATA_DIR is unset', () => {
    delete process.env.DATA_DIR;
    process.env.VERCEL = '1';
    expect(getDataRoot()).toBe(path.resolve('/tmp/photoshoplite-data'));
  });
});

describe('newId', () => {
  it('returns a UUID, optionally prefixed', () => {
    expect(newId()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
    expect(newId('proj')).toMatch(
      /^proj_[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
  });
});
