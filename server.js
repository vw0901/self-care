import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {randomUUID} from 'node:crypto';
import {resolve as pathResolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {initial,day,roll,assess,check,clean,offline,record,resolve} from './journal.js';
import {ask,analyze,endpoint,interview,appearance} from './ai.js';

const folder=fileURLToPath(new URL('.',import.meta.url));
const number=(n,max)=>{check(Number.isSafeInteger(n)&&n>=0&&n<=max);return n};
function color(t){check(/^#[\da-f]{6}$/i.test(t),'颜色格式有误');return t}
function look(a){
  check(a&&['short','long','curly','bald'].includes(a.hair)&&['round','long','square'].includes(a.face),'外观参数无效');
  return {hair:a.hair,hairColor:color(a.hairColor),skin:color(a.skin),face:a.face,beard:a.beard===true};
}
function photo(t){
  check(typeof t==='string'&&t.length<1200000&&(!t||/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(t)),'照片无效或过大');
  return t;
}
function config(a,old,keys){
  const cfg={online:!!a.online,separate:!!a.separate};
  for(const [addr,model,secret] of [['url','model','text'],['visionUrl','visionModel','vision']]){
    cfg[addr]=clean(a[addr],500);cfg[model]=clean(a[model],100);
    if(cfg[addr])endpoint(cfg[addr]);
    if(old[addr]!==cfg[addr])keys[secret]='';
    if(a[secret])keys[secret]=clean(a[secret],4096);
    if(a.clear)keys[secret]='';
  }
  if(cfg.online)check(cfg.url&&cfg.model,'请填写接口地址和模型名称');
  return cfg;
}
async function action(s,a,keys){
  const call=(...args)=>ask(s.settings,keys,...args);
  switch(a.type){
    case 'profile':
      s.name=clean(a.name,18);check(s.name,'请填写名字');s.gender=clean(a.gender,16);
      s.photo=photo(a.photo);s.money=number(Math.abs(a.money),1e11)*Math.sign(a.money);
      if(s.daily!==a.daily)s.left=Math.max(0,a.daily-(s.daily-s.left));
      s.daily=number(a.daily,1440);break;
    case 'settings':
      s.settings=config(a,s.settings,keys);break;
    case 'test':{
      const temp={...keys};
      const cfg=config(a,s.settings,temp);
      const result=await ask(cfg,temp,'返回 {"ok":true}','连接测试');
      check(result.ok,'服务未返回预期结果');return {test:true};
    }
    case 'look':s.look=look(a.look);break;
    case 'photo':{
      check(a.photo,'请先选择照片');
      const attrs=await appearance(photo(a.photo),call);
      s.look=look(attrs);s.photo=a.photo;
      if(attrs.glasses===true)s.equipped[1]='glasses';
      else if(s.equipped[1]==='glasses')s.equipped[1]=null;
      if(attrs.hat===true)s.equipped[0]='cap';
      break;
    }
    case 'equip':{
      const slot=number(a.slot,5);
      const presets=[['cap','crown'],['glasses','shades'],['coat','sweater'],['bag','pack'],['book','wand'],['boots','sneakers']];
      if(a.item){
        const name=clean(a.item.name,20);check(name&&presets[slot].includes(a.item.base),'请选择外观并命名');
        const item={slot,id:randomUUID(),base:a.item.base,name,info:clean(a.item.info,120),color:color(a.item.color)};
        s.items.push(item);s.equipped[slot]=item.id;
      }else{
        check(a.id===null||presets[slot].includes(a.id)||s.items.some(i=>i.slot===slot&&i.id===a.id));
        s.equipped[slot]=a.id;
      }
      break;
    }
    case 'chat':
      return {chat:await interview(a.messages,!!a.finish,call)};
    case 'init':{
      check(!s.method,'已完成初始设定');
      if(a.method==='问卷')Object.assign(s,assess(a.answers));
      else if(a.method==='对话'){
        s.hp=number(a.hp,100);s.mp=number(a.mp,100);
        check(Array.isArray(a.events));
        s.baseEvents=a.events.slice(0,10).map(text=>({id:randomUUID(),summary:clean(text,160),date:s.date,kind:'初始评估'}));
      }else check(a.method==='跳过');
      s.method=a.method;break;
    }
    case 'log':{
      const text=clean(a.text,1200);check(text,'请输入一段经历');
      const id=clean(a.id,60);check(/^[\w-]{1,60}$/.test(id));
      const prev=s.logs.find(l=>l.id===id);
      if(prev&&!a.editing)return {repeat:true};
      check(!a.editing||prev,'找不到原记录');
      if(prev&&text===prev.text&&prev.source!=='pending')return {repeat:true};
      const source=s.settings.online&&!a.offline?'ai':'local';
      let events;
      try{
        events=source==='ai'?await analyze(s,text,id,call):offline(s,text,id);
      }catch(err){
        if(!prev)record(s,{id,text,source:'pending',events:[]});
        else if(prev.text!==text)throw err;
        return {notice:err.status?err.message:'分析失败，请重试'};
      }
      if(!s.method)s.method='跳过';
      record(s,{id,text,source,events,editing:!!prev});
      break;
    }
    case 'resolve':resolve(s,a);break;
    default:check(false,'未知请求');
  }
}

export function app(path=':memory:'){
  if(path!==':memory:')mkdirSync(dirname(path),{recursive:true});
  const db=new DatabaseSync(path);
  db.exec('CREATE TABLE IF NOT EXISTS save (id INTEGER PRIMARY KEY,rev INTEGER NOT NULL,content TEXT NOT NULL)');
  db.prepare('INSERT OR IGNORE INTO save VALUES(1,0,?)').run(JSON.stringify(initial()));
  const read=db.prepare('SELECT rev,content FROM save WHERE id=1');
  const update=db.prepare('UPDATE save SET rev=rev+1,content=? WHERE id=1 AND rev=?');
  let keys={text:'',vision:''};
  const files={'/':['index.html','text/html'],'/styles.css':['styles.css','text/css'],'/art.js':['art.js','text/javascript'],'/icons.js':['icons.js','text/javascript'],'/meadow.js':['meadow.js','text/javascript'],'/main.js':['main.ts','text/javascript']};
  const server=createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    const json=(data,code=200)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))};
    try{
      const host=req.headers.host;
      check(['127.0.0.1','localhost'].some(h=>host===h+':'+server.address().port),'仅允许本机访问');
      check(!req.headers.origin||req.headers.origin==='http://'+host,'请在本机页面操作');
      const path=req.url.split('?')[0];
      if(path==='/favicon.ico'){res.writeHead(204);res.end();return}
      if(req.method==='GET'&&Object.hasOwn(files,path)){
        const [source,mime]=files[path];
        let data=readFileSync(pathResolve(folder,'web',source),'utf8');
        if(source.endsWith('.ts'))data=stripTypeScriptTypes(data);
        res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'});res.end(data);return;
      }
      if(path!=='/api'||!['GET','POST'].includes(req.method))return json({error:'路径不存在'},404);
      let a;
      if(req.method==='POST'){
        check(req.headers['content-type']==='application/json'&&req.headers['x-local-app']==='journal','请求格式有误');
        let body='';req.setEncoding('utf8');
        for await(const chunk of req){body+=chunk;check(body.length<1400000,'内容太大')}
        try{a=JSON.parse(body)}catch{check(false)}
        check(a&&typeof a==='object');
      }
      let {rev,content}=read.get();
      const state=JSON.parse(content),newDay=state.date!==day();
      const conflict=()=>json({error:'其他窗口已更新存档，请刷新后重试'},409);
      if(a&&a.rev!==rev)return conflict();
      roll(state);
      const temp={...keys};
      const result=a?await action(state,a,temp):{};
      if(newDay||a&&!result?.test&&!result?.chat&&!result?.repeat){
        // An AI call can yield while another tab updates this save.
        if(!update.run(JSON.stringify(state),rev).changes)return conflict();
        rev++;keys=temp;
      }
      json({state,rev,...result,hasKey:!!keys.text,hasVisionKey:!!keys.vision});
    }catch(err){json({error:err.status?err.message:'操作失败，请稍后重试'},err.status||500)}
  });
  server.on('close',()=>db.close());
  return server;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const server=app(process.env.JOURNAL_DB||pathResolve(folder,'data/journal.sqlite'));
  server.listen(Number(process.env.PORT||4317),'127.0.0.1',()=>console.log('像素小记 http://127.0.0.1:'+server.address().port));
}
