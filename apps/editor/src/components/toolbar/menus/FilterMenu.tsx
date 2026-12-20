import React from 'react';
import { SunMedium, Waves, Eraser, Scissors, Maximize } from 'pulsoicon-react';
import { useEditorStore } from '../../../store/editorStore';
import { MenuItem as Item, MenuLabel as Label, MenuSep as Sep } from '../../ui/AnimatedMenu';
import { MenuPanel } from './MenuPanel';
import { useMenuActions } from './useMenuActions';

interface FilterMenuProps {
  onClose: () => void;
}

export const FilterMenu: React.FC<FilterMenuProps> = ({ onClose }) => {
  const {
    setActiveTool,
    removeBackground,
    upscaleLayer,
    selectLayer,
    aiStatus,
    openClassicFilterModal,
  } = useEditorStore();
  const { selectedLayerId, isImageSelected, resolveImageId, runRevive, runCleanup } =
    useMenuActions(onClose);

  const openFilter = (kind: Parameters<typeof openClassicFilterModal>[0]) => {
    if (!isImageSelected) return;
    openClassicFilterModal(kind);
    onClose();
  };

  const busyOrNoImage = !resolveImageId() || aiStatus.isProcessing;
  const busyOrNotImage = !isImageSelected || aiStatus.isProcessing;

  return (
    <MenuPanel onClose={onClose} width="w-56">
      <Label>Neural</Label>
      <Item disabled={busyOrNoImage} onClick={() => runRevive('natural')}>
        <SunMedium size={13} /> Photo Revive…
      </Item>
      <Item disabled={busyOrNoImage} onClick={() => runRevive('clarity')}>
        Sharpen · Clarity
      </Item>
      <Item disabled={busyOrNoImage} onClick={() => runRevive('film')}>
        Film Glow
      </Item>
      <Item
        disabled={!isImageSelected}
        onClick={() => {
          setActiveTool('liquify');
          onClose();
        }}
        hint="⇧X"
      >
        <Waves size={13} /> Liquify…
      </Item>
      <Sep />
      <Label>Classic / Smart Filters</Label>
      <p className="px-2.5 pb-1 text-[10px] text-[var(--text-faint)] leading-snug">
        On smart objects, filters stay non-destructive and re-bake from the linked source.
      </p>
      <Item disabled={busyOrNotImage} onClick={() => openFilter('gaussian')}>
        Gaussian Blur…
      </Item>
      <Item disabled={busyOrNotImage} onClick={() => openFilter('unsharp')}>
        Unsharp Mask…
      </Item>
      <Item disabled={busyOrNotImage} onClick={() => openFilter('noise')}>
        Add Noise…
      </Item>
      <Item disabled={busyOrNotImage} onClick={() => openFilter('sharpen')}>
        Sharpen…
      </Item>
      <Item disabled={busyOrNotImage} onClick={() => openFilter('highPass')}>
        High Pass…
      </Item>
      <Item disabled={busyOrNotImage} onClick={() => openFilter('motionBlur')}>
        Motion Blur…
      </Item>
      <Item disabled={busyOrNotImage} onClick={() => openFilter('radialBlur')}>
        Radial Blur…
      </Item>
      <Item disabled={busyOrNotImage} onClick={() => openFilter('median')}>
        Median…
      </Item>
      <Item disabled={busyOrNotImage} onClick={() => openFilter('emboss')}>
        Emboss…
      </Item>
      <Sep />
      <Label>Distort / Stylize</Label>
      <Item disabled={busyOrNotImage} onClick={() => openFilter('mosaic')}>
        Mosaic…
      </Item>
      <Item disabled={busyOrNotImage} onClick={() => openFilter('twirl')}>
        Twirl…
      </Item>
      <Item disabled={busyOrNotImage} onClick={() => openFilter('wave')}>
        Wave…
      </Item>
      <Item disabled={busyOrNotImage} onClick={() => openFilter('pinch')}>
        Pinch / Spherize…
      </Item>
      <Item disabled={busyOrNotImage} onClick={() => openFilter('oilPaint')}>
        Oil Paint…
      </Item>
      <Item disabled={busyOrNotImage} onClick={() => openFilter('findEdges')}>
        Find Edges…
      </Item>
      <Sep />
      <Label>Cleanup</Label>
      <Item disabled={busyOrNoImage} onClick={() => runCleanup('standard')}>
        <Eraser size={13} /> Photo Cleanup…
      </Item>
      <Item disabled={busyOrNoImage} onClick={() => runCleanup('gentle')}>
        Gentle Denoise
      </Item>
      <Item disabled={busyOrNoImage} onClick={() => runCleanup('dust')}>
        Dust & Spots
      </Item>
      <Item disabled={busyOrNoImage} onClick={() => runCleanup('strong')}>
        Strong Denoise
      </Item>
      <Sep />
      <Item
        disabled={busyOrNoImage}
        onClick={() => {
          const id = resolveImageId();
          if (id) {
            selectLayer(id);
            removeBackground(id);
          }
          onClose();
        }}
      >
        <Scissors size={13} /> Remove Background
      </Item>
      <Item
        disabled={busyOrNotImage}
        onClick={() => {
          if (selectedLayerId) upscaleLayer(selectedLayerId, 2);
          onClose();
        }}
      >
        <Maximize size={13} /> Super Resolution…
      </Item>
    </MenuPanel>
  );
};
