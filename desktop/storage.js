import {constants, copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, rmSync, unlinkSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {check, initial} from '../journal.js';
import {openJournal} from '../service.js';
import {migrateCharacter, validateCharacter} from './character.js';
import {readMaterials} from './materials.js';

const str = value => typeof value === 'string';
const id = value => str(value) && /^[\w-]{1,60}$/.test(value);
const integer = Number.isSafeInteger;
const inRange = (value, max) => integer(value) && value >= 0 && value <= max;

// Check the snapshot read-only before the journal can roll over to a new day.
function readSave(path, importing = false) {
  const db = new DatabaseSync(path, {readOnly: true});
  try {
    db.exec('PRAGMA trusted_schema=OFF');
    const table = db.prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name='save'").get();
    check(table && /^CREATE TABLE /i.test(table.sql));
    const row = db.prepare('SELECT rev,content FROM save WHERE id=1').get();
    check(row && integer(row.rev) && row.rev >= 0 && str(row.content));
    const s = JSON.parse(row.content);
    const defaults = initial();
    const legacy = s?.formatVersion === undefined || s?.formatVersion === 1;
    if (!legacy && s?.formatVersion !== defaults.formatVersion) {
      throw Object.assign(new Error('无法打开此版本的存档，请使用对应版本的像素小记。'), {status:400, unsupported:true});
    }
    if (legacy) {
      migrateCharacter(s);
      s.formatVersion = defaults.formatVersion;
    }
    validateCharacter(s);
    const settings = s.settings ?? (legacy ? {} : null);
    check(settings && typeof settings === 'object' && !Array.isArray(settings));
    s.settings = {};
    for (const [key, fallback] of Object.entries(defaults.settings)) {
      const optional = ['visionEnabled','imageEnabled','imageSeparate','imageUrl','imageModel'].includes(key);
      const value = (legacy || optional) && !Object.hasOwn(settings,key) ? fallback : settings[key];
      check(typeof value === typeof fallback);
      s.settings[key] = value;
    }
    check(s && str(s.name) && str(s.gender) && ['', '问卷', '跳过', '对话'].includes(s.method));
    check(str(s.date) && /^\d{4}-\d\d-\d\d$/.test(s.date));
    check(inRange(s.hp, 100) && inRange(s.mp, 100) && integer(s.money) && inRange(s.daily, 1440) && inRange(s.left, s.daily));
    check(str(s.photo) && s.photo.length < 1200000 && (!s.photo || /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(s.photo)));
    check(Array.isArray(s.baseEvents) && s.baseEvents.every(e => id(e.id) && str(e.summary) && str(e.date)));
    check(Array.isArray(s.logs));
    for (const log of s.logs) {
      check(id(log.id) && id(log.ticket) && str(log.text) && ['ai', 'local', 'pending'].includes(log.source));
      check([log.at, log.hp, log.mp, log.money, log.minutes, log.paid, log.spent].every(integer));
      check(Array.isArray(log.events));
      for (const e of log.events) {
        check(id(e.id) && str(e.summary) && str(e.kind) && str(e.date) && ['new', 'repeat', 'ask'].includes(e.state));
        check([e.hp, e.mp, e.money, e.minutes].every(integer));
      }
    }
    const materials=readMaterials(db,s);
    if (legacy && !importing) {
      // VACUUM INTO creates a standalone SQLite file, including committed WAL pages.
      const dir = mkdtempSync(join(dirname(path), 'before-v2-'));
      db.prepare('VACUUM INTO ?').run(join(dir,'journal.sqlite'));
    }
    return {state:s, legacy, row, materials};
  } finally {
    db.close();
  }
}

export function openSave(file,decode) {
  if (!existsSync(file)) return null;
  try {
    const {state,legacy,row} = readSave(file);
    if (legacy) {
      const db = new DatabaseSync(file);
      try {
        db.exec('PRAGMA trusted_schema=OFF');
        // Single-statement transaction. Do not replace a concurrent edit or bump rev for a format change.
        const update = db.prepare('UPDATE save SET content=? WHERE id=1 AND rev=? AND content=?');
        check(update.run(JSON.stringify(state),row.rev,row.content).changes === 1);
      } finally {
        db.close();
      }
    }
    return openJournal(file, {create: false,decode});
  } catch (error) {
    if (error.unsupported) throw error;
    check(false, '无法打开本地存档。请确认文件完整且可以读写，再重试。');
  }
}

export function createSave(file, source) {
  check(!existsSync(file), '已有桌面存档，无法覆盖');
  let seed,materials;
  if (source) {
    try {
      const {state:old, materials:assets} = readSave(source,true);
      materials=assets;
      // Never copy the source schema, credentials, model settings or unknown top-level keys.
      seed = initial();
      for (const key of Object.keys(seed)) {
        if (key !== 'settings') seed[key] = old[key];
      }
      if (old.parts) seed.parts=old.parts;
      if (old.wear) seed.wear=old.wear;
    } catch (error) {
      if (error.unsupported) throw error;
      check(false, '无法读取旧存档，请关闭旧版并选择有效的「像素小记」SQLite 文件。');
    }
  }
  const parent = dirname(file);
  mkdirSync(parent, {recursive: true});
  const staging = mkdtempSync(join(parent, '.new-'));
  const temp = join(staging, 'journal.sqlite');
  try {
    openJournal(temp, {seed,materials}).close();
    // Publish the completed file atomically. A concurrent creator must never be overwritten.
    try {
      linkSync(temp, file);
    } catch (error) {
      // Some Windows profiles live on volumes that do not support hard links.
      if (!['EPERM', 'ENOSYS', 'ENOTSUP', 'EOPNOTSUPP'].includes(error.code)) throw error;
      copyFileSync(temp, file, constants.COPYFILE_EXCL);
    }
  } finally {
    if (existsSync(temp)) unlinkSync(temp);
    rmSync(staging, {recursive: true, force: true});
  }
}
