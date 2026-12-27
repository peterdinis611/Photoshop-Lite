const STORAGE_KEY = 'px_onboarding_done';

export type OnboardingSide = 'top' | 'right' | 'bottom' | 'left';
export type OnboardingAlign = 'start' | 'center' | 'end';
export type SidebarPrepare = 'layers' | 'actions' | 'channels' | 'navigator';

export type OnboardingStep = {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  tips: readonly string[];
  element: string;
  side: OnboardingSide;
  align: OnboardingAlign;
  prepare?: SidebarPrepare;
};

/** Kept for tests / docs — maps to driver.js steps. */
export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    id: 'welcome',
    eyebrow: 'Darkroom · 01',
    title: 'Welcome to PhotoshopLite',
    body: 'A browser darkroom for layers, retouch, and AI. This short tour shows the workspace — skip anytime and reopen from Edit → Product Tour.',
    tips: ['Drop photos onto the empty canvas to start', 'Everything runs locally unless you use Cloud Lab'],
    element: '[data-tour="tour-nav"]',
    side: 'bottom',
    align: 'start',
  },
  {
    id: 'options',
    eyebrow: 'Options · 02',
    title: 'Tool options bar',
    body: 'The strip under the menus follows the active tool. Move shows alignment and flip; Brush shows size, hardness, and color.',
    tips: ['Pick a tool, then tune it here', 'Primary color lives on the left rail'],
    element: '[data-tour="tour-options"]',
    side: 'bottom',
    align: 'start',
  },
  {
    id: 'tools',
    eyebrow: 'Tools · 03',
    title: 'Left tool rail',
    body: 'Select Move (V) to drag layers. Brush (B) paints. Measure (Shift+I) reads distance and angle. Scroll the rail for clone, heal, type, and liquify.',
    tips: ['B brush · E eraser · G fill · R blur', '[ ] change brush size · X swap colors'],
    element: '[data-tour="tour-tools"]',
    side: 'right',
    align: 'start',
  },
  {
    id: 'canvas',
    eyebrow: 'Canvas · 04',
    title: 'Canvas & project',
    body: 'The center stage is your document. Drop large photos — the document sizes to fit. Space+drag pans; ⌘0 fits the plate to the window.',
    tips: ['⌘0 fit · ⌘1 actual size', 'Image → Image Size… to shrink / optimize'],
    element: '[data-tour="tour-canvas"]',
    side: 'left',
    align: 'center',
  },
  {
    id: 'sidebar',
    eyebrow: 'Panels · 05',
    title: 'Inspector panels',
    body: 'The right rail holds Layers, Tone, Lab, Channels, Navigator, History, and more. Click the active tab again — or the edge toggle — to collapse it and give the canvas room.',
    tips: ['Channels isolates R/G/B on the canvas', 'Navigator is a live mini-map of the plate'],
    element: '[data-tour="tour-sidebar"]',
    side: 'left',
    align: 'start',
    prepare: 'layers',
  },
  {
    id: 'actions',
    eyebrow: 'Actions · 06',
    title: 'Record macros',
    body: 'Open the Actions tab and hit Record, edit as usual, then stop. Replay the same steps on any other photo — handy for repeat looks.',
    tips: ['A red badge on the tab means recording is live', 'Lab → Batch applies a look to many files'],
    element: '[data-tour="tour-sidebar"]',
    side: 'left',
    align: 'center',
    prepare: 'actions',
  },
  {
    id: 'menus',
    eyebrow: 'Menus · 07',
    title: 'Filter menu & Stock & CC',
    body: 'Filter has Revive, Cleanup, Remove Background, plus classic looks like Mosaic and Find Edges. File → Stock & CC Photos pulls free-licence images onto the canvas.',
    tips: ['Stock & CC is also on the empty canvas', 'File → Save to Cloud when the API is running'],
    element: '[data-tour="tour-nav"]',
    side: 'bottom',
    align: 'center',
  },
  {
    id: 'status',
    eyebrow: 'Status · 08',
    title: 'Status bar',
    body: 'The bottom bar reports document size, zoom, visible layers, and a hint for the current tool. Use it as a live readout while you work.',
    tips: ['Hand (H) and Zoom (Z) sit on the status bar too', 'Grid and rulers toggle from View'],
    element: '[data-tour="tour-status"]',
    side: 'top',
    align: 'start',
  },
  {
    id: 'ship',
    eyebrow: 'Ship · 09',
    title: 'Save & export',
    body: '⌘S saves a local project. ⌘⇧S saves to the API cloud (workspace-isolated). ⌘E exports PNG/JPEG/WEBP. Type a plate name in the Name field beside the logo.',
    tips: ['Edit → Keyboard Shortcuts for the full list', 'Replay this tour anytime from Edit → Product Tour'],
    element: '[data-tour="tour-project-title"]',
    side: 'bottom',
    align: 'start',
  },
];

export function formatTourDescription(step: OnboardingStep): string {
  const tips = step.tips
    .map((tip) => `<li>${escapeHtml(tip)}</li>`)
    .join('');
  return `<p>${escapeHtml(step.body)}</p><ul class="px-driver-tips">${tips}</ul>`;
}

export function prepareTourTarget(step: OnboardingStep): void {
  if (!step.prepare) return;
  const tab = document.getElementById(`sidebar-tab-${step.prepare}`);
  if (!tab) return;
  if (tab.getAttribute('aria-selected') === 'true') return;
  tab.click();
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function hasCompletedOnboarding(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markOnboardingComplete(): void {
  try {
    localStorage.setItem(STORAGE_KEY, '1');
  } catch {
    /* ignore */
  }
}

export { STORAGE_KEY };
