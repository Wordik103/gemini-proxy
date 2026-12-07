const http = require('http');
const https = require('https');

const MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-flash-lite-latest',
  'NATIVE'
];

function forward(req, body, res, idx) {
  if (req.url === '/' || req.url === '/favicon.ico') {
    res.writeHead(200);
    return res.end('Proxy is running');
  }

  const targetModel = MODELS[idx];
  const path = targetModel === 'NATIVE'
    ? req.url
    : req.url
        .replace(/\/v1\//, '/v1beta/')
        .replace(/models\/[^:/?]+/, 'models/' + targetModel);

  const options = {
    hostname: 'generativelanguage.googleapis.com',
    port: 443,
    path: path,
    method: req.method,
    timeout: 3000,
    headers: {
      ...req.headers,
      host: 'generativelanguage.googleapis.com',
      'content-length': body.length
    }
  };

  const proxy = https.request(options, (proxyRes) => {
    const isRetryable = [429, 404, 500, 503].includes(proxyRes.statusCode);
    if (isRetryable && idx + 1 < MODELS.length) {
      proxyRes.resume();
      console.log(`Попытка ${idx + 1} (${targetModel}) | Статус: ${proxyRes.statusCode} -> дальше`);
      return forward(req, body, res, idx + 1);
    }
    console.log(`ФИНАЛ на попытке ${idx + 1} (${targetModel}) | Статус: ${proxyRes.statusCode}`);
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res, { end: true });
  });

  proxy.on('timeout', () => {
    proxy.destroy();
    if (idx + 1 < MODELS.length) {
      return forward(req, body, res, idx + 1);
    }
    res.writeHead(504);
    res.end('Timeout');
  });

  proxy.on('error', (err) => {
    if (!res.headersSent) {
      res.writeHead(500);
      res.end(err.message);
    }
  });

  proxy.end(body);
}

http.createServer((req, res) => {
  const chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', () => forward(req, Buffer.concat(chunks), res, 0));
}).listen(process.env.PORT || 3000);
