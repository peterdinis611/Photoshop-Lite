import React, { useRef } from 'react';
import { Square, SquareDashed, PenTool, PaintBucket, Save, FolderOpen, VenetianMask } from 'pulsoicon-react';
import { useEditorStore } from '../../../store/editorStore';
import { MenuItem as Item, MenuLabel as Label, MenuSep as Sep } from '../../ui/AnimatedMenu';
import { MenuPanel } from './MenuPanel';
import { flatPathToSvg, svgPathToFlat, type BooleanOp } from '@photoshop-lite/editor-core';
import { flattenPathLayer } from '../../../store/helpers';
import { downloadBlob } from '../../../utils/exportExtended';
import { notify } from '../../../utils/notify';

interface SelectMenuProps {
  onClose: () => void;
}

export const SelectMenu: React.FC<SelectMenuProps> = ({ onClose }) => {
  const {
    layers,
    selectedLayerId,
    selectLayer,
    setActiveTool,
    marqueeSelection,
    setMarqueeSelection,
    modifyMarqueeSelection,
    pathToSelection,
    strokePathAsDrawing,
    setColorRangeModalOpen,
    setSelectAndMaskModalOpen,
    setFillModalOpen,
    saveSelectionAsChannel,
    loadSelectionFromChannel,
    savedSelections,
    applySelectionToLayerMask,
    booleanPaths,
    addPathLayer,
  } = useEditorStore();
  const svgInputRef = useRef<HTMLInputElement>(null);

  const selectedLayer = layers.find((l) => l.id === selectedLayerId);

  const runSelectionModify = (
    op: Parameters<typeof modifyMarqueeSelection>[0],
    amount?: number
  ) => {
    if (!marqueeSelection) return;
    void modifyMarqueeSelection(op, amount);
    onClose();
  };

  const pathCount = layers.filter((l) => l.type === 'path').length;
  const canBoolean = selectedLayer?.type === 'path' && pathCount >= 2;

  const runBoolean = (op: BooleanOp) => {
    booleanPaths(op);
    onClose();
  };

  const exportPathSvg = () => {
    if (selectedLayer?.type !== 'path') return;
    const flat = flattenPathLayer(selectedLayer, 24);
    const d = flatPathToSvg(flat, selectedLayer.closed);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${useEditorStore.getState().canvasWidth}" height="${useEditorStore.getState().canvasHeight}"><path d="${d}" fill="${selectedLayer.closed ? selectedLayer.fill : 'none'}" stroke="${selectedLayer.stroke}" stroke-width="${selectedLayer.strokeWidth}"/></svg>`;
    downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${selectedLayer.name.replace(/\s+/g, '-')}.svg`);
    onClose();
  };

  const importPathSvg = async (file: File | undefined) => {
    if (!file) return;
    try {
      const doc = new DOMParser().parseFromString(await file.text(), 'image/svg+xml');
      let n = 0;
      doc.querySelectorAll('path').forEach((el) => {
        const d = el.getAttribute('d') ?? '';
        const flat = svgPathToFlat(d);
        if (flat.length < 4) return;
        const anchors = [];
        for (let i = 0; i + 1 < flat.length; i += 2) anchors.push({ x: flat[i], y: flat[i + 1] });
        addPathLayer(anchors, /z\s*$/i.test(d.trim()));
        n += 1;
      });
      if (n) notify.success(`Imported ${n} path${n === 1 ? '' : 's'} from SVG`);
      else notify.error('No <path> elements found in SVG');
    } catch (err) {
      notify.error('SVG import failed', err instanceof Error ? err.message : undefined);
    }
    onClose();
  };

  return (
    <MenuPanel onClose={onClose} width="w-52">
      <Item onClick={() => { setActiveTool('marquee'); onClose(); }} hint="M">
        <Square size={13} /> Rectangular Marquee
      </Item>
      <Item onClick={() => { setActiveTool('select'); onClose(); }} hint="V">
        Move Tool
      </Item>
      <Sep />
      <Item onClick={() => { selectLayer(null); onClose(); }} hint="Esc">
        Deselect Layer
      </Item>
      <Item
        disabled={layers.length === 0}
        onClick={() => {
          const top = layers[layers.length - 1];
          if (top) selectLayer(top.id);
          onClose();
        }}
      >
        Select Top Layer
      </Item>
      <Sep />
      <Label>Selection</Label>
      <Item
        disabled={layers.length === 0 && !marqueeSelection}
        onClick={() => {
          const { canvasWidth, canvasHeight } = useEditorStore.getState();
          setMarqueeSelection({
            x: 0,
            y: 0,
            width: canvasWidth,
            height: canvasHeight,
            mode: 'rect',
          });
          onClose();
        }}
        hint="⌘A"
      >
        <Square size={13} /> Select All
      </Item>
      <Item
        disabled={!marqueeSelection}
        onClick={() => {
          setMarqueeSelection(null);
          onClose();
        }}
        hint="⌘D"
      >
        <SquareDashed size={13} /> Deselect
      </Item>
      <Item disabled={!marqueeSelection} onClick={() => runSelectionModify('invert')} hint="⌘⇧I">
        Invert Selection
      </Item>
      <Label>Modify</Label>
      <Item disabled={!marqueeSelection} onClick={() => runSelectionModify('expand', 10)}>
        Expand… <span className="text-[var(--text-faint)]">10 px</span>
      </Item>
      <Item disabled={!marqueeSelection} onClick={() => runSelectionModify('contract', 10)}>
        Contract… <span className="text-[var(--text-faint)]">10 px</span>
      </Item>
      <Item disabled={!marqueeSelection} onClick={() => runSelectionModify('feather', 4)}>
        Feather… <span className="text-[var(--text-faint)]">4 px</span>
      </Item>
      <Item disabled={!marqueeSelection} onClick={() => runSelectionModify('feather', 8)} hint="⇧F6">
        Feather… <span className="text-[var(--text-faint)]">8 px</span>
      </Item>
      <Item disabled={!marqueeSelection} onClick={() => runSelectionModify('feather', 12)}>
        Feather… <span className="text-[var(--text-faint)]">12 px</span>
      </Item>
      <Item disabled={!marqueeSelection} onClick={() => runSelectionModify('feather', 24)}>
        Feather… <span className="text-[var(--text-faint)]">24 px</span>
      </Item>
      <Sep />
      <Label>Advanced</Label>
      <Item
        disabled={selectedLayer?.type !== 'image'}
        onClick={() => {
          setColorRangeModalOpen(true);
          onClose();
        }}
        hint="⌘⌥⇧C"
      >
        Color Range…
      </Item>
      <Item
        disabled={!marqueeSelection}
        onClick={() => {
          setSelectAndMaskModalOpen(true);
          onClose();
        }}
        hint="⌘⌥R"
      >
        Select and Mask…
      </Item>
      <Item
        disabled={selectedLayer?.type !== 'image' || !marqueeSelection}
        onClick={() => {
          setFillModalOpen(true);
          onClose();
        }}
      >
        <PaintBucket size={13} /> Generative Fill…
      </Item>
      <Item
        disabled={!marqueeSelection || selectedLayer?.type !== 'image'}
        onClick={() => {
          void applySelectionToLayerMask();
          onClose();
        }}
      >
        <VenetianMask size={13} /> Apply Selection as Mask
      </Item>
      <Item
        disabled={!marqueeSelection}
        onClick={() => {
          void saveSelectionAsChannel();
          onClose();
        }}
      >
        <Save size={13} /> Save Selection
      </Item>
      <Item
        disabled={savedSelections.length === 0}
        onClick={() => {
          const last = savedSelections[savedSelections.length - 1];
          if (last) loadSelectionFromChannel(last.id);
          onClose();
        }}
      >
        <FolderOpen size={13} /> Load Last Saved
      </Item>
      <Sep />
      <Label>Path</Label>
      <Item
        disabled={selectedLayer?.type !== 'path'}
        onClick={() => {
          pathToSelection();
          onClose();
        }}
        hint="⌘⏎"
      >
        <PenTool size={13} /> Path to Selection
      </Item>
      <Item
        disabled={selectedLayer?.type !== 'path'}
        onClick={() => {
          strokePathAsDrawing();
          onClose();
        }}
        hint="⌘⇧⏎"
      >
        <PenTool size={13} /> Stroke Path
      </Item>
      <Label>Combine Paths (with path below)</Label>
      <Item disabled={!canBoolean} onClick={() => runBoolean('union')}>
        Union
      </Item>
      <Item disabled={!canBoolean} onClick={() => runBoolean('intersect')}>
        Intersect
      </Item>
      <Item disabled={!canBoolean} onClick={() => runBoolean('subtract')}>
        Subtract
      </Item>
      <Item disabled={!canBoolean} onClick={() => runBoolean('exclude')}>
        Exclude
      </Item>
      <Item disabled={selectedLayer?.type !== 'path'} onClick={exportPathSvg}>
        <Save size={13} /> Export Path as SVG
      </Item>
      <Item onClick={() => svgInputRef.current?.click()}>
        <FolderOpen size={13} /> Import SVG Paths…
      </Item>
      <input
        ref={svgInputRef}
        type="file"
        accept=".svg,image/svg+xml"
        className="hidden"
        onChange={(e) => {
          void importPathSvg(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </MenuPanel>
  );
};
