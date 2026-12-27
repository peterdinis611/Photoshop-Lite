import * as React from 'react';
import { Pipette } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  clamp,
  hexToHsv,
  hsvToHex,
  isHexColor,
  normalizeHex,
  type HsvColor,
} from '@/lib/color';
import { cn } from '@/lib/utils';

const DEFAULT_SWATCHES = [
  '#d4923a',
  '#ece8e1',
  '#0b0c0f',
  '#e85d5d',
  '#5ecf9a',
  '#5b8def',
  '#e8a84a',
  '#c084fc',
  '#f472b6',
  '#22d3ee',
  '#ffffff',
  '#6b7280',
];

interface ColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  swatches?: string[];
  className?: string;
}

function pointerRatio(event: React.PointerEvent<HTMLElement>, axis: 'x' | 'y'): number {
  const rect = event.currentTarget.getBoundingClientRect();
  if (axis === 'x') return clamp((event.clientX - rect.left) / rect.width, 0, 1);
  return clamp((event.clientY - rect.top) / rect.height, 0, 1);
}

export function ColorPicker({
  value,
  onChange,
  swatches = DEFAULT_SWATCHES,
  className,
}: ColorPickerProps) {
  const hex = normalizeHex(value);
  const hexId = React.useId();
  const [hsv, setHsv] = React.useState<HsvColor>(() => hexToHsv(hex));
  const [hexDraft, setHexDraft] = React.useState(hex);
  const hsvRef = React.useRef(hsv);
  hsvRef.current = hsv;

  React.useEffect(() => {
    const next = hexToHsv(hex);
    setHsv((prev) => {
      if (next.s === 0) return { ...next, h: prev.h };
      return next;
    });
    setHexDraft(hex);
  }, [hex]);

  const commitHsv = (next: HsvColor) => {
    const clamped = {
      h: ((next.h % 360) + 360) % 360,
      s: clamp(next.s, 0, 1),
      v: clamp(next.v, 0, 1),
    };
    setHsv(clamped);
    const nextHex = hsvToHex(clamped.h, clamped.s, clamped.v);
    setHexDraft(nextHex);
    onChange(nextHex);
  };

  const onAreaPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    commitHsv({
      ...hsvRef.current,
      s: pointerRatio(event, 'x'),
      v: 1 - pointerRatio(event, 'y'),
    });
  };

  const onHuePointer = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    commitHsv({ ...hsvRef.current, h: pointerRatio(event, 'x') * 360 });
  };

  const pickFromScreen = async () => {
    const EyeDropperCtor = (
      window as Window & {
        EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
      }
    ).EyeDropper;
    if (!EyeDropperCtor) return;
    try {
      const result = await new EyeDropperCtor().open();
      onChange(normalizeHex(result.sRGBHex));
    } catch {
      /* user cancelled */
    }
  };

  const hueColor = hsvToHex(hsv.h, 1, 1);
  const canPickScreen = typeof window !== 'undefined' && 'EyeDropper' in window;

  return (
    <div data-slot="color-picker" className={cn('flex w-[15.5rem] flex-col gap-2.5', className)}>
      <div
        role="slider"
        aria-label="Saturation and brightness"
        aria-valuetext={hex}
        tabIndex={0}
        className="relative h-36 w-full cursor-crosshair overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-strong)] touch-none"
        style={{
          backgroundImage: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${hueColor})`,
        }}
        onPointerDown={onAreaPointer}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) onAreaPointer(event);
        }}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 0.08 : 0.02;
          if (event.key === 'ArrowRight') {
            event.preventDefault();
            commitHsv({ ...hsv, s: hsv.s + step });
          } else if (event.key === 'ArrowLeft') {
            event.preventDefault();
            commitHsv({ ...hsv, s: hsv.s - step });
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            commitHsv({ ...hsv, v: hsv.v + step });
          } else if (event.key === 'ArrowDown') {
            event.preventDefault();
            commitHsv({ ...hsv, v: hsv.v - step });
          }
        }}
      >
        <span
          className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.55)]"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, backgroundColor: hex }}
        />
      </div>

      <div
        role="slider"
        aria-label="Hue"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        tabIndex={0}
        className="relative h-3 w-full cursor-pointer rounded-full touch-none"
        style={{
          background:
            'linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%)',
        }}
        onPointerDown={onHuePointer}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) onHuePointer(event);
        }}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 12 : 3;
          if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
            event.preventDefault();
            commitHsv({ ...hsv, h: hsv.h + step });
          } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
            event.preventDefault();
            commitHsv({ ...hsv, h: hsv.h - step });
          }
        }}
      >
        <span
          className="pointer-events-none absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.55)]"
          style={{ left: `${(hsv.h / 360) * 100}%`, backgroundColor: hueColor }}
        />
      </div>

      <div className="flex items-center gap-1.5">
        <span
          className="size-8 shrink-0 rounded-[var(--radius-sm)] border border-[var(--border-strong)] shadow-inner"
          style={{ backgroundColor: hex }}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <Label htmlFor={hexId} className="sr-only">
            Hex color
          </Label>
          <Input
            id={hexId}
            value={hexDraft}
            spellCheck={false}
            autoComplete="off"
            aria-label="Hex color"
            className="h-8 font-mono-ui text-[11px] uppercase"
            onChange={(event) => {
              const next = event.target.value.startsWith('#')
                ? event.target.value
                : `#${event.target.value}`;
              setHexDraft(next);
              if (isHexColor(next)) onChange(normalizeHex(next));
            }}
            onBlur={() => setHexDraft(hex)}
          />
        </div>
        {canPickScreen && (
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            title="Pick from screen"
            aria-label="Pick from screen"
            onClick={() => void pickFromScreen()}
          >
            <Pipette />
          </Button>
        )}
      </div>

      {swatches.length > 0 && (
        <div className="grid grid-cols-6 gap-1.5">
          {swatches.map((swatch) => {
            const active = normalizeHex(swatch) === hex;
            return (
              <button
                key={swatch}
                type="button"
                title={swatch}
                aria-label={`Use ${swatch}`}
                onClick={() => onChange(normalizeHex(swatch))}
                className={cn(
                  'h-6 rounded-[4px] border cursor-pointer transition-transform hover:scale-105',
                  active
                    ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
                    : 'border-[var(--border-subtle)]'
                )}
                style={{ backgroundColor: swatch }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
