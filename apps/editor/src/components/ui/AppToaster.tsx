import { Toaster } from 'sileo';

const TOAST_OPTIONS = {
  fill: '#252b38',
  roundness: 12,
};

/** Sileo host — industrial darkroom chrome, bottom-right above the status bar. */
export function AppToaster() {
  return (
    <Toaster
      position="bottom-right"
      offset={{ bottom: 52, right: 16 }}
      options={TOAST_OPTIONS}
    />
  );
}
