// Lightweight bridge: lets the TabBar trigger a native back on the home stack.
// The top screen in the home stack registers its router.back(); TabBar calls triggerGoHome().

let callback: (() => void) | null = null;

export function setGoHomeCallback(cb: (() => void) | null) {
  callback = cb;
}

export function triggerGoHome(): boolean {
  if (callback) {
    callback();
    return true;
  }
  return false;
}
