import { useEditorStore } from '../store/editorStore';
import { notify } from './notify';

export async function copySelectedLayerImage() {
  const s = useEditorStore.getState();
  const layer = s.layers.find((l) => l.id === s.selectedLayerId);
  if (!layer || layer.type !== 'image') {
    notify.error('Select an image layer to copy');
    return false;
  }
  try {
    const res = await fetch(layer.src);
    const blob = await res.blob();
    await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })]);
    notify.success('Layer copied');
    return true;
  } catch {
    notify.error('Copy failed — clipboard permission needed');
    return false;
  }
}

export async function cutSelectedLayer() {
  const s = useEditorStore.getState();
  const layer = s.layers.find((l) => l.id === s.selectedLayerId);
  if (!layer) return;
  if (layer.type === 'image') {
    const ok = await copySelectedLayerImage();
    if (!ok) return;
  }
  useEditorStore.getState().removeLayer(layer.id);
}

export async function pasteImageFromClipboard() {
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
      useEditorStore
        .getState()
        .addImageLayer(url, 'Pasted image', img.naturalWidth, img.naturalHeight);
      return;
    }
    notify.error('Clipboard has no image');
  } catch {
    notify.error('Clipboard paste needs permission — use File → Paste');
  }
}
