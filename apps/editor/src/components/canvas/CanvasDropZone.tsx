import React, { startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ImagePlus,
  Upload,
  Layers,
  Aperture,
  Type,
  Square,
  ClipboardPaste,
  Images,
} from 'pulsoicon-react';
import { useEditorStore } from '../../store/editorStore';
import { findSampleImage, loadSampleImages, type SampleImage } from '../../assets/loadSampleImages';
import {
  collectImageFiles,
  dragEventHasFiles,
  IMAGE_ACCEPT,
  loadImageFiles,
  type LoadImageProgress,
} from '../../utils/loadImageFiles';
import {
  collectLottieFiles,
  LOTTIE_ACCEPT,
  loadLottieFiles,
} from '../../utils/lottieFiles';

interface CanvasDropZoneProps {
  onImagesAdded?: () => void;
}

const PHASE_LABEL: Record<LoadImageProgress['phase'], string> = {
  read: 'Reading negative',
  decode: 'Exposing plate',
  optimize: 'Reducing grain',
  done: 'Fixed',
  error: 'Skipped frame',
};

const FORMAT_CHIPS = ['PNG', 'JPEG', 'WEBP', 'GIF', 'AVIF', 'LOTTIE'];

const easeOut = [0.22, 1, 0.36, 1] as const;

const stageVariants = {
  hidden: { opacity: 0, y: 18, scale: 0.96, filter: 'blur(6px)' },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    filter: 'blur(0px)',
    transition: {
      duration: 0.55,
      ease: easeOut,
      when: 'beforeChildren',
      staggerChildren: 0.055,
      delayChildren: 0.06,
    },
  },
  exit: {
    opacity: 0,
    y: -10,
    scale: 0.98,
    filter: 'blur(4px)',
    transition: { duration: 0.28, ease: easeOut },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.42, ease: easeOut },
  },
};

const chipVariants = {
  hidden: { opacity: 0, y: 6, scale: 0.92 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { delay: 0.22 + i * 0.035, duration: 0.35, ease: easeOut },
  }),
};

const sampleVariants = {
  hidden: { opacity: 0, y: 14, scale: 0.94 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { delay: 0.32 + i * 0.07, duration: 0.45, ease: easeOut },
  }),
};

const markVariants = {
  hidden: { opacity: 0, scale: 0.6 },
  show: (i: number) => ({
    opacity: 0.7,
    scale: 1,
    transition: { delay: 0.12 + i * 0.05, duration: 0.4, ease: easeOut },
  }),
};

const reducedStage = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.2 } },
  exit: { opacity: 0, transition: { duration: 0.15 } },
};

const reducedItem = {
  hidden: { opacity: 0 },
  show: { opacity: 1 },
};

export const CanvasDropZone: React.FC<CanvasDropZoneProps> = ({ onImagesAdded }) => {
  const layersCount = useEditorStore((s) => s.layers.length);
  const isDocumentOpen = useEditorStore((s) => s.isDocumentOpen);
  const addImageLayer = useEditorStore((s) => s.addImageLayer);
  const addLottieLayer = useEditorStore((s) => s.addLottieLayer);
  const addTextLayer = useEditorStore((s) => s.addTextLayer);
  const addShapeLayer = useEditorStore((s) => s.addShapeLayer);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const setNewCanvasModalOpen = useEditorStore((s) => s.setNewCanvasModalOpen);
  const setStockModalOpen = useEditorStore((s) => s.setStockModalOpen);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const reduceMotion = useReducedMotion();
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState<LoadImageProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [samples, setSamples] = useState<SampleImage[]>([]);
  // Blank New Document keeps 0 layers but must hide this overlay
  const isEmpty = !isDocumentOpen && layersCount === 0;

  useEffect(() => {
    if (!isEmpty) return;
    void loadSampleImages().then(setSamples);
  }, [isEmpty]);

  const importFiles = useCallback(
    async (files: File[]) => {
      const images = collectImageFiles(files);
      const lotties = collectLottieFiles(files);
      if (images.length === 0 && lotties.length === 0) {
        setError('Drop PNG, JPEG, WEBP, GIF, AVIF, or Lottie (.json / .lottie)');
        window.setTimeout(() => setError(null), 2800);
        return;
      }

      setIsImporting(true);
      setError(null);
      const firstName = images[0]?.name ?? lotties[0]?.name ?? 'file';
      setProgress({
        fileName: firstName,
        index: 0,
        total: Math.max(images.length + lotties.length, 1),
        phase: 'read',
        percent: 2,
      });

      try {
        const loaded = images.length ? await loadImageFiles(images, setProgress) : [];
        const loadedLottie = lotties.length ? await loadLottieFiles(lotties) : [];

        if (loaded.length === 0 && loadedLottie.length === 0) {
          setError('Could not read those files — try JPEG/PNG/WEBP or Lottie JSON');
          window.setTimeout(() => setError(null), 3200);
          return;
        }

        startTransition(() => {
          for (const img of loaded) {
            addImageLayer(img.src, img.name, img.width, img.height);
          }
          for (const anim of loadedLottie) {
            addLottieLayer(anim.animationData, anim.name, anim.width, anim.height);
          }
        });
        window.setTimeout(() => onImagesAdded?.(), 140);

        if (loaded.some((img) => img.downscaled)) {
          setError('Very large photo was optimized to fit the browser safely');
          window.setTimeout(() => setError(null), 3600);
        }
      } finally {
        setIsImporting(false);
        setIsDragging(false);
        setProgress(null);
        dragDepthRef.current = 0;
      }
    },
    [addImageLayer, addLottieLayer, onImagesAdded]
  );

  const pasteFromClipboard = useCallback(async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith('image/'));
        if (!type) continue;
        const blob = await item.getType(type);
        const file = new File([blob], `pasted.${type.split('/')[1] || 'png'}`, { type });
        await importFiles([file]);
        return;
      }
      setError('Clipboard has no image — copy a screenshot first');
      window.setTimeout(() => setError(null), 2800);
    } catch {
      setError('Clipboard paste needs permission — use Browse instead');
      window.setTimeout(() => setError(null), 3200);
    }
  }, [importFiles]);

  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (!dragEventHasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsDragging(true);
    };

    const onDragLeave = (e: DragEvent) => {
      if (!dragEventHasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setIsDragging(false);
    };

    const onDragOver = (e: DragEvent) => {
      if (!dragEventHasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };

    const onDrop = (e: DragEvent) => {
      if (!dragEventHasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDragging(false);
      const files = e.dataTransfer?.files;
      if (files?.length) void importFiles(Array.from(files));
    };

    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length) {
        e.preventDefault();
        void importFiles(files);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('paste', onPaste);
    };
  }, [importFiles]);

  const onBrowse = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files?.length) void importFiles(Array.from(files));
    e.target.value = '';
  };

  const loadSample = (id: string) => {
    void findSampleImage(id).then((sample) => {
      if (!sample) return;
      addImageLayer(sample.dataUrl, sample.name, sample.width, sample.height);
      window.setTimeout(() => onImagesAdded?.(), 140);
    });
  };

  const showEmpty = isEmpty && !isDragging && !isImporting;
  const showOverlay = isDragging || isImporting;
  const showRoot = isEmpty || showOverlay || !!error;
  const interactive = showEmpty || showOverlay;

  const percent = progress?.percent ?? (isImporting ? 8 : 0);
  const stage = reduceMotion ? reducedStage : stageVariants;
  const item = reduceMotion ? reducedItem : itemVariants;

  return (
    <AnimatePresence>
      {showRoot && (
    <motion.div
      key="canvas-drop-root"
      className={`canvas-drop-root absolute inset-0 z-30 flex items-center justify-center ${
        interactive ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      data-testid="canvas-drop-zone"
      initial={false}
      exit={
        reduceMotion
          ? { opacity: 0, transition: { duration: 0.15 } }
          : { opacity: 0, filter: 'blur(4px)', transition: { duration: 0.32, ease: easeOut } }
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={`${IMAGE_ACCEPT},${LOTTIE_ACCEPT}`}
        multiple
        className="hidden"
        onChange={onBrowse}
      />

      <AnimatePresence mode="wait">
        {showEmpty && (
          <motion.div
            key="empty-stage"
            className="drop-empty drop-empty--wide relative select-none"
            variants={stage}
            initial="hidden"
            animate="show"
            exit="exit"
          >
            <div className="drop-empty-orbit" aria-hidden />
            <div className="drop-empty-sheen" aria-hidden />
            <div className="drop-empty-frame" aria-hidden />

            <div className="drop-empty-marks" aria-hidden>
              {[0, 1, 2, 3].map((i) => (
                <motion.span
                  key={i}
                  custom={i}
                  variants={reduceMotion ? reducedItem : markVariants}
                  initial="hidden"
                  animate="show"
                />
              ))}
            </div>

            <div className="relative px-8 py-9 text-center">
              <motion.div
                variants={item}
                className="drop-empty-icon mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent)] shadow-[0_0_28px_var(--accent-glow)]"
              >
                <ImagePlus size={26} strokeWidth={1.8} />
              </motion.div>

              <motion.p
                variants={item}
                className="font-mono-ui text-[10px] uppercase tracking-[0.18em] text-[var(--accent-hot)]"
              >
                Empty stage
              </motion.p>
              <motion.h2
                variants={item}
                className="mt-2 font-display text-[1.55rem] font-extrabold tracking-tight text-[var(--text-primary)]"
              >
                Drop images or Lottie
              </motion.h2>
              <motion.p
                variants={item}
                className="mx-auto mt-2 max-w-[34ch] text-[13px] leading-relaxed text-[var(--text-muted)]"
              >
                Photos, .json Lottie, or .lottie packs. The document sizes to your first file — or
                start blank and build layers.
              </motion.p>

              <motion.div variants={item} className="drop-format-row">
                {FORMAT_CHIPS.map((f, i) => (
                  <motion.span
                    key={f}
                    className="drop-format-chip"
                    custom={i}
                    variants={reduceMotion ? reducedItem : chipVariants}
                    initial="hidden"
                    animate="show"
                    whileHover={reduceMotion ? undefined : { y: -2, borderColor: 'rgba(212,146,58,0.55)' }}
                  >
                    {f}
                  </motion.span>
                ))}
              </motion.div>

              <motion.div
                variants={item}
                className="mt-6 flex flex-wrap items-center justify-center gap-2"
              >
                <motion.button
                  type="button"
                  className="dock-export drop-cta-browse !min-h-[36px]"
                  onClick={() => fileInputRef.current?.click()}
                  whileHover={reduceMotion ? undefined : { scale: 1.03, y: -1 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                >
                  <Upload size={14} strokeWidth={2.4} />
                  Browse files
                </motion.button>
                <motion.button
                  type="button"
                  className="drop-action-btn"
                  onClick={() => setNewCanvasModalOpen(true)}
                  whileHover={reduceMotion ? undefined : { y: -1 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                >
                  <Layers size={14} />
                  New canvas
                </motion.button>
                <motion.button
                  type="button"
                  className="drop-action-btn"
                  onClick={() => void pasteFromClipboard()}
                  whileHover={reduceMotion ? undefined : { y: -1 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                >
                  <ClipboardPaste size={14} />
                  Paste
                </motion.button>
                <motion.button
                  type="button"
                  className="drop-action-btn drop-action-btn--accent"
                  onClick={() => setStockModalOpen(true)}
                  whileHover={reduceMotion ? undefined : { y: -1 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                >
                  <Images size={14} />
                  Stock & CC
                </motion.button>
              </motion.div>

              <motion.div variants={item} className="drop-quick-row">
                <button
                  type="button"
                  className="drop-quick-btn"
                  onClick={() => {
                    addTextLayer();
                    setActiveTool('text');
                  }}
                >
                  <Type size={13} /> Add text
                </button>
                <button
                  type="button"
                  className="drop-quick-btn"
                  onClick={() => {
                    addShapeLayer('rectangle');
                    setActiveTool('shape');
                  }}
                >
                  <Square size={13} /> Add shape
                </button>
              </motion.div>

              <div className="drop-samples">
                {samples.map((s, i) => (
                  <motion.button
                    key={s.id}
                    type="button"
                    className="drop-sample-card"
                    custom={i}
                    variants={reduceMotion ? reducedItem : sampleVariants}
                    initial="hidden"
                    animate="show"
                    whileHover={
                      reduceMotion
                        ? undefined
                        : { y: -4, scale: 1.02, transition: { duration: 0.2 } }
                    }
                    whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                    onClick={() => loadSample(s.id)}
                    title={s.description}
                  >
                    <span className="drop-sample-media">
                      <img src={s.dataUrl} alt="" draggable={false} />
                    </span>
                    <span>{s.name}</span>
                  </motion.button>
                ))}
              </div>

              <motion.p
                variants={item}
                className="mt-5 font-mono-ui text-[10px] text-[var(--text-faint)]"
              >
                Tip · File → Open Image · paste screenshot · up to ~8K edge
              </motion.p>
            </div>
          </motion.div>
        )}

        {showOverlay && (
          <motion.div
            key={isImporting ? 'importing' : 'dragging'}
            className={`drop-active-veil absolute inset-0 flex items-center justify-center ${
              isImporting ? 'drop-active-veil--busy' : 'drop-active-veil--armed'
            }`}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, backdropFilter: 'blur(0px)' }}
            animate={
              reduceMotion
                ? { opacity: 1 }
                : { opacity: 1, backdropFilter: 'blur(8px)' }
            }
            exit={
              reduceMotion
                ? { opacity: 0 }
                : { opacity: 0, backdropFilter: 'blur(0px)', transition: { duration: 0.2 } }
            }
            transition={{ duration: 0.28, ease: easeOut }}
          >
            <motion.div
              className={`drop-active-card ${isImporting ? 'drop-active-card--developing' : ''}`}
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.94 }}
              animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.4, ease: easeOut }}
            >
              <div className="drop-active-ring" aria-hidden />
              {isImporting && <div className="drop-scanline" aria-hidden />}
              {isImporting && <div className="drop-grain" aria-hidden />}

              <div className={`drop-active-icon ${isImporting ? 'drop-active-icon--spin' : ''}`}>
                {isImporting ? (
                  <Aperture size={28} strokeWidth={1.7} className="text-[var(--accent)]" />
                ) : (
                  <Upload size={28} strokeWidth={1.8} className="text-[var(--accent)]" />
                )}
              </div>

              <p className="mt-3 font-display text-lg font-bold text-[var(--text-primary)]">
                {isImporting ? 'Developing…' : 'Release to add layers'}
              </p>
              <p className="mt-1 font-mono-ui text-[10px] uppercase tracking-[0.14em] text-[var(--accent-hot)]">
                {isImporting
                  ? progress
                    ? PHASE_LABEL[progress.phase]
                    : 'Importing plates'
                  : 'Darkroom intake'}
              </p>

              <AnimatePresence>
                {isImporting && (
                  <motion.div
                    className="drop-progress mt-4 w-full"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.28, ease: easeOut }}
                  >
                    <div className="drop-progress-meta">
                      <span className="truncate">
                        {progress
                          ? `${progress.index + 1}/${progress.total} · ${progress.fileName}`
                          : 'Preparing…'}
                      </span>
                      <span className="font-mono-ui tabular-nums">{percent}%</span>
                    </div>
                    <div className="drop-progress-track">
                      <motion.div
                        className="drop-progress-fill"
                        initial={false}
                        animate={{ width: `${Math.max(4, percent)}%` }}
                        transition={{ duration: 0.28, ease: easeOut }}
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {error && (
          <motion.div
            key="drop-error"
            className="drop-toast absolute bottom-6 left-1/2 z-40 -translate-x-1/2"
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.96 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.32, ease: easeOut }}
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
      )}
    </AnimatePresence>
  );
};
