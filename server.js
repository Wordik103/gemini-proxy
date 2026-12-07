const http = require('http');
const https = require('https');

const server = http.createServer((req, res) => {
  const options = {
    hostname: 'generativelanguage.googleapis.com',
    port: 443,
    path: req.url,
    method: req.method,
    headers: { ...req.headers, host: 'generativelanguage.googleapis.com' }
  };

  const proxy = https.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res, { end: true });
  });

  proxy.on('error', (err) => {
    res.writeHead(500);
    res.end(err.message);
  });

  req.pipe(proxy, { end: true });
});

server.listen(process.env.PORT || 3000);
