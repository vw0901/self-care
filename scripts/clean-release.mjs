import {existsSync, readdirSync, readFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const {version} = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const dir = join(root, 'release', version);

if (!existsSync(dir)) throw new Error('未找到发行目录：release/' + version);

// electron-builder leaves unpacked builds, debug metadata and update files behind.
// Only the signed-off installer belongs in the versioned release directory.
for (const name of ['win-unpacked', '.icon-ico', 'builder-debug.yml', 'builder-effective-config.yaml', 'latest.yml']) {
  rmSync(join(dir, name), {recursive: true, force: true});
}
for (const name of readdirSync(dir)) {
  if (name.endsWith('.blockmap')) rmSync(join(dir, name));
}

const installers = readdirSync(dir).filter(name => name.endsWith('.exe'));
if (installers.length !== 1) throw new Error('release/' + version + ' 应恰好保留一个安装包');
console.log('发行目录已整理：release/' + version + '/' + installers[0]);
