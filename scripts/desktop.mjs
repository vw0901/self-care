import {spawnSync} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import electron from 'electron';

// Probe the runtime in isolation. Never retry a journal session that may have
// opened a save, or silently replace a developer's explicit Electron override.
async function runtime(dir) {
  if (process.platform !== 'win32' || process.env.ELECTRON_OVERRIDE_DIST_PATH) return electron;
  const probe = spawnSync(electron, ['--version', '--user-data-dir=' + join(dir, 'probe')], {
    windowsHide: true, timeout: 10000, encoding: 'utf8'
  });
  if (probe.error) throw probe.error;
  if (probe.status === 0) return electron;
  if (probe.status !== 0x80000003) {
    throw new Error('Electron 自检失败，退出码 ' + probe.status + ' ' + probe.stderr);
  }

  // The Windows executable can fail before main.js in a low-integrity folder.
  // Use Electron's own installer dependencies and its pinned SHA-256 manifest.
  const dependency = createRequire(import.meta.resolve('electron'));
  const {downloadArtifact} = dependency('@electron/get');
  const {extract} = dependency('@electron-internal/extract-zip');
  const {version} = dependency('./package.json');
  console.log('Electron 自检退出码 0x80000003，正在校验并解压同版本运行环境 ' + version);
  const zip = await downloadArtifact({
    artifactName: 'electron', version, platform: process.platform, arch: process.arch,
    checksums: dependency('./checksums.json'), cacheRoot: process.env.electron_config_cache
  });
  const dist = join(dir, 'runtime');
  await extract(zip, {dir: dist});
  process.env.ELECTRON_OVERRIDE_DIST_PATH = dist;
  return join(dist, 'electron.exe');
}

const dir = mkdtempSync(join(tmpdir(), 'pixel-launch-'));
try {
  const executable = await runtime(dir);
  const args = process.argv.slice(2);
  const test = args[0] === '--test';
  const result = spawnSync(test ? process.execPath : executable,
    test ? ['test/desktop-smoke.js'] : ['.', ...args], {stdio: 'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) {
    console.error('桌面程序退出异常', result.status ?? result.signal);
    process.exitCode = 1;
  }
} finally {
  rmSync(dir, {recursive: true, force: true, maxRetries: 5});
}
