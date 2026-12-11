import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Group, Image as KonvaImage, Rect } from 'react-konva';
import Konva from 'konva';
import { applyBlendIf, DEFAULT_BLEND_IF } from '@photoshop-lite/editor-core';
import { applyImageNodeFilters, useKonvaImage } from '@photoshop-lite/editor-konva';
import type { EditorLayer, ImageLayer } from '../../types/editor';
import { useEditorStore } from '../../store/editorStore';
import {
  layerShadowProps,
  patternOverlayStyle,
  secondaryStyleOverlays,
} from '../../utils/layerStyleProps';
import { flattenPathLayer } from '../../store/helpers';
import type { PathLayer } from '../../types/editor';
import { pixelAlignTransform } from '../../utils/pixelAlign';

interface ImageLayerItemProps {
  layer: ImageLayer;
  isSelected: boolean;
  onSelect: () => void;
  onChange: (updates: Partial<ImageLayer>) => void;
  /** Pre-resolved clip target from parent — avoids per-layer store.find. */
  clipTarget?: EditorLayer;
  /** Path layer used as vector mask (document-space points). */
  vectorMaskPath?: PathLayer;
}

export const ImageLayerItem: React.FC<ImageLayerItemProps> = React.memo(({
  layer,
  onSelect,
  onChange,
  clipTarget,
  vectorMaskPath,
}) => {
  const imageRef = useRef<Konva.Image>(null);
  const groupRef = useRef<Konva.Group>(null);
  // Blend If: bake luminance gating into a display-only src (async, debounced, cached)
  const blendIf = layer.blendIf;
  const blendActive = !!blendIf;
  const underSrc = useEditorStore((s) => {
    if (!blendIf?.underlying) return null;
    const idx = s.layers.findIndex((l) => l.id === layer.id);
    for (let i = idx - 1; i >= 0; i--) {
      const l = s.layers[i];
      if (l.type === 'image' && l.visible) return l.src;
    }
    return null;
  });
  const blendKey = blendIf
    ? `${layer.src.length}:${layer.src.slice(-32)}|${JSON.stringify(blendIf)}|${underSrc ? underSrc.length : 0}`
    : '';
  const [blendBaked, setBlendBaked] = useState<{ key: string; src: string } | null>(null);
  useEffect(() => {
    if (!blendActive || !blendIf) return;
    const isDefault =
      blendIf.thisLayer.every((v, i) => v === DEFAULT_BLEND_IF.thisLayer[i]) &&
      (!blendIf.underlying ||
        blendIf.underlying.every((v, i) => v === (DEFAULT_BLEND_IF.underlying ?? [0, 0, 255, 255])[i]));
    if (isDefault) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      void applyBlendIf(layer.src, underSrc, {
        thisLayer: blendIf.thisLayer,
        underlying: blendIf.underlying,
      })
        .then((src) => {
          if (!cancelled) setBlendBaked({ key: blendKey, src });
        })
        .catch(() => undefined);
    }, 160);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blendKey, blendActive]);
  const displaySrc = blendIf && blendBaked?.key === blendKey ? blendBaked.src : layer.src;
  const { image: imageElement } = useKonvaImage(displaySrc);
  const { image: maskElement } = useKonvaImage(
    layer.hasLayerMask ? layer.layerMaskSrc : null
  );
  const activeTool = useEditorStore((s) => s.activeTool);
  const zoom = useEditorStore((s) => s.zoom);
  const commitHistory = useEditorStore((s) => s.commitHistory);
  const pixelAlign = useEditorStore((s) => s.pixelAlignTransforms);
  const canMove = activeTool === 'select' && !layer.locked;

  const styles = layer.styles || {};
  const shadowProps = layerShadowProps(styles);
  const secondaryFx = secondaryStyleOverlays(styles);
  const pattern = patternOverlayStyle(styles);
  const patternFill = useMemo(() => {
    if (!pattern) return null;
    const cell = pattern.scale;
    const c = document.createElement('canvas');
    c.width = cell;
    c.height = cell;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = pattern.color;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(0, 0, cell / 2, cell / 2);
    ctx.fillRect(cell / 2, cell / 2, cell / 2, cell / 2);
    return c;
  }, [pattern]);

  useEffect(() => {
    if (imageRef.current && imageElement) {
      applyImageNodeFilters(imageRef.current, layer.adjustments);
      imageRef.current.getLayer()?.batchDraw();
    }
  }, [layer.adjustments, imageElement, layer.width, layer.height, displaySrc]);

  if (!layer.visible || !imageElement) {
    return null;
  }

  let clipFunc: ((ctx: Konva.Context) => void) | undefined;
  if (vectorMaskPath) {
    const pts = flattenPathLayer(vectorMaskPath);
    if (pts.length >= 6) {
      clipFunc = (ctx) => {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i += 2) {
          const px = pts[i] - layer.x;
          const py = pts[i + 1] - layer.y;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      };
    }
  } else if (clipTarget) {
    clipFunc = (ctx) => {
      const lx = clipTarget.x - layer.x;
      const ly = clipTarget.y - layer.y;
      ctx.rect(
        lx,
        ly,
        clipTarget.width * clipTarget.scaleX,
        clipTarget.height * clipTarget.scaleY
      );
    };
  }

  const imageSmoothingEnabled = zoom < 2.5;

  const commonTransformEnd = () => {
    const node = groupRef.current;
    if (!node) return;
    commitHistory('Transform Layer');
    const aligned = pixelAlign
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
      x: aligned ? aligned.x : Math.round(node.x()),
      y: aligned ? aligned.y : Math.round(node.y()),
      rotation: Math.round(node.rotation()),
      scaleX: aligned ? aligned.scaleX : node.scaleX(),
      scaleY: aligned ? aligned.scaleY : node.scaleY(),
      ...(aligned ? { width: aligned.width, height: aligned.height } : {}),
      skewX: node.skewX(),
      skewY: node.skewY(),
    });
  };

  const groupProps = {
    ref: groupRef,
    id: layer.id,
    x: layer.x,
    y: layer.y,
    scaleX: layer.scaleX,
    scaleY: layer.scaleY,
    rotation: layer.rotation,
    skewX: layer.skewX ?? 0,
    skewY: layer.skewY ?? 0,
    opacity: layer.opacity,
    draggable: canMove,
    listening: canMove,
    globalCompositeOperation: layer.blendMode,
    clipFunc,
    onClick: canMove ? onSelect : undefined,
    onTap: canMove ? onSelect : undefined,
    onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => {
      commitHistory('Move Layer');
      onChange({
        x: Math.round(e.target.x()),
        y: Math.round(e.target.y()),
      });
    },
    onTransformEnd: commonTransformEnd,
  };

  const fxOverlays = secondaryFx.map((fx, i) => (
    <Rect
      key={`${fx.kind}-${i}`}
      width={layer.width}
      height={layer.height}
      fill="transparent"
      shadowColor={fx.color}
      shadowBlur={fx.blur}
      shadowOffset={{ x: fx.offsetX, y: fx.offsetY }}
      shadowOpacity={fx.opacity}
      listening={false}
      perfectDrawEnabled={false}
    />
  ));

  const patternOverlay =
    pattern && patternFill ? (
      <Rect
        width={layer.width}
        height={layer.height}
        fillPatternImage={patternFill as unknown as HTMLImageElement}
        fillPatternRepeat="repeat"
        opacity={pattern.opacity}
        listening={false}
      />
    ) : null;

  if (layer.hasLayerMask && maskElement) {
    return (
      <Group {...groupProps}>
        <KonvaImage
          ref={imageRef}
          image={imageElement}
          width={layer.width}
          height={layer.height}
          stroke={styles.stroke}
          strokeWidth={styles.strokeWidth || 0}
          perfectDrawEnabled={false}
          hitStrokeWidth={0}
          imageSmoothingEnabled={imageSmoothingEnabled}
          {...shadowProps}
        />
        {fxOverlays}
        {patternOverlay}
        <KonvaImage
          image={maskElement}
          width={layer.width}
          height={layer.height}
          globalCompositeOperation="destination-in"
          listening={false}
          perfectDrawEnabled={false}
          imageSmoothingEnabled={imageSmoothingEnabled}
        />
      </Group>
    );
  }

  return (
    <Group {...groupProps}>
      <KonvaImage
        ref={imageRef}
        image={imageElement}
        width={layer.width}
        height={layer.height}
        stroke={styles.stroke}
        strokeWidth={styles.strokeWidth || 0}
        perfectDrawEnabled={false}
        hitStrokeWidth={0}
        imageSmoothingEnabled={imageSmoothingEnabled}
        {...shadowProps}
      />
      {fxOverlays}
      {patternOverlay}
    </Group>
  );
});
