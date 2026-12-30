import { buildSync } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { browser } from './browser.config.mjs';
if (!browser || !existsSync(browser))
    throw new Error('Set CHROME_PATH to a local Chrome or Chromium executable');
const temp = mkdtempSync(join(tmpdir(), 'Dual View check '));
try {
    buildSync({ entryPoints: ['tests/marker.mjs'], bundle: true, platform: 'browser', outfile: join(temp, 'test.js') });
    const page = join(temp, 'index.html');
    writeFileSync(page, '<!doctype html><html><head><link rel="stylesheet" href="./test.css"></head><body><script src="./test.js"></script></body></html>');
    const result = execFileSync(browser, [
        '--headless', '--no-first-run', '--disable-background-networking', '--disable-extensions',
        '--disable-sync', ...(process.platform === 'darwin' ? ['--use-mock-keychain'] : []),
        '--user-data-dir=' + join(temp, 'profile'),
        '--virtual-time-budget=4000', '--dump-dom', pathToFileURL(page).href,
    ], { timeout: 30000, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    if (!result.includes('<body>DV_CHECK_PASS</body>'))
        throw new Error(result.slice(-420));
    console.log('PASS on ' + process.platform + ': tasks, image controls, cursor navigation, scroll modes, layout history, properties, and highlights');
}
finally {
    rmSync(temp, { recursive: true, force: true, maxRetries: 4, retryDelay: 300 });
}
