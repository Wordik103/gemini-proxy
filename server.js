const http = require('http');
const https = require('https');

const MODELS = [
  'NATIVE',
  'gemini-flash-latest',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
  'gemini-3-flash-preview'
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
    headers: {
      ...req.headers,
      host: 'generativelanguage.googleapis.com',
      'content-length': body.length
    }
  };

  const proxy = https.request(options, (proxyRes) => {
    if ((proxyRes.statusCode === 429 || proxyRes.statusCode === 404) && idx + 1 < MODELS.length) {
      let errBody = '';
      proxyRes.on('data', chunk => errBody += chunk);
      proxyRes.on('end', () => {
        console.log(`Попытка ${idx + 1} (${targetModel}) | URL: ${path.split('?')[0]} | Статус: ${proxyRes.statusCode} | Ответ: ${errBody.replace(/\s+/g, ' ').slice(0, 180)}`);
        forward(req, body, res, idx + 1);
      });
      return;
    }
    console.log(`ФИНАЛ на попытке ${idx + 1} (${targetModel}) | URL: ${path.split('?')[0]} | Статус: ${proxyRes.statusCode}`);
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res, { end: true });
  });

  proxy.on('error', (err) => {
    res.writeHead(500);
    res.end(err.message);
  });

  proxy.end(body);
}

http.createServer((req, res) => {
  const chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', () => forward(req, Buffer.concat(chunks), res, 0));
}).listen(process.env.PORT || 3000);
