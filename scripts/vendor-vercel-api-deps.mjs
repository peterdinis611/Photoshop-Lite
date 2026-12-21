#!/usr/bin/env node
/**
 * Copy the Nest API production dependency tree into apps/api/node_modules.
 *
 * Vercel compiles the API with Rolldown CJS shims that resolve packages from
 * apps/api/package.json. Bun's default isolated linker leaves those packages
 * behind workspace symlinks, and the function tracer can omit the links.
 * A flat, dereferenced tree makes the deployed function self-contained.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const apiRoot = join(repoRoot, 'apps/api');
const apiPkgPath = join(apiRoot, 'package.json');
const destRoot = join(apiRoot, 'node_modules');

const apiPkg = JSON.parse(readFileSync(apiPkgPath, 'utf8'));

function isWorkspacePackage(name) {
  return name.startsWith('@photoshop-lite/');
}

function readPkg(pkgDir) {
  return JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
}

function resolvePackageDir(name, fromDir) {
  const req = createRequire(join(fromDir, 'package.json'));
  try {
    return dirname(req.resolve(`${name}/package.json`));
  } catch {
    // Some packages hide package.json behind exports.
  }
  let entry;
  try {
    entry = req.resolve(name);
  } catch {
    return null;
  }
  let dir = dirname(entry);
  while (dir !== dirname(dir)) {
    const candidate = join(dir, 'package.json');
    if (existsSync(candidate)) {
      try {
        if (readPkg(dir).name === name) return dir;
      } catch {
        /* keep walking */
      }
    }
    dir = dirname(dir);
  }
  return null;
}

const queue = Object.keys(apiPkg.dependencies || {})
  .filter((name) => !isWorkspacePackage(name))
  .map((name) => ({ name, optional: false }));
const resolved = new Map();
const seen = new Set();

while (queue.length) {
  const item = queue.pop();
  if (!item || seen.has(item.name) || isWorkspacePackage(item.name)) continue;
  seen.add(item.name);

  const pkgDir =
    resolvePackageDir(item.name, apiRoot) ||
    resolvePackageDir(item.name, repoRoot);
  if (!pkgDir) {
    if (item.optional) continue;
    throw new Error(`Cannot resolve API dependency: ${item.name}`);
  }

  resolved.set(item.name, pkgDir);
  const meta = readPkg(pkgDir);
  for (const dep of Object.keys(meta.dependencies || {})) {
    queue.push({ name: dep, optional: false });
  }
  for (const dep of Object.keys(meta.optionalDependencies || {})) {
    queue.push({ name: dep, optional: true });
  }
}

rmSync(destRoot, { recursive: true, force: true });
mkdirSync(destRoot, { recursive: true });

for (const [name, pkgDir] of resolved) {
  const dest = join(destRoot, name);
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(pkgDir, dest, { recursive: true, dereference: true });
}

console.log(
  `Vendored ${resolved.size} API packages into apps/api/node_modules`
);
