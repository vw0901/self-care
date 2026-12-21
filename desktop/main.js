import {app,BrowserWindow,dialog,ipcMain,Menu,protocol,screen,session} from 'electron';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {check} from '../journal.js';
import {publicError} from '../service.js';
import {openSave,createSave} from './storage.js';

const home='pixel://journal/index.html';
const files=new Map([
  ['/index.html',['web/index.html','text/html']],
  ['/styles.css',['web/styles.css','text/css']],
  ...['main','art','icons'].map(name=>['/'+name+'.js',['dist/'+name+'.js','text/javascript']])
]);
const policy="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
let win,journal,anchor;

// A custom origin lets the window load only the packaged UI, without a loopback server.
protocol.registerSchemesAsPrivileged([{scheme:'pixel',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);

async function resource(request){
  const url=new URL(request.url),asset=files.get(url.pathname);
  if(request.method!=='GET'||url.host!=='journal'||!asset)return new Response(null,{status:404});
  const [file,mime]=asset;
  const body=await readFile(join(import.meta.dirname,'..',file));
  return new Response(body,{headers:{
    'Content-Type':mime+'; charset=utf-8','Content-Security-Policy':policy,'X-Content-Type-Options':'nosniff'
  }});
}

function handle(channel,fn){
  ipcMain.handle(channel,async(event,arg)=>{
    try{
      check(win&&event.sender===win.webContents&&event.senderFrame===win.webContents.mainFrame&&event.senderFrame.url===home);
      return await fn(arg);
    }catch(error){return publicError(error)}
  });
}

async function open(mode){
  const file=join(app.getPath('userData'),'journal.sqlite');
  if(journal)return {ready:true};
  if(mode==='resume'){
    journal=openSave(file);
    return {ready:!!journal};
  }
  check(mode==='new'||mode==='import');
  let source;
  if(mode==='import'){
    const choice=await dialog.showOpenDialog(win,{
      title:'导入「像素小记」旧存档',buttonLabel:'导入副本',properties:['openFile'],
      filters:[{name:'SQLite 存档',extensions:['sqlite','sqlite3','db']},{name:'所有文件',extensions:['*']}]
    });
    if(choice.canceled||!choice.filePaths.length)return {ready:false};
    source=choice.filePaths[0];
  }
  createSave(file,source);
  journal=openSave(file);
  return {ready:true};
}

function fitWindow({width,height}){
  check(Number.isSafeInteger(width)&&width>0&&Number.isSafeInteger(height)&&height>0);
  const bounds=win.getNormalBounds();
  const area=screen.getDisplayMatching(bounds).workArea;
  width=Math.min(width,area.width);
  height=Math.min(height,area.height);
  // Expansion near an edge may move the window. Fold back where the user left it.
  anchor??={x:area.x+Math.floor((area.width-width)/2),y:area.y+Math.floor((area.height-height)/2)};
  const x=Math.max(area.x,Math.min(anchor.x,area.x+area.width-width));
  const y=Math.max(area.y,Math.min(anchor.y,area.y+area.height-height));
  if(bounds.width===width&&bounds.height===height&&bounds.x===x&&bounds.y===y)return;
  win.setBounds({x,y,width,height});
}

async function start(){
  Menu.setApplicationMenu(null);
  protocol.handle('pixel',resource);
  session.defaultSession.setPermissionRequestHandler((_contents,_permission,answer)=>answer(false));
  session.defaultSession.setPermissionCheckHandler(()=>false);
  handle('window:fit',fitWindow);
  handle('window:minimize',()=>win.minimize());
  handle('window:close',()=>win.close());
  handle('journal:open',open);
  handle('journal:request',async action=>{
    check(journal,'请先选择存档');
    if(action!==undefined){
      check(action&&typeof action==='object'&&!Array.isArray(action)&&typeof action.type==='string');
      check(JSON.stringify(action).length<1400000,'内容太大');
    }
    return journal.request(action);
  });
  const {width,height}=screen.getPrimaryDisplay().workAreaSize;
  win=new BrowserWindow({
    width:Math.min(436,width),height:Math.min(557,height),
    frame:false,transparent:true,thickFrame:false,hasShadow:false,show:false,
    resizable:false,maximizable:false,fullscreenable:false,
    title:'像素小记',icon:join(import.meta.dirname,'icon.png'),
    webPreferences:{
      preload:join(import.meta.dirname,'preload.cjs'),sandbox:true,contextIsolation:true,
      nodeIntegration:false,spellcheck:false,devTools:!app.isPackaged
    }
  });
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',event=>event.preventDefault());
  win.on('will-move',(_event,bounds)=>{anchor=bounds});
  win.once('ready-to-show',()=>win.show());
  win.on('closed',()=>{win=null});
  await win.loadURL(home);
}

if(!app.requestSingleInstanceLock()){
  app.quit();
}else{
  if(process.platform==='win32')app.setAppUserModelId('app.pixeljournal.desktop');
  app.on('second-instance',()=>{
    if(!win)return;
    if(win.isMinimized())win.restore();
    win.show();win.focus();
  });
  app.on('window-all-closed',()=>app.quit());
  app.on('will-quit',()=>journal?.close());
  app.whenReady().then(start).catch(()=>{
    dialog.showErrorBox('像素小记','无法启动应用，请检查安装是否完整后重试。');
    app.quit();
  });
}
