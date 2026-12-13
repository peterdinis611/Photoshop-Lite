import React, { useRef, useState } from 'react';
import {
  SunMedium,
  Sparkles,
  Aperture,
  Eraser,
  Contrast,
  Palette,
  Info,
  FileArchive,
  Crop,
  Scaling,
  Maximize,
} from 'pulsoicon-react';
import { mergeFocusStack, mergeHdrExposure } from '@photoshop-lite/editor-core';
import { notify } from '../../../utils/notify';
import { useEditorStore } from '../../../store/editorStore';
import { MenuItem as Item, MenuLabel as Label, MenuSep as Sep } from '../../ui/AnimatedMenu';
import { MenuPanel } from './MenuPanel';
import { useMenuActions } from './useMenuActions';

interface ImageMenuProps {
  onClose: () => void;
}

export const ImageMenu: React.FC<ImageMenuProps> = ({ onClose }) => {
  const {
    updateAdjustments,
    colorizeSelectedImage,
    inspectSelectedExif,
    compressSelectedImage,
    setActiveTool,
    setImageSizeModalOpen,
    setNewCanvasModalOpen,
    upscaleLayer,
    aiStatus,
    addImageLayer,
  } = useEditorStore();
  const stackInputRef = useRef<HTMLInputElement>(null);
  const stackMode = useRef<'hdr' | 'focus'>('hdr');
  const [stackBusy, setStackBusy] = useState(false);

  const readAsDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error ?? new Error('read failed'));
      r.readAsDataURL(file);
    });

  const runStackMerge = async (files: File[]) => {
    if (files.length < 2) {
      notify.error('Pick at least two exposures / focus slices');
      return;
    }
    setStackBusy(true);
    try {
      const sources = await Promise.all(files.map(readAsDataUrl));
      const merged =
        stackMode.current === 'hdr'
          ? await mergeHdrExposure(sources)
          : await mergeFocusStack(sources);
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => resolve({ w: 0, h: 0 });
        img.src = merged;
      });
      addImageLayer(
        merged,
        stackMode.current === 'hdr' ? 'HDR Merge' : 'Focus Stack',
        dims.w || undefined,
        dims.h || undefined
      );
      notify.success(stackMode.current === 'hdr' ? 'HDR merged' : 'Focus stack merged');
    } catch (err) {
      notify.error('Merge failed', err instanceof Error ? err.message : undefined);
    } finally {
      setStackBusy(false);
    }
  };
  const { selectedLayerId, isImageSelected, resolveImageId, runRevive, runCleanup } =
    useMenuActions(onClose);

  return (
    <MenuPanel onClose={onClose} width="w-60">
      <Label>Adjustments</Label>
      <Item disabled={!resolveImageId()} onClick={() => runRevive('natural')}>
        <SunMedium size={13} /> Auto Tone (Revive)
      </Item>
      <Item disabled={!resolveImageId()} onClick={() => runRevive('vivid')}>
        <Sparkles size={13} /> Auto Contrast (Vivid)
      </Item>
      <Item disabled={!resolveImageId()} onClick={() => runRevive('shadows')}>
        <Aperture size={13} /> Shadow Lift
      </Item>
      <Item disabled={!resolveImageId()} onClick={() => runCleanup('standard')}>
        <Eraser size={13} /> Photo Cleanup
      </Item>
      <Item
        disabled={!isImageSelected}
        onClick={() => {
          if (selectedLayerId && isImageSelected) {
            updateAdjustments(selectedLayerId, { saturation: -100, grayscale: true });
          }
          onClose();
        }}
      >
        <Contrast size={13} /> Desaturate
      </Item>
      <Item
        disabled={!isImageSelected}
        onClick={() => {
          if (selectedLayerId && isImageSelected) {
            updateAdjustments(selectedLayerId, { invert: true });
          }
          onClose();
        }}
      >
        Invert
      </Item>
      <Item
        disabled={!isImageSelected || aiStatus.isProcessing}
        onClick={() => {
          void colorizeSelectedImage('sepia', 0.85);
          onClose();
        }}
      >
        <Palette size={13} /> Colorize (Sepia)
      </Item>
      <Item
        disabled={!isImageSelected || aiStatus.isProcessing}
        onClick={() => {
          void colorizeSelectedImage('teal-orange', 0.8);
          onClose();
        }}
      >
        <Palette size={13} /> Colorize (Teal · Orange)
      </Item>
      <Sep />
      <Label>Merge</Label>
      <Item
        disabled={stackBusy}
        onClick={() => {
          stackMode.current = 'hdr';
          stackInputRef.current?.click();
        }}
      >
        <SunMedium size={13} /> Merge to HDR…
      </Item>
      <Item
        disabled={stackBusy}
        onClick={() => {
          stackMode.current = 'focus';
          stackInputRef.current?.click();
        }}
      >
        <Aperture size={13} /> Focus Stack…
      </Item>
      <input
        ref={stackInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          void runStackMerge(files);
          onClose();
        }}
      />
      <Sep />
      <Label>Size & info</Label>
      <Item
        disabled={!isImageSelected}
        onClick={() => {
          void inspectSelectedExif();
          onClose();
        }}
      >
        <Info size={13} /> Image Info / EXIF…
      </Item>
      <Item
        disabled={!isImageSelected || aiStatus.isProcessing}
        onClick={() => {
          void compressSelectedImage({ maxEdge: 2048, quality: 0.82, format: 'image/jpeg' });
          onClose();
        }}
      >
        <FileArchive size={13} /> Compress (2K JPEG)
      </Item>
      <Item
        onClick={() => {
          setActiveTool('crop');
          onClose();
        }}
        hint="C"
      >
        <Crop size={13} /> Crop…
      </Item>
      <Item
        disabled={!isImageSelected}
        onClick={() => {
          setImageSizeModalOpen(true);
          onClose();
        }}
        hint="⌘⌥I"
      >
        <Scaling size={13} /> Image Size… / Optimize
      </Item>
      <Item
        disabled={!isImageSelected || aiStatus.isProcessing}
        onClick={() => {
          if (selectedLayerId) upscaleLayer(selectedLayerId, 2);
          onClose();
        }}
      >
        <Maximize size={13} /> Upscale 2×
      </Item>
      <Item
        disabled={!isImageSelected || aiStatus.isProcessing}
        onClick={() => {
          if (selectedLayerId) upscaleLayer(selectedLayerId, 4);
          onClose();
        }}
      >
        <Maximize size={13} /> Upscale 4×
      </Item>
      <Item onClick={() => { setNewCanvasModalOpen(true); onClose(); }} hint="⌘⌥C">
        Canvas Size…
      </Item>
    </MenuPanel>
  );
};
