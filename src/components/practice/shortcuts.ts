const SELF_ACTIVATING = "button:not(:disabled), a[href], summary, [role='button']";

export function isDialogOpen(): boolean {
  return document.querySelector("dialog[open]") !== null;
}

export function activatesItself(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(SELF_ACTIVATING) !== null;
}
