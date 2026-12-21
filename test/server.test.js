import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtempSync,readFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {app} from '../server.js';
import {endpoint} from '../ai.js';

async function listen(server){
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 return 'http://127.0.0.1:'+server.address().port;
}
async function client(t,file){
 const server=app(file);
 const url=await listen(server);
 let rev=0;
 async function call(type,data={},status=200){
   const response=await fetch(url+'/api',type?{method:'POST',headers:{'Content-Type':'application/json','X-Local-App':'journal'},body:JSON.stringify({type,rev,...data})}:{});
   const obj=await response.json();
   assert.equal(response.status,status,obj.error);
   if(obj.rev!=null)rev=obj.rev;
   return obj;
 }
 const close=async()=>{if(server.listening)await new Promise(ok=>server.close(ok))};
 t.after(close);
 return {call,close,url};
}
async function mock(t){
 const requests=[];
 const server=createServer(async(req,res)=>{
   let data='';req.setEncoding('utf8');
   for await(const chunk of req)data+=chunk;
   const {messages,model}=JSON.parse(data);
   const input=messages.at(-1).content;
   requests.push({model,path:req.url,input});
   let output;
   if(Array.isArray(input)){
     output={hair:'long',hairColor:'#574533',face:'round',skin:'#ffcf90',glasses:true};
   }else if(input==='连接测试')output={ok:true};
   else if(input.startsWith('['))output={reply:'状态不错',hp:74,mp:81,events:['昨晚睡得不错']};
   else{
     const {text,history}=JSON.parse(input);
     const e={summary:'午睡',hp:5,mp:3,state:'new',minutes:30};
     if(text==='失败')output={events:[{...e,hp:10000}]};
     else if(text==='无效')output=null;
     else if(text==='回顾')output={events:[{...e,state:'repeat',matchId:history[0].id},e]};
     else output={events:[e]};
   }
   res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(output)}}]}));
 });
 t.after(()=>server.close());
 return {url:await listen(server)+'/v1',requests};
}
const config=url=>({model:'test',url,online:true,separate:false,visionUrl:'',visionModel:''});
test('SQLite 重启保留名片、待确认金额和装备，密钥不入库',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'pixel-demo-'));
 const file=join(dir,'test.sqlite');
 const first=await client(t,file);
 await first.call('settings',{...config('http://127.0.0.1:54321/v1'),online:false,text:'dummy-test-value'});
 await first.call('profile',{name:'旅人',gender:'未设',money:6000,daily:180,photo:''});
 await first.call('equip',{slot:3,item:{name:'旅行包',color:'#3355ee',base:'bag',info:'样例'}});
 const {state}=await first.call('log',{text:'午餐25元',id:'one'});
 const action={id:'one',ticket:state.logs[0].ticket,money:true};
 await first.close();
 assert(!readFileSync(file).includes('dummy-test-value'));
 const next=await client(t,file);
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
 const {call}=await client(t);
 const {url,requests}=await mock(t);
 const cfg={...config(url),visionModel:'photo',visionUrl:url,separate:true};
 assert.equal((await call('test',cfg)).test,true);
 await call('settings',cfg);
 const {chat}=await call('chat',{finish:true,messages:[{text:'昨晚睡得不错'}]});
 const init=await call('init',{...chat,method:'对话'});
 assert.equal(init.state.hp,74);
 const img=await call('photo',{photo:'data:image/jpeg;base64,AA=='});
 assert.equal(img.state.equipped[1],'glasses');
 const wear=await call('equip',{slot:0,id:'cap'});
 assert.equal(wear.state.look.hair,'long');
 await call('equip',{slot:0,id:null});await call();
 assert.deepEqual(requests.map(r=>r.model),['test','test','photo']);
 assert(requests.every(r=>r.path==='/v1/chat/completions'));
});
test('离线切换到 AI，旧事回顾不重复扣款',async t=>{
 const {call}=await client(t),{url,requests}=await mock(t);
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
 const {call}=await client(t),{url}=await mock(t);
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
test('限制跨站请求、非法接口和非法装备',async t=>{
 const {call,url}=await client(t);
 assert.throws(()=>endpoint('http://example.invalid/chat'));
 assert.throws(()=>endpoint('https://example.invalid?token=value'));
 assert.equal((await fetch(url+'/api',{headers:{Origin:'https://example.invalid'}})).status,400);
 await call('equip',{slot:0,id:'boots'},400);
 await call('init',{method:'问卷',answers:[1,2,3]},400);
});
