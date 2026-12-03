import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect } from 'react';

let next = 0;

/**
 * Keeps the screen on while the calling screen is mounted (and `on` is true).
 * Unlike expo-keep-awake's own hook it never throws: on the web a wake lock can be
 * refused (a hidden tab), and releasing one that was never granted is an error there.
 * The release waits for the request, and each mount has its own tag, so a quick
 * leave-and-return cannot release the new hold.
 */
export function useScreenOn(on = true) {
  useEffect(() => {
    if (!on) return;
    const tag = `screen-on-${++next}`;
    const held = activateKeepAwakeAsync(tag).then(() => true, () => false);
    return () => {
      held.then((ok) => {
        if (!ok) return;
        try { Promise.resolve(deactivateKeepAwake(tag)).catch(() => undefined); } catch { /* not held */ }
      });
    };
  }, [on]);
}
