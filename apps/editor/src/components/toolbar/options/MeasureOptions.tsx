import React from 'react';
import { useEditorStore } from '../../../store/editorStore';
import { OptChip, OptHint } from '../../ui/OptionControls';

export const MeasureOptions: React.FC = () => {
  const reading = useEditorStore((s) => s.measureReading);
  const setMeasureReading = useEditorStore((s) => s.setMeasureReading);

  if (!reading) {
    return <OptHint>Drag a line · Shift snaps to 45° · D distance · A angle</OptHint>;
  }

  const cell = (label: string, value: string) => (
    <span className="font-mono-ui text-[var(--text-muted)]">
      {label}{' '}
      <span className="text-[var(--text-primary)] tabular-nums">{value}</span>
    </span>
  );

  return (
    <div className="flex items-center gap-3">
      {cell('X1', reading.x1.toFixed(1))}
      {cell('Y1', reading.y1.toFixed(1))}
      {cell('W', reading.width.toFixed(1))}
      {cell('H', reading.height.toFixed(1))}
      {cell('A', `${reading.angle.toFixed(1)}°`)}
      {cell('D', `${reading.distance.toFixed(1)} px`)}
      <OptChip onClick={() => setMeasureReading(null)}>Clear</OptChip>
    </div>
  );
};
