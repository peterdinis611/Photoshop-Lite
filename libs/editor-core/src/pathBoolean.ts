/**
 * Boolean ops on flat closed polygons [x,y,x,y,...] using canvas fill compositing.
 * Good enough for editor path/shape workflows (not exact Clipper precision).
 */

export type BooleanOp = 'union' | 'intersect' | 'subtract' | 'exclude';

export type FlatPath = number[];

function boundsOf(paths: FlatPath[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of paths) {
    for (let i = 0; i < p.length; i += 2) {
      minX = Math.min(minX, p[i]);
      minY = Math.min(minY, p[i + 1]);
      maxX = Math.max(maxX, p[i]);
      maxY = Math.max(maxY, p[i + 1]);
    }
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  return { minX, minY, maxX, maxY };
}

function drawPoly(ctx: CanvasRenderingContext2D, path: FlatPath, ox: number, oy: number) {
  if (path.length < 6) return;
  ctx.beginPath();
  ctx.moveTo(path[0] - ox, path[1] - oy);
  for (let i = 2; i < path.length; i += 2) {
    ctx.lineTo(path[i] - ox, path[i + 1] - oy);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Raster boolean → marching-squares edge → simplified polygon in document space.
 */
export function booleanFlatPaths(
  a: FlatPath,
  b: FlatPath,
  op: BooleanOp,
  resolution = 512
): FlatPath {
  const { minX, minY, maxX, maxY } = boundsOf([a, b]);
  const pad = 2;
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const scale = Math.min(resolution / bw, resolution / bh, 4);
  const w = Math.max(8, Math.ceil(bw * scale) + pad * 2);
  const h = Math.max(8, Math.ceil(bh * scale) + pad * 2);
  const ox = minX - pad / scale;
  const oy = minY - pad / scale;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return a.slice();

  ctx.fillStyle = '#fff';
  if (op === 'union') {
    drawPoly(ctx, a, ox, oy);
    drawPoly(ctx, b, ox, oy);
  } else if (op === 'intersect') {
    drawPoly(ctx, a, ox, oy);
    ctx.globalCompositeOperation = 'source-in';
    drawPoly(ctx, b, ox, oy);
  } else if (op === 'subtract') {
    drawPoly(ctx, a, ox, oy);
    ctx.globalCompositeOperation = 'destination-out';
    drawPoly(ctx, b, ox, oy);
  } else {
    // exclude / xor
    drawPoly(ctx, a, ox, oy);
    ctx.globalCompositeOperation = 'xor';
    drawPoly(ctx, b, ox, oy);
  }

  const data = ctx.getImageData(0, 0, w, h).data;
  return marchingSquaresOutline(data, w, h, ox, oy, 1 / scale);
}

function marchingSquaresOutline(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  ox: number,
  oy: number,
  toDoc: number
): FlatPath {
  const solid = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return data[(y * w + x) * 4 + 3] > 128;
  };

  // Find a boundary start
  let sx = -1;
  let sy = -1;
  outer: for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (solid(x, y) && (!solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y - 1) || !solid(x, y + 1))) {
        sx = x;
        sy = y;
        break outer;
      }
    }
  }
  if (sx < 0) return [];

  const pts: number[] = [];
  const visited = new Set<string>();
  let x = sx;
  let y = sy;
  const dirs = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ];

  for (let step = 0; step < w * h; step++) {
    const key = `${x},${y}`;
    if (visited.has(key) && pts.length > 8) break;
    visited.add(key);
    pts.push(ox + x * toDoc, oy + y * toDoc);

    let found = false;
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (!solid(nx, ny)) continue;
      const nkey = `${nx},${ny}`;
      if (visited.has(nkey) && !(nx === sx && ny === sy && pts.length > 8)) continue;
      // Prefer edge pixels
      if (
        solid(nx - 1, ny) &&
        solid(nx + 1, ny) &&
        solid(nx, ny - 1) &&
        solid(nx, ny + 1)
      ) {
        continue;
      }
      x = nx;
      y = ny;
      found = true;
      break;
    }
    if (!found) break;
    if (x === sx && y === sy && pts.length > 8) break;
  }

  // Decimate
  const out: number[] = [];
  const step = Math.max(1, Math.floor(pts.length / 2 / 80));
  for (let i = 0; i < pts.length; i += step * 2) {
    out.push(pts[i], pts[i + 1]);
  }
  if (out.length >= 6) {
    out.push(out[0], out[1]);
  }
  return out;
}

/** Convert SVG path `d` (M/L/Z only) into a flat polyline. */
export function svgPathToFlat(d: string): FlatPath {
  const nums = d.match(/-?\d*\.?\d+/g)?.map(Number) || [];
  const out: number[] = [];
  // naive: take pairs after commands stripped
  for (let i = 0; i + 1 < nums.length; i += 2) {
    out.push(nums[i], nums[i + 1]);
  }
  return out;
}

export function flatPathToSvg(d: FlatPath, closed = true): string {
  if (d.length < 4) return '';
  let s = `M ${d[0]} ${d[1]}`;
  for (let i = 2; i < d.length; i += 2) {
    s += ` L ${d[i]} ${d[i + 1]}`;
  }
  if (closed) s += ' Z';
  return s;
}
