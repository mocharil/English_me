import { useEffect, useRef } from 'react';

type KeyMap = Record<string, (() => void) | undefined>;

/**
 * Keyboard shortcuts for the current screen. Keys are `event.key` values ("1", "Enter", " ").
 * Ignored while typing in a field, except for combos written as "Ctrl+<key>".
 */
export function useHotkeys(map: KeyMap, enabled = true) {
  const ref = useRef(map);
  ref.current = map;
  useEffect(() => {
    if (!enabled) return;
    const on = (e: KeyboardEvent) => {
      if (e.altKey || e.metaKey) return;
      const el = e.target as HTMLElement | null;
      const typing = !!el?.closest('input, textarea, select, [contenteditable="true"]');
      if (typing && !e.ctrlKey) return;
      // Audio, close and link controls keep their own Enter / Space behaviour.
      if ((e.key === 'Enter' || e.key === ' ') && el?.closest('.speak-btn, .bubble, .icon-btn, a, dialog')) return;
      const fn = ref.current[(e.ctrlKey ? 'Ctrl+' : '') + e.key];
      if (!fn) return;
      e.preventDefault();
      if (!e.repeat) fn();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [enabled]);
}
