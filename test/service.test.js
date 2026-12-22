import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,readFileSync,rmSync,unlinkSync,rmdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openJournal} from '../service.js';
import {createSave,openSave} from '../desktop/storage.js';
import {endpoint} from '../ai.js';

function client(t,file){
 if(file&&!existsSync(file))createSave(file);
 const journal=file?openSave(file):openJournal();
 let rev=0;
 async function call(type,data={},status=200){
   const result=journal.request(type?{type,rev,...data}:undefined);
   if(status!==200)return assert.rejects(result,{status});
   const obj=await result;
   rev=obj.rev;
   return obj;
 }
 let closed=false;
 const close=()=>{if(!closed)journal.close();closed=true};
 t.after(close);
 return {call,close};
}
function mock(t){
 const requests=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   const {messages,model}=JSON.parse(options.body);
   const input=messages.at(-1).content;
   requests.push({model,path:new URL(url).pathname,input});
   let output;
   if(Array.isArray(input)){
     output={hair:'long',hairColor:'#574533',face:'round',skin:'#ffcf90',glasses:true,hat:true};
   }else if(input==='连接测试')output={ok:true};
   else if(input.startsWith('['))output={reply:'状态不错',hp:74,mp:81,events:['昨晚睡得不错']};
   else{
     const {text,history}=JSON.parse(input);
     const e={summary:'午睡',hp:5,mp:3,state:'new',minutes:30};
     if(text==='失败')output={events:[{...e,hp:10000}]};
     else if(text==='无效')output=null;
     else if(text==='日期异常')output={events:[{...e,date:['2030-05-01']}]};
     else if(text==='回顾')output={events:[{...e,state:'repeat',matchId:history[0].id},e]};
     else output={events:[e]};
   }
   return Response.json({choices:[{message:{content:JSON.stringify(output)}}]});
 });
 return {url:'https://model.invalid/v1',requests};
}
const config=url=>({model:'test',url,online:true,separate:false,visionUrl:'',visionModel:''});
test('SQLite 重启保留名片、待确认金额和装备，密钥不入库',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'pixel-service-'));
 const file=join(dir,'test.sqlite');
 const first=client(t,file);
 await first.call('settings',{...config('http://127.0.0.1:54321/v1'),online:false,text:'dummy-test-value'});
 await first.call('profile',{name:'旅人',gender:'未设',money:6000,daily:180,photo:''});
 await first.call('equip',{slot:3,item:{name:'旅行包',color:'#3355ee',base:'bag',info:'样例'}});
 const {state}=await first.call('log',{text:'午餐25元',id:'one'});
 const action={id:'one',ticket:state.logs[0].ticket,money:true};
 await first.close();
 assert(!readFileSync(file).includes('dummy-test-value'));
 const next=client(t,file);
 const saved=await next.call();
 assert.equal(saved.hasKey,false);
 assert.deepEqual(saved.state,state);
 const paid=await next.call('resolve',action);
 assert.equal(paid.state.money,3500);
 await next.call('resolve',action,400);
 await next.call('profile',{rev:0},409);
 assert.equal((await next.call()).state.money,3500);
 await next.close();
 unlinkSync(file);rmdirSync(dir);
});
test('接口设置、照片和 AI 初评不会额外分析，换装保留外观',async t=>{
 const {call}=client(t);
 const {url,requests}=mock(t);
 const cfg={...config(url),visionModel:'photo',visionUrl:url,separate:true,visionEnabled:true};
 assert.equal((await call('test',cfg)).test,true);
 await call('settings',cfg);
 const {chat}=await call('chat',{finish:true,messages:[{text:'昨晚睡得不错'}]});
 const init=await call('init',{...chat,method:'对话'});
 assert.equal(init.state.hp,74);
 const img=await call('photo',{photo:'data:image/jpeg;base64,AA==',confirm:true});
 assert.deepEqual(img.state,init.state);
 assert.equal(img.rev,init.rev);
 assert.deepEqual(img.candidate.clothing.map(i=>i.base),['glasses','cap']);
 const applied=await call('applyPhoto',{look:{rear:img.candidate.look.rear},clothing:[{base:'glasses',id:'glasses'}]});
 assert.equal(applied.state.equipped.eyes,'glasses');
 assert.equal(applied.state.equipped.hat,null);
 assert.equal(applied.state.photo,'');
 assert.deepEqual(applied.state.look,{...init.state.look,rear:'long'});
 const wear=await call('equip',{slot:0,id:'cap'});
 assert.equal(wear.state.look.rear,'long');
 await call('equip',{slot:0,id:null});await call();
 assert.deepEqual(requests.map(r=>r.model),['test','test','photo']);
 assert(requests.every(r=>r.path==='/v1/chat/completions'));
});
test('离线切换到 AI，旧事回顾不重复扣款',async t=>{
 const {call}=client(t),{url,requests}=mock(t);
 const local=await call('log',{text:'午饭30元',id:'l'});
 await call('resolve',{id:'l',ticket:local.state.logs[0].ticket,money:true});
 await call('settings',config(url));
 assert.equal(requests.length,0);
 const ai=await call('log',{id:'a',text:'回顾'});
 assert.equal(requests.length,1);
 assert.equal(ai.state.money,-3000);assert.equal(ai.state.hp,81);
 assert.equal(ai.state.logs[1].minutes,30);
 assert.equal(JSON.parse(requests[0].input).history[0].summary,'午饭30元');
 await call('log',{id:'a',text:'回顾'});
 assert.equal(requests.length,1);
});
test('AI 格式错误保留原文，离线重试只算一次',async t=>{
 const {call}=client(t),{url}=mock(t);
 await call('settings',config(url));
 for(const text of ['失败','无效']){
  const fail=await call('log',{id:text==='失败'?'a':'b',text});
  assert.equal(fail.state.logs.at(-1).source,'pending');
  assert.equal(fail.state.hp,70);
 }
 const local=await call('log',{id:'a',editing:true,text:'午睡半小时',offline:true});
 assert.equal(local.state.hp,76);
 assert.equal((await call('log',{id:'a',text:'午睡半小时'})).state.hp,76);
});
test('跨日编辑仍按写入日去重，确认的时长差额从今天扣除',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date(2030,4,1,12)});
 const {call}=client(t);
 const first=await call('log',{id:'a',text:'上午跑了三公里，看书30分钟'});
 const original=first.state.logs[0];
 await call('resolve',{id:'a',ticket:original.ticket,minutes:true});
 t.mock.timers.tick(86400000);
 const today=await call('log',{id:'b',text:'上午跑了三公里'});
 const edit=await call('log',{id:'a',editing:true,text:'我上午跑了三公里，看书45分钟'});
 const revised=edit.state.logs[0];
 assert.equal(revised.at,original.at);
 assert.deepEqual(revised.events.map(e=>[e.date,e.state]),[['2030-05-01','new'],['2030-05-01','new']]);
 assert.deepEqual([edit.state.hp,edit.state.mp],[today.state.hp,today.state.mp]);
 assert.equal(revised.minutes,15);
 const paid=await call('resolve',{id:'a',ticket:revised.ticket,minutes:true});
 assert.deepEqual([paid.state.date,paid.state.left],['2030-05-02',225]);
});
test('跨日重试沿用原文的今天和昨天，AI 与离线分析一致',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date(2030,4,1,12)});
 const {call}=client(t),{url,requests}=mock(t);
 await call('settings',config(url));
 const entries=[{id:'a',text:'今天午睡半小时'},{id:'b',text:'昨天上午跑了三公里'}];
 for(const entry of entries){
  globalThis.fetch.mock.mockImplementationOnce(async()=>{throw Error('模拟断网')});
  const failed=await call('log',entry);
  assert.equal(failed.state.logs.at(-1).source,'pending');
 }
 t.mock.timers.tick(86400000);
 const ai=await call('log',{...entries[0],editing:true});
 assert.equal(JSON.parse(requests.at(-1).input).today,'2030-05-01');
 assert.equal(ai.state.logs[0].events[0].date,'2030-05-01');
 const local=await call('log',{...entries[1],editing:true,offline:true});
 assert.equal(local.state.logs[1].events[0].date,'2030-04-30');
 assert.equal(local.state.date,'2030-05-02');
});
test('AI 返回数组日期时回退到记录日期，存档可以正常重开',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'pixel-ai-date-'));
 const file=join(dir,'journal.sqlite');
 const first=client(t,file),{url}=mock(t);
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 await first.call('settings',config(url));
 const created=await first.call('log',{id:'sample',text:'日期异常'});
 first.close();
 const next=client(t,file);
 const {state}=await next.call();
 next.close();
 assert.equal(state.logs[0].events[0].date,created.state.date);
 assert.deepEqual(state,created.state);
});
test('拒绝非法接口、非法装备和无效问卷',async t=>{
 const {call}=client(t);
 assert.throws(()=>endpoint('http://example.invalid/chat'));
 assert.throws(()=>endpoint('https://example.invalid?token=value'));
 await call('equip',{slot:0,id:'boots'},400);
 await call('init',{method:'问卷',answers:[1,2,3]},400);
});
