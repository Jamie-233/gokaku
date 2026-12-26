"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";

type ToggleEventLike = Event & { newState?: string };

export function closePopover(element: HTMLElement | null) {
  if (!element || typeof element.hidePopover !== "function") return;
  try {
    if (element.matches(":popover-open")) element.hidePopover();
  } catch {
    return;
  }
}

export function moveMenuFocus(event: KeyboardEvent<HTMLElement>) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)")];
  if (items.length === 0) return;
  event.preventDefault();
  const current = document.activeElement instanceof HTMLElement ? items.indexOf(document.activeElement) : -1;
  if (event.key === "Home") {
    items[0].focus();
    return;
  }
  if (event.key === "End") {
    items[items.length - 1].focus();
    return;
  }
  const step = event.key === "ArrowDown" ? 1 : -1;
  const next = current === -1 ? (step > 0 ? 0 : items.length - 1) : (current + step + items.length) % items.length;
  items[next].focus();
}

export function useNavPopover(pathname: string) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const close = useCallback(() => {
    closePopover(popoverRef.current);
  }, []);

  const onTriggerKeyDown = useCallback((event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const popover = popoverRef.current;
    if (!popover || !popover.matches(":popover-open")) return;
    const items = [...popover.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)")];
    if (items.length === 0) return;
    event.preventDefault();
    items[event.key === "ArrowDown" ? 0 : items.length - 1].focus();
  }, []);

  useEffect(() => {
    const popover = popoverRef.current;
    if (!popover) return;
    const handleToggle = (event: Event) => {
      setOpen((event as ToggleEventLike).newState === "open");
    };
    popover.addEventListener("toggle", handleToggle);
    return () => {
      popover.removeEventListener("toggle", handleToggle);
    };
  }, []);

  useEffect(() => {
    closePopover(popoverRef.current);
  }, [pathname]);

  useEffect(() => {
    const handleNavigate = () => {
      closePopover(popoverRef.current);
    };
    window.addEventListener("popstate", handleNavigate);
    window.addEventListener("hashchange", handleNavigate);
    return () => {
      window.removeEventListener("popstate", handleNavigate);
      window.removeEventListener("hashchange", handleNavigate);
    };
  }, []);

  return { popoverRef, open, close, onTriggerKeyDown };
}
