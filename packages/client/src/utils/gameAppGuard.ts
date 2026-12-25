/**
 * Global native game-app input & viewport lock.
 * Eliminates Safari/mobile rubber-band scrolling, accidental page dragging,
 * pinch-to-zoom on browser chrome, ghost image dragging, and context menus.
 */

let guardsInstalled = false;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
}

function hasScrollableAncestor(target: EventTarget | null): boolean {
  let curr: HTMLElement | null = target instanceof HTMLElement ? target : null;
  while (curr && curr !== document.body && curr !== document.documentElement) {
    const style = window.getComputedStyle(curr);
    const canScrollY =
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      curr.scrollHeight > curr.clientHeight + 1;
    const canScrollX =
      (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
      curr.scrollWidth > curr.clientWidth + 1;
    if (canScrollY || canScrollX) return true;
    curr = curr.parentElement;
  }
  return false;
}

export function installGameAppGuards(): void {
  if (guardsInstalled || typeof window === 'undefined') return;
  guardsInstalled = true;

  // 1. Lock outer document touchmove so swiping never drags or bounces the page
  document.addEventListener(
    'touchmove',
    (e: TouchEvent) => {
      if (isEditableElement(e.target)) return;
      if (e.target instanceof HTMLCanvasElement) {
        // Canvas uses touch-action: none so Three.js OrbitControls handles touch directly
        return;
      }
      if (hasScrollableAncestor(e.target)) return;
      if (e.cancelable) {
        e.preventDefault();
      }
    },
    { passive: false },
  );

  // 2. Block iOS Safari pinch/rotate page gestures
  const preventGesture = (e: Event) => {
    e.preventDefault();
  };
  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });
  document.addEventListener('gestureend', preventGesture, { passive: false });

  // 3. Block trackpad/mousewheel browser zoom (Ctrl/Cmd + wheel) outside canvas
  document.addEventListener(
    'wheel',
    (e: WheelEvent) => {
      if (e.ctrlKey && !(e.target instanceof HTMLCanvasElement)) {
        e.preventDefault();
      }
    },
    { passive: false },
  );

  // 4. Block Ctrl/Cmd + (+/- / 0) browser zoom shortcuts and accidental Spacebar page scroll
  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if (isEditableElement(e.target)) return;
    if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0'].includes(e.key)) {
      e.preventDefault();
    }
    if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
    }
  });

  // 5. Block browser context menu & ghost image/card dragging
  document.addEventListener('contextmenu', (e: MouseEvent) => {
    if (!isEditableElement(e.target)) {
      e.preventDefault();
    }
  });

  document.addEventListener('dragstart', (e: DragEvent) => {
    e.preventDefault();
  });
}
