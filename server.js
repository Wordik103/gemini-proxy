const http = require('http');
const https = require('https');

const MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-flash-lite-latest',
  'NATIVE',
  'gemini-flash-latest'
];

function wrapText(str, width = 25) {
  return str.split('\n').map(line => {
    if (line.length <= width) return line;
    const words = line.split(' ');
    const out = [];
    let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length <= width) {
        cur = (cur + ' ' + w).trim();
      } else {
        if (cur) out.push(cur);
        cur = w.length > width ? w.slice(0, width) : w;
      }
    }
    if (cur) out.push(cur);
    return out.join('\n');
  }).join('\n');
}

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
    timeout: 7000,
    headers: {
      ...req.headers,
      host: 'generativelanguage.googleapis.com',
      'accept-encoding': 'identity',
      'content-length': body.length
    }
  };

  let retried = false;
  const retryNext = (reason) => {
    if (retried) return;
    retried = true;
    console.log(`Попытка ${idx + 1} (${targetModel}) сбой: ${reason}`);
    if (idx + 1 < MODELS.length) {
      return forward(req, body, res, idx + 1);
    }
    if (!res.headersSent) {
      res.writeHead(502);
      res.end('All models failed: ' + reason);
    }
  };

  const proxy = https.request(options, (proxyRes) => {
    const isRetryable = [429, 404, 500, 502, 503].includes(proxyRes.statusCode);
    if (isRetryable && idx + 1 < MODELS.length) {
      proxyRes.resume();
      return retryNext(`HTTP ${proxyRes.statusCode}`);
    }

    const chunks = [];
    proxyRes.on('data', c => chunks.push(c));
    proxyRes.on('end', () => {
      let raw = Buffer.concat(chunks).toString('utf8');
      try {
        const data = JSON.parse(raw);
        if (data.candidates?.[0]?.content?.parts) {
          for (const part of data.candidates[0].content.parts) {
            if (part.text) part.text = wrapText(part.text, 25);
          }
          raw = JSON.stringify(data);
        }
      } catch (e) {}

      const headers = { ...proxyRes.headers };
      delete headers['content-length'];
      delete headers['content-encoding'];
      res.writeHead(proxyRes.statusCode, headers);
      res.end(raw);
    });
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
}).listen(process.env.PORT || 3000)
