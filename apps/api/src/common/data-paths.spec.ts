import { afterEach, describe, expect, it } from 'vitest';
import * as path from 'path';
import { getDataRoot } from './data-paths';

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
