// The wardrobe test set runs in a hidden app window (needs Electron and a screen): on her Windows PC it always runs.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let bin = null; try { bin = require('electron'); } catch (_) {}
if (!bin || (process.platform === 'linux' && !process.env.DISPLAY)) { console.log('Wardrobe checks skipped here: they need the app window (they run on your PC).'); process.exit(0); }
const r = spawnSync(bin, ['test/wardrobe/electron-run.cjs', ...process.argv.slice(2)], { stdio: 'inherit' });
if (r.error) { console.log('Wardrobe checks skipped here: the app window could not start (' + r.error.code + ').'); process.exit(0); }
process.exit(r.status ?? 1);
