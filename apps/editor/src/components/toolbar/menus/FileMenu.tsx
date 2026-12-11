import React, { useEffect, useRef, useState } from 'react';
import {
  FilePlus,
  FolderOpen,
  FileImage,
  Images,
  ClipboardPaste,
  Pencil,
  Save,
  Cloud,
  History,
  Link2,
  Image as ImageIcon,
  Download,
  Shapes,
  Brush,
  Layers,
  Film,
} from 'pulsoicon-react';
import type { ProjectSummaryDto } from '@photoshop-lite/shared-types';
import { useEditorStore } from '../../../store/editorStore';
import { loadSampleImages, type SampleImage } from '../../../assets/loadSampleImages';
import { downloadPsdBlob, exportPsdPartial } from '../../../utils/psdExport';
import { notify } from '../../../utils/notify';
import { downloadArtboardsZip } from '../../../utils/exportArtboards';
import { importAbrFile } from '../../../utils/abrImport';
import { MenuItem as Item, MenuLabel as Label, MenuSep as Sep } from '../../ui/AnimatedMenu';
import { MenuPanel } from './MenuPanel';

interface FileMenuProps {
  onClose: () => void;
  cloudProjects: ProjectSummaryDto[];
  onPlaceImage: () => void;
  onOpenPsd: () => void;
  onOpenProject: () => void;
  onRename: () => void;
  onLoadSample: (sampleId: string) => void;
}

export const FileMenu: React.FC<FileMenuProps> = ({
  onClose,
  cloudProjects,
  onPlaceImage,
  onOpenPsd,
  onOpenProject,
  onRename,
  onLoadSample,
}) => {
  const {
    setNewCanvasModalOpen,
    setStockModalOpen,
    setIconifyModalOpen,
    setExportModalOpen,
    setVersionHistoryModalOpen,
    saveProject,
    saveProjectToCloud,
    loadProjectFromCloud,
    shareCloudProjectLink,
    cloudProjectId,
    projectTitle,
    canvasWidth,
    canvasHeight,
    layers,
    addImageLayer,
    convertSelectedToSmartObject,
    placeLinkedSmartObject,
    updateBrushSettings,
    addVideoLayer,
    artboards,
    backgroundColor,
  } = useEditorStore();
  const abrInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const [samples, setSamples] = useState<SampleImage[]>([]);
  useEffect(() => {
    void loadSampleImages().then(setSamples);
  }, []);

  const importAbr = async (file: File | undefined) => {
    if (!file) return;
    try {
      const res = await importAbrFile(file);
      if (res.textureSrc) updateBrushSettings({ textureSrc: res.textureSrc });
      notify.success(
        res.estimated ? `Parsed ~${res.tips} tips (estimate)` : `Parsed ${res.tips} tips`,
        res.textureSrc ? 'First tip stored as brush texture' : undefined
      );
    } catch (err) {
      notify.error('Brush import failed', err instanceof Error ? err.message : undefined);
    }
    onClose();
  };

  const pasteFromClipboard = async (asSmartObject = false) => {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith('image/'));
        if (!type) continue;
        const blob = await item.getType(type);
        const url = URL.createObjectURL(blob);
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('decode failed'));
          img.src = url;
        });
        addImageLayer(url, 'Pasted image', img.naturalWidth, img.naturalHeight);
        if (asSmartObject) convertSelectedToSmartObject();
        onClose();
        return;
      }
    } catch {
      /* permission denied or empty */
    }
  };

  return (
    <MenuPanel onClose={onClose}>
      <Item onClick={() => { setNewCanvasModalOpen(true); onClose(); }} hint="⌘N">
        <FilePlus size={13} /> New…
      </Item>
      <Item onClick={onPlaceImage} hint="⌘O">
        <FolderOpen size={13} /> Place Image / Lottie…
      </Item>
      <Item onClick={onOpenPsd}>
        <FileImage size={13} /> Open PSD…
      </Item>
      <Item
        onClick={() => {
          setStockModalOpen(true);
          onClose();
        }}
      >
        <Images size={13} /> Stock & CC Photos…
      </Item>
      <Item
        onClick={() => {
          setIconifyModalOpen(true);
          onClose();
        }}
      >
        <Shapes size={13} /> Iconify Icons…
      </Item>
      <Item onClick={() => { void pasteFromClipboard(false); }} hint="⌘V">
        <ClipboardPaste size={13} /> Paste Image…
      </Item>
      <Item onClick={() => { void pasteFromClipboard(true); }}>
        <Layers size={13} /> Paste as Smart Object
      </Item>
      <Item
        disabled={!layers.some((l) => l.type === 'image' && l.smartObject)}
        onClick={() => {
          placeLinkedSmartObject();
          onClose();
        }}
      >
        <Link2 size={13} /> Place Linked Instance
      </Item>
      <Item onClick={() => abrInputRef.current?.click()}>
        <Brush size={13} /> Import Brushes (.abr)…
      </Item>
      <input
        ref={abrInputRef}
        type="file"
        accept=".abr"
        className="hidden"
        onChange={(e) => {
          void importAbr(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <Item onClick={() => videoInputRef.current?.click()}>
        <Film size={13} /> Open / Place Video…
      </Item>
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          void addVideoLayer(file)
            .then(() => notify.success('Video layer added'))
            .catch((err) =>
              notify.error('Video failed', err instanceof Error ? err.message : undefined)
            );
          onClose();
        }}
      />
      <Item onClick={onOpenProject}>
        <FolderOpen size={13} /> Open Project…
      </Item>
      <Item
        onClick={() => {
          onRename();
          onClose();
        }}
      >
        <Pencil size={13} /> Rename Project…
      </Item>
      <Item
        onClick={() => {
          saveProject();
          notify.success('Project saved');
          onClose();
        }}
        hint="⌘S"
      >
        <Save size={13} /> Save Project
      </Item>
      <Item
        onClick={async () => {
          try {
            await saveProjectToCloud();
            notify.success('Saved to cloud');
          } catch (err) {
            notify.error(
              'Cloud save failed',
              err instanceof Error ? err.message : 'Is the API running?'
            );
          }
          onClose();
        }}
        hint="⌘⇧S"
      >
        <Cloud size={13} /> Save to Cloud
      </Item>
      <Item
        disabled={!cloudProjectId}
        onClick={() => {
          setVersionHistoryModalOpen(true);
          onClose();
        }}
      >
        <History size={13} /> Cloud Revisions…
      </Item>
      <Item
        disabled={!cloudProjectId}
        onClick={async () => {
          const link = shareCloudProjectLink();
          if (link) {
            try {
              await navigator.clipboard.writeText(link);
              notify.success('Share link copied');
            } catch {
              window.prompt('Copy share link', link);
              notify.info('Copy the share link', link);
            }
          } else {
            notify.error('No cloud project', 'Save to Cloud first');
          }
          onClose();
        }}
      >
        <Link2 size={13} /> Copy Share Link
      </Item>
      <div className="px-3 pb-1 text-[10px] leading-snug text-[var(--text-faint)]">
        Needs the API running · toasts appear bottom-right
      </div>
      <Sep />
      <Label>Cloud projects</Label>
      {cloudProjects.length === 0 ? (
        <div className="px-3 py-1.5 text-[11px] text-[var(--text-faint)]">
          Nothing in the cloud yet — use Save to Cloud, or start the API if it’s offline.
        </div>
      ) : (
        cloudProjects.slice(0, 8).map((p) => (
          <Item
            key={p.id}
            onClick={async () => {
              try {
                await loadProjectFromCloud(p.id);
                notify.success('Opened from cloud', p.title);
              } catch (err) {
                notify.error(
                  'Could not open cloud project',
                  err instanceof Error ? err.message : p.title
                );
              }
              onClose();
            }}
          >
            <Cloud size={13} /> {p.title}
          </Item>
        ))
      )}
      <Sep />
      <Label>Samples</Label>
      {samples.map((s) => (
        <Item key={s.id} onClick={() => onLoadSample(s.id)}>
          <ImageIcon size={13} /> {s.name}
        </Item>
      ))}
      <Sep />
      <Item onClick={() => { setExportModalOpen(true); onClose(); }} hint="⌘E">
        <Download size={13} /> Export As…
      </Item>
      <Item
        disabled={!layers.some((l) => l.type === 'image')}
        onClick={async () => {
          try {
            const blob = await exportPsdPartial({
              title: projectTitle || 'Untitled plate',
              width: canvasWidth,
              height: canvasHeight,
              layers,
            });
            downloadPsdBlob(blob, `${(projectTitle || 'artwork').replace(/\s+/g, '-')}.psd`);
          } catch {
            /* ignore */
          }
          onClose();
        }}
      >
        <FileImage size={13} /> Export PSD…
      </Item>
      <Item
        disabled={artboards.length === 0}
        onClick={async () => {
          try {
            await downloadArtboardsZip(
              { artboards, canvasWidth, canvasHeight, backgroundColor },
              `${(projectTitle || 'artboards').replace(/\s+/g, '-')}-artboards.zip`
            );
            notify.success('Artboards exported', `${artboards.length} × @1x + @2x PNG`);
          } catch (err) {
            notify.error('Artboard export failed', err instanceof Error ? err.message : undefined);
          }
          onClose();
        }}
      >
        <Download size={13} /> Export Artboards…
      </Item>
    </MenuPanel>
  );
};
