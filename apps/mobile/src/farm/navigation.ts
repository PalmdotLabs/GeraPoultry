// A short drag or a vertical scroll at the left edge must never dismiss a form.
export function isBackDrag({
  x0,
  dx,
  dy,
  numberActiveTouches,
}: {
  x0: number;
  dx: number;
  dy: number;
  numberActiveTouches: number;
}) {
  return (
    x0 >= 0 &&
    x0 <= 24 &&
    numberActiveTouches === 1 &&
    dx >= 12 &&
    dx > Math.abs(dy) * 2
  );
}

export function completesBackDrag(dx: number, dy: number, width: number) {
  return dx >= Math.min(110, width * 0.25) && dx > 2 * Math.abs(dy);
}

export function inlineActions(
  height: number,
  fontScale: number,
  keyboardVisible: boolean,
) {
  return keyboardVisible || height < 640 || fontScale >= 1.3;
}

export function homeBackTarget(
  accountOpen: boolean,
  historyOpen: boolean,
  canReturnToWork: boolean,
) {
  if (accountOpen) return 'account';
  if (historyOpen) return 'history';
  return canReturnToWork ? 'work' : null;
}
