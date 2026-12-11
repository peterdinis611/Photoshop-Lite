import type { EditorLayer, ShapeLayer } from '../types/editor';
import { anchorsToSvgPath } from './pathHelpers';

/** Minimal vector/raster exporters (SVG, TIFF, PDF) built from a flattened canvas data URL. */

const escXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function layerTransform(l: EditorLayer): string {
  const parts = [`translate(${l.x} ${l.y})`];
  if (l.rotation) parts.push(`rotate(${l.rotation})`);
  if (l.scaleX !== 1 || l.scaleY !== 1) parts.push(`scale(${l.scaleX} ${l.scaleY})`);
  return parts.join(' ');
}

function shapeToSvg(l: ShapeLayer): string {
  const fill = l.fill || 'none';
  const stroke = l.stroke || 'none';
  const attrs = `fill="${escXml(fill)}" stroke="${escXml(stroke)}" stroke-width="${l.strokeWidth || 0}"`;
  const w = l.width;
  const h = l.height;
  switch (l.shapeType) {
    case 'ellipse':
    case 'circle':
      return `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" ${attrs}/>`;
    case 'line':
    case 'arrow': {
      const p = l.points ?? [0, 0, w, h];
      return `<polyline points="${p.join(' ')}" fill="none" stroke="${escXml(stroke)}" stroke-width="${l.strokeWidth || 1}"/>`;
    }
    case 'polygon':
    case 'star': {
      const sides = Math.max(3, l.sides ?? 5);
      const star = l.shapeType === 'star';
      const outer = Math.min(w, h) / 2;
      const inner = outer * (l.starInnerRadius ?? l.innerRadius ?? 0.5);
      const pts: string[] = [];
      const n = star ? sides * 2 : sides;
      for (let i = 0; i < n; i++) {
        const r = star && i % 2 === 1 ? inner : outer;
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        pts.push(`${w / 2 + Math.cos(a) * r},${h / 2 + Math.sin(a) * r}`);
      }
      return `<polygon points="${pts.join(' ')}" ${attrs}/>`;
    }
    default:
      return `<rect width="${w}" height="${h}" rx="${l.cornerRadius ?? 0}" ${attrs}/>`;
  }
}

/**
 * SVG document: flattened raster as base `<image>`, plus path / shape layers as
 * editable vectors on top (so designers can tweak outlines in Illustrator / Figma).
 */
export function exportSvgDocument(opts: {
  width: number;
  height: number;
  flattenedDataUrl: string;
  layers?: EditorLayer[];
  backgroundColor?: string;
  includeRaster?: boolean;
}): string {
  const { width, height, flattenedDataUrl, layers = [], backgroundColor } = opts;
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
  ];
  if (backgroundColor) out.push(`<rect width="${width}" height="${height}" fill="${escXml(backgroundColor)}"/>`);
  if (opts.includeRaster !== false) {
    out.push(`<image width="${width}" height="${height}" xlink:href="${flattenedDataUrl}"/>`);
  }
  for (const l of layers) {
    if (!l.visible) continue;
    if (l.type === 'path') {
      const d = anchorsToSvgPath(l.anchors, l.closed);
      if (!d) continue;
      out.push(
        `<path d="${d}" transform="${layerTransform(l)}" fill="${l.closed ? escXml(l.fill) : 'none'}" stroke="${escXml(l.stroke)}" stroke-width="${l.strokeWidth}" opacity="${l.opacity}"/>`
      );
    } else if (l.type === 'shape') {
      out.push(`<g transform="${layerTransform(l)}" opacity="${l.opacity}">${shapeToSvg(l)}</g>`);
    }
  }
  out.push('</svg>');
  return out.join('\n');
}

async function dataUrlToImageData(dataUrl: string): Promise<ImageData> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not decode flattened image'));
    img.src = dataUrl;
  });
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, w, h);
}

/** Uncompressed baseline RGBA TIFF (little-endian, single strip). */
export async function exportTiffBlob(dataUrl: string): Promise<Blob> {
  const { width, height, data } = await dataUrlToImageData(dataUrl);
  const entries = 12;
  const ifdOffset = 8;
  const ifdSize = 2 + entries * 12 + 4;
  const bpsOffset = ifdOffset + ifdSize; // 4 × SHORT
  const pixelOffset = bpsOffset + 8;
  const buf = new ArrayBuffer(pixelOffset + data.length);
  const dv = new DataView(buf);
  dv.setUint8(0, 0x49);
  dv.setUint8(1, 0x49);
  dv.setUint16(2, 42, true);
  dv.setUint32(4, ifdOffset, true);
  dv.setUint16(ifdOffset, entries, true);
  let p = ifdOffset + 2;
  const entry = (tag: number, type: number, count: number, value: number) => {
    dv.setUint16(p, tag, true);
    dv.setUint16(p + 2, type, true);
    dv.setUint32(p + 4, count, true);
    if (type === 3 && count === 1) dv.setUint16(p + 8, value, true);
    else dv.setUint32(p + 8, value, true);
    p += 12;
  };
  entry(256, 4, 1, width); // ImageWidth
  entry(257, 4, 1, height); // ImageLength
  entry(258, 3, 4, bpsOffset); // BitsPerSample
  entry(259, 3, 1, 1); // Compression: none
  entry(262, 3, 1, 2); // Photometric: RGB
  entry(273, 4, 1, pixelOffset); // StripOffsets
  entry(277, 3, 1, 4); // SamplesPerPixel
  entry(278, 4, 1, height); // RowsPerStrip
  entry(279, 4, 1, data.length); // StripByteCounts
  entry(284, 3, 1, 1); // PlanarConfiguration: chunky
  entry(296, 3, 1, 1); // ResolutionUnit: none
  entry(338, 3, 1, 2); // ExtraSamples: unassociated alpha
  dv.setUint32(p, 0, true);
  for (let i = 0; i < 4; i++) dv.setUint16(bpsOffset + i * 2, 8, true);
  new Uint8Array(buf, pixelOffset).set(data);
  return new Blob([buf], { type: 'image/tiff' });
}

/** Single-page PDF with the flattened art as a JPEG (DCT) image. */
export async function exportPdfBlob(
  dataUrl: string,
  width: number,
  height: number,
  backgroundColor = '#ffffff'
): Promise<Blob> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not decode flattened image'));
    img.src = dataUrl;
  });
  const pw = img.naturalWidth || width;
  const ph = img.naturalHeight || height;
  const canvas = document.createElement('canvas');
  canvas.width = pw;
  canvas.height = ph;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, pw, ph);
  ctx.drawImage(img, 0, 0);
  const jpegUrl = canvas.toDataURL('image/jpeg', 0.92);
  const bin = atob(jpegUrl.split(',')[1] ?? '');
  const jpeg = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) jpeg[i] = bin.charCodeAt(i);

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (c: Uint8Array) => {
    chunks.push(c);
    length += c.length;
  };
  const text = (s: string) => push(enc.encode(s));
  const obj = (n: number, body: string) => {
    offsets[n] = length;
    text(`${n} 0 obj\n${body}\nendobj\n`);
  };

  const content = `q ${width} 0 0 ${height} 0 0 cm /Im0 Do Q`;
  text('%PDF-1.4\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>`
  );
  obj(4, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  offsets[5] = length;
  text(
    `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pw} /Height ${ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`
  );
  push(jpeg);
  text('\nendstream\nendobj\n');
  const xref = length;
  text('xref\n0 6\n0000000000 65535 f \n');
  for (let i = 1; i <= 5; i++) text(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  text(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
