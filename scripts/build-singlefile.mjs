import { spawnSync } from 'node:child_process';
import path from 'node:path';

function runNode(scriptPath, args, env) {
  const res = spawnSync(process.execPath, [scriptPath, ...args], {
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

const viteBin = path.resolve('node_modules', 'vite', 'bin', 'vite.js');
runNode(viteBin, ['build'], { SINGLEFILE: 'true' });
runNode(path.resolve('scripts', 'package-portable.mjs'), ['html'], {});
