import {
  BadRequestException,
  Injectable,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import type { AssetResponseDto, AssetUploadDto } from '@photoshop-lite/shared-types';
import { writeFileAtomic, writeJsonAtomic } from '../common/atomic-fs';
import { assetsRoot, ensureDir, newId } from '../common/data-paths';
import { assertSafeId, resolveUnderRoot } from '../common/safe-id';
import { requireWorkspaceId, workspaceIdsEqual } from '../common/workspace';
import { assertAssetQuota } from '../common/workspace-quota';
import { CacheKeys, CacheService } from '../cache/cache.service';
import { ALLOWED_UPLOAD_MIMES, normalizeUploadMime, sniffImageMime } from '../common/image-sniff';

interface AssetIndexEntry {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  storedName: string;
  createdAt: string;
  workspaceId: string;
}

@Injectable()
export class AssetsService {
  constructor(private readonly cache: CacheService) {}

  private indexPath(): string {
    return path.join(assetsRoot(), 'index.json');
  }

  private readIndex(): AssetIndexEntry[] {
    const file = this.indexPath();
    if (!fs.existsSync(file)) return [];
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8')) as AssetIndexEntry[];
    } catch {
      return [];
    }
  }

  private writeIndex(entries: AssetIndexEntry[]): void {
    ensureDir(assetsRoot());
    writeJsonAtomic(this.indexPath(), entries);
  }

  private extFromMime(mime: string): string {
    const m = mime.toLowerCase();
    if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
    if (m.includes('webp')) return 'webp';
    if (m.includes('gif')) return 'gif';
    if (m.includes('avif')) return 'avif';
    if (m.includes('bmp')) return 'bmp';
    return 'png';
  }

  private toDto(e: AssetIndexEntry): AssetResponseDto {
    return {
      id: e.id,
      fileName: e.fileName,
      mimeType: e.mimeType,
      size: e.size,
      url: `/api/assets/${e.id}`,
      createdAt: e.createdAt,
    };
  }

  async upload(dto: AssetUploadDto): Promise<AssetResponseDto> {
    if (!dto?.dataBase64) {
      throw new BadRequestException({ error: 'Missing dataBase64', code: 'VALIDATION' });
    }

    const workspaceId = requireWorkspaceId();
    const match = dto.dataBase64.match(/^data:([a-zA-Z0-9.+\-/]+);base64,([A-Za-z0-9+/=\s]+)$/);
    const declaredMime = (dto.mimeType || match?.[1] || '').toLowerCase().split(';')[0].trim();
    const b64 = (match?.[2] || dto.dataBase64.replace(/^data:[^;]+;base64,/, '')).replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b64) || b64.length < 8) {
      throw new BadRequestException({ error: 'Invalid base64 asset payload', code: 'VALIDATION' });
    }
    const buffer = Buffer.from(b64, 'base64');
    if (buffer.length === 0) {
      throw new BadRequestException({ error: 'Empty asset payload', code: 'VALIDATION' });
    }
    if (buffer.length > 40 * 1024 * 1024) {
      throw new BadRequestException({ error: 'Asset exceeds 40MB limit', code: 'VALIDATION' });
    }

    const sniffed = sniffImageMime(buffer);
    if (!sniffed) {
      throw new BadRequestException({
        error: 'Unrecognized image bytes (allowed: png, jpeg, webp, gif, avif, bmp)',
        code: 'VALIDATION',
      });
    }
    if (declaredMime && !ALLOWED_UPLOAD_MIMES.has(declaredMime) && declaredMime !== 'image/jpg') {
      throw new BadRequestException({
        error: `MIME not allowed: ${declaredMime}`,
        code: 'VALIDATION',
      });
    }

    const mimeType = normalizeUploadMime(declaredMime, sniffed);
    assertAssetQuota(buffer.length);

    const id = newId('asset');
    const ext = sniffed.ext || this.extFromMime(mimeType);
    const rawName = (dto.fileName?.trim() || `upload.${ext}`).replace(/[\r\n"]/g, '');
    const fileName = rawName.slice(0, 180) || `upload.${ext}`;
    const storedName = `${id}.${ext}`;
    const filePath = resolveUnderRoot(assetsRoot(), storedName);
    writeFileAtomic(filePath, buffer);

    const entry: AssetIndexEntry = {
      id,
      fileName,
      mimeType,
      size: buffer.length,
      storedName,
      createdAt: new Date().toISOString(),
      workspaceId,
    };

    const index = this.readIndex();
    index.unshift(entry);
    this.writeIndex(index);
    await this.cache.del(CacheKeys.assetList(workspaceId));

    return this.toDto(entry);
  }

  async list(): Promise<AssetResponseDto[]> {
    const workspaceId = requireWorkspaceId();
    return this.cache.wrap(
      CacheKeys.assetList(workspaceId),
      () =>
        this.readIndex()
          .filter((e) => !e.workspaceId || workspaceIdsEqual(e.workspaceId, workspaceId))
          .map((e) => this.toDto(e)),
      30_000
    );
  }

  getFile(id: string): { stream: StreamableFile; mimeType: string; fileName: string } {
    const workspaceId = requireWorkspaceId();
    const safeId = assertSafeId(id, 'asset id');
    const entry = this.readIndex().find((e) => e.id === safeId);
    if (!entry || (entry.workspaceId && !workspaceIdsEqual(entry.workspaceId, workspaceId))) {
      throw new NotFoundException({ error: `Asset ${id} not found`, code: 'NOT_FOUND' });
    }
    const filePath = resolveUnderRoot(assetsRoot(), entry.storedName);
    if (!fs.existsSync(filePath)) {
      throw new NotFoundException({ error: `Asset file missing`, code: 'NOT_FOUND' });
    }
    const safeFileName = entry.fileName.replace(/[\r\n"]/g, '');
    const stream = new StreamableFile(fs.createReadStream(filePath), {
      type: entry.mimeType,
      disposition: `attachment; filename="${safeFileName}"`,
    });
    return { stream, mimeType: entry.mimeType, fileName: safeFileName };
  }

  async remove(id: string): Promise<{ success: boolean }> {
    const workspaceId = requireWorkspaceId();
    const safeId = assertSafeId(id, 'asset id');
    const index = this.readIndex();
    const entry = index.find((e) => e.id === safeId);
    if (!entry || (entry.workspaceId && !workspaceIdsEqual(entry.workspaceId, workspaceId))) {
      throw new NotFoundException({ error: `Asset ${id} not found`, code: 'NOT_FOUND' });
    }
    const filePath = resolveUnderRoot(assetsRoot(), entry.storedName);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    this.writeIndex(index.filter((e) => e.id !== safeId));
    await this.cache.del(CacheKeys.assetList(workspaceId));
    return { success: true };
  }
}
