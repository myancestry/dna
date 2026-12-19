export async function needsIsolationReload(): Promise<boolean> {
  if (!globalThis.isSecureContext || !('serviceWorker' in navigator)) {
    return false;
  }

  const url = new URL('isolation-sw.js', document.baseURI);
  const key = `mydna-isolation:${url.pathname}`;
  const pending = new AbortController();
  const timer = setTimeout(() => pending.abort(), 8_000);

  try {
    if (sessionStorage.getItem(key)) {
      return false;
    }

    const workers = navigator.serviceWorker;

    const ready = await new Promise<boolean>((resolve) => {
      const check = (): void => {
        if (workers.controller?.scriptURL === url.href) {
          resolve(true);
        }
      };

      pending.signal.addEventListener('abort', () => resolve(false), {
        once: true,
      });

      workers.addEventListener('controllerchange', check, {
        signal: pending.signal,
      });

      workers.register(url, { scope: './' }).then(check, () => resolve(false));
    });

    if (!ready) {
      return false;
    }

    sessionStorage.setItem(key, '1');

    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    pending.abort();
  }
}
