import * as React from 'react';
import { ColorPicker } from '@/components/ui/color-picker';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { isHexColor, normalizeHex } from '@/lib/color';
import { cn } from '@/lib/utils';

interface ColorSwatchProps {
  value: string;
  onChange: (hex: string) => void;
  label?: string;
  title?: string;
  className?: string;
  style?: React.CSSProperties;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  swatches?: string[];
}

export function ColorSwatch({
  value,
  onChange,
  label,
  title,
  className,
  style,
  side = 'right',
  align = 'start',
  swatches,
}: ColorSwatchProps) {
  const hex = normalizeHex(value);
  const transparent = value === 'transparent' || value === 'none';
  const accessible = label || title || 'Pick color';

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={title || (label ? `${label}: ${transparent ? 'transparent' : hex}` : `Pick color ${hex}`)}
          aria-label={accessible}
          className={cn(
            'relative shrink-0 cursor-pointer overflow-hidden rounded-[var(--radius-sm)] border-2 border-[var(--border-strong)] shadow-inner ring-offset-1 hover:ring-1 hover:ring-[var(--accent)]',
            className
          )}
          style={
            transparent
              ? {
                  backgroundImage:
                    'linear-gradient(45deg, #3a4252 25%, transparent 25%), linear-gradient(-45deg, #3a4252 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #3a4252 75%), linear-gradient(-45deg, transparent 75%, #3a4252 75%)',
                  backgroundSize: '8px 8px',
                  backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0',
                  backgroundColor: '#1c2029',
                  ...style,
                }
              : { backgroundColor: isHexColor(value) ? hex : value, ...style }
          }
        />
      </PopoverTrigger>
      <PopoverContent
        side={side}
        align={align}
        sideOffset={8}
        className="z-[420] w-auto gap-0 border border-[var(--border-strong)] bg-[var(--bg-toolbar)] p-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.45)]"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <ColorPicker value={hex} onChange={onChange} swatches={swatches} />
      </PopoverContent>
    </Popover>
  );
}
