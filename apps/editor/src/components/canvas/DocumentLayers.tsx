import React, { useMemo } from 'react';
import type { EditorLayer } from '../../types/editor';
import { ImageLayerItem } from './ImageLayerItem';
import { LottieLayerItem } from './LottieLayerItem';
import { TextLayerItem } from './TextLayerItem';
import { ShapeLayerItem } from './ShapeLayerItem';
import { DrawingLayerItem } from './DrawingLayerItem';
import { PathLayerItem } from './PathLayerItem';
import { GradientLayerItem } from './GradientLayerItem';
import { GroupLayerItem } from './GroupLayerItem';
import { VideoLayerItem } from './VideoLayerItem';
import { applyAdjustmentLayers } from './adjustmentComposite';

const NOOP = () => undefined;

interface DocumentLayersProps {
  layers: EditorLayer[];
  selectedLayerId?: string | null;
  preview?: boolean;
  onSelect?: (id: string) => void;
  onChange?: (id: string, updates: Partial<EditorLayer>) => void;
  /** When false, adjustment layers stay visual-only and are not folded into image filters. */
  foldAdjustments?: boolean;
}

/** Shared Konva scene for the main stage and preview stages (navigator / before-after). */
export const DocumentLayers: React.FC<DocumentLayersProps> = ({
  layers,
  selectedLayerId = null,
  preview = false,
  onSelect,
  onChange,
  foldAdjustments = true,
}) => {
  const renderLayers = useMemo(
    () => (foldAdjustments ? applyAdjustmentLayers(layers) : layers),
    [foldAdjustments, layers]
  );

  const layersById = useMemo(() => {
    const map = new Map<string, EditorLayer>();
    for (const layer of renderLayers) map.set(layer.id, layer);
    return map;
  }, [renderLayers]);

  const hiddenGroupIds = useMemo(() => {
    const set = new Set<string>();
    for (const layer of layers) {
      if (layer.type === 'group' && (!layer.visible || layer.expanded === false)) set.add(layer.id);
    }
    return set;
  }, [layers]);

  const pick = preview ? NOOP : (id: string) => onSelect?.(id);
  const change = preview
    ? NOOP
    : (id: string, updates: Partial<EditorLayer>) => onChange?.(id, updates);

  return (
    <>
      {renderLayers.map((layer) => {
        if (layer.type === 'group') {
          if (layer.parentGroupId && hiddenGroupIds.has(layer.parentGroupId)) return null;
          if (!layer.visible || layer.expanded === false) return null;
          const members = layers.filter((item) => item.parentGroupId === layer.id);
          return (
            <GroupLayerItem
              key={layer.id}
              layer={layer}
              members={members}
              isSelected={!preview && layer.id === selectedLayerId}
              onSelect={() => pick(layer.id)}
            />
          );
        }
        if (layer.parentGroupId && hiddenGroupIds.has(layer.parentGroupId)) return null;
        const isSelected = !preview && layer.id === selectedLayerId;

        if (layer.type === 'image') {
          const clipTarget = layer.clippingMaskToId
            ? layersById.get(layer.clippingMaskToId)
            : undefined;
          const maskPathId = layer.vectorMaskPathId;
          const maskLayer = maskPathId ? layersById.get(maskPathId) : undefined;
          const vectorMaskPath = maskLayer?.type === 'path' ? maskLayer : undefined;
          return (
            <ImageLayerItem
              key={layer.id}
              layer={layer}
              isSelected={isSelected}
              clipTarget={clipTarget}
              vectorMaskPath={vectorMaskPath}
              onSelect={() => pick(layer.id)}
              onChange={(updates) => change(layer.id, updates)}
            />
          );
        }
        if (layer.type === 'lottie') {
          return (
            <LottieLayerItem
              key={layer.id}
              layer={layer}
              isSelected={isSelected}
              onSelect={() => pick(layer.id)}
              onChange={(updates) => change(layer.id, updates)}
            />
          );
        }
        if (layer.type === 'text') {
          return (
            <TextLayerItem
              key={layer.id}
              layer={layer}
              isSelected={isSelected}
              onSelect={() => pick(layer.id)}
              onChange={(updates) => change(layer.id, updates)}
            />
          );
        }
        if (layer.type === 'shape') {
          return (
            <ShapeLayerItem
              key={layer.id}
              layer={layer}
              isSelected={isSelected}
              onSelect={() => pick(layer.id)}
              onChange={(updates) => change(layer.id, updates)}
            />
          );
        }
        if (layer.type === 'drawing') {
          return (
            <DrawingLayerItem
              key={layer.id}
              layer={layer}
              isSelected={isSelected}
              onSelect={() => pick(layer.id)}
              onChange={(updates) => change(layer.id, updates)}
            />
          );
        }
        if (layer.type === 'path') {
          return (
            <PathLayerItem
              key={layer.id}
              layer={layer}
              isSelected={isSelected}
              onSelect={() => pick(layer.id)}
              onChange={(updates) => change(layer.id, updates)}
            />
          );
        }
        if (layer.type === 'video') {
          return (
            <VideoLayerItem
              key={layer.id}
              layer={layer}
              isSelected={isSelected}
              onSelect={() => pick(layer.id)}
              onChange={(updates) => change(layer.id, updates)}
            />
          );
        }
        if (layer.type === 'gradient') {
          return (
            <GradientLayerItem
              key={layer.id}
              layer={layer}
              isSelected={isSelected}
              onSelect={() => pick(layer.id)}
              onChange={(updates) => change(layer.id, updates)}
            />
          );
        }
        return null;
      })}
    </>
  );
};
