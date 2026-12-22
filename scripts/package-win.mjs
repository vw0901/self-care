import {spawnSync} from 'node:child_process';
import {copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import pkg from '../package.json' with {type: 'json'};

// NSIS runs helper executables while building. Keep them out of the checkout
// and only remove the unique staging folder created for this invocation.
const root = fileURLToPath(new URL('..', import.meta.url));
const archive = process.env.PIXEL_ARCHIVE_DIR || join(root, 'release', pkg.version);
if (process.env.PIXEL_ARCHIVE_DIR && existsSync(archive)) throw new Error('归档目录已存在，请指定新目录。');
const preview = process.env.PIXEL_PREVIEW_DIR;
if (preview && existsSync(preview)) throw new Error('免安装目录已存在，请指定新目录。');
const stage = mkdtempSync(join(tmpdir(), 'pixel-package-'));
try {
  const builder = fileURLToPath(import.meta.resolve('electron-builder/cli.js'));
  const args = [builder, '--win', 'nsis', '--x64', '--publish', 'never',
    '--config.directories.output=' + stage];
  if (process.platform === 'win32' && process.arch === 'x64') {
    const {default: electron} = await import('electron');
    args.push('--config.electronDist=' + dirname(electron));
  }
  const result = spawnSync(process.execPath, args, {cwd: root, stdio: 'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('Windows 打包失败');
  const installers = readdirSync(stage).filter(name => name.endsWith('-Setup-x64.exe'));
  if (installers.length !== 1) throw new Error('未找到唯一的 Windows 安装程序');
  const [name] = installers;
  mkdirSync(archive, {recursive: true});
  copyFileSync(join(stage, name), join(archive, name));
  console.log('已归档', join(archive, name));
  if (preview) {
    cpSync(join(stage, 'win-unpacked'), preview, {recursive: true, force: false, errorOnExist: true});
    console.log('免安装目录', preview);
  }
} finally {
  rmSync(stage, {recursive: true, force: true, maxRetries: 5});
}
