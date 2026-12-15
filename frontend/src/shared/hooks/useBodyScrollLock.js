import { useEffect } from 'react';

/**
 * Module-level lock counter so that stacked consumers
 * (e.g. a LoadingSpinner mounted on top of an open Modal)
 * never release the scroll lock prematurely.
 *
 * @type {number}
 */
let lockCount = 0;

/**
 * The body overflow value captured before the first lock was applied.
 * Restored when the last lock is released.
 *
 * @type {string | null}
 */
let previousOverflow = null;

/**
 * useBodyScrollLock
 *
 * Increments a module-level reference counter when `active` is true and
 * decrements it on deactivation / unmount.  Body scroll is locked only while
 * the counter is > 0 and released only when the counter returns to 0, so
 * multiple simultaneous consumers (e.g. a modal + a loading spinner) cooperate
 * without racing each other.
 *
 * @param {boolean} active - Whether this consumer currently needs the lock.
 */
const useBodyScrollLock = (active) => {
  useEffect(() => {
    if (!active) return;

    lockCount += 1;

    if (lockCount === 1) {
      // First lock: save current value and apply hidden
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }

    return () => {
      lockCount -= 1;

      if (lockCount === 0) {
        // Last lock released: restore and reset the saved value
        document.body.style.overflow = previousOverflow ?? '';
        previousOverflow = null;
      }
    };
  }, [active]);
};

export default useBodyScrollLock;
