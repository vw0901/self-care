import {constants, copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, rmSync, unlinkSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {check, initial} from '../journal.js';
import {openJournal, presets} from '../service.js';

const str = value => typeof value === 'string';
const id = value => str(value) && /^[\w-]{1,60}$/.test(value);
const color = value => str(value) && /^#[\da-f]{6}$/i.test(value);
const integer = Number.isSafeInteger;
const inRange = (value, max) => integer(value) && value >= 0 && value <= max;

// Check the snapshot read-only before the journal can roll over to a new day.
function readSave(path) {
  const db = new DatabaseSync(path, {readOnly: true});
  try {
    db.exec('PRAGMA trusted_schema=OFF');
    const table = db.prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name='save'").get();
    check(table && /^CREATE TABLE /i.test(table.sql));
    const row = db.prepare('SELECT rev,content FROM save WHERE id=1').get();
    check(row && integer(row.rev) && row.rev >= 0 && str(row.content));
    const s = JSON.parse(row.content);
    check(s && str(s.name) && str(s.gender) && ['', '问卷', '跳过', '对话'].includes(s.method));
    check(str(s.date) && /^\d{4}-\d\d-\d\d$/.test(s.date));
    check(inRange(s.hp, 100) && inRange(s.mp, 100) && integer(s.money) && inRange(s.daily, 1440) && inRange(s.left, s.daily));
    check(str(s.photo) && s.photo.length < 1200000 && (!s.photo || /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(s.photo)));
    const a = s.look;
    check(a && ['short', 'long', 'curly', 'bald'].includes(a.hair) && ['round', 'long', 'square'].includes(a.face));
    check(color(a.hairColor) && color(a.skin) && typeof a.beard === 'boolean');
    check(Array.isArray(s.items) && s.items.every(i =>
      id(i.id) && inRange(i.slot, 5) && presets[i.slot].includes(i.base) && color(i.color) && str(i.name) && str(i.info)
    ));
    check(Array.isArray(s.equipped) && s.equipped.length === presets.length);
    check(s.equipped.every((v, slot) => v === null || presets[slot].includes(v) || s.items.some(i => i.slot === slot && i.id === v)));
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
    return s;
  } finally {
    db.close();
  }
}

export function openSave(file) {
  if (!existsSync(file)) return null;
  try {
    const {settings} = readSave(file);
    check(Object.entries(initial().settings).every(([key, value]) => typeof settings[key] === typeof value));
    return openJournal(file, {create: false});
  } catch {
    check(false, '无法打开本地存档。请确认文件完整且可以读写，再重试。');
  }
}

export function createSave(file, source) {
  check(!existsSync(file), '已有桌面存档，无法覆盖');
  let seed;
  if (source) {
    try {
      const old = readSave(source);
      // Never copy the source schema, credentials, model settings or unknown top-level keys.
      seed = initial();
      for (const key of Object.keys(seed)) {
        if (key !== 'settings') seed[key] = old[key];
      }
    } catch {
      check(false, '无法读取旧存档，请关闭旧版并选择有效的「像素小记」SQLite 文件。');
    }
  }
  const parent = dirname(file);
  mkdirSync(parent, {recursive: true});
  const staging = mkdtempSync(join(parent, '.new-'));
  const temp = join(staging, 'journal.sqlite');
  try {
    openJournal(temp, {seed}).close();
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
