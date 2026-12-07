// Chrome Web Store'a yüklenecek zip'i üretir: release/alinti-defteri-v<sürüm>.zip
// Kullanım: npm run pack   (önce testleri ve build'i çalıştırır)
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const manifest = JSON.parse(await readFile(path.join(root, 'public/manifest.json'), 'utf8'));
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
if (manifest.version !== pkg.version) {
  throw new Error(`Sürümler uyumsuz: manifest ${manifest.version}, package.json ${pkg.version}`);
}

execFileSync('npm', ['run', 'check'], { cwd: root, stdio: 'inherit' });

const outDir = path.join(root, 'release');
const zip = path.join(outDir, `alinti-defteri-v${manifest.version}.zip`);
await mkdir(outDir, { recursive: true });
await rm(zip, { force: true });
// manifest.json zip'in kökünde olmalı; .DS_Store gibi dosyalar dışarıda bırakılır.
execFileSync('zip', ['-r', '-X', zip, '.', '-x', '*.DS_Store'], { cwd: path.join(root, 'dist'), stdio: 'inherit' });

const { size } = await stat(zip);
console.log(`\nHazır: ${path.relative(root, zip)} (${(size / 1024).toFixed(1)} KB)`);
