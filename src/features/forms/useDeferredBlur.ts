'use client';

import { useCallback, useEffect, useRef } from 'react';

// A field is checked when it is left (the experience document: validate on blur, never per keystroke). But a message that appears
// or disappears under a field moves everything below it, and when the visitor left the field by pressing the mouse or a finger
// on the next control, the control moves away between the press and the release and the click is lost. So a check caused by a
// press waits until the press ends, and runs after the click; one caused by the keyboard (Tab) runs at once.
//
//   const { onPointerDownCapture, defer } = useDeferredBlur();
//   <form onPointerDownCapture={onPointerDownCapture}> ... onBlur={() => defer(() => setErrors(...))}

export function useDeferredBlur() {
  const pressing = useRef(false);
  const pending = useRef<(() => void)[]>([]);

  useEffect(() => {
    const release = () => {
      pressing.current = false;
      const run = pending.current;
      pending.current = [];
      if (run.length > 0) setTimeout(() => run.forEach((fn) => fn()), 0); // after the click that the release produces
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, []);

  const onPointerDownCapture = useCallback(() => {
    pressing.current = true;
  }, []);

  const defer = useCallback((fn: () => void) => {
    if (pressing.current) pending.current.push(fn);
    else fn();
  }, []);

  return { onPointerDownCapture, defer };
}
