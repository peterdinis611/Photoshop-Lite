import React, { useMemo, useRef } from 'react';
import { Rect } from 'react-konva';
import Konva from 'konva';
import type { EditorLayer, GroupLayer } from '../../types/editor';
import { useEditorStore } from '../../store/editorStore';
import { snapScaleToPixel } from '../../utils/pixelAlign';

function childBounds(children: EditorLayer[]) {
  if (children.length === 0) return { x: 0, y: 0, width: 1, height: 1 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of children) {
    const w = c.width * Math.abs(c.scaleX);
    const h = c.height * Math.abs(c.scaleY);
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x + w);
    maxY = Math.max(maxY, c.y + h);
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

interface GroupLayerItemProps {
  layer: GroupLayer;
  members: EditorLayer[];
  isSelected: boolean;
  onSelect: () => void;
}

export const GroupLayerItem: React.FC<GroupLayerItemProps> = ({
  layer,
  members,
  isSelected,
  onSelect,
}) => {
  const rectRef = useRef<Konva.Rect>(null);
  const dragOrigin = useRef<{ x: number; y: number } | null>(null);
  const updateLayer = useEditorStore((s) => s.updateLayer);
  const commitHistory = useEditorStore((s) => s.commitHistory);
  const pixelAlign = useEditorStore((s) => s.pixelAlignTransforms);
  const activeTool = useEditorStore((s) => s.activeTool);
  const zoom = useEditorStore((s) => s.zoom);
  const canMove =
    (activeTool === 'select' || activeTool === 'transform') && !layer.locked;

  const bounds = useMemo(
    () =>
      layer.width > 0 && layer.height > 0
        ? { x: layer.x, y: layer.y, width: layer.width, height: layer.height }
        : childBounds(members),
    [layer.x, layer.y, layer.width, layer.height, members]
  );

  if (!layer.visible) return null;

  return (
    <Rect
      ref={rectRef}
      id={layer.id}
      name="group-bounds"
      x={bounds.x}
      y={bounds.y}
      width={bounds.width}
      height={bounds.height}
      stroke={isSelected ? '#d4923a' : 'rgba(212, 146, 58, 0.45)'}
      strokeWidth={(isSelected ? 2 : 1.5) / Math.max(0.15, zoom)}
      dash={[6, 4]}
      fill="rgba(212, 146, 58, 0.04)"
      draggable={canMove}
      listening={canMove}
      onClick={canMove ? onSelect : undefined}
      onTap={canMove ? onSelect : undefined}
      onDragStart={(e) => {
        dragOrigin.current = { x: e.target.x(), y: e.target.y() };
      }}
      onDragEnd={(e) => {
        const origin = dragOrigin.current;
        dragOrigin.current = null;
        if (!origin) return;
        const nx = Math.round(e.target.x());
        const ny = Math.round(e.target.y());
        const dx = nx - origin.x;
        const dy = ny - origin.y;
        e.target.position(origin);
        if (dx === 0 && dy === 0) return;
        commitHistory('Move Group');
        updateLayer(layer.id, {
          x: layer.x + dx,
          y: layer.y + dy,
          width: bounds.width,
          height: bounds.height,
        });
        for (const child of members) {
          updateLayer(child.id, { x: child.x + dx, y: child.y + dy });
        }
      }}
      onTransformEnd={(e) => {
        const node = e.target;
        let sx = node.scaleX();
        let sy = node.scaleY();
        // Pixel-align: make the group's box whole pixels (children follow the same factor)
        if (pixelAlign) {
          sx = snapScaleToPixel(bounds.width, sx);
          sy = snapScaleToPixel(bounds.height, sy);
        }
        const nx = pixelAlign ? Math.round(node.x()) : node.x();
        const ny = pixelAlign ? Math.round(node.y()) : node.y();
        node.scaleX(1);
        node.scaleY(1);

        const near1 = Math.abs(sx - 1) < 0.001 && Math.abs(sy - 1) < 0.001;
        const near0 =
          Math.abs(nx - bounds.x) < 0.5 && Math.abs(ny - bounds.y) < 0.5;
        if (near1 && near0) return;

        const originX = bounds.x;
        const originY = bounds.y;
        commitHistory('Scale Group');
        const newW = Math.max(1, Math.round(bounds.width * Math.abs(sx)));
        const newH = Math.max(1, Math.round(bounds.height * Math.abs(sy)));
        updateLayer(layer.id, {
          x: Math.round(nx),
          y: Math.round(ny),
          width: newW,
          height: newH,
        });

        for (const child of members) {
          const relX = child.x - originX;
          const relY = child.y - originY;
          updateLayer(child.id, {
            x: Math.round(nx + relX * sx),
            y: Math.round(ny + relY * sy),
            scaleX: child.scaleX * sx,
            scaleY: child.scaleY * sy,
          });
        }

        // Reset rect to unscaled size for next transform
        node.width(newW);
        node.height(newH);
        node.position({ x: nx, y: ny });
      }}
    />
  );
};
