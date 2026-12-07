export const config = {
  runtime: 'edge',
};

export default async function handler(req) {
  const url = new URL(req.url);
  url.hostname = 'https://googleapis.com';
  url.pathname = url.pathname.replace(/^\/api/, '');

  const headers = new Headers(req.headers);
  headers.set('Host', 'https://googleapis.com');

  return fetch(url.toString(), {
    method: req.method,
    headers: headers,
    body: req.body,
  });
}
