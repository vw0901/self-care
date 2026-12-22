import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import legacy from './legacy.json' with {type:'json'};
import {features,looks,slots} from '../desktop/renderer/catalog.js';
import {readLook} from '../desktop/character.js';
import {day,initial} from '../journal.js';
import {openJournal} from '../service.js';
import {createSave,openSave} from '../desktop/storage.js';

function files(t){
  const dir=mkdtempSync(join(tmpdir(),'pixel-desktop-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return {old:join(dir,'旧存档.sqlite'),file:join(dir,'journal.sqlite')};
}

test('桌面新建、重启、版本冲突和离线重复确认',async t=>{
  const {file}=files(t);
  assert.equal(openSave(file),null);
  assert(!existsSync(file));
  createSave(file);
  const journal=openSave(file);
  try{
    assert.deepEqual((await journal.request()).state,initial());
    await journal.request({type:'profile',rev:0,name:'旅人',gender:'未设置',money:50000,daily:240,photo:''});
    const {state,rev}=await journal.request({type:'log',rev:1,id:'one',text:'花了35元买咖啡'});
    assert.equal(state.money,50000);
    const pay={type:'resolve',rev,id:'one',ticket:state.logs[0].ticket,money:true};
    assert.equal((await journal.request(pay)).state.money,46500);
    await assert.rejects(journal.request(pay),{status:409});
    await assert.rejects(journal.request({...pay,rev:rev+1}),{status:400});
  }finally{journal.close()}
  const next=openSave(file);
  try{assert.equal((await next.request()).state.money,46500)}finally{next.close()}
});

test('旧存档只读导入，保留历史和装备，清空两组 AI 配置及密钥',async t=>{
  const {old,file}=files(t),source=openJournal(old);
  let snapshot;
  try{
    await source.request({type:'profile',rev:0,name:'旅人',gender:'未设置',money:8000,daily:120,photo:'data:image/jpeg;base64,AAAA'});
    await source.request({type:'equip',rev:1,slot:3,item:{name:'旅行包',color:'#3355ee',base:'bag',info:'样例'}});
    await source.request({type:'log',rev:2,id:'note',text:'午睡半小时，花了12元'});
    snapshot=await source.request({type:'settings',rev:3,url:'https://example.invalid/v1',model:'old-text',online:true,
      separate:true,visionUrl:'https://vision.invalid/v1',visionModel:'old-vision',text:'mock',vision:'mock'});
  }finally{source.close()}
  const before=readFileSync(old);
  createSave(file,old);
  assert.deepEqual(readFileSync(old),before);
  assert(!readFileSync(file).includes('example.invalid'));
  const journal=openSave(file);
  try{
    const {state,hasKey,hasVisionKey,rev}=await journal.request();
    assert.deepEqual(state,{...snapshot.state,settings:initial().settings});
    assert.equal(hasKey,false);
    assert.equal(hasVisionKey,false);
    const saved=await journal.request({type:'log',rev,id:'new',text:'看书'});
    assert.equal(saved.state.logs.at(-1).source,'local');
  }finally{journal.close()}
  assert.deepEqual(readFileSync(old),before);
  const copy=readFileSync(file);
  assert.throws(()=>createSave(file,old));
  assert.throws(()=>createSave(file));
  assert.deepEqual(readFileSync(file),copy);
});

test('损坏文件和结构不完整的存档不会占用首次启动的位置',t=>{
  const {old,file}=files(t);
  writeFileSync(old,'不是存档');
  assert.throws(()=>createSave(file,old));
  assert(!existsSync(file));
  assert.equal(readFileSync(old,'utf8'),'不是存档');
  const invalidSaves=[{}, {...initial(),logs:[{}]}, {...initial(),photo:'invalid'},
    {...initial(),method:'未知'}, {...initial(),equipped:['missing',null,'coat','bag',null,'boots']}];
  for(const [i,invalid] of invalidSaves.entries()){
    const path=old+i;
    openJournal(path,{seed:invalid}).close();
    assert.throws(()=>createSave(file,path));
    assert(!existsSync(file));
  }
  createSave(file);
  assert(existsSync(file));
});

test('已有存档损坏时不重建、不自动跨日改写',t=>{
  const {file}=files(t);
  openJournal(file,{seed:{...initial(),date:day(new Date(),-1),logs:null}}).close();
  const before=readFileSync(file);
  assert.throws(()=>openSave(file)?.close(),/无法打开/);
  assert.throws(()=>createSave(file));
  assert.deepEqual(readFileSync(file),before);
});

test('正常重启保留用户主动配置的 AI 接口和开关，密钥随进程退出清空',async t=>{
  const {file}=files(t);
  createSave(file);
  const first=openSave(file);
  try{
    const result=await first.request({type:'settings',rev:0,url:'https://example.invalid/v1',model:'test',
      online:true,text:'simulated-secret',visionUrl:'',visionModel:'',separate:false});
    assert.equal(result.hasKey,true);
  }finally{first.close()}
  const next=openSave(file);
  try{
    const {state,hasKey}=await next.request();
    assert.equal(state.settings.model,'test');
    assert.equal(state.settings.online,true);
    assert.equal(hasKey,false);
    assert(!readFileSync(file).includes('simulated-secret'));
  }finally{next.close()}
});

test('六部位存档升级前备份，重开和只读导入保留记录、待确认项和自定义穿戴',async t=>{
  const {file,old}=files(t);
  const source={...legacy,date:day(),settings:{model:'sample',url:'https://example.invalid/v1',online:true}};
  openJournal(file,{seed:source}).close();
  const journal=openSave(file);
  const {state,rev}=await journal.request();
  journal.close();
  assert.equal(rev,0);
  assert.deepEqual(state,{...source,formatVersion:2,settings:{...initial().settings,...source.settings},
    look:{...initial().look,rear:'long',sides:'long',face:'square',beard:'chin',skin:'#fedcba',hairColor:'#764535'},
    items:source.items.map((item,i)=>({...item,slot:i?'back':'inner'})),
    equipped:{...initial().equipped,eyes:'glasses',outer:null,inner:source.items[0].id,back:source.items[1].id,hand:'book'}});
  const next=openSave(file);
  assert.deepEqual((await next.request()).state,state);
  next.close();
  const dirs=readdirSync(join(file,'..')).filter(name=>name.startsWith('before-v2-'));
  assert.equal(dirs.length,1);
  const backup=join(file,'..',dirs[0],'journal.sqlite');
  const before=readFileSync(backup);
  createSave(old,backup);
  assert.deepEqual(readFileSync(backup),before);
  const imported=openSave(old);
  assert.deepEqual((await imported.request()).state,{...state,settings:initial().settings});
  imported.close();
  const original=openJournal(backup,{create:false});
  assert.deepEqual((await original.request()).state,source);
  original.close();
});

test('旧外套、空槽位与空发型按原意保留',async t=>{
  const {old,file}=files(t);
  openJournal(old,{seed:{...legacy,look:{...legacy.look,hair:'bald',beard:false},equipped:['cap',null,'coat',null,null,null]}}).close();
  createSave(file,old);
  const j=openSave(file);
  const {state}=await j.request();
  j.close();
  assert.deepEqual(state.equipped,{...initial().equipped,hat:'cap',back:null,shoes:null});
  for(const key of ['fringe','sides','rear','beard'])assert.equal(state.look[key],'none');
});

test('未知版本、损坏部件、重复或跨部位引用不能触发升级或写入',t=>{
  const {old,file}=files(t);
  const seed=initial();
  const cases=[{...legacy,formatVersion:99},{...legacy,equipped:[null,null,'bag',null,null,null]},
    {...legacy,items:[...legacy.items,...legacy.items]}, {...seed,look:{...seed.look,nose:'missing'}},
    {...seed,equipped:{...seed.equipped,hat:'bag'}}, {...seed,settings:null}];
  cases.forEach((state,n)=>{
    const path=old+n;
    openJournal(path,{seed:state}).close();
    const before=readFileSync(path);
    assert.throws(()=>openSave(path),/无法打开/);
    assert.throws(()=>createSave(file,path));
    assert.deepEqual(readFileSync(path),before);
    assert(!existsSync(file));
  });
});

test('12 套完整预设、84 个可选部件，独立修改和新旧装备请求可共存',async t=>{
  assert.equal(Object.keys(slots).length,13);
  assert.deepEqual(Object.values(features).map(x=>Object.keys(x).length),[10,6,12,3,5,4,8,10,4,6,6,10]);
  assert.equal(new Set(looks.map(p=>p.id)).size,12);
  for(const {look} of looks)assert.deepEqual(readLook(look),look);
  const {file}=files(t);
  createSave(file);
  const j=openSave(file);
  try{
    const original=looks[1].look;
    await j.request({type:'look',rev:0,look:original});
    const {state}=await j.request({type:'look',rev:1,look:{fringe:'none'}});
    assert.deepEqual(state.look,{...original,fringe:'none'});
    await assert.rejects(j.request({type:'look',rev:2,look:{eyes:'invalid'}}));
    await assert.rejects(j.request({type:'equip',rev:2,slot:'neck',id:'bag'}));
    await j.request({type:'equip',rev:2,slot:'inner',id:'sweater'});
    await j.request({type:'equip',rev:3,slot:'neck',id:null});
    const result=await j.request({type:'equip',rev:4,slot:3,id:'pack'});
    assert.deepEqual(result.state.equipped,{...initial().equipped,back:'pack',neck:null,inner:'sweater'});
    await j.request({type:'equip',rev:5,slot:2,id:'sweater'});
    assert.equal((await j.request()).state.equipped.outer,null);
  }finally{j.close()}
  const next=openSave(file);
  assert.deepEqual((await next.request()).state.look,{...looks[1].look,fringe:'none'});
  next.close();
});
