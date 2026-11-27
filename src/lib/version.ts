import { useEffect, useState } from 'react';

/** Id of the build that is running. */
export const APP_VERSION = __APP_VERSION__;

/** How often an open tab looks for a new build. */
export const CHECK_EVERY_MS = 5 * 60 * 1000;
/** Coming back to the tab checks again, but not more often than this. */
const MIN_GAP_MS = 30 * 1000;

/** Id of the build on the server, or null if it can't be read (offline, dev server). */
export async function fetchLatestVersion(): Promise<string | null> {
  try {
    // Relative, so it works from /<repository>/. The query and no-store skip every cache.
    const response = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    const version = (data as { version?: unknown } | null)?.version;
    return typeof version === 'string' ? version : null;
  } catch {
    return null;
  }
}

/**
 * True once a newer build is live than the one running. Checks when the app
 * opens, when the tab comes back into view, and every few minutes.
 */
export function useUpdateAvailable(enabled = !import.meta.env.DEV): boolean {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (!enabled || available) return;
    let lastCheck = 0;
    let cancelled = false;

    const check = async () => {
      if (Date.now() - lastCheck < MIN_GAP_MS) return;
      lastCheck = Date.now();
      const latest = await fetchLatestVersion();
      if (!cancelled && latest !== null && latest !== APP_VERSION) setAvailable(true);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check();
    };

    void check();
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [enabled, available]);

  return available;
}
