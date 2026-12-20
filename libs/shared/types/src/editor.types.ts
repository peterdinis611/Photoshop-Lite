export type ToolType =
  | 'select'
  | 'crop'
  | 'brush'
  | 'eraser'
  | 'refineBrush'
  | 'spotHealing'
  | 'clone'
  | 'eyedropper'
  | 'fill'
  | 'blur'
  | 'text'
  | 'shape'
  | 'pen'
  | 'marquee'
  | 'lasso'
  | 'wand'
  | 'hand'
  | 'zoom'
  | 'gradient'
  | 'dodge'
  | 'burn'
  | 'sharpenTool'
  | 'polyLasso'
  | 'magneticLasso'
  | 'quickSelect'
  | 'healing'
  | 'patch'
  | 'liquify'
  | 'transform'
  | 'historyBrush'
  | 'smudge'
  | 'mixer'
  | 'subjectSelect'
  | 'objectSelect'
  | 'measure';

export type ShapeType =
  | 'rectangle'
  | 'circle'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'star'
  | 'polygon'
  | 'arc'
  | 'ring'
  | 'wedge'
  | 'callout';

export type MarqueeMode = 'rect' | 'ellipse';

export type SelectionShape = {
  x: number;
  y: number;
  width: number;
  height: number;
  mode?: MarqueeMode;
  /** Closed freehand path for lasso (document coords, flat [x,y,...]) */
  path?: number[];
  /** Soft/feathered selection alpha (document-space PNG data URL) — live, not baked to layer mask. */
  softMaskSrc?: string;
};

export type BlendMode =
  | 'source-over' // Normal
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'lighter' // Linear Dodge / Add
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export interface CurvePoint {
  x: number; // 0 to 255
  y: number; // 0 to 255
}

export interface CurvesAdjustment {
  rgb: CurvePoint[];
  red: CurvePoint[];
  green: CurvePoint[];
  blue: CurvePoint[];
}

export interface LevelsAdjustment {
  inBlack: number; // 0-255
  inWhite: number; // 0-255
  inGamma: number; // 0.1-9.99, default 1
  outBlack: number; // 0-255
  outWhite: number; // 0-255
}

export interface ImageAdjustments {
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  saturation: number; // -100 to 100
  exposure: number; // -100 to 100
  sharpness: number; // 0 to 100
  blur: number; // 0 to 40
  vibrance: number; // -100 to 100
  temperature: number; // -100 to 100 (warm/cool)
  tint: number; // -100 to 100 (green/magenta)
  hue: number; // -180 to 180
  invert: boolean;
  grayscale: boolean;
  sepia: boolean;
  curves?: CurvesAdjustment;
  levels?: LevelsAdjustment;
}

export interface LayerStyles {
  stroke?: string;
  strokeWidth?: number;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  shadowOpacity?: number;
  outerGlowColor?: string;
  outerGlowBlur?: number;
  /** Photoshop-style FX toggles / extras (browser approximations). */
  innerShadowColor?: string;
  innerShadowBlur?: number;
  innerShadowOffsetX?: number;
  innerShadowOffsetY?: number;
  innerShadowOpacity?: number;
  bevelDepth?: number; // 0–100
  bevelSoftness?: number; // 0–40
  bevelHighlight?: string;
  bevelShadow?: string;
  satinColor?: string;
  satinOpacity?: number; // 0–1
  satinBlur?: number;
  patternOverlayColor?: string;
  patternOverlayOpacity?: number; // 0–1
  patternOverlayScale?: number; // 4–64 px cell
}

/** Non-destructive classic filter entry on a smart object. */
export interface SmartFilter {
  id: string;
  kind:
    | 'gaussian'
    | 'unsharp'
    | 'noise'
    | 'sharpen'
    | 'highPass'
    | 'motionBlur'
    | 'radialBlur'
    | 'median'
    | 'emboss'
    | 'mosaic'
    | 'twirl'
    | 'wave'
    | 'pinch'
    | 'oilPaint'
    | 'findEdges';
  enabled: boolean;
  params?: Record<string, number>;
  /** Blend strength of this filter over the previous stack result (0–1). Default 1. */
  opacity?: number;
}

export type TextWarpStyle =
  | 'none'
  | 'arc'
  | 'arch'
  | 'bulge'
  | 'flag'
  | 'wave'
  | 'fish'
  | 'rise'
  | 'fisheye'
  | 'inflate'
  | 'squeeze'
  | 'twist';

export interface BaseLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0 to 1
  blendMode: BlendMode;
  x: number;
  y: number;
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
  rotation: number; // degrees
  /** Skew in degrees (Konva / CSS-like); used by Transform → Skew. */
  skewX?: number;
  skewY?: number;
  styles?: LayerStyles;
  clippingMaskToId?: string; // clips this layer to the shape/text below it
  hasLayerMask?: boolean; // non-destructive layer mask
  layerMaskSrc?: string; // black/white alpha mask data URL
  /** Path layer id used as a vector mask (Konva clip from flattened path). */
  vectorMaskPathId?: string | null;
  /** When set, layer is nested under a group in the flat stack. */
  parentGroupId?: string | null;
  /** Blend If luminance ranges (this layer + optional underlying). */
  blendIf?: {
    thisLayer: [number, number, number, number];
    underlying?: [number, number, number, number];
  };
}

export interface ImageLayer extends BaseLayer {
  type: 'image';
  src: string; // current active data URL / image src
  originalSrc: string; // unmodified source for non-destructive edits
  adjustments: ImageAdjustments;
  preset?: string;
  maskDataUrl?: string; // transparent mask after bg removal or refine
  smartObject?: boolean;
  smartObjectSrc?: string; // linked original
  /** Shared across duplicates — replace/rebake updates all instances with same id. */
  smartObjectInstanceId?: string;
  /** Smart Filters stack — re-baked from smartObjectSrc / originalSrc */
  smartFilters?: SmartFilter[];
  /** Camera Raw–like non-destructive grade (smart objects prefer this). */
  cameraRaw?: CameraRawSettings;
  /** When true, this SO instance is place-linked (shared smartObjectInstanceId). */
  placeLinked?: boolean;
  /** Named mockup slot — replace contents via Brand kit / Place Linked. */
  mockupSlot?: string | null;
}

/** Bodymovin / Lottie animation layer (JSON or unpacked .lottie). */
export interface LottieLayer extends BaseLayer {
  type: 'lottie';
  /** Bodymovin animation JSON (mutated by the player — keep a structured clone on load). */
  animationData: Record<string, unknown>;
  /** Original file basename without extension */
  sourceName?: string;
  loop: boolean;
  /** Whether the timeline is currently advancing */
  playing: boolean;
  /** Playback rate (0.1–3) */
  speed: number;
  /** Intrinsic composition size from the Lottie file */
  intrinsicWidth: number;
  intrinsicHeight: number;
}

export interface TextLayer extends BaseLayer {
  type: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
  fill: string;
  fontStyle: 'normal' | 'bold' | 'italic' | 'bold italic';
  textDecoration: 'none' | 'underline' | 'line-through';
  align: 'left' | 'center' | 'right' | 'justify';
  letterSpacing: number;
  /** Extra tracking in 1/1000 em (Photoshop-like); applied on top of letterSpacing. */
  tracking?: number;
  lineHeight: number;
  stroke?: string;
  strokeWidth?: number;
  warpStyle?: TextWarpStyle;
  /** Warp bend −100…100 */
  warpBend?: number;
}

export interface ShapeLayer extends BaseLayer {
  type: 'shape';
  shapeType: ShapeType;
  fill: string;
  stroke: string;
  strokeWidth: number;
  cornerRadius?: number;
  sides?: number; // for polygon / star
  starInnerRadius?: number;
  points?: number[]; // for line / arrow / callout
  /** Arc / wedge sweep angle in degrees (default 270 / 60) */
  angle?: number;
  /** Ring inner radius as fraction of outer (0–1), or star inner fraction */
  innerRadius?: number;
}

export interface BrushStroke {
  points: number[];
  color: string;
  size: number;
  opacity: number;
  isEraser: boolean;
  hardness?: number;
}

export interface DrawingLayer extends BaseLayer {
  type: 'drawing';
  strokes: BrushStroke[];
}

/** Bezier path anchor — handles are offsets from the anchor point. */
export interface PathAnchor {
  x: number;
  y: number;
  handleInX?: number;
  handleInY?: number;
  handleOutX?: number;
  handleOutY?: number;
}

export interface PathLayer extends BaseLayer {
  type: 'path';
  anchors: PathAnchor[];
  closed: boolean;
  fill: string;
  stroke: string;
  strokeWidth: number;
}

export type AdjustmentLayerKind =
  | 'brightness'
  | 'contrast'
  | 'levels'
  | 'curves'
  | 'hueSaturation'
  | 'invert'
  | 'grayscale'
  | 'gradientMap'
  | 'photoFilter';

export interface GradientMapStop {
  offset: number; // 0–1
  color: string;
}

export interface AdjustmentLayer extends BaseLayer {
  type: 'adjustment';
  kind: AdjustmentLayerKind;
  adjustments: ImageAdjustments; // reused; curves/levels live here
  affectedChannel?: 'rgb' | 'red' | 'green' | 'blue';
  /** Gradient Map: map luminance → these stops */
  gradientMapStops?: GradientMapStop[];
  /** Photo Filter: wash color + density 0–1 */
  photoFilterColor?: string;
  photoFilterDensity?: number;
  photoFilterPreserveLuminosity?: boolean;
}

export interface GradientLayer extends BaseLayer {
  type: 'gradient';
  gradientType: 'linear' | 'radial';
  colorStops: { offset: number; color: string }[];
  angle: number; // for linear
  start: { x: number; y: number };
  end: { x: number; y: number };
}

/** Folder node in the flat layer stack — children reference via parentGroupId. */
export interface GroupLayer extends BaseLayer {
  type: 'group';
  expanded?: boolean;
  childIds: string[];
}

/** Short video clip as a document layer (browser decode). */
export interface VideoLayer extends BaseLayer {
  type: 'video';
  /** Blob / object URL or data URL of the media */
  src: string;
  /** Poster / current scrub frame as PNG data URL for Konva */
  posterSrc?: string;
  duration: number;
  trimStart: number;
  trimEnd: number;
  currentTime: number;
  playing: boolean;
  muted: boolean;
}

export type EditorLayer =
  | ImageLayer
  | LottieLayer
  | TextLayer
  | ShapeLayer
  | DrawingLayer
  | PathLayer
  | AdjustmentLayer
  | GradientLayer
  | GroupLayer
  | VideoLayer;

/** Document variables for data merge ({{name}} in text layers). */
export interface DocumentVariable {
  id: string;
  key: string;
  value: string;
}

export interface BrandKit {
  id: string;
  name: string;
  palettes: string[][];
  typeStyles: Array<{
    id: string;
    name: string;
    fontFamily: string;
    fontSize: number;
    fill: string;
    fontStyle?: TextLayer['fontStyle'];
  }>;
  logos: Array<{ id: string; name: string; src: string }>;
  updatedAt: string;
}

export interface PenSettings {
  stroke: string;
  strokeWidth: number;
  fill: string;
  /** Auto-close when clicking near the first point */
  closeThreshold: number;
}

export interface ShapeSettings {
  fill: string;
  stroke: string;
  strokeWidth: number;
  cornerRadius: number;
  opacity: number;
}

export interface TextSettings {
  fill: string;
  fontFamily: string;
  fontSize: number;
  fontStyle: 'normal' | 'bold' | 'italic' | 'bold italic';
  align: 'left' | 'center' | 'right' | 'justify';
  letterSpacing: number;
  tracking?: number;
  lineHeight: number;
  stroke: string;
  strokeWidth: number;
  warpStyle?: TextWarpStyle;
  warpBend?: number;
}

export interface BrushSettings {
  size: number;
  color: string;
  opacity: number;
  hardness: number;
  flow: number; // 0-1
  refineMode: 'erase' | 'restore'; // for background edge refinement
  cloneSource?: { x: number; y: number } | null; // for clone stamp
  /** Size jitter 0–1 (dynamics) */
  sizeJitter?: number;
  /** Opacity jitter 0–1 */
  opacityJitter?: number;
  /** Spacing as fraction of brush size (0.05–2) */
  spacing?: number;
  /** Scatter / spray amount 0–1 */
  scatter?: number;
  /** Optional texture tip (PNG data URL) — stamped with brush alpha */
  textureSrc?: string | null;
  /** Mixer blend 0–1 when using mixer tool */
  mixAmount?: number;
  /** Map stylus pressure / tilt to size + opacity (default true). */
  usePressure?: boolean;
}

export interface BrushPreset {
  id: string;
  name: string;
  settings: BrushSettings;
}

export interface GradientSettings {
  gradientType: 'linear' | 'radial';
  colorStops: { offset: number; color: string }[];
  opacity: number;
}

export const DEFAULT_GRADIENT_SETTINGS: GradientSettings = {
  gradientType: 'linear',
  colorStops: [
    { offset: 0, color: '#000000' },
    { offset: 1, color: '#ffffff' },
  ],
  opacity: 1,
};

export interface ToneBrushSettings {
  size: number;
  hardness: number;
  exposure: number; // 0-100
  range: 'shadows' | 'midtones' | 'highlights';
}

export const DEFAULT_TONE_BRUSH: ToneBrushSettings = {
  size: 64,
  hardness: 0.4,
  exposure: 35,
  range: 'midtones',
};

export interface Guide {
  id: string;
  orientation: 'horizontal' | 'vertical';
  position: number;
}

export interface Artboard {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  backgroundColor: string;
}

export interface EditorActionStep {
  id: string;
  label: string;
  type: string;
  payload?: Record<string, unknown>;
}

export interface EditorAction {
  id: string;
  name: string;
  steps: EditorActionStep[];
}

/** Saved visibility / position snapshot of the layer stack. */
export interface LayerComp {
  id: string;
  name: string;
  createdAt: string;
  layers: Array<{
    id: string;
    visible: boolean;
    opacity: number;
    x: number;
    y: number;
    scaleX: number;
    scaleY: number;
    rotation: number;
  }>;
}

/** Timeline frame = which layers are visible for GIF/WebM export. */
export interface TimelineFrame {
  id: string;
  name: string;
  durationMs: number;
  visibleLayerIds: string[];
}

export interface CameraRawSettings {
  exposure: number;
  contrast: number;
  highlights: number;
  shadows: number;
  whites: number;
  blacks: number;
  temperature: number;
  tint: number;
  vibrance: number;
  saturation: number;
  clarity: number;
  sharpness: number;
}

export const DEFAULT_CAMERA_RAW: CameraRawSettings = {
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  temperature: 0,
  tint: 0,
  vibrance: 0,
  saturation: 0,
  clarity: 0,
  sharpness: 0,
};

export type TransformMode =
  | 'free'
  | 'scale'
  | 'rotate'
  | 'skew'
  | 'distort'
  | 'perspective'
  | 'warp';

export const DEFAULT_PEN_SETTINGS: PenSettings = {
  stroke: '#d4923a',
  strokeWidth: 2,
  fill: 'transparent',
  closeThreshold: 12,
};

export const DEFAULT_SHAPE_SETTINGS: ShapeSettings = {
  fill: '#d4923a',
  stroke: '#ece8e1',
  strokeWidth: 2,
  cornerRadius: 12,
  opacity: 1,
};

export const DEFAULT_TEXT_SETTINGS: TextSettings = {
  fill: '#ece8e1',
  fontFamily: 'Source Sans 3',
  fontSize: 36,
  fontStyle: 'bold',
  align: 'center',
  letterSpacing: 0,
  tracking: 0,
  lineHeight: 1.2,
  stroke: 'transparent',
  strokeWidth: 0,
  warpStyle: 'none',
  warpBend: 0,
};

export interface CropSettings {
  active: boolean;
  aspect: 'free' | '1:1' | '16:9' | '4:3' | '9:16' | '3:2' | '2:3';
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  /** Axis-aligned crop vs keystone (perspective) crop */
  mode?: 'rect' | 'perspective';
  /** TL, TR, BR, BL in document coords — used when mode === 'perspective' */
  perspectiveCorners?: [
    { x: number; y: number },
    { x: number; y: number },
    { x: number; y: number },
    { x: number; y: number },
  ];
}

export interface HistorySnapshot {
  id: string;
  name: string;
  timestamp: number;
  layers: EditorLayer[];
  canvasWidth: number;
  canvasHeight: number;
  backgroundColor: string;
}

export interface AIStatus {
  isProcessing: boolean;
  action:
    | 'remove-bg'
    | 'upscale'
    | 'auto-enhance'
    | 'revive'
    | 'cleanup'
    | 'healing'
    | 'face-restore'
    | 'inpaint'
    | 'object-remove'
    | 'style'
    | 'relight'
    | 'portrait-polish'
    | 'clarity'
    | 'color-match'
    | 'outpaint'
    | 'batch'
    | 'segment'
    | 'caption'
    | 'colorize'
    | 'uncrop'
    | 'reimagine'
    | null;
  progress: number;
  statusText: string;
  error?: string;
}

export interface ExportOptions {
  format: 'png' | 'jpeg' | 'webp' | 'avif' | 'svg' | 'tiff' | 'pdf';
  quality: number; // 0.1 to 1.0
  scale: number; // 1, 2, 0.5
  transparentBackground: boolean;
  fileName: string;
}

export interface SmartGuide {
  type: 'vertical' | 'horizontal';
  pos: number;
}

export interface ProjectFileData {
  version: '1.0';
  title: string;
  canvasWidth: number;
  canvasHeight: number;
  backgroundColor: string;
  layers: EditorLayer[];
  savedAt: string;
  guides?: Guide[];
  artboards?: Artboard[];
  activeArtboardId?: string | null;
  actions?: EditorAction[];
  layerComps?: LayerComp[];
  timelineFrames?: TimelineFrame[];
  variables?: DocumentVariable[];
  brandKit?: BrandKit | null;
  softProof?: 'none' | 'srgb' | 'display-p3';
  pixelAlignTransforms?: boolean;
}
