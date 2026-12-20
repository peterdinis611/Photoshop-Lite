import React, { useEffect, useEffectEvent, useRef } from 'react';
import type { DriveStep, Driver } from 'driver.js';
import { useEditorStore } from '../../store/editorStore';
import {
  ONBOARDING_STEPS,
  formatTourDescription,
  markOnboardingComplete,
  prepareTourTarget,
} from './onboardingSteps';

function toDriveSteps(): DriveStep[] {
  return ONBOARDING_STEPS.map((step) => ({
    element: step.element,
    skipMissingElement: true,
    disableActiveInteraction: true,
    onHighlightStarted: () => prepareTourTarget(step),
    popover: {
      title: step.title,
      description: formatTourDescription(step),
      side: step.side,
      align: step.align,
    },
  }));
}

async function buildDriver(onDone: () => void): Promise<Driver> {
  const [{ driver }, _css] = await Promise.all([
    import('driver.js'),
    import('driver.js/dist/driver.css'),
  ]);

  return driver({
    animate: true,
    allowClose: true,
    overlayOpacity: 0.78,
    overlayColor: '#0b0c0f',
    stagePadding: 8,
    stageRadius: 10,
    smoothScroll: true,
    skipMissingElement: true,
    disableActiveInteraction: true,
    showProgress: true,
    progressText: '{{current}} / {{total}}',
    nextBtnText: 'Next',
    prevBtnText: 'Back',
    doneBtnText: 'Start editing',
    popoverClass: 'px-driver-popover',
    steps: toDriveSteps(),
    onPopoverRender: (popover, { index }) => {
      const step = ONBOARDING_STEPS[index ?? 0];
      if (!step) return;
      let kicker = popover.wrapper.querySelector('.px-driver-kicker');
      if (!kicker) {
        kicker = document.createElement('div');
        kicker.className = 'px-driver-kicker';
        popover.title.before(kicker);
      }
      kicker.textContent = step.eyebrow;
    },
    onDestroyed: () => {
      markOnboardingComplete();
      onDone();
    },
  });
}

/** Product tour powered by driver.js (loaded on demand). */
export const OnboardingTour: React.FC = () => {
  const open = useEditorStore((s) => s.isOnboardingOpen);
  const setOpen = useEditorStore((s) => s.setOnboardingOpen);
  const driverRef = useRef<Driver | null>(null);

  const finish = useEffectEvent(() => {
    setOpen(false);
  });

  useEffect(() => {
    if (!open) {
      driverRef.current?.destroy();
      driverRef.current = null;
      return;
    }

    let cancelled = false;
    let t = 0;

    void buildDriver(() => finish()).then((d) => {
      if (cancelled) {
        d.destroy();
        return;
      }
      driverRef.current = d;
      t = window.setTimeout(() => d.drive(), 120);
    });

    return () => {
      cancelled = true;
      window.clearTimeout(t);
      driverRef.current?.destroy();
      driverRef.current = null;
    };
  }, [open]);

  return null;
};
