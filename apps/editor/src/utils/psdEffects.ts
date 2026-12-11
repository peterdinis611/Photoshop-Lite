import type { Color, LayerEffectsInfo } from 'ag-psd';
import type { LayerStyles } from '../types/editor';

/** 0–1 opacity everywhere (ag-psd and the editor both use unit range). */
export function clamp01(v: number | undefined, fallback = 1): number {
  if (v == null || Number.isNaN(v)) return fallback;
  return Math.max(0, Math.min(1, v));
}

export function cssToPsdColor(css: string | undefined, fallback: Color = { r: 0, g: 0, b: 0 }): Color {
  if (!css) return fallback;
  const c = css.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/./g, (x) => x + x) : hex[1];
    const n = parseInt(h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  const rgb = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(c);
  if (rgb) return { r: +rgb[1], g: +rgb[2], b: +rgb[3] };
  return fallback;
}

export function psdColorToCss(c: Color | undefined, fallback = '#000000'): string {
  if (!c) return fallback;
  const rgb = c as { r?: number; g?: number; b?: number };
  if (rgb.r == null || rgb.g == null || rgb.b == null) return fallback;
  const to = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${to(rgb.r)}${to(rgb.g)}${to(rgb.b)}`;
}

const px = (value: number) => ({ units: 'Pixels' as const, value });

/** Editor layer styles → ag-psd effects (shadow, glows, stroke, bevel, satin). */
export function layerStylesToPsdEffects(styles: LayerStyles | undefined): LayerEffectsInfo | undefined {
  if (!styles) return undefined;
  const fx: LayerEffectsInfo = {};

  if ((styles.shadowOpacity ?? 0) > 0 && (styles.shadowBlur ?? 0) + Math.abs(styles.shadowOffsetX ?? 0) + Math.abs(styles.shadowOffsetY ?? 0) > 0) {
    const dx = styles.shadowOffsetX ?? 0;
    const dy = styles.shadowOffsetY ?? 0;
    fx.dropShadow = [
      {
        enabled: true,
        present: true,
        showInDialog: true,
        color: cssToPsdColor(styles.shadowColor),
        opacity: clamp01(styles.shadowOpacity),
        size: px(styles.shadowBlur ?? 0),
        distance: px(Math.hypot(dx, dy)),
        // Photoshop angle = light direction; the shadow falls the opposite way
        angle: (Math.atan2(dy, -dx) * 180) / Math.PI,
        useGlobalLight: false,
        blendMode: 'multiply',
      },
    ];
  }
  if ((styles.innerShadowOpacity ?? 0) > 0) {
    const dx = styles.innerShadowOffsetX ?? 0;
    const dy = styles.innerShadowOffsetY ?? 0;
    fx.innerShadow = [
      {
        enabled: true,
        present: true,
        showInDialog: true,
        color: cssToPsdColor(styles.innerShadowColor),
        opacity: clamp01(styles.innerShadowOpacity),
        size: px(styles.innerShadowBlur ?? 0),
        distance: px(Math.hypot(dx, dy)),
        angle: (Math.atan2(dy, -dx) * 180) / Math.PI,
        useGlobalLight: false,
        blendMode: 'multiply',
      },
    ];
  }
  if (styles.outerGlowColor && (styles.outerGlowBlur ?? 0) > 0) {
    fx.outerGlow = {
      enabled: true,
      present: true,
      showInDialog: true,
      color: cssToPsdColor(styles.outerGlowColor),
      opacity: 0.75,
      size: px(styles.outerGlowBlur ?? 0),
      blendMode: 'screen',
    };
  }
  if (styles.stroke && (styles.strokeWidth ?? 0) > 0) {
    fx.stroke = [
      {
        enabled: true,
        present: true,
        showInDialog: true,
        size: px(styles.strokeWidth ?? 1),
        position: 'outside',
        fillType: 'color',
        color: cssToPsdColor(styles.stroke),
        opacity: 1,
        blendMode: 'normal',
      },
    ];
  }
  if ((styles.bevelDepth ?? 0) > 0) {
    fx.bevel = {
      enabled: true,
      present: true,
      showInDialog: true,
      style: 'inner bevel',
      size: px(Math.max(1, Math.round((styles.bevelDepth ?? 0) / 10))),
      strength: Math.round(styles.bevelDepth ?? 0),
      soften: px(styles.bevelSoftness ?? 0),
      highlightColor: cssToPsdColor(styles.bevelHighlight, { r: 255, g: 255, b: 255 }),
      shadowColor: cssToPsdColor(styles.bevelShadow),
      highlightOpacity: 0.75,
      shadowOpacity: 0.75,
      highlightBlendMode: 'screen',
      shadowBlendMode: 'multiply',
      angle: 120,
    };
  }
  if ((styles.satinOpacity ?? 0) > 0) {
    fx.satin = {
      enabled: true,
      present: true,
      showInDialog: true,
      color: cssToPsdColor(styles.satinColor, { r: 255, g: 255, b: 255 }),
      opacity: clamp01(styles.satinOpacity),
      size: px(styles.satinBlur ?? 14),
      distance: px(11),
      angle: 19,
      blendMode: 'multiply',
    };
  }
  return Object.keys(fx).length ? fx : undefined;
}

/** ag-psd effects → editor layer styles (inverse of the above, best-effort). */
export function psdEffectsToLayerStyles(fx: LayerEffectsInfo | undefined): LayerStyles | undefined {
  if (!fx || fx.disabled) return undefined;
  const s: LayerStyles = {};
  const on = (e: { enabled?: boolean } | undefined) => !!e && e.enabled !== false;

  const ds = fx.dropShadow?.find(on);
  if (ds) {
    const dist = ds.distance?.value ?? 0;
    const a = ((ds.angle ?? 120) * Math.PI) / 180;
    s.shadowColor = psdColorToCss(ds.color);
    s.shadowOpacity = clamp01(ds.opacity, 0.75);
    s.shadowBlur = ds.size?.value ?? 0;
    s.shadowOffsetX = Math.round(-Math.cos(a) * dist);
    s.shadowOffsetY = Math.round(Math.sin(a) * dist);
  }
  const is = fx.innerShadow?.find(on);
  if (is) {
    const dist = is.distance?.value ?? 0;
    const a = ((is.angle ?? 120) * Math.PI) / 180;
    s.innerShadowColor = psdColorToCss(is.color);
    s.innerShadowOpacity = clamp01(is.opacity, 0.75);
    s.innerShadowBlur = is.size?.value ?? 0;
    s.innerShadowOffsetX = Math.round(-Math.cos(a) * dist);
    s.innerShadowOffsetY = Math.round(Math.sin(a) * dist);
  }
  if (fx.outerGlow && on(fx.outerGlow)) {
    s.outerGlowColor = psdColorToCss(fx.outerGlow.color, '#ffffbe');
    s.outerGlowBlur = fx.outerGlow.size?.value ?? 8;
  }
  const st = fx.stroke?.find(on);
  if (st) {
    s.stroke = psdColorToCss(st.color);
    s.strokeWidth = st.size?.value ?? 1;
  }
  if (fx.bevel && on(fx.bevel)) {
    s.bevelDepth = Math.min(100, Math.max(0, fx.bevel.strength ?? 50));
    s.bevelSoftness = Math.min(40, Math.max(0, fx.bevel.soften?.value ?? 0));
    s.bevelHighlight = psdColorToCss(fx.bevel.highlightColor, '#ffffff');
    s.bevelShadow = psdColorToCss(fx.bevel.shadowColor);
  }
  if (fx.satin && on(fx.satin)) {
    s.satinColor = psdColorToCss(fx.satin.color, '#ffffff');
    s.satinOpacity = clamp01(fx.satin.opacity, 0.5);
    s.satinBlur = fx.satin.size?.value ?? 14;
  }
  return Object.keys(s).length ? s : undefined;
}
