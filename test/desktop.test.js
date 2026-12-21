import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {day,initial} from '../journal.js';
import {openJournal} from '../service.js';
import {createSave,openSave} from '../desktop/storage.js';

function files(t){
  const dir=mkdtempSync(join(tmpdir(),'pixel-desktop-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return {old:join(dir,'旧存档.sqlite'),file:join(dir,'journal.sqlite')};
}

test('桌面新建、重启、版本冲突和重复确认均不需要网页服务',async t=>{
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
