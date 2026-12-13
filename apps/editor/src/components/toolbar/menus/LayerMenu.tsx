import React, { useRef } from 'react';
import {
  Type,
  Square,
  Copy,
  Trash2,
  ArrowUp,
  ArrowDown,
  EyeOff,
  Lock,
  Unlock,
  Blend,
  Layers as LayersIcon,
  Replace,
  Frame,
  FolderPlus,
  FolderMinus,
  AlignHorizontalJustifyCenter,
  Layers2,
  PenTool,
} from 'pulsoicon-react';
import { useEditorStore } from '../../../store/editorStore';
import { notify } from '../../../utils/notify';
import { MenuItem as Item, MenuLabel as Label, MenuSep as Sep } from '../../ui/AnimatedMenu';
import { MenuPanel } from './MenuPanel';
import { useMenuActions } from './useMenuActions';

interface LayerMenuProps {
  onClose: () => void;
  onReplaceSmartObject: () => void;
}

const ADJUSTMENT_KINDS = [
  ['brightness', 'Brightness'],
  ['curves', 'Curves'],
  ['hueSaturation', 'Hue / Saturation'],
  ['levels', 'Levels'],
  ['invert', 'Invert'],
  ['grayscale', 'Grayscale'],
  ['gradientMap', 'Gradient Map'],
  ['photoFilter', 'Photo Filter'],
] as const;

export const LayerMenu: React.FC<LayerMenuProps> = ({ onClose, onReplaceSmartObject }) => {
  const {
    addTextLayer,
    addShapeLayer,
    setActiveTool,
    duplicateLayer,
    removeLayer,
    reorderLayers,
    toggleLayerVisibility,
    toggleLayerLock,
    addAdjustmentLayer,
    convertSelectedToSmartObject,
    addArtboard,
    artboards,
    mergeDownLayer,
    flattenVisibleLayers,
    createGroupFromSelection,
    ungroupLayer,
    alignSelectedLayers,
    setVectorMaskFromPath,
    placeLinkedSmartObject,
    frequencySeparateSelected,
    saveLayerComp,
    distributeSelectedLayers,
    markMockupSlot,
    replaceMockupSlot,
    selectedLayerIds,
  } = useEditorStore();
  const mockupInputRef = useRef<HTMLInputElement>(null);
  const mockupSlotRef = useRef<string>('');
  const { layers, selectedLayerId, selectedLayer, isImageSelected } = useMenuActions(onClose);

  const isSmartObject = selectedLayer?.type === 'image' && !!selectedLayer.smartObject;
  const isGroup = selectedLayer?.type === 'group';
  const selectedIndex = layers.findIndex((l) => l.id === selectedLayerId);
  const canVectorMask = (() => {
    if (!selectedLayer || selectedIndex < 0) return false;
    if (selectedLayer.type === 'image') {
      return layers.slice(0, selectedIndex).some((l) => l.type === 'path');
    }
    if (selectedLayer.type === 'path') {
      return layers.slice(selectedIndex + 1).some((l) => l.type === 'image');
    }
    return false;
  })();

  const moveLayer = (dir: 'up' | 'down') => {
    if (selectedIndex < 0) return;
    const to = dir === 'up' ? selectedIndex + 1 : selectedIndex - 1;
    if (to < 0 || to >= layers.length) return;
    reorderLayers(selectedIndex, to);
    onClose();
  };

  return (
    <MenuPanel onClose={onClose} width="w-52">
      <Item
        onClick={() => {
          addTextLayer();
          setActiveTool('text');
          onClose();
        }}
        hint="⌘⇧A"
      >
        <Type size={13} /> New Text Layer
      </Item>
      <Item
        onClick={() => {
          addShapeLayer('rectangle');
          setActiveTool('shape');
          onClose();
        }}
        hint="⌘⇧U"
      >
        <Square size={13} /> New Shape Layer
      </Item>
      <Sep />
      <Item disabled={!selectedLayerId} onClick={() => { if (selectedLayerId) duplicateLayer(selectedLayerId); onClose(); }} hint="⌘J">
        <Copy size={13} /> Duplicate Layer
      </Item>
      <Item disabled={!selectedLayerId} danger onClick={() => { if (selectedLayerId) removeLayer(selectedLayerId); onClose(); }} hint="Del">
        <Trash2 size={13} /> Delete Layer
      </Item>
      <Sep />
      <Item disabled={selectedIndex < 0 || selectedIndex >= layers.length - 1} onClick={() => moveLayer('up')} hint="⌘]">
        <ArrowUp size={13} /> Bring Forward
      </Item>
      <Item disabled={selectedIndex <= 0} onClick={() => moveLayer('down')} hint="⌘[">
        <ArrowDown size={13} /> Send Backward
      </Item>
      <Sep />
      <Label>Arrange</Label>
      <Item
        disabled={!selectedLayerId || isGroup}
        onClick={() => {
          createGroupFromSelection();
          onClose();
        }}
        hint="⌘G"
      >
        <FolderPlus size={13} /> Group Layers
      </Item>
      <Item
        disabled={!isGroup}
        onClick={() => {
          ungroupLayer();
          onClose();
        }}
        hint="⌘⇧G"
      >
        <FolderMinus size={13} /> Ungroup
      </Item>
      <Item
        disabled={selectedIndex <= 0 || !isImageSelected}
        onClick={() => {
          void mergeDownLayer();
          onClose();
        }}
        hint="⌘⌥E"
      >
        <Layers2 size={13} /> Merge Down
      </Item>
      <Item
        disabled={layers.length === 0}
        onClick={() => {
          void flattenVisibleLayers();
          onClose();
        }}
        hint="⌘⇧E"
      >
        <LayersIcon size={13} /> Flatten Image
      </Item>
      <Label>
        Align{selectedLayerIds.length > 1 ? ` · ${selectedLayerIds.length} selected` : ''}
      </Label>
      {(
        [
          ['left', 'Left edges'],
          ['center', 'Horizontal centers'],
          ['right', 'Right edges'],
          ['top', 'Top edges'],
          ['middle', 'Vertical centers'],
          ['bottom', 'Bottom edges'],
        ] as const
      ).map(([mode, label]) => (
        <Item
          key={mode}
          disabled={!selectedLayerId || isGroup}
          onClick={() => {
            alignSelectedLayers(mode);
            onClose();
          }}
        >
          <AlignHorizontalJustifyCenter size={13} /> {label}
        </Item>
      ))}
      <Item
        disabled={!selectedLayerId || isGroup}
        onClick={() => {
          distributeSelectedLayers('horizontal');
          onClose();
        }}
      >
        <AlignHorizontalJustifyCenter size={13} /> Distribute horizontally
      </Item>
      <Item
        disabled={!selectedLayerId || isGroup}
        onClick={() => {
          distributeSelectedLayers('vertical');
          onClose();
        }}
      >
        <AlignHorizontalJustifyCenter size={13} className="rotate-90" /> Distribute vertically
      </Item>
      <Sep />
      <Item disabled={!selectedLayerId} onClick={() => { if (selectedLayerId) toggleLayerVisibility(selectedLayerId); onClose(); }}>
        <EyeOff size={13} /> Toggle Visibility
      </Item>
      <Item disabled={!selectedLayerId} onClick={() => { if (selectedLayerId) toggleLayerLock(selectedLayerId); onClose(); }}>
        {selectedLayer?.locked ? <Unlock size={13} /> : <Lock size={13} />}{' '}
        {selectedLayer?.locked ? 'Unlock' : 'Lock'} Layer
      </Item>
      <Sep />
      <Item
        disabled={!canVectorMask}
        onClick={() => {
          setVectorMaskFromPath();
          onClose();
        }}
      >
        <PenTool size={13} /> Create Vector Mask
      </Item>
      <Sep />
      <Label>Add Adjustment Layer</Label>
      {ADJUSTMENT_KINDS.map(([kind, label]) => (
        <Item
          key={kind}
          onClick={() => {
            addAdjustmentLayer(kind);
            onClose();
          }}
        >
          <Blend size={13} /> {label}
        </Item>
      ))}
      <Sep />
      <Item
        disabled={!isImageSelected || isSmartObject}
        onClick={() => {
          convertSelectedToSmartObject();
          onClose();
        }}
      >
        <LayersIcon size={13} /> Convert to Smart Object
      </Item>
      <Item disabled={!isSmartObject} onClick={onReplaceSmartObject}>
        <Replace size={13} /> Replace Contents…
      </Item>
      <Item
        disabled={!isImageSelected}
        onClick={() => {
          const current = selectedLayer?.type === 'image' ? selectedLayer.mockupSlot ?? '' : '';
          const name = window.prompt('Mockup slot name (empty clears)', current || 'screen');
          if (name === null) return;
          markMockupSlot(name);
          onClose();
        }}
      >
        <Frame size={13} /> Mark as Mockup Slot…
      </Item>
      <Item
        disabled={!layers.some((l) => l.type === 'image' && l.mockupSlot)}
        onClick={() => {
          const slots = [
            ...new Set(
              layers.flatMap((l) => (l.type === 'image' && l.mockupSlot ? [l.mockupSlot] : []))
            ),
          ];
          const preset =
            selectedLayer?.type === 'image' && selectedLayer.mockupSlot
              ? selectedLayer.mockupSlot
              : slots[0];
          const name =
            slots.length === 1
              ? slots[0]
              : window.prompt(`Replace which slot? (${slots.join(', ')})`, preset);
          if (!name || !slots.includes(name)) return;
          mockupSlotRef.current = name;
          mockupInputRef.current?.click();
        }}
      >
        <Replace size={13} /> Replace Mockup Slot…
      </Item>
      <input
        ref={mockupInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          const slot = mockupSlotRef.current;
          const url = URL.createObjectURL(file);
          const img = new Image();
          img.onload = () => {
            replaceMockupSlot(slot, url, img.naturalWidth, img.naturalHeight);
            notify.success(`Slot “${slot}” replaced`);
          };
          img.onerror = () => notify.error('Could not read image');
          img.src = url;
          onClose();
        }}
      />
      <Item
        disabled={!isSmartObject}
        onClick={() => {
          placeLinkedSmartObject();
          onClose();
        }}
      >
        <Copy size={13} /> Place Linked Instance
      </Item>
      <Sep />
      <Label>Retouch</Label>
      <Item
        disabled={!isImageSelected}
        onClick={() => {
          void frequencySeparateSelected(8);
          onClose();
        }}
      >
        <Layers2 size={13} /> Frequency Separation
      </Item>
      <Item
        onClick={() => {
          saveLayerComp();
          onClose();
        }}
      >
        <Frame size={13} /> New Layer Comp
      </Item>
      <Sep />
      <Label>Artboards</Label>
      <Item
        onClick={() => {
          addArtboard();
          onClose();
        }}
      >
        <Frame size={13} /> New Artboard
        {artboards.length > 0 && (
          <span className="text-[var(--text-faint)]"> ({artboards.length})</span>
        )}
      </Item>
    </MenuPanel>
  );
};
