const http = require('http');
const https = require('https');

const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.6-flash-lite', 'gemini-3.5-flash'];

function forward(req, body, res, idx) {
  const path = idx === 0 ? req.url : req.url.replace(/models\/[^:]+/, 'models/' + MODELS[idx]);
  const options = {
    hostname: 'generativelanguage.googleapis.com',
    port: 443,
    path: path,
    method: req.method,
     headers: { ...req.headers, host: 'generativelanguage.googleapis.com', 'content-length': body.length }
  };

  const proxy = https.request(options, (proxyRes) => {
    if ((proxyRes.statusCode === 429 || proxyRes.statusCode === 404) && idx + 1 < MODELS.length) {
      proxyRes.resume();
      return forward(req, body, res, idx + 1);
    }
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res, { end: true });
  });

  proxy.on('error', (err) => { res.writeHead(500); res.end(err.message); });
  proxy.end(body);
}

http.createServer((req, res) => {
  const chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', () => forward(req, Buffer.concat(chunks), res, 0));
}).listen(process.env.PORT || 3000);
