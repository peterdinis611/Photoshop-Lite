import React, { useEffect, useRef } from 'react';
import { Group, Image as KonvaImage } from 'react-konva';
import Konva from 'konva';
import { useKonvaImage } from '@photoshop-lite/editor-konva';
import type { VideoLayer } from '../../types/editor';
import { useEditorStore } from '../../store/editorStore';
import { getVideoElement, captureVideoFrame } from '../../utils/videoLayer';
import { pixelAlignTransform } from '../../utils/pixelAlign';

interface VideoLayerItemProps {
  layer: VideoLayer;
  isSelected: boolean;
  onSelect: () => void;
  onChange: (updates: Partial<VideoLayer>) => void;
}

/**
 * Video clip layer. Konva draws `posterSrc` (a PNG of the current frame) so export / filters
 * behave like any raster layer; while `playing`, a hidden <video> runs and frames are
 * pushed into a live canvas every animation frame, then baked back into `posterSrc` on pause.
 */
export const VideoLayerItem: React.FC<VideoLayerItemProps> = React.memo(
  ({ layer, onSelect, onChange }) => {
    const groupRef = useRef<Konva.Group>(null);
    const imageRef = useRef<Konva.Image>(null);
    const liveCanvas = useRef<HTMLCanvasElement | null>(null);
    const activeTool = useEditorStore((s) => s.activeTool);
    const commitHistory = useEditorStore((s) => s.commitHistory);
    const pixelAlign = useEditorStore((s) => s.pixelAlignTransforms);
    const canMove = activeTool === 'select' && !layer.locked;
    const { image: poster } = useKonvaImage(layer.posterSrc ?? null);

    // Refresh the poster frame when the scrub time changes while paused
    const lastCaptured = useRef<number>(-1);
    useEffect(() => {
      if (layer.playing) return;
      if (Math.abs(lastCaptured.current - layer.currentTime) < 0.001) return;
      let cancelled = false;
      void captureVideoFrame(layer.src, layer.currentTime)
        .then((url) => {
          if (cancelled) return;
          lastCaptured.current = layer.currentTime;
          onChange({ posterSrc: url });
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [layer.currentTime, layer.src, layer.playing]);

    // Live playback inside the trim window
    useEffect(() => {
      const video = getVideoElement(layer.src);
      video.muted = layer.muted;
      if (!layer.playing) {
        video.pause();
        return;
      }
      if (video.currentTime < layer.trimStart || video.currentTime >= layer.trimEnd) {
        video.currentTime = layer.trimStart;
      }
      void video.play().catch(() => undefined);
      let raf = 0;
      const canvas = (liveCanvas.current ??= document.createElement('canvas'));
      const tick = () => {
        const w = video.videoWidth || layer.width;
        const h = video.videoHeight || layer.height;
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        canvas.getContext('2d')?.drawImage(video, 0, 0, w, h);
        imageRef.current?.image(canvas);
        imageRef.current?.getLayer()?.batchDraw();
        if (video.currentTime >= layer.trimEnd || video.ended) {
          video.pause();
          lastCaptured.current = -1;
          onChange({ playing: false, currentTime: layer.trimEnd });
          return;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => {
        cancelAnimationFrame(raf);
        // Bake the paused frame so export matches what was on screen
        const t = video.currentTime;
        video.pause();
        const c = canvas;
        if (c.width > 0) {
          lastCaptured.current = t;
          onChange({ posterSrc: c.toDataURL('image/png'), currentTime: t });
        }
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [layer.playing, layer.src, layer.trimStart, layer.trimEnd, layer.muted]);

    if (!layer.visible || !poster) return null;

    return (
      <Group
        ref={groupRef}
        id={layer.id}
        x={layer.x}
        y={layer.y}
        scaleX={layer.scaleX}
        scaleY={layer.scaleY}
        rotation={layer.rotation}
        opacity={layer.opacity}
        draggable={canMove}
        listening={canMove}
        globalCompositeOperation={layer.blendMode}
        onClick={canMove ? onSelect : undefined}
        onTap={canMove ? onSelect : undefined}
        onDragEnd={(e) => {
          commitHistory('Move Layer');
          onChange({ x: Math.round(e.target.x()), y: Math.round(e.target.y()) });
        }}
        onTransformEnd={() => {
          const node = groupRef.current;
          if (!node) return;
          commitHistory('Transform Layer');
          const a = pixelAlign
            ? pixelAlignTransform({
                x: node.x(),
                y: node.y(),
                width: layer.width,
                height: layer.height,
                scaleX: node.scaleX(),
                scaleY: node.scaleY(),
                rotation: node.rotation(),
              })
            : null;
          onChange({
            x: a ? a.x : Math.round(node.x()),
            y: a ? a.y : Math.round(node.y()),
            rotation: Math.round(node.rotation()),
            scaleX: a ? a.scaleX : node.scaleX(),
            scaleY: a ? a.scaleY : node.scaleY(),
          });
        }}
      >
        <KonvaImage
          ref={imageRef}
          image={poster}
          width={layer.width}
          height={layer.height}
          perfectDrawEnabled={false}
          hitStrokeWidth={0}
        />
      </Group>
    );
  }
);
