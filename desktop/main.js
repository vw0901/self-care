import {app, BrowserWindow, dialog, ipcMain, Menu, protocol, screen, session, nativeImage} from 'electron';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {check} from '../journal.js';
import {publicError} from '../service.js';
import {openSave, createSave} from './storage.js';
import {color, hasBase, readLook} from './character.js';
import {slots, features} from './renderer/catalog.js';

const home = 'pixel://journal/index.html';
const toolsPage = home + '?tools';
const files = new Map([
  ['/index.html', ['desktop/renderer/index.html', 'text/html']],
  ['/styles.css', ['desktop/renderer/styles.css', 'text/css']],
  ...['main', 'art', 'icons', 'catalog', 'studio'].map(name => ['/' + name + '.js', ['dist/' + name + '.js', 'text/javascript']])
]);
const policy = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
const gap = 4;
const snapDistance = 24;
let win, journal, panel, panelReady, sessionId = 0, sequence = 0;
let preferred = 'right', locked = true, dragging = false, activeGroup = '';

// A custom origin lets the window load only the packaged UI, without a loopback server.
protocol.registerSchemesAsPrivileged([{scheme: 'pixel', privileges: {standard: true, secure: true, supportFetchAPI: true}}]);

async function resource(request) {
  const url = new URL(request.url);
  const asset = files.get(url.pathname);
  if (request.method !== 'GET' || url.host !== 'journal' || !asset) return new Response(null, {status: 404});
  const [file, mime] = asset;
  const body = await readFile(join(import.meta.dirname, '..', file));
  return new Response(body, {
    headers: {
      'Content-Type': mime + '; charset=utf-8',
      'Content-Security-Policy': policy,
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

function handle(channel, fn, source = 'main') {
  ipcMain.handle(channel, async (event, arg) => {
    try {
      const main = win && event.sender === win.webContents;
      check(main || panel && event.sender === panel.webContents);
      check(source === 'both' || source === (main ? 'main' : 'panel'));
      check(event.senderFrame === event.sender.mainFrame && event.senderFrame.url === (main ? home : toolsPage));
      return await fn(arg);
    } catch (error) {
      return publicError(error);
    }
  });
}

function decode(bytes) {
  const image=nativeImage.createFromBuffer(bytes);
  const {width,height}=image.getSize();
  check(width>=48 && height>=32,'图片尺寸过小');
  return image.resize({width:48,height:32,quality:'best'}).toBitmap();
}

async function open(mode) {
  const file = join(app.getPath('userData'), 'journal.sqlite');
  if (journal) return {ready: true};
  if (mode === 'resume') {
    journal = openSave(file,decode);
    return {ready: !!journal};
  }
  check(mode === 'new' || mode === 'import');
  let source;
  if (mode === 'import') {
    const choice = await dialog.showOpenDialog(win, {
      title: '导入「像素小记」旧存档',
      buttonLabel: '导入副本',
      properties: ['openFile'],
      filters: [
        {name: 'SQLite 存档', extensions: ['sqlite', 'sqlite3', 'db']},
        {name: '所有文件', extensions: ['*']}
      ]
    });
    if (choice.canceled || !choice.filePaths.length) return {ready: false};
    source = choice.filePaths[0];
  }
  createSave(file, source);
  journal = openSave(file,decode);
  return {ready: true};
}

function createWindow(options) {
  const view = new BrowserWindow({
    ...options,
    minWidth: 360,
    minHeight: 340,
    show: false,
    fullscreenable: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#ffedc0',
    title: '像素小记',
    icon: join(import.meta.dirname, 'icon.png'),
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      devTools: !app.isPackaged
    }
  });
  view.webContents.setWindowOpenHandler(() => ({action: 'deny'}));
  view.webContents.on('will-navigate', event => event.preventDefault());
  return view;
}

function placePanel(edge) {
  const main = win.getBounds();
  const area = screen.getDisplayMatching(main).workArea;
  // A maximized character fills the display. Keep the tools usable at its restored size.
  const {width, height} = win.isMaximized() ? win.getNormalBounds() : main;
  const maxX = area.x + area.width - width;
  const maxY = area.y + area.height - height;
  const right = main.x + main.width + gap;
  const bottom = main.y + main.height + gap;
  const fits = {right: right <= maxX, bottom: bottom <= maxY};
  if (edge) {
    if (!fits[edge]) return;
    preferred = edge;
  }
  let {x, y} = main;
  if (fits.right && (preferred === 'right' || !fits.bottom)) x = right;
  else if (fits.bottom) y = bottom;
  else if (main.x - width - gap >= area.x) x = main.x - width - gap;
  else x = maxX;
  panel.setBounds({
    width,
    height,
    x: Math.max(area.x, Math.min(x, maxX)),
    y: Math.max(area.y, Math.min(y, maxY))
  });
}

function followMain() {
  if (locked && panel?.isVisible() && !win.isMinimized()) placePanel();
}

function toggleLock() {
  locked = !locked;
  dragging = false;
  panel.setMovable(!locked);
  panel.setResizable(!locked);
  if (locked) {
    const a = win.getBounds();
    const b = panel.getBounds();
    const right = Math.hypot(b.x - a.x - a.width - gap, b.y - a.y);
    const bottom = Math.hypot(b.x - a.x, b.y - a.y - a.height - gap);
    preferred = bottom < right ? 'bottom' : 'right';
    placePanel();
  }
  return {locked};
}

function finishDrag() {
  if (!dragging) return;
  dragging = false;
  const a = win.getBounds();
  const b = panel.getBounds();
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  // Snapping on release aligns the windows without turning the lock back on.
  if (Math.abs(dx - a.width - gap) <= snapDistance && Math.abs(dy) < a.height / 2) placePanel('right');
  else if (Math.abs(dy - a.height - gap) <= snapDistance && Math.abs(dx) < a.width / 2) placePanel('bottom');
}

// Relay only identifiers and validated overrides. Image data stays in the journal.
function previewPayload(value) {
  if (value===null) return null;
  const valid=id=>typeof id==='string' && /^[\w-]{1,60}$/.test(id);
  const {equipped,wear,look,items=[],parts={}}=value;
  check(Object.keys(equipped).length===13 && Object.keys(slots).every(k=>equipped[k]===null || valid(equipped[k])));
  check(Object.entries(wear).every(([id,n])=>valid(id) && (n===0 || n===1)));
  check(Object.entries(parts).every(([key,id])=>Object.hasOwn(features,key) && valid(id)));
  check(Array.isArray(items) && items.length<=13);
  const overrides=items.map(({id,base,slot,color:hex,material})=>{
    check(valid(id) && hasBase(slot,base) && (!material || valid(material)));
    return {id,slot,base,color:color(hex),material};
  });
  return {equipped,wear,items:overrides,parts:value.parts ? parts : undefined,look:look && readLook(look)};
}

function clearPreview() {
  sessionId++;
  sequence = 0;
  win.webContents.send('window:preview', null);
}

function hidePanel() {
  clearPreview();
  panel.webContents.send('window:panel', '', locked, sessionId);
  panel.hide();
  activeGroup = '';
  win.webContents.send('window:active', activeGroup);
}

async function togglePanel(group) {
  check(journal && ['role', 'log', 'settings', 'init'].includes(group));
  if (!panel) {
    const {width, height} = win.getNormalBounds();
    panel = createWindow({
      parent: win, width, height, frame: false, minimizable: false, maximizable: false,
      movable: !locked, resizable: !locked
    });
    panel.on('will-move', () => {
      dragging = !locked;
    });
    panel.on('moved', finishDrag);
    // Keep unsent entries in memory until the main window closes.
    panel.on('close', event => {
      if (win) {
        event.preventDefault();
        hidePanel();
      }
    });
    panelReady = panel.loadURL(toolsPage).catch(error => {
      panel?.destroy();
      panel = null;
      throw error;
    });
  }
  await panelReady;
  const page = group === 'init' ? 'role' : group;
  if (activeGroup === page && panel.isVisible()) return hidePanel();
  if (locked) placePanel();
  clearPreview();
  activeGroup = page;
  win.webContents.send('window:active', activeGroup);
  panel.webContents.send('window:panel', group, locked, sessionId);
  panel.show();
  panel.focus();
}

async function start() {
  Menu.setApplicationMenu(null);
  protocol.handle('pixel', resource);
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, answer) => answer(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  handle('window:panel', togglePanel);
  handle('window:lock', toggleLock, 'panel');
  handle('window:preview', message => {
    if (activeGroup !== 'role' || message.session !== sessionId ||
        !Number.isSafeInteger(message.seq) || message.seq <= sequence) return;
    check(JSON.stringify(message).length < 64000);
    sequence = message.seq;
    win.webContents.send('window:preview', previewPayload(message.preview));
  }, 'panel');
  handle('journal:open', open);
  handle('journal:request', async action => {
    check(journal, '请先选择存档');
    if (action !== undefined) {
      check(action && typeof action === 'object' && !Array.isArray(action) && typeof action.type === 'string');
      check(JSON.stringify(action).length < 1400000, '内容太大');
    }
    const result = await journal.request(action);
    if (action && result.rev !== action.rev) win?.webContents.send('journal:changed');
    return result;
  }, 'both');
  const area = screen.getPrimaryDisplay().workArea;
  // Leave space for both docking directions on shorter displays when possible.
  const height = Math.min(422, Math.max(340, Math.floor((area.height - gap) / 2) - 8));
  const width = Math.min(400, Math.max(360, height - 22));
  const startAt = (space, size) => {
    const center = Math.floor((space - size) / 2);
    const roomForPair = space - 2 * size - gap;
    return roomForPair < 0 ? center : Math.min(center, Math.max(0, roomForPair - 8));
  };
  win = createWindow({
    width,
    height,
    x: area.x + startAt(area.width, width),
    y: area.y + startAt(area.height, height),
    titleBarOverlay: {color: '#285c58', symbolColor: '#fff2c2', height: 36}
  });
  win.on('move', followMain);
  win.on('resize', followMain);
  win.on('restore', followMain);
  win.once('ready-to-show', () => win.show());
  win.on('close', () => {
    panel?.destroy();
    panel = null;
  });
  win.on('closed', () => {
    win = null;
  });
  await win.loadURL(home);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  if (process.platform === 'win32') app.setAppUserModelId('app.pixeljournal.desktop');
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => journal?.close());
  app.whenReady().then(start).catch(() => {
    dialog.showErrorBox('像素小记', '无法启动应用，请检查安装是否完整后重试。');
    app.quit();
  });
}
