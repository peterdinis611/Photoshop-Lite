import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('sileo', () => ({
  sileo: {
    show: vi.fn((opts: unknown) => ({ id: 'l', opts })),
    success: vi.fn((opts: unknown) => ({ id: 's', opts })),
    error: vi.fn((opts: unknown) => ({ id: 'e', opts })),
    info: vi.fn((opts: unknown) => ({ id: 'm', opts })),
    dismiss: vi.fn(),
    clear: vi.fn(),
  },
}));

import { sileo } from 'sileo';
import { notify } from './notify';

describe('notify', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('forwards success / error / info / loading to sileo', () => {
    notify.success('Saved', 'cloud');
    notify.error('Failed', 'boom');
    notify.info('Note');
    notify.loading('Working');

    expect(sileo.success).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Saved', description: 'cloud' })
    );
    expect(sileo.error).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Failed', description: 'boom' })
    );
    expect(sileo.info).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Note', description: undefined })
    );
    expect(sileo.show).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Working',
        description: undefined,
        type: 'loading',
        duration: null,
      })
    );
  });

  it('uses a stable AI toast id for loading → success → dismiss', () => {
    notify.ai.loading('Cutout', '40%');
    expect(sileo.show).toHaveBeenCalledWith(
      expect.objectContaining({
        id: notify.ai.id,
        title: 'Cutout',
        description: '40%',
        type: 'loading',
        duration: null,
      })
    );

    notify.ai.success('Done', 'Layer ready');
    expect(sileo.success).toHaveBeenCalledWith(
      expect.objectContaining({
        id: notify.ai.id,
        title: 'Done',
        description: 'Layer ready',
      })
    );

    notify.ai.error('Failed', 'timeout');
    expect(sileo.error).toHaveBeenCalledWith(
      expect.objectContaining({
        id: notify.ai.id,
        title: 'Failed',
        description: 'timeout',
      })
    );

    notify.ai.dismiss();
    expect(sileo.dismiss).toHaveBeenCalledWith(notify.ai.id);
  });
});
