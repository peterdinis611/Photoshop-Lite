import { useMemo, type RefObject } from 'react';
import {
  useHotkeys,
  type RegisterableHotkey,
  type UseHotkeyDefinition,
} from '@tanstack/react-hotkeys';
import { useEditorStore } from '../store/editorStore';
import { clearImageSelection } from '../utils/maskHelpers';
import { markOnboardingComplete } from '../components/onboarding/onboardingSteps';
import type { ToolType } from '../types/editor';
import { notify } from '../utils/notify';

type FitFn = () => void;

/**
 * Photoshop-style editor shortcuts powered by TanStack Hotkeys.
 */
export function useEditorHotkeys(options: {
  canvasContainerRef: RefObject<HTMLDivElement | null>;
  onFitToScreen: FitFn;
}) {
  const { canvasContainerRef, onFitToScreen } = options;

  const defs = useMemo<UseHotkeyDefinition[]>(() => {
    const tool = (hotkey: RegisterableHotkey, id: ToolType, name: string): UseHotkeyDefinition => ({
      hotkey,
      callback: () => useEditorStore.getState().setActiveTool(id),
      options: { meta: { name, group: 'Tools', description: `Activate ${name}` } },
    });

    return [
      // ── File / document ─────────────────────────────────────────
      {
        hotkey: 'Mod+S',
        callback: () => useEditorStore.getState().saveProject(),
        options: { meta: { name: 'Save Project', group: 'File' } },
      },
      {
        hotkey: 'Mod+Shift+S',
        callback: () => {
          void useEditorStore.getState().saveProjectToCloud();
        },
        options: { meta: { name: 'Save to Cloud', group: 'File' } },
      },
      {
        hotkey: 'Mod+E',
        callback: () => useEditorStore.getState().setExportModalOpen(true),
        options: { meta: { name: 'Export', group: 'File' } },
      },
      {
        hotkey: 'Mod+N',
        callback: () => useEditorStore.getState().setNewCanvasModalOpen(true),
        options: { meta: { name: 'New Document', group: 'File' } },
      },
      {
        hotkey: 'Mod+O',
        callback: () => useEditorStore.getState().requestPlaceImage(),
        options: { meta: { name: 'Place Image / Lottie', group: 'File' } },
      },
      {
        hotkey: 'Mod+V',
        callback: () => {
          void pasteImageFromClipboard();
        },
        options: { meta: { name: 'Paste Image', group: 'File' } },
      },
      {
        hotkey: 'Mod+,',
        callback: () => useEditorStore.getState().setSettingsModalOpen(true),
        options: { meta: { name: 'Settings', group: 'File' } },
      },
      {
        hotkey: 'Mod+/',
        callback: () => useEditorStore.getState().setShortcutsModalOpen(true),
        options: { meta: { name: 'Keyboard Shortcuts', group: 'Help' } },
      },
      {
        hotkey: 'Shift+/',
        callback: () => useEditorStore.getState().setShortcutsModalOpen(true),
        options: {
          meta: { name: 'Keyboard Shortcuts (?)', group: 'Help' },
          conflictBehavior: 'allow',
        },
      },
      {
        hotkey: 'Mod+Shift+/',
        callback: () => useEditorStore.getState().setOnboardingOpen(true),
        options: { meta: { name: 'Product Tour', group: 'Help' } },
      },

      // ── History ─────────────────────────────────────────────────
      {
        hotkey: 'Mod+Z',
        callback: () => useEditorStore.getState().undo(),
        options: { meta: { name: 'Undo', group: 'Edit' } },
      },
      {
        hotkey: 'Mod+Shift+Z',
        callback: () => useEditorStore.getState().redo(),
        options: { meta: { name: 'Redo', group: 'Edit' } },
      },
      {
        hotkey: 'Mod+Y',
        callback: () => useEditorStore.getState().redo(),
        options: { meta: { name: 'Redo (Alt)', group: 'Edit' } },
      },
      {
        // Photoshop: Cmd+J = New Layer via Copy (duplicate)
        hotkey: 'Mod+J',
        callback: () => {
          const { selectedLayerId, duplicateLayer } = useEditorStore.getState();
          if (selectedLayerId) duplicateLayer(selectedLayerId);
        },
        options: { meta: { name: 'Duplicate Layer', group: 'Edit' } },
      },
      {
        hotkey: 'Shift+F5',
        callback: () => {
          const s = useEditorStore.getState();
          if (s.selectedLayerId) s.setFillModalOpen(true);
        },
        options: { meta: { name: 'Fill…', group: 'Edit' } },
      },
      {
        // Photoshop: Option+Delete = fill with foreground
        hotkey: 'Alt+Backspace',
        callback: () => {
          void fillWithColor('foreground');
        },
        options: { meta: { name: 'Fill with Foreground', group: 'Edit' } },
      },
      {
        // Photoshop: Cmd+Delete = fill with background
        hotkey: 'Mod+Backspace',
        callback: () => {
          void fillWithColor('background');
        },
        options: { meta: { name: 'Fill with Background', group: 'Edit' } },
      },
      {
        hotkey: 'Mod+C',
        callback: () => {
          void copySelectedLayerImage();
        },
        options: { meta: { name: 'Copy Layer Image', group: 'Edit' } },
      },
      {
        hotkey: 'Mod+X',
        callback: () => {
          void cutSelectedLayer();
        },
        options: { meta: { name: 'Cut Layer', group: 'Edit' } },
      },
      {
        hotkey: 'Mod+Shift+N',
        callback: () => addBlankLayer(),
        options: { meta: { name: 'New Blank Layer', group: 'Edit' } },
      },
      {
        hotkey: 'Mod+Alt+ArrowRight',
        callback: () => rotateSelectedLayer(90),
        options: { meta: { name: 'Rotate 90° CW', group: 'Edit' } },
      },
      {
        hotkey: 'Mod+Alt+ArrowLeft',
        callback: () => rotateSelectedLayer(-90),
        options: { meta: { name: 'Rotate 90° CCW', group: 'Edit' } },
      },

      // ── View ────────────────────────────────────────────────────
      {
        hotkey: 'Mod+0',
        callback: () => onFitToScreen(),
        options: { meta: { name: 'Fit to Screen', group: 'View' } },
      },
      {
        hotkey: 'Mod+1',
        callback: () => useEditorStore.getState().setZoom(1),
        options: { meta: { name: 'Actual Size (100%)', group: 'View' } },
      },
      {
        hotkey: 'Mod+=',
        callback: () =>
          useEditorStore.getState().setZoom((z) => Math.min(8, Number((z * 1.25).toFixed(3)))),
        options: { meta: { name: 'Zoom In', group: 'View' } },
      },
      {
        hotkey: 'Mod+-',
        callback: () =>
          useEditorStore.getState().setZoom((z) => Math.max(0.1, Number((z / 1.25).toFixed(3)))),
        options: { meta: { name: 'Zoom Out', group: 'View' } },
      },
      {
        hotkey: "Mod+'",
        callback: () => useEditorStore.getState().toggleGrid(),
        options: { meta: { name: 'Toggle Grid', group: 'View' } },
      },
      {
        hotkey: 'Mod+;',
        callback: () => useEditorStore.getState().toggleRulers(),
        options: { meta: { name: 'Toggle Rulers', group: 'View' } },
      },
      {
        // Photoshop alias for rulers
        hotkey: 'Mod+R',
        callback: () => useEditorStore.getState().toggleRulers(),
        options: {
          meta: { name: 'Toggle Rulers (Alt)', group: 'View' },
          conflictBehavior: 'allow',
        },
      },
      {
        hotkey: '\\',
        callback: () => {
          const s = useEditorStore.getState();
          s.setBeforeAfterOpen(!s.isBeforeAfterOpen);
        },
        options: { meta: { name: 'Before / After', group: 'View' } },
      },
      {
        hotkey: 'F',
        callback: () => {
          const s = useEditorStore.getState();
          s.setBeforeAfterOpen(!s.isBeforeAfterOpen);
        },
        options: {
          meta: { name: 'Before / After (Alt)', group: 'View' },
          conflictBehavior: 'allow',
        },
      },
      {
        // Photoshop: Tab hides panels
        hotkey: 'Tab',
        callback: () => useEditorStore.getState().requestToggleSidebar(),
        options: { meta: { name: 'Toggle Sidebar', group: 'View' } },
      },
      {
        hotkey: 'Mod+2',
        callback: () => useEditorStore.getState().setZoom(2),
        options: { meta: { name: 'Zoom 200%', group: 'View' } },
      },
      {
        hotkey: 'Mod+Alt+;',
        callback: () => useEditorStore.getState().clearGuides(),
        options: { meta: { name: 'Clear Guides', group: 'View' } },
      },
      {
        hotkey: 'Mod+Shift+;',
        callback: () => {
          const s = useEditorStore.getState();
          s.setSnapToGuides(!s.snapToGuides);
        },
        options: { meta: { name: 'Snap to Guides', group: 'View' } },
      },
      {
        hotkey: 'Mod+Alt+I',
        callback: () => useEditorStore.getState().setImageSizeModalOpen(true),
        options: { meta: { name: 'Image Size…', group: 'Image' } },
      },
      {
        hotkey: 'Mod+Alt+C',
        callback: () => useEditorStore.getState().setNewCanvasModalOpen(true),
        options: { meta: { name: 'Canvas Size…', group: 'Image' } },
      },

      // ── Selection ───────────────────────────────────────────────
      {
        // Photoshop: Cmd+A = Select All
        hotkey: 'Mod+A',
        callback: () => selectAll(),
        options: { meta: { name: 'Select All', group: 'Select' } },
      },
      {
        // Photoshop: Cmd+D = Deselect (was incorrectly Duplicate)
        hotkey: 'Mod+D',
        callback: () => deselectAll(),
        options: { meta: { name: 'Deselect', group: 'Select' } },
      },
      {
        // Photoshop: Cmd+Shift+I = Invert Selection
        hotkey: 'Mod+Shift+I',
        callback: () => {
          const s = useEditorStore.getState();
          if (s.marqueeSelection) void s.modifyMarqueeSelection('invert');
        },
        options: { meta: { name: 'Invert Selection', group: 'Select' } },
      },
      {
        // Photoshop: Shift+F6 = Feather
        hotkey: 'Shift+F6',
        callback: () => {
          const s = useEditorStore.getState();
          if (s.marqueeSelection) void s.modifyMarqueeSelection('feather', 8);
        },
        options: { meta: { name: 'Feather Selection', group: 'Select' } },
      },
      {
        hotkey: 'Mod+Alt+ArrowUp',
        callback: () => {
          const s = useEditorStore.getState();
          if (s.marqueeSelection) void s.modifyMarqueeSelection('expand', 4);
        },
        options: { meta: { name: 'Expand Selection', group: 'Select' } },
      },
      {
        hotkey: 'Mod+Alt+ArrowDown',
        callback: () => {
          const s = useEditorStore.getState();
          if (s.marqueeSelection) void s.modifyMarqueeSelection('contract', 4);
        },
        options: { meta: { name: 'Contract Selection', group: 'Select' } },
      },
      {
        hotkey: 'Mod+Alt+R',
        callback: () => useEditorStore.getState().setSelectAndMaskModalOpen(true),
        options: { meta: { name: 'Select and Mask…', group: 'Select' } },
      },
      {
        hotkey: 'Mod+Alt+Shift+C',
        callback: () => useEditorStore.getState().setColorRangeModalOpen(true),
        options: { meta: { name: 'Color Range…', group: 'Select' } },
      },
      {
        hotkey: 'Mod+Enter',
        callback: () => useEditorStore.getState().pathToSelection(),
        options: { meta: { name: 'Path to Selection', group: 'Select' } },
      },
      {
        hotkey: 'Mod+Shift+Enter',
        callback: () => useEditorStore.getState().strokePathAsDrawing(),
        options: { meta: { name: 'Stroke Path', group: 'Select' } },
      },
      {
        hotkey: 'Mod+Alt+Shift+S',
        callback: () => {
          void useEditorStore.getState().saveSelectionAsChannel();
        },
        options: { meta: { name: 'Save Selection', group: 'Select' } },
      },
      {
        hotkey: 'Escape',
        callback: () => {
          const s = useEditorStore.getState();
          if (s.isOnboardingOpen) {
            markOnboardingComplete();
            s.setOnboardingOpen(false);
            return;
          }
          if (s.cropSettings.active) {
            s.cancelCrop();
            return;
          }
          if (s.marqueeSelection) {
            s.setMarqueeSelection(null);
            return;
          }
          s.selectLayer(null);
          s.setShortcutsModalOpen(false);
        },
        options: { meta: { name: 'Clear Selection / Close', group: 'Select' }, requireReset: true },
      },
      {
        hotkey: 'Enter',
        callback: () => {
          const s = useEditorStore.getState();
          if (s.cropSettings.active) {
            void s.applyCrop();
          }
        },
        options: { meta: { name: 'Apply Crop', group: 'Image' } },
      },
      {
        hotkey: 'Delete',
        callback: () => clearOrDelete(),
        options: { meta: { name: 'Delete / Clear', group: 'Edit' } },
      },
      {
        hotkey: 'Backspace',
        callback: () => clearOrDelete(),
        options: { meta: { name: 'Delete / Clear', group: 'Edit' } },
      },

      // ── Layers ──────────────────────────────────────────────────
      {
        hotkey: 'Mod+G',
        callback: () => useEditorStore.getState().createGroupFromSelection(),
        options: { meta: { name: 'Group Layers', group: 'Layer' } },
      },
      {
        hotkey: 'Mod+Shift+G',
        callback: () => useEditorStore.getState().ungroupLayer(),
        options: { meta: { name: 'Ungroup', group: 'Layer' } },
      },
      {
        hotkey: 'Mod+Shift+E',
        callback: () => {
          void useEditorStore.getState().flattenVisibleLayers();
        },
        options: { meta: { name: 'Flatten Image', group: 'Layer' } },
      },
      {
        hotkey: 'Mod+Alt+E',
        callback: () => {
          void useEditorStore.getState().mergeDownLayer();
        },
        options: { meta: { name: 'Merge Down', group: 'Layer' } },
      },
      {
        // Photoshop: Cmd+Alt+G = Create/Release Clipping Mask
        hotkey: 'Mod+Alt+G',
        callback: () => toggleClippingMask(),
        options: { meta: { name: 'Clipping Mask', group: 'Layer' } },
      },
      {
        hotkey: 'Mod+]',
        callback: () => moveSelectedLayer(1),
        options: { meta: { name: 'Bring Forward', group: 'Layer' } },
      },
      {
        hotkey: 'Mod+[',
        callback: () => moveSelectedLayer(-1),
        options: { meta: { name: 'Send Backward', group: 'Layer' } },
      },
      {
        hotkey: 'Mod+Shift+]',
        callback: () => moveSelectedLayer('front'),
        options: { meta: { name: 'Bring to Front', group: 'Layer' } },
      },
      {
        hotkey: 'Mod+Shift+[',
        callback: () => moveSelectedLayer('back'),
        options: { meta: { name: 'Send to Back', group: 'Layer' } },
      },
      {
        // Photoshop: Alt+] / Alt+[ cycle layers
        hotkey: 'Alt+]',
        callback: () => cycleLayer(1),
        options: { meta: { name: 'Select Layer Above', group: 'Layer' } },
      },
      {
        hotkey: 'Alt+[',
        callback: () => cycleLayer(-1),
        options: { meta: { name: 'Select Layer Below', group: 'Layer' } },
      },
      {
        hotkey: 'ArrowUp',
        callback: () => useEditorStore.getState().nudgeSelectedLayer(0, -1),
        options: { meta: { name: 'Nudge Up', group: 'Layer' } },
      },
      {
        hotkey: 'ArrowDown',
        callback: () => useEditorStore.getState().nudgeSelectedLayer(0, 1),
        options: { meta: { name: 'Nudge Down', group: 'Layer' } },
      },
      {
        hotkey: 'ArrowLeft',
        callback: () => useEditorStore.getState().nudgeSelectedLayer(-1, 0),
        options: { meta: { name: 'Nudge Left', group: 'Layer' } },
      },
      {
        hotkey: 'ArrowRight',
        callback: () => useEditorStore.getState().nudgeSelectedLayer(1, 0),
        options: { meta: { name: 'Nudge Right', group: 'Layer' } },
      },
      {
        hotkey: 'Shift+ArrowUp',
        callback: () => useEditorStore.getState().nudgeSelectedLayer(0, -10),
        options: { meta: { name: 'Nudge Up 10px', group: 'Layer' } },
      },
      {
        hotkey: 'Shift+ArrowDown',
        callback: () => useEditorStore.getState().nudgeSelectedLayer(0, 10),
        options: { meta: { name: 'Nudge Down 10px', group: 'Layer' } },
      },
      {
        hotkey: 'Shift+ArrowLeft',
        callback: () => useEditorStore.getState().nudgeSelectedLayer(-10, 0),
        options: { meta: { name: 'Nudge Left 10px', group: 'Layer' } },
      },
      {
        hotkey: 'Shift+ArrowRight',
        callback: () => useEditorStore.getState().nudgeSelectedLayer(10, 0),
        options: { meta: { name: 'Nudge Right 10px', group: 'Layer' } },
      },
      {
        hotkey: 'Mod+Shift+H',
        callback: () => {
          const { selectedLayerId, layers, updateLayer } = useEditorStore.getState();
          const layer = layers.find((l) => l.id === selectedLayerId);
          if (layer && 'scaleX' in layer) {
            updateLayer(layer.id, { scaleX: -((layer as { scaleX: number }).scaleX) });
          }
        },
        options: { meta: { name: 'Flip Horizontal', group: 'Layer' } },
      },
      {
        hotkey: 'Mod+Shift+V',
        callback: () => {
          const { selectedLayerId, layers, updateLayer } = useEditorStore.getState();
          const layer = layers.find((l) => l.id === selectedLayerId);
          if (layer && 'scaleY' in layer) {
            updateLayer(layer.id, { scaleY: -((layer as { scaleY: number }).scaleY) });
          }
        },
        options: { meta: { name: 'Flip Vertical', group: 'Layer' } },
      },
      {
        hotkey: 'Mod+Shift+L',
        callback: () => {
          const { selectedLayerId, toggleLayerLock } = useEditorStore.getState();
          if (selectedLayerId) toggleLayerLock(selectedLayerId);
        },
        options: { meta: { name: 'Toggle Layer Lock', group: 'Layer' } },
      },
      {
        hotkey: 'Mod+Shift+[Period]',
        callback: () => {
          const { selectedLayerId, toggleLayerVisibility } = useEditorStore.getState();
          if (selectedLayerId) toggleLayerVisibility(selectedLayerId);
        },
        options: { meta: { name: 'Toggle Layer Visibility', group: 'Layer' } },
      },
      {
        hotkey: 'Mod+Alt+M',
        callback: () => {
          const { selectedLayerId, toggleLayerMask } = useEditorStore.getState();
          if (selectedLayerId) toggleLayerMask(selectedLayerId);
        },
        options: { meta: { name: 'Add / Remove Layer Mask', group: 'Layer' } },
      },
      {
        hotkey: 'Mod+Shift+O',
        callback: () => useEditorStore.getState().convertSelectedToSmartObject(),
        options: { meta: { name: 'Convert to Smart Object', group: 'Layer' } },
      },
      {
        hotkey: 'Mod+Shift+A',
        callback: () => {
          useEditorStore.getState().addTextLayer();
          useEditorStore.getState().setActiveTool('text');
        },
        options: { meta: { name: 'New Text Layer', group: 'Layer' } },
      },
      {
        hotkey: 'Mod+Shift+U',
        callback: () => useEditorStore.getState().addShapeLayer('rectangle'),
        options: { meta: { name: 'New Shape Layer', group: 'Layer' } },
      },
      // Opacity: Photoshop digit keys (0 = 100%, 1 = 10% … 9 = 90%)
      ...(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const).map(
        (digit): UseHotkeyDefinition => ({
          hotkey: digit,
          callback: () => setLayerOpacityFromDigit(digit),
          options: {
            meta: {
              name: digit === '0' ? 'Opacity 100%' : `Opacity ${digit}0%`,
              group: 'Layer',
            },
          },
        })
      ),

      // ── Adjustments (Photoshop classics) ────────────────────────
      {
        hotkey: 'Mod+L',
        callback: () => useEditorStore.getState().addAdjustmentLayer('levels'),
        options: { meta: { name: 'Levels', group: 'Adjust' } },
      },
      {
        hotkey: 'Mod+M',
        callback: () => useEditorStore.getState().addAdjustmentLayer('curves'),
        options: { meta: { name: 'Curves', group: 'Adjust' } },
      },
      {
        hotkey: 'Mod+U',
        callback: () => useEditorStore.getState().addAdjustmentLayer('hueSaturation'),
        options: { meta: { name: 'Hue / Saturation', group: 'Adjust' } },
      },
      {
        hotkey: 'Mod+I',
        callback: () => useEditorStore.getState().addAdjustmentLayer('invert'),
        options: { meta: { name: 'Invert', group: 'Adjust' } },
      },
      {
        hotkey: 'Mod+Shift+B',
        callback: () => useEditorStore.getState().addAdjustmentLayer('grayscale'),
        options: { meta: { name: 'Black & White', group: 'Adjust' } },
      },
      {
        hotkey: 'Mod+B',
        callback: () => useEditorStore.getState().addAdjustmentLayer('brightness'),
        options: { meta: { name: 'Brightness / Contrast', group: 'Adjust' } },
      },

      // ── Brush / colors ──────────────────────────────────────────
      {
        hotkey: 'X',
        callback: () => useEditorStore.getState().swapBrushColors(),
        options: { meta: { name: 'Swap Colors', group: 'Brush' } },
      },
      {
        hotkey: 'D',
        callback: () => useEditorStore.getState().resetBrushColors(),
        options: { meta: { name: 'Default Colors', group: 'Brush' } },
      },
      {
        hotkey: '[',
        callback: () => {
          const { brushSettings, updateBrushSettings } = useEditorStore.getState();
          updateBrushSettings({ size: Math.max(1, brushSettings.size - 4) });
        },
        options: { meta: { name: 'Brush Size −', group: 'Brush' } },
      },
      {
        hotkey: ']',
        callback: () => {
          const { brushSettings, updateBrushSettings } = useEditorStore.getState();
          updateBrushSettings({ size: Math.min(300, brushSettings.size + 4) });
        },
        options: { meta: { name: 'Brush Size +', group: 'Brush' } },
      },
      {
        hotkey: 'Shift+[',
        callback: () => {
          const { brushSettings, updateBrushSettings } = useEditorStore.getState();
          updateBrushSettings({
            hardness: Math.max(0, Number((brushSettings.hardness - 0.1).toFixed(2))),
          });
        },
        options: { meta: { name: 'Hardness −', group: 'Brush' } },
      },
      {
        hotkey: 'Shift+]',
        callback: () => {
          const { brushSettings, updateBrushSettings } = useEditorStore.getState();
          updateBrushSettings({
            hardness: Math.min(1, Number((brushSettings.hardness + 0.1).toFixed(2))),
          });
        },
        options: { meta: { name: 'Hardness +', group: 'Brush' } },
      },

      // ── Tools ───────────────────────────────────────────────────
      tool('V', 'select', 'Move'),
      tool('M', 'marquee', 'Marquee'),
      {
        // Photoshop: Shift+M cycles marquee shapes
        hotkey: 'Shift+M',
        callback: () => {
          const s = useEditorStore.getState();
          s.setActiveTool('marquee');
          s.setMarqueeMode(s.marqueeMode === 'rect' ? 'ellipse' : 'rect');
        },
        options: { meta: { name: 'Cycle Marquee', group: 'Tools' } },
      },
      tool('L', 'lasso', 'Lasso'),
      tool('W', 'wand', 'Magic Wand'),
      tool('C', 'crop', 'Crop'),
      tool('B', 'brush', 'Brush'),
      tool('E', 'eraser', 'Eraser'),
      tool('G', 'fill', 'Paint Bucket'),
      tool('R', 'blur', 'Blur'),
      {
        hotkey: 'Shift+R',
        callback: () => useEditorStore.getState().setActiveTool('refineBrush'),
        options: { meta: { name: 'Refine Edge', group: 'Tools' } },
      },
      tool('Shift+G', 'gradient', 'Gradient'),
      tool('O', 'dodge', 'Dodge'),
      tool('Shift+O', 'burn', 'Burn'),
      tool('Shift+S', 'sharpenTool', 'Sharpen'),
      tool('Shift+L', 'polyLasso', 'Polygonal Lasso'),
      {
        hotkey: 'Shift+P',
        callback: () => useEditorStore.getState().setActiveTool('magneticLasso'),
        options: { meta: { name: 'Magnetic Lasso', group: 'Tools' } },
      },
      tool('Shift+W', 'quickSelect', 'Quick Selection'),
      {
        hotkey: 'Mod+Alt+S',
        callback: () => useEditorStore.getState().setActiveTool('subjectSelect'),
        options: { meta: { name: 'Select Subject', group: 'Tools' } },
      },
      {
        hotkey: 'Mod+Alt+O',
        callback: () => useEditorStore.getState().setActiveTool('objectSelect'),
        options: { meta: { name: 'Object Select', group: 'Tools' } },
      },
      tool('Shift+J', 'healing', 'Healing Brush'),
      {
        hotkey: 'Shift+Y',
        callback: () => useEditorStore.getState().setActiveTool('patch'),
        options: { meta: { name: 'Patch Tool', group: 'Tools' } },
      },
      tool('Shift+X', 'liquify', 'Liquify'),
      tool('Shift+T', 'transform', 'Transform'),
      // Photoshop: Cmd+T = Free Transform
      {
        hotkey: 'Mod+T',
        callback: () => useEditorStore.getState().setActiveTool('transform'),
        options: { meta: { name: 'Free Transform', group: 'Tools' } },
      },
      tool('J', 'spotHealing', 'Spot Healing'),
      tool('S', 'clone', 'Clone Stamp'),
      tool('I', 'eyedropper', 'Eyedropper'),
      tool('T', 'text', 'Type'),
      tool('P', 'pen', 'Pen'),
      tool('U', 'shape', 'Shape'),
      {
        hotkey: 'Shift+1',
        callback: () => {
          const s = useEditorStore.getState();
          s.setActiveTool('shape');
          s.setActiveShapeType('rectangle');
        },
        options: { meta: { name: 'Rectangle Shape', group: 'Tools' } },
      },
      {
        hotkey: 'Shift+2',
        callback: () => {
          const s = useEditorStore.getState();
          s.setActiveTool('shape');
          s.setActiveShapeType('ellipse');
        },
        options: { meta: { name: 'Ellipse Shape', group: 'Tools' } },
      },
      tool('H', 'hand', 'Hand'),
      tool('Z', 'zoom', 'Zoom'),
      tool('Y', 'historyBrush', 'History Brush'),
      tool('Shift+U', 'smudge', 'Smudge'),
      tool('Shift+B', 'mixer', 'Mixer Brush'),
      {
        hotkey: 'Mod+Shift+K',
        callback: () => useEditorStore.getState().setStockModalOpen(true),
        options: { meta: { name: 'Stock & CC Photos', group: 'File' } },
      },
    ];
    // canvasContainerRef reserved for future target-scoped zoom
    void canvasContainerRef;
  }, [canvasContainerRef, onFitToScreen]);

  useHotkeys(defs, { conflictBehavior: 'allow' });
}

function selectAll() {
  const { canvasWidth, canvasHeight, setMarqueeSelection } = useEditorStore.getState();
  setMarqueeSelection({
    x: 0,
    y: 0,
    width: canvasWidth,
    height: canvasHeight,
    mode: 'rect',
  });
}

function deselectAll() {
  const s = useEditorStore.getState();
  s.setMarqueeSelection(null);
}

function moveSelectedLayer(delta: number | 'front' | 'back') {
  const { layers, selectedLayerId, reorderLayers } = useEditorStore.getState();
  if (!selectedLayerId) return;
  const from = layers.findIndex((l) => l.id === selectedLayerId);
  if (from < 0) return;
  let to: number;
  if (delta === 'front') to = layers.length - 1;
  else if (delta === 'back') to = 0;
  else to = from + delta;
  if (to < 0 || to >= layers.length || to === from) return;
  reorderLayers(from, to);
}

function cycleLayer(dir: 1 | -1) {
  const { layers, selectedLayerId, selectLayer } = useEditorStore.getState();
  if (layers.length === 0) return;
  const idx = layers.findIndex((l) => l.id === selectedLayerId);
  const next =
    idx < 0
      ? dir > 0
        ? layers.length - 1
        : 0
      : (idx + dir + layers.length) % layers.length;
  selectLayer(layers[next].id);
}

function toggleClippingMask() {
  const { layers, selectedLayerId, setClippingMask, removeClippingMask } =
    useEditorStore.getState();
  if (!selectedLayerId) return;
  const idx = layers.findIndex((l) => l.id === selectedLayerId);
  if (idx <= 0) return;
  const layer = layers[idx];
  if (layer.clippingMaskToId) {
    removeClippingMask(layer.id);
  } else {
    setClippingMask(layer.id, layers[idx - 1].id);
  }
}

function setLayerOpacityFromDigit(digit: string) {
  const { selectedLayerId, setLayerOpacity, activeTool } = useEditorStore.getState();
  // Don't steal digits while typing text
  if (activeTool === 'text') return;
  if (!selectedLayerId) return;
  const n = Number(digit);
  const opacity = n === 0 ? 1 : n / 10;
  setLayerOpacity(selectedLayerId, opacity);
}

function rotateSelectedLayer(delta: number) {
  const { selectedLayerId, layers, updateLayer, commitHistory } = useEditorStore.getState();
  const layer = layers.find((l) => l.id === selectedLayerId);
  if (!layer || !('rotation' in layer)) return;
  commitHistory(`Rotate ${delta > 0 ? 'CW' : 'CCW'}`);
  updateLayer(layer.id, {
    rotation: ((((layer as { rotation?: number }).rotation ?? 0) + delta) % 360 + 360) % 360,
  });
}

function addBlankLayer() {
  const { canvasWidth, canvasHeight, addImageLayer, commitHistory } = useEditorStore.getState();
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, canvasWidth);
  canvas.height = Math.max(1, canvasHeight);
  const src = canvas.toDataURL('image/png');
  commitHistory('New Blank Layer');
  addImageLayer(src, 'Layer', canvas.width, canvas.height);
}

async function fillWithColor(which: 'foreground' | 'background') {
  const s = useEditorStore.getState();
  const layer = s.layers.find((l) => l.id === s.selectedLayerId);
  if (!layer || layer.type !== 'image') {
    notify.error('Select an image layer to fill');
    return;
  }
  const color = which === 'foreground' ? s.brushSettings.color : s.secondaryColor;
  const rect = s.marqueeSelection
    ? {
        x: s.marqueeSelection.x - layer.x,
        y: s.marqueeSelection.y - layer.y,
        width: s.marqueeSelection.width,
        height: s.marqueeSelection.height,
      }
    : { x: 0, y: 0, width: layer.width, height: layer.height };

  try {
    const { fillImageRect } = await import('@photoshop-lite/editor-core');
    s.commitHistory(which === 'foreground' ? 'Fill Foreground' : 'Fill Background');
    const next = await fillImageRect(layer.src, rect, color, 1);
    s.updateLayer(layer.id, { src: next });
  } catch (err) {
    notify.error('Fill failed', err instanceof Error ? err.message : undefined);
  }
}

async function copySelectedLayerImage() {
  const s = useEditorStore.getState();
  const layer = s.layers.find((l) => l.id === s.selectedLayerId);
  if (!layer || layer.type !== 'image') {
    notify.error('Select an image layer to copy');
    return;
  }
  try {
    const res = await fetch(layer.src);
    const blob = await res.blob();
    await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })]);
    notify.success('Layer copied');
  } catch {
    notify.error('Copy failed — clipboard permission needed');
  }
}

async function cutSelectedLayer() {
  const s = useEditorStore.getState();
  const layer = s.layers.find((l) => l.id === s.selectedLayerId);
  if (!layer) return;
  if (layer.type === 'image') {
    await copySelectedLayerImage();
  }
  useEditorStore.getState().removeLayer(layer.id);
}

async function pasteImageFromClipboard() {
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

function clearOrDelete() {
  const state = useEditorStore.getState();
  const sel = state.marqueeSelection;
  const layer = state.layers.find((l) => l.id === state.selectedLayerId);
  if (sel && layer?.type === 'image') {
    state.commitHistory('Clear Selection');
    void clearImageSelection({
      src: layer.src,
      layerX: layer.x,
      layerY: layer.y,
      layerWidth: layer.width,
      layerHeight: layer.height,
      selection: sel,
    }).then((newSrc) => {
      state.updateLayer(layer.id, { src: newSrc });
      state.setMarqueeSelection(null);
    });
    return;
  }
  if (state.selectedLayerId) {
    state.removeLayer(state.selectedLayerId);
  }
}
