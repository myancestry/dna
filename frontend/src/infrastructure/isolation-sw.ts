import { isolation, policy } from './policy';

declare const self: ServiceWorkerGlobalScope;

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (
    request.method === 'GET' &&
    url.origin === self.location.origin &&
    url.href.startsWith(self.registration.scope)
  ) {
    event.respondWith(serve(request));
  }
});

async function serve(request: Request): Promise<Response> {
  const response = await fetch(request);

  if (!response.ok || response.type === 'opaque' || response.redirected) {
    return response;
  }

  const headers = new Headers(response.headers);

  const additions = {
    ...isolation,
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Content-Security-Policy': policy,
  };

  for (const [name, value] of Object.entries(additions)) {
    headers.set(name, value);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
