import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const port = Number(process.env.PORT || 4173);
const shouldOpenBrowser = process.argv.includes('--open');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.fbx': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream'
};

function getLanAddresses() {
  const result = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        result.push(net.address);
      }
    }
  }
  return result;
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url || '/', `http://localhost:${port}`);
  let urlPath = decodeURIComponent(reqUrl.pathname);
  if (urlPath === '/') urlPath = '/index.html';

  const resolvedPath = path.normalize(path.join(rootDir, urlPath));
  if (!resolvedPath.startsWith(rootDir)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  fs.stat(resolvedPath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found: ' + urlPath);
      return;
    }

    const ext = path.extname(resolvedPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(resolvedPath).pipe(res);
  });
});

server.listen(port, '0.0.0.0', () => {
  const localUrl = `http://localhost:${port}/`;
  console.log('======================================================');
  console.log('  BA CHA CON - May chu chay game 3D Offline');
  console.log('======================================================');
  console.log(`  Mo tren may tinh: ${localUrl}`);
  const lans = getLanAddresses();
  if (lans.length > 0) {
    console.log('  Mo tren dien thoai Android (cung mang Wi-Fi):');
    for (const ip of lans) {
      console.log(`    -> http://${ip}:${port}/`);
    }
  }
  console.log('  (Giu cua so nay mo khi choi; bam Ctrl+C de dung)');
  console.log('======================================================');

  if (shouldOpenBrowser) {
    exec(`start "" "${localUrl}"`);
  }
});
