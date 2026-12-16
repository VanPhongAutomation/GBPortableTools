import fs from 'node:fs';
import path from 'node:path';

const mode = process.argv[2];
const root = process.cwd();
const releaseDir = path.join(root, 'release');
fs.mkdirSync(releaseDir, { recursive: true });

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

if (mode === 'html') {
  const src = path.join(root, 'dist-singlefile', 'index.html');
  const dst = path.join(releaseDir, 'GBCalculator-Portable.html');
  if (!fs.existsSync(src)) {
    console.error(`Missing single-file output: ${src}`);
    process.exit(1);
  }
  fs.copyFileSync(src, dst);
  const size = fs.statSync(dst).size;
  console.log(`[Portable HTML] Ready: ${dst} (${formatSize(size)})`);
} else if (mode === 'tauri') {
  if (process.platform === 'win32') {
    const src = path.join(root, 'src-tauri', 'target', 'release', 'gbcalculator.exe');
    const dst = path.join(releaseDir, 'GBCalculator-Portable-win-x64.exe');
    if (!fs.existsSync(src)) {
      console.error(`Missing Tauri executable: ${src}`);
      process.exit(1);
    }
    fs.copyFileSync(src, dst);
    const size = fs.statSync(dst).size;
    console.log(`[Portable Tauri Win64] Ready: ${dst} (${formatSize(size)})`);
  } else if (process.platform === 'darwin') {
    const bundleDir = path.join(root, 'src-tauri', 'target', 'release', 'bundle', 'macos');
    const appPath = path.join(bundleDir, 'GBCalculator.app');
    console.log(`[Portable Tauri macOS] Bundle location: ${appPath}`);
  } else {
    const appImageDir = path.join(root, 'src-tauri', 'target', 'release', 'bundle', 'appimage');
    console.log(`[Portable Tauri Linux] AppImage directory: ${appImageDir}`);
  }
} else {
  console.error('Usage: node scripts/package-portable.mjs <html|tauri>');
  process.exit(1);
}
