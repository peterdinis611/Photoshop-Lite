import { sileo, type SileoOptions } from 'sileo';

const AI_TOAST_ID = 'ai-status';
const TOAST_FILL = '#252b38';
const TOAST_ROUNDNESS = 12;

/** Runtime accepts `id` so AI progress can morph in place; public types omit it. */
type ToastCall = SileoOptions & { id?: string };

let toastSeq = 0;

function nextToastId() {
  toastSeq += 1;
  return `pl-toast-${toastSeq}`;
}

function fire(
  kind: 'success' | 'error' | 'info' | 'loading',
  message: string,
  description?: string,
  extra?: Partial<ToastCall>
) {
  const opts: ToastCall = {
    title: message,
    description,
    fill: TOAST_FILL,
    roundness: TOAST_ROUNDNESS,
    duration: kind === 'loading' ? null : kind === 'error' ? 5600 : 4200,
    id: extra?.id ?? nextToastId(),
    ...extra,
  };

  if (kind === 'loading') {
    return sileo.show({ ...opts, type: 'loading' } as SileoOptions);
  }
  return sileo[kind](opts as SileoOptions);
}

/** Darkroom-themed toast helpers (Sileo). */
export const notify = {
  success(message: string, description?: string) {
    return fire('success', message, description);
  },
  error(message: string, description?: string) {
    return fire('error', message, description);
  },
  info(message: string, description?: string) {
    return fire('info', message, description);
  },
  loading(message: string, description?: string) {
    return fire('loading', message, description);
  },
  dismiss(id?: string | number) {
    if (id === undefined) {
      sileo.clear();
      return;
    }
    sileo.dismiss(String(id));
  },
  /** Shared id so AI progress/success/error replace one toast. */
  ai: {
    id: AI_TOAST_ID,
    loading(message: string, description?: string) {
      return fire('loading', message, description, {
        id: AI_TOAST_ID,
        duration: null,
      });
    },
    success(message: string, description?: string) {
      return fire('success', message, description, {
        id: AI_TOAST_ID,
        duration: 4500,
      });
    },
    error(message: string, description?: string) {
      return fire('error', message, description, {
        id: AI_TOAST_ID,
        duration: 4500,
      });
    },
    dismiss() {
      sileo.dismiss(AI_TOAST_ID);
    },
  },
};

export { sileo as toast };
