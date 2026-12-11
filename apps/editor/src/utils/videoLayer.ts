/** Browser video helpers for VideoLayer (decode, scrub-frame capture, trimmed export). */

export type VideoProbe = {
  duration: number;
  width: number;
  height: number;
  posterSrc: string;
};

const videoCache = new Map<string, HTMLVideoElement>();

/** One hidden <video> per src — reused for scrubbing / playback. */
export function getVideoElement(src: string): HTMLVideoElement {
  let v = videoCache.get(src);
  if (!v) {
    v = document.createElement('video');
    v.crossOrigin = 'anonymous';
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.src = src;
    videoCache.set(src, v);
  }
  return v;
}

export function releaseVideoElement(src: string) {
  const v = videoCache.get(src);
  if (!v) return;
  v.pause();
  v.removeAttribute('src');
  v.load();
  videoCache.delete(src);
}

function whenReady(v: HTMLVideoElement): Promise<void> {
  if (v.readyState >= 2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const ok = () => {
      cleanup();
      resolve();
    };
    const bad = () => {
      cleanup();
      reject(new Error('Video could not be decoded by this browser'));
    };
    const cleanup = () => {
      v.removeEventListener('loadeddata', ok);
      v.removeEventListener('error', bad);
    };
    v.addEventListener('loadeddata', ok);
    v.addEventListener('error', bad);
  });
}

export async function seekVideo(v: HTMLVideoElement, time: number): Promise<void> {
  await whenReady(v);
  const t = Math.max(0, Math.min(v.duration || time, time));
  if (Math.abs(v.currentTime - t) < 0.001 && v.readyState >= 2) return;
  await new Promise<void>((resolve) => {
    const done = () => {
      v.removeEventListener('seeked', done);
      resolve();
    };
    v.addEventListener('seeked', done);
    v.currentTime = t;
  });
}

/** PNG data URL of the frame at `time` (seconds). */
export async function captureVideoFrame(src: string, time: number, maxEdge = 1920): Promise<string> {
  const v = getVideoElement(src);
  await seekVideo(v, time);
  const vw = v.videoWidth || 640;
  const vh = v.videoHeight || 360;
  const k = Math.min(1, maxEdge / Math.max(vw, vh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(vw * k));
  canvas.height = Math.max(1, Math.round(vh * k));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

export async function probeVideo(src: string): Promise<VideoProbe> {
  const v = getVideoElement(src);
  await whenReady(v);
  const posterSrc = await captureVideoFrame(src, 0);
  return {
    duration: Number.isFinite(v.duration) ? v.duration : 0,
    width: v.videoWidth || 640,
    height: v.videoHeight || 360,
    posterSrc,
  };
}

/**
 * Best-effort trimmed WebM via MediaRecorder + captureStream (real-time, so it takes
 * as long as the trimmed range). Returns null when the browser lacks support.
 */
export async function recordTrimmedWebm(
  src: string,
  trimStart: number,
  trimEnd: number,
  onProgress?: (p: number) => void
): Promise<Blob | null> {
  const v = getVideoElement(src);
  const capture = (v as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream;
  if (typeof MediaRecorder === 'undefined' || !capture) return null;
  await seekVideo(v, trimStart);
  const stream = capture.call(v);
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const rec = new MediaRecorder(stream, { mimeType: mime });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  const done = new Promise<Blob>((resolve) => {
    rec.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
  });
  const span = Math.max(0.1, trimEnd - trimStart);
  rec.start(250);
  await v.play();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const p = (v.currentTime - trimStart) / span;
      onProgress?.(Math.max(0, Math.min(1, p)));
      if (v.currentTime >= trimEnd || v.ended || v.paused) {
        resolve();
        return;
      }
      requestAnimationFrame(tick);
    };
    tick();
  });
  v.pause();
  rec.stop();
  return done;
}
