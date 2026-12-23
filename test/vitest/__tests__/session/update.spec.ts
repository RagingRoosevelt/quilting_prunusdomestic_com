import { describe, expect, it, vi } from 'vitest';

describe('app update reload', () => {
  it('reloads after Reload in a tab that had no service worker at first', async () => {
    // First visit: no worker controls the page when the app starts.
    const sw = Object.assign(new EventTarget(), { controller: null as object | null });
    vi.stubGlobal('navigator', { serviceWorker: sw });
    const reload = vi.fn();
    vi.stubGlobal('window', { location: { reload } });
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('offline'))),
    );
    const { ready, reload: press } = await import('@/session/update');

    // The first worker installs and claims the page: not an update, no reload.
    sw.controller = {};
    sw.dispatchEvent(new Event('controllerchange'));
    expect(reload).not.toHaveBeenCalled();

    // Later a new version is downloaded and waiting; the quilter presses Reload.
    const waiting = { postMessage: vi.fn() };
    ready({ waiting } as unknown as ServiceWorkerRegistration);
    press();
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    sw.dispatchEvent(new Event('controllerchange'));
    expect(reload).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
});
