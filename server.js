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
    timeout: 9000,
    headers: {
      ...req.headers,
      host: 'generativelanguage.googleapis.com',
      'content-length': body.length
    }
  };

  let retried = false;
  const retryNext = (reason) => {
    if (retried) return;
    retried = true;
    console.log(`Попытка ${idx + 1} (${targetModel}) сбой (${reason}) -> дальше`);
    if (idx + 1 < MODELS.length) {
      return forward(req, body, res, idx + 1);
    }
    if (!res.headersSent) {
      res.writeHead(502);
      res.end(reason);
    }
  };

  const proxy = https.request(options, (proxyRes) => {
    const isRetryable = [429, 404, 500, 503].includes(proxyRes.statusCode);
    if (isRetryable && idx + 1 < MODELS.length) {
      proxyRes.resume();
      return retryNext(`статус ${proxyRes.statusCode}`);
    }
    console.log(`ФИНАЛ на попытке ${idx + 1} (${targetModel}) | Статус: ${proxyRes.statusCode}`);
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res, { end: true });
  });

  proxy.on('timeout', () => {
    proxy.destroy();
    retryNext('timeout');
  });

  proxy.on('error', (err) => {
    retryNext(err.message);
  });

  proxy.end(body);
}

http.createServer((req, res) => {
  const chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', () => forward(req, Buffer.concat(chunks), res, 0));
}).listen(process.env.PORT || 3000);
