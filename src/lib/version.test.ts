import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { APP_VERSION, CHECK_EVERY_MS, fetchLatestVersion, useUpdateAvailable } from './version';

const serve = (body: unknown, ok = true) =>
  vi.fn().mockResolvedValue({ ok, json: () => Promise.resolve(body) } as Response);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('fetchLatestVersion', () => {
  it('reads the version without using the cache', async () => {
    const fetchMock = serve({ version: 'abc' });
    vi.stubGlobal('fetch', fetchMock);
    expect(await fetchLatestVersion()).toBe('abc');
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/^version\.json\?t=\d+$/);
    expect(options).toEqual({ cache: 'no-store' });
  });

  it('gives null when the file is missing, broken or unreachable', async () => {
    vi.stubGlobal('fetch', serve({}, false));
    expect(await fetchLatestVersion()).toBeNull();
    vi.stubGlobal('fetch', serve({ version: 3 }));
    expect(await fetchLatestVersion()).toBeNull();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    expect(await fetchLatestVersion()).toBeNull();
  });
});

describe('useUpdateAvailable', () => {
  it('stays false while the server has the same build', async () => {
    const fetchMock = serve({ version: APP_VERSION });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useUpdateAvailable(true));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });

  it('turns true when a newer build is live', async () => {
    vi.stubGlobal('fetch', serve({ version: 'newer' }));
    const { result } = renderHook(() => useUpdateAvailable(true));
    await waitFor(() => expect(result.current).toBe(true));
  });

  it('checks again every few minutes', async () => {
    vi.useFakeTimers();
    const fetchMock = serve({ version: APP_VERSION });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useUpdateAvailable(true));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockResolvedValue({ ok: true, json: () => Promise.resolve({ version: 'newer' }) } as Response);
    await act(() => vi.advanceTimersByTimeAsync(CHECK_EVERY_MS));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current).toBe(true);
  });

  it('does nothing when turned off (dev server)', () => {
    const fetchMock = serve({ version: 'newer' });
    vi.stubGlobal('fetch', fetchMock);
    renderHook(() => useUpdateAvailable(false));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
