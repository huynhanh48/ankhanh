import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const staticDir = path.resolve('.next/static');
const pageManifestPath = path.resolve('.next/server/app/page/build-manifest.json');
const textExtensions = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.xml', '.txt']);
const forbiddenPatterns = [
  { name: 'localhost', pattern: /localhost(?::\d+)?/i },
  { name: 'loopback IPv4', pattern: /127\.0\.0\.1(?::\d+)?/ },
  { name: 'private IPv4', pattern: /(?:^|[^\d])(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)\d{1,3}\.\d{1,3}/ },
  { name: 'GHTK hotlink', pattern: /cache\.giaohangtietkiem\.vn/i }
];

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await listFiles(fullPath));
    else if (textExtensions.has(path.extname(entry.name))) files.push(fullPath);
  }
  return files;
}

const violations = [];
const manifestText = await readFile(pageManifestPath, 'utf8').catch((error) => {
  if (error.code !== 'ENOENT') throw error;
  return readFile(path.resolve('.next/build-manifest.json'), 'utf8');
});
const pageManifest = JSON.parse(manifestText);
const polyfillFiles = new Set(
  (pageManifest.polyfillFiles || []).map((file) => path.resolve('.next', file))
);
const files = (await listFiles(staticDir)).filter((file) => !polyfillFiles.has(file));
if (files.length === 0) {
  throw new Error('Không tìm thấy static bundle Next.js để kiểm tra.');
}

for (const file of files) {
  const content = await readFile(file, 'utf8');
  for (const forbidden of forbiddenPatterns) {
    if (forbidden.pattern.test(content)) {
      violations.push(`${path.relative(staticDir, file)} chứa ${forbidden.name}`);
    }
  }
}

if (violations.length > 0) {
  console.error(`Production bundle không đạt:\n- ${violations.join('\n- ')}`);
  process.exit(1);
}

console.log('Production bundle không chứa localhost, IP LAN hoặc hotlink GHTK.');
